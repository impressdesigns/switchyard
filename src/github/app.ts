/** A small client for GitHub's API, acting as the signed-in person. */

const API = "https://api.github.com";
const API_VERSION = "2026-03-10";
const USER_AGENT = "switchyard";

export type Fetch = typeof fetch;

export class GitHubError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: string,
  ) {
    super(`GitHub answered ${status} for ${path}`);
  }
}

/** Reads and writes with one person's token, so GitHub shows and records things as them. */
export class GitHub {
  private constructor(
    private readonly token: string,
    private readonly fetcher: Fetch,
  ) {}

  static asUser(token: string, fetcher: Fetch = fetch): GitHub {
    return new GitHub(token, fetcher);
  }

  async request(method: string, path: string, body?: unknown): Promise<Response> {
    const response = await this.fetcher(path.startsWith("http") ? path : `${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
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
