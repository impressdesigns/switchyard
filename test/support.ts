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

/** Each change the stand-in was sent over REST. */
export const rest: { method: string; path: string; body?: unknown }[] = [];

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
    if (path.includes("/artifacts") && request.method !== "GET") {
      const gone = request.method === "DELETE";
      rest.push({ method: request.method, path, body: gone ? undefined : await request.json() });
      return new Response(gone ? null : "{}", { status: gone ? 204 : 200 });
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
    if (body.query.includes("issue(number: $number) { id }")) {
      const { name, number } = body.variables;
      return Response.json({ data: { repository: { issue: { id: `I_${name}_${number}` } } } });
    }
    if (body.query.includes("viewerCanAssign")) {
      return Response.json({
        data: {
          repository: {
            assignableUsers: { nodes: [{ id: "U_1", login: "hubot", avatarUrl: "https://avatars.example/hubot" }] },
            labels: { nodes: [{ id: "L_1", name: "bug", color: "d73a4a" }] },
            milestones: { nodes: [{ id: "M_1", title: "Launch" }] },
            issueTypes: { nodes: [{ id: "T_1", name: "Epic", color: "BLUE" }] },
            planningStatuses: {
              nodes: [
                { id: "S_1", name: "In review" },
                { id: "S_2", name: "Done" },
              ],
            },
            issueFields: {
              nodes: [
                {
                  __typename: "IssueFieldSingleSelect",
                  id: "F_1",
                  name: "Priority",
                  options: [
                    { id: "O_1", name: "High", color: "RED" },
                    { id: "O_2", name: "Low", color: "GRAY" },
                  ],
                },
                { __typename: "IssueFieldDate", id: "F_2", name: "Due" },
              ],
            },
            issue: {
              viewerCanAssign: true,
              viewerCanLabel: true,
              viewerCanSetMilestone: false,
              viewerCanType: true,
              viewerCanSetFields: true,
              viewerCanSetStatus: true,
              assignees: { nodes: [{ id: "U_1" }] },
              labels: { nodes: [] },
              milestone: null,
              issueType: { id: "T_1" },
              status: { id: "S_1" },
              issueFieldValues: {
                nodes: [
                  { optionId: "O_1", field: { id: "F_1" } },
                  { date: "2026-02-03T00:00:00Z", field: { id: "F_2" } },
                ],
              },
              projectItems: {
                nodes: [
                  {
                    id: "PVTI_1",
                    project: {
                      id: "PVT_1",
                      title: "Roadmap",
                      viewerCanUpdate: true,
                      fields: {
                        nodes: [
                          { id: "PF_0", name: "Title", dataType: "TITLE" },
                          { id: "PF_1", name: "Notes", dataType: "TEXT" },
                          {
                            id: "PF_2",
                            name: "Sprint",
                            dataType: "ITERATION",
                            configuration: { iterations: [{ id: "it1", title: "Sprint 4" }] },
                          },
                        ],
                      },
                    },
                    fieldValues: { nodes: [{ text: "Old note", field: { id: "PF_1" } }] },
                  },
                ],
              },
            },
          },
        },
      });
    }
    if (body.query.includes("issue(number")) {
      if (body.variables.number !== 5) {
        return Response.json({
          data: null,
          errors: [{ message: "Could not resolve to an Issue with the number of 6." }],
        });
      }
      const other = (number: number, title: string) => ({
        id: `I_${number}`,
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
              body: "The **body** as written",
              viewerCanUpdate: true,
              viewerCanClose: true,
              viewerCanReopen: true,
              viewerCanReact: true,
              viewerCanSubscribe: true,
              reactionGroups: [{ content: "ROCKET", viewerHasReacted: true, reactors: { totalCount: 2 } }],
              comments: { totalCount: 2 },
              timelineItems: {
                pageInfo: { hasNextPage: false, endCursor: null },
                nodes: [
                  {
                    __typename: "LabeledEvent",
                    createdAt: "2026-01-02T03:30:00Z",
                    actor: { login: "octocat", avatarUrl: "https://avatars.example/octocat" },
                    label: { name: "bug", color: "d73a4a" },
                  },
                  {
                    __typename: "IssueComment",
                    id: "IC_1",
                    createdAt: "2026-01-02T04:00:00Z",
                    body: "First *thoughts*",
                    bodyHTML: "<p>First thoughts</p>",
                    isMinimized: false,
                    author: { login: "hubot", avatarUrl: "https://avatars.example/hubot" },
                    viewerCanUpdate: true,
                    viewerCanDelete: true,
                    viewerCanMinimize: true,
                    viewerCanReact: true,
                    reactionGroups: [],
                  },
                  {
                    __typename: "CrossReferencedEvent",
                    createdAt: "2026-01-02T04:30:00Z",
                    actor: { login: "hubot", avatarUrl: "https://avatars.example/hubot" },
                    source: { __typename: "Issue", ...other(12, "Another place") },
                    willCloseTarget: false,
                  },
                  { __typename: "MentionedEvent", createdAt: "2026-01-02T04:40:00Z" },
                  {
                    __typename: "IssueComment",
                    id: "IC_2",
                    createdAt: "2026-01-02T05:00:00Z",
                    body: "Buy things",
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

/** Posts an edit form for issue 5 as octocat. */
export async function edit(fields: [string, string][], origin = "http://localhost"): Promise<Response> {
  const body = new URLSearchParams(fields);
  return app.request(
    "http://localhost/orgs/example/app/issues/5/edit",
    { method: "POST", body, headers: { Cookie: await signIn(), Origin: origin } },
    env,
    context,
  );
}
