/**
 * GitHub App authentication: sign a short-lived JWT with the app's private
 * key, then trade it for an installation access token.
 */

const API = "https://api.github.com";
const API_VERSION = "2026-03-10";
const USER_AGENT = "switchyard";

export type Fetch = typeof fetch;

export interface AppCredentials {
  appId: string;
  installationId: string;
  /** The PEM as GitHub downloads it (PKCS#1) or PKCS#8. Literal `\n` sequences are accepted in place of newlines. */
  privateKey: string;
}

function base64url(data: ArrayBuffer | string): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function derLength(length: number): number[] {
  if (length < 0x80) return [length];
  const bytes: number[] = [];
  for (let rest = length; rest > 0; rest >>= 8) bytes.unshift(rest & 0xff);
  return [0x80 | bytes.length, ...bytes];
}

/** Wraps a PKCS#1 RSA key, the format GitHub hands out, in the PKCS#8 envelope WebCrypto reads. */
function pkcs1ToPkcs8(pkcs1: Uint8Array): Uint8Array {
  // version 0, then the rsaEncryption algorithm identifier with NULL parameters.
  const prefix = [
    0x02, 0x01, 0x00, 0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00,
  ];
  const key = [0x04, ...derLength(pkcs1.length), ...pkcs1];
  return Uint8Array.from([0x30, ...derLength(prefix.length + key.length), ...prefix, ...key]);
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const text = pem.replace(/\\n/g, "\n");
  const body = text.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
  const pkcs8 = text.includes("BEGIN RSA PRIVATE KEY") ? pkcs1ToPkcs8(der) : der;
  return crypto.subtle.importKey("pkcs8", pkcs8, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

export async function createAppJwt(credentials: AppCredentials, now = Date.now()): Promise<string> {
  const seconds = Math.floor(now / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  // Issued a minute in the past to allow for clock drift; GitHub caps the lifetime at ten minutes.
  const payload = base64url(JSON.stringify({ iat: seconds - 60, exp: seconds + 540, iss: credentials.appId }));
  const key = await importPrivateKey(credentials.privateKey);
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${base64url(signature)}`;
}

export class GitHubError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: string,
  ) {
    super(`GitHub answered ${status} for ${path}`);
  }
}

let cached: { token: string; expiresAt: number; installationId: string } | undefined;

async function installationToken(credentials: AppCredentials, fetcher: Fetch): Promise<string> {
  if (cached && cached.installationId === credentials.installationId && cached.expiresAt - Date.now() > 60_000) {
    return cached.token;
  }
  const path = `/app/installations/${credentials.installationId}/access_tokens`;
  const response = await fetcher(`${API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await createAppJwt(credentials)}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": API_VERSION,
      "User-Agent": USER_AGENT,
    },
  });
  if (!response.ok) throw new GitHubError(response.status, path, await response.text());
  const data = (await response.json()) as { token: string; expires_at: string };
  cached = { token: data.token, expiresAt: Date.parse(data.expires_at), installationId: credentials.installationId };
  return data.token;
}

/** A small API client that acts with whatever token its source hands it. */
export class GitHub {
  private constructor(
    private readonly token: () => Promise<string>,
    private readonly fetcher: Fetch,
  ) {}

  /** Acts as the app itself. */
  static asInstallation(credentials: AppCredentials, fetcher: Fetch = fetch): GitHub {
    return new GitHub(() => installationToken(credentials, fetcher), fetcher);
  }

  /** Acts as a signed-in person, so GitHub records what they do under their name. */
  static asUser(token: string, fetcher: Fetch = fetch): GitHub {
    return new GitHub(async () => token, fetcher);
  }

  async request(method: string, path: string, body?: unknown): Promise<Response> {
    const response = await this.fetcher(path.startsWith("http") ? path : `${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${await this.token()}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": API_VERSION,
        "User-Agent": USER_AGENT,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new GitHubError(response.status, path, await response.text());
    return response;
  }

  async json<T>(method: string, path: string, body?: unknown): Promise<T> {
    return (await this.request(method, path, body)).json() as Promise<T>;
  }

  /**
   * Runs a GraphQL query. With `partial`, an answer GitHub gave only in part
   * is still used: what it withheld, such as a field the caller may not read,
   * comes back empty.
   */
  async graphql<T>(query: string, variables: Record<string, unknown>, partial = false): Promise<T> {
    const answer = await this.json<{ data?: T; errors?: { message: string }[] }>("POST", "/graphql", {
      query,
      variables,
    });
    if (answer.data && partial && answer.errors?.length) {
      console.warn("GitHub answered in part:", answer.errors.map((error) => error.message).join("; "));
      return answer.data;
    }
    if (answer.errors?.length || !answer.data) {
      throw new Error(
        `GitHub refused the request: ${(answer.errors ?? []).map((error) => error.message).join("; ") || "no data"}`,
      );
    }
    return answer.data;
  }
}
