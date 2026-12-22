/** What the tests share: settings, a stand-in for GitHub, and a few steps. */

import app from "../src/index";

export const context = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
export const env = { BOARD_FIELD: "Status", GITHUB_APP_CLIENT_ID: "client", GITHUB_APP_CLIENT_SECRET: "secret" };

export const issue = {
  id: "PVTI_1",
  type: "ISSUE",
  isArchived: false,
  fieldValueByName: { optionId: "b" },
  content: {
    title: "Ship <the> thing",
    number: 5,
    url: "https://github.com/example/app/issues/5",
    repository: { name: "app", owner: { login: "example" } },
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
      const names = ["zeta", "Alpha"];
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
    if (path.endsWith("/artifacts")) {
      return Response.json([
        { number: 1, type: "plan", name: "Rollout plan", body: "1. Ship <it>" },
        { number: 2, type: "embedded_html", name: "Mockup", body: "<script>alert(1)</script><p>Hi</p>" },
      ]);
    }
    if (path === "/user") return Response.json({ login: "octocat", avatar_url: "https://avatars.example/octocat" });
    const body = (await request.json()) as { query: string; variables: Record<string, unknown> };
    sent.push({ ...body, authorization: request.headers.get("Authorization") });
    if (body.query.includes("mutation")) return Response.json({ data: {} });
    if (body.query.includes("issue(number")) {
      if (body.variables.number !== 5) {
        return Response.json({
          data: null,
          errors: [{ message: "Could not resolve to an Issue with the number of 6." }],
        });
      }
      const other = (number: number, title: string) => ({
        number,
        title,
        url: `https://github.com/example/app/issues/${number}`,
        state: "OPEN",
        repository: { name: "app", owner: { login: "example" } },
      });
      return Response.json({
        data: {
          repository: {
            issue: {
              ...issue.content,
              id: "I_5",
              state: "CLOSED",
              stateReason: "NOT_PLANNED",
              createdAt: "2026-01-02T03:04:05Z",
              updatedAt: "2026-01-03T03:04:05Z",
              bodyHTML: "<p>The <strong>body</strong> as GitHub rendered it</p>",
              locked: false,
              isPinned: false,
              viewerSubscription: "SUBSCRIBED",
              author: { login: "octocat", avatarUrl: "https://avatars.example/octocat" },
              status: { name: "In review" },
              issueType: { name: "Epic", color: "BLUE" },
              assignees: { nodes: [{ login: "hubot", avatarUrl: "https://avatars.example/hubot" }] },
              labels: { nodes: [{ name: "bug", color: "d73a4a" }] },
              milestone: { title: "Launch" },
              issueFieldValues: { nodes: [{ name: "High", color: "RED", field: { name: "Priority" } }] },
              projectItems: {
                nodes: [
                  {
                    project: { title: "Roadmap", number: 1, owner: { login: "example" } },
                    fieldValues: { nodes: [{ name: "Done", color: "GREEN", field: { name: "Status" } }] },
                  },
                ],
              },
              parent: other(2, "The bigger thing"),
              subIssues: { nodes: [other(8, "A smaller thing")] },
              subIssuesSummary: { total: 1, completed: 0, percentCompleted: 0 },
              blockedBy: { nodes: [other(3, "Blocker")] },
              blocking: { nodes: [] },
              relatesTo: { nodes: [] },
              closedByPullRequestsReferences: {
                nodes: [{ ...other(9, "Do it"), state: undefined, pullRequestState: "OPEN", isDraft: true }],
              },
              linkedBranches: { nodes: [{ ref: { name: "fix/thing" } }] },
              participants: { nodes: [{ login: "octocat", avatarUrl: "https://avatars.example/octocat" }] },
              reactionGroups: [{ content: "ROCKET", reactors: { totalCount: 2 } }],
              comments: {
                totalCount: 2,
                nodes: [
                  {
                    id: "IC_1",
                    url: "https://github.com/example/app/issues/5#issuecomment-1",
                    createdAt: "2026-01-02T04:00:00Z",
                    bodyHTML: "<p>First thoughts</p>",
                    isMinimized: false,
                    author: { login: "hubot", avatarUrl: "https://avatars.example/hubot" },
                  },
                  {
                    id: "IC_2",
                    url: "https://github.com/example/app/issues/5#issuecomment-2",
                    createdAt: "2026-01-02T05:00:00Z",
                    bodyHTML: "<p>Buy things</p>",
                    isMinimized: true,
                    minimizedReason: "SPAM",
                    author: null,
                  },
                ],
              },
            },
          },
        },
      });
    }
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
        data: { pulls: list, review: { issueCount: 0, nodes: [] }, assigned: list },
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

export function move(body: unknown, origin = "http://localhost", cookie = "") {
  return app.request(
    "http://localhost/items/PVTI_1/move",
    {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify(body),
    },
    env,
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

export const goodMove = { projectId: "PVT_1", fieldId: "PVTSSF_1", optionId: "a" };

/** Where a response sends the browser next. */
export function redirect(response: Response): URL {
  const location = response.headers.get("Location");
  if (!location) throw new Error("The response does not redirect.");
  return new URL(location, "http://localhost");
}

/** Signs octocat in, and returns the cookies to send with later requests. */
export async function signIn(): Promise<string> {
  const login = await app.request("http://localhost/auth/github/login", {}, env, context);
  const state = redirect(login).searchParams.get("state");
  const callback = await app.request(
    `http://localhost/auth/github/callback?code=abc&state=${state}`,
    { headers: { Cookie: cookies(login) } },
    env,
    context,
  );
  return cookies(callback);
}

/** Asks for a page as octocat, signed in. */
export async function visit(path: string, settings: Record<string, unknown> = env): Promise<Response> {
  return app.request(`http://localhost${path}`, { headers: { Cookie: await signIn() } }, settings, context);
}
