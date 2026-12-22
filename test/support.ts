/** What the tests share: settings, a stand-in for GitHub, and a few steps. */

import app from "../src/index";

export const pair = (await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"],
)) as CryptoKeyPair;
export const der = new Uint8Array((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer);
const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----`;
export const context = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
export const env = {
  GITHUB_ORG: "example",
  BOARD_FIELD: "Status",
  GITHUB_APP_ID: "1",
  GITHUB_APP_INSTALLATION_ID: "2",
  GITHUB_APP_PRIVATE_KEY: pem,
};

export const issue = {
  id: "PVTI_1",
  type: "ISSUE",
  isArchived: false,
  fieldValueByName: { optionId: "b" },
  content: {
    title: "Ship <the> thing",
    number: 5,
    url: "https://github.com/example/app/issues/5",
    repository: { name: "app" },
    assignees: { nodes: [] },
    labels: { nodes: [] },
  },
};
export const draft = {
  id: "PVTI_2",
  type: "DRAFT_ISSUE",
  isArchived: false,
  fieldValueByName: null,
  content: { title: "An idea" },
};
export const archived = { ...issue, id: "PVTI_3", isArchived: true, content: { ...issue.content, title: "Old news" } };

export function page(nodes: unknown[], next: string | null) {
  return {
    data: {
      organization: {
        projectV2: {
          id: "PVT_1",
          title: "Roadmap",
          field: {
            id: "PVTSSF_1",
            name: "Status",
            options: [
              { id: "a", name: "Todo", color: "GREEN" },
              { id: "b", name: "Done", color: "PURPLE" },
            ],
          },
          items: { pageInfo: { hasNextPage: next !== null, endCursor: next }, nodes },
        },
      },
    },
  };
}

/** Stands in for GitHub, and records each GraphQL request it is sent. */
export function fakeGitHub(
  sent: { query: string; variables: Record<string, unknown>; authorization?: string | null }[],
  board?: unknown[],
) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    if (path.endsWith("/access_tokens")) {
      return Response.json({ token: "app-token", expires_at: new Date(Date.now() + 3_600_000).toISOString() });
    }
    if (path === "/login/oauth/access_token") {
      return Response.json({
        access_token: "user-token",
        expires_in: 28800,
        refresh_token: "r",
        refresh_token_expires_in: 15_000_000,
      });
    }
    if (path === "/rate_limit")
      return Response.json({ resources: { graphql: { limit: 5000, remaining: 4990, reset: 1_800_000_000 } } });
    if (path === "/user/installations") {
      const names = request.headers.get("Authorization") === "Bearer user-token" ? ["zeta", "Alpha"] : [];
      return Response.json({
        total_count: names.length + 1,
        installations: [
          ...names.map((login) => ({
            target_type: "Organization",
            account: { login, avatar_url: `https://avatars.example/${login}` },
          })),
          { target_type: "User", account: { login: "octocat", avatar_url: "" } },
        ],
      });
    }
    if (path === "/user") return Response.json({ login: "octocat", avatar_url: "https://avatars.example/octocat" });
    const body = (await request.json()) as { query: string; variables: Record<string, unknown> };
    sent.push({ ...body, authorization: request.headers.get("Authorization") });
    if (body.query.includes("mutation")) return Response.json({ data: {} });
    if (body.query.includes("search(")) {
      const pull = {
        __typename: "PullRequest",
        title: "Tidy <things> up",
        number: 7,
        url: "https://github.com/example/app/pull/7",
        updatedAt: "2026-03-04T05:06:07Z",
        repository: { name: "app" },
        author: { login: "octocat" },
        isDraft: true,
      };
      const list = { issueCount: 12, nodes: [pull] };
      return Response.json({
        data: body.variables.personal
          ? { pulls: list, review: { issueCount: 0, nodes: [] }, assigned: list }
          : { pulls: list },
      });
    }
    if (body.query.includes("projectsV2(first")) {
      return Response.json({
        data: {
          organization: {
            projectsV2: {
              pageInfo: { hasNextPage: false, endCursor: null },
              nodes: [
                {
                  number: 1,
                  title: "Roadmap",
                  shortDescription: "What is next",
                  closed: false,
                  items: { totalCount: 3 },
                },
                { number: 2, title: "Old plan", shortDescription: null, closed: true, items: { totalCount: 1 } },
              ],
            },
          },
        },
      });
    }
    if (board) return Response.json(board[0]);
    return Response.json(body.variables.after ? page([draft, archived], null) : page([issue], "cursor-1"));
  };
}

export function move(body: unknown, origin = "http://localhost", settings: Record<string, string> = env, cookie = "") {
  return app.request(
    "http://localhost/items/PVTI_1/move",
    {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify(body),
    },
    settings,
    context,
  );
}

/** The name=value pairs a response sets, ready to send back as a Cookie header. */
export function cookies(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

export const withSignIn = { ...env, GITHUB_APP_CLIENT_ID: "client", GITHUB_APP_CLIENT_SECRET: "secret" };
export const goodMove = { projectId: "PVT_1", fieldId: "PVTSSF_1", optionId: "a" };

/** Where a response sends the browser next. */
export function redirect(response: Response): URL {
  const location = response.headers.get("Location");
  if (!location) throw new Error("The response does not redirect.");
  return new URL(location, "http://localhost");
}

/** Signs octocat in, and returns the cookies to send with later requests. */
export async function signIn(): Promise<string> {
  const login = await app.request("http://localhost/auth/github/login", {}, withSignIn, context);
  const state = redirect(login).searchParams.get("state");
  const callback = await app.request(
    `http://localhost/auth/github/callback?code=abc&state=${state}`,
    { headers: { Cookie: cookies(login) } },
    withSignIn,
    context,
  );
  return cookies(callback);
}
