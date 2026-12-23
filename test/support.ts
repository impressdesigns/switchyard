/** What the tests share: settings, a stand-in for GitHub, and a few steps. */

import app from "../src/index";

export const context = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
export const env = { BOARD_FIELD: "Status", GITHUB_APP_CLIENT_ID: "client", GITHUB_APP_CLIENT_SECRET: "secret" };

export const issue = {
  id: "PVTI_1",
  type: "ISSUE",
  isArchived: false,
  fieldValues: { nodes: [{ name: "Done", color: "PURPLE", optionId: "b", field: { name: "Status" } }] },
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
          number: 1,
          viewerCanUpdate: true,
          fields: {
            nodes: [
              { id: "PVTF_0", name: "Title", dataType: "TITLE" },
              { id: "PVTF_1", name: "Assignees", dataType: "ASSIGNEES" },
              {
                id: "PVTSSF_1",
                name: "Status",
                dataType: "SINGLE_SELECT",
                options: [
                  { id: "a", name: "Todo", color: "GREEN" },
                  { id: "b", name: "Done", color: "PURPLE" },
                  { id: "c", name: "In progress", color: "YELLOW" },
                ],
              },
              {
                id: "PVTF_9",
                name: "Priority",
                dataType: "SINGLE_SELECT",
                options: [],
                issueField: {
                  id: "IF_1",
                  options: [
                    { id: "IFO_1", name: "High", color: "RED" },
                    { id: "IFO_2", name: "Low", color: "GRAY" },
                  ],
                },
              },
              { id: "PVTF_2", name: "Estimate", dataType: "NUMBER" },
              {
                id: "PVTIF_1",
                name: "Iteration",
                dataType: "ITERATION",
                configuration: {
                  iterations: [{ id: "it4", title: "Sprint 4", startDate: "2026-01-05", duration: 14 }],
                  completedIterations: [],
                },
              },
            ],
          },
          views: {
            nodes: [
              {
                id: "PVTV_1",
                number: 1,
                name: "Board",
                layout: "BOARD_LAYOUT",
                filter: "",
                fields: { nodes: [] },
                groupByFields: { nodes: [] },
                verticalGroupByFields: { nodes: [{ name: "Status" }] },
                sortByFields: { nodes: [] },
              },
              {
                id: "PVTV_2",
                number: 2,
                name: "Everything",
                layout: "TABLE_LAYOUT",
                filter: "is:open",
                fields: { nodes: [{ name: "Title" }, { name: "Status" }] },
                groupByFields: { nodes: [{ name: "Status" }] },
                verticalGroupByFields: { nodes: [] },
                sortByFields: { nodes: [{ direction: "DESC", field: { name: "Estimate" } }] },
              },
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
      return Response.json(
        {
          access_token: "user-token",
          expires_in: 28800,
          refresh_token: "r",
          refresh_token_expires_in: 15_000_000,
          scope: "",
          token_type: "bearer",
        },
        { headers: { Date: new Date().toUTCString() } },
      );
    }
    if (path === "/rate_limit")
      return Response.json({
        resources: {
          graphql: { limit: 5000, remaining: 4990, reset: 1_800_000_000 },
          core: { limit: 15000, remaining: 14900, reset: 1_800_000_000 },
        },
      });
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
    if (path.includes("/actions/runs/")) {
      rest.push({ method: request.method, path });
      return new Response("{}", { status: 201 });
    }
    if (path.includes("/artifacts") && request.method !== "GET") {
      const gone = request.method === "DELETE";
      rest.push({ method: request.method, path, body: gone ? undefined : await request.json() });
      if (request.method === "POST") return Response.json({ number: 3 }, { status: 201 });
      return new Response(gone ? null : "{}", { status: gone ? 204 : 200 });
    }
    if (/\/artifacts\/[0-9]+$/.test(path)) {
      const pull = path.includes("/pulls/");
      const version = (number: number, body: string) => ({
        version: number,
        name: "Rollout plan",
        body,
        body_html: pull ? undefined : `<p>Version ${number} as GitHub rendered it</p>`,
        commit_oid: pull ? `${number}`.repeat(40) : undefined,
        actor: { login: "hubot" },
        created_at: `2026-01-0${number}T00:00:00Z`,
      });
      if (path.endsWith("/2")) {
        return Response.json({
          artifact: { number: 2, type: "embedded_html", name: "Mockup" },
          versions: [{ version: 1, name: "Mockup", body: "<script>alert(1)</script><p>Hi</p>" }],
        });
      }
      return Response.json({
        artifact: { number: 1, type: pull ? "generic" : "plan", name: "Rollout plan" },
        versions: [version(2, "1. Ship <it>"), version(1, "Draft")],
        has_next_page: false,
      });
    }
    if (path.endsWith("/artifacts")) {
      return Response.json([
        { number: 1, type: "plan", name: "Rollout plan", body: "1. Ship <it>" },
        { number: 2, type: "embedded_html", name: "Mockup", body: "<script>alert(1)</script><p>Hi</p>" },
      ]);
    }
    if (/\/(labels|milestones)(\/|$)/.test(path) && request.method !== "GET") {
      const gone = request.method === "DELETE";
      rest.push({ method: request.method, path, body: gone ? undefined : await request.json() });
      if (request.method === "POST") return Response.json({ number: 3 }, { status: 201 });
      return new Response(gone ? null : "{}", { status: gone ? 204 : 200 });
    }
    if (path.endsWith("/labels")) {
      return Response.json([{ name: "good first issue", color: "7057ff", description: "Easy <to> start on" }]);
    }
    if (path.endsWith("/milestones")) {
      const shared = { description: null, open_issues: 1, closed_issues: 3 };
      return Response.json([
        { ...shared, number: 2, title: "Later", state: "open", due_on: null },
        { ...shared, number: 3, title: "Done already", state: "closed", due_on: "2026-01-01T08:00:00Z" },
        { ...shared, number: 1, title: "Launch", state: "open", due_on: "2026-03-01T08:00:00Z" },
      ]);
    }
    if (/^\/repos\/[^/]+\/[^/]+$/.test(path)) return Response.json({ permissions: { push: true } });
    if (path === "/markdown") {
      return new Response('<p>As <em>GitHub</em> has it, with <a href="/example/app/blob/main/a.py">a file</a></p>');
    }
    if (path === "/user") return Response.json({ login: "octocat", avatar_url: "https://avatars.example/octocat" });
    const body = (await request.json()) as { query: string; variables: Record<string, unknown> };
    sent.push({ ...body, authorization: request.headers.get("Authorization") });
    if (body.query.includes("transferIssue")) {
      const repository = { name: "other", owner: { login: "example" } };
      return Response.json({ data: { transferIssue: { issue: { number: 3, repository } } } });
    }
    if (body.query.includes("query OrganizationNames")) {
      const nodes = [{ login: "Alpha", name: "Alpha Works" }];
      return Response.json({ data: { viewer: { organizations: { nodes } } } });
    }
    if (body.query.includes("query Repository(")) {
      const { owner, name } = body.variables;
      const repository =
        name === "app"
          ? {
              name,
              description: "An <app>",
              url: `https://github.example/${owner}/${name}`,
              isPrivate: true,
              isArchived: false,
              hasIssuesEnabled: true,
              viewerCanCreateIssues: true,
              owner: { login: owner },
            }
          : null;
      return Response.json({ data: { repository } });
    }
    if (body.query.includes("query Profile(")) {
      const { login } = body.variables;
      const known: Record<string, object> = {
        hubot: { __typename: "User", name: "Hu Bot", bio: "Reviews <things>", company: null, location: "Here" },
        Alpha: { __typename: "Organization", name: "Alpha Works", description: "Makes things", location: null },
      };
      const found = known[String(login)];
      const repositoryOwner = found
        ? { login, avatarUrl: `https://avatars.example/${login}`, url: `https://github.example/${login}`, ...found }
        : null;
      return Response.json({ data: { repositoryOwner } });
    }
    if (body.query.includes("query FindRepository(")) {
      return Response.json({ data: { repository: { id: `R_${body.variables.name}` } } });
    }
    if (body.query.includes("createIssue")) {
      const repository = { name: "app", owner: { login: "example" } };
      return Response.json({ data: { createIssue: { issue: { number: 13, repository } } } });
    }
    if (body.query.includes("createProjectV2View"))
      return Response.json({ data: { createProjectV2View: { projectV2View: { id: "PVTV_3", number: 3 } } } });
    if (body.query.includes("mutation")) return Response.json({ data: {} });
    if (body.query.includes("query Find(")) {
      const { name, number } = body.variables;
      return Response.json({ data: { repository: { issue: { id: `I_${name}_${number}` } } } });
    }
    if (body.query.includes("viewerCanUpdateBranch")) {
      const people = [
        { id: "U_1", login: "octocat", avatarUrl: "https://avatars.example/octocat" },
        { id: "U_2", login: "hubot", avatarUrl: "https://avatars.example/hubot" },
      ];
      return Response.json({
        data: {
          repository: {
            viewerPermission: "WRITE",
            viewerDefaultMergeMethod: "SQUASH",
            mergeCommitAllowed: true,
            squashMergeAllowed: true,
            rebaseMergeAllowed: false,
            autoMergeAllowed: true,
            assignableUsers: { nodes: people },
            labels: { nodes: [{ id: "L_1", name: "chore", color: "ededed" }] },
            milestones: { nodes: [{ id: "M_1", title: "Launch" }] },
            planningStatuses: { nodes: [{ id: "S_1", name: "In review", category: { key: "started" } }] },
            pullRequest: {
              state: "OPEN",
              isDraft: false,
              headRefOid: "a".repeat(40),
              headRef: { id: "REF_1" },
              author: { login: "octocat" },
              viewerCanAssign: true,
              viewerCanLabel: true,
              viewerCanUpdate: true,
              viewerCanSetPlanningStatus: true,
              viewerCanUpdateBranch: true,
              viewerCanEnableAutoMerge: true,
              viewerCanDisableAutoMerge: true,
              viewerCanDeleteHeadRef: true,
              assignees: { nodes: [{ id: "U_1" }] },
              labels: { nodes: [{ id: "L_1" }] },
              milestone: null,
              planningStatus: { id: "S_1" },
              reviewRequests: { nodes: [{ requestedReviewer: { id: "T_1", name: "Platform" } }] },
              projectItems: { nodes: [] },
            },
          },
        },
      });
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
                { id: "S_1", name: "In review", category: { key: "started" } },
                { id: "S_2", name: "Done", category: { key: "completed" } },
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
    if (body.query.includes("pullRequest(number: $number)")) {
      if (body.variables.number !== 7) {
        return Response.json({
          data: null,
          errors: [{ message: "Could not resolve to a PullRequest with the number of 8." }],
        });
      }
      const octocat = { login: "octocat", avatarUrl: "https://avatars.example/octocat" };
      const hubot = { login: "hubot", avatarUrl: "https://avatars.example/hubot" };
      return Response.json({
        data: {
          repository: {
            pullRequest: {
              id: "PR_7",
              title: "Tidy <things> up",
              number: 7,
              url: "https://github.com/example/app/pull/7",
              state: "OPEN",
              isDraft: false,
              createdAt: "2026-03-01T05:06:07Z",
              body: "What **changed**",
              bodyHTML: "<p>What <strong>changed</strong></p>",
              viewerCanUpdate: true,
              viewerCanClose: true,
              viewerCanReact: true,
              viewerCanSubscribe: true,
              locked: false,
              viewerSubscription: "UNSUBSCRIBED",
              author: octocat,
              planningStatus: { name: "In review", category: { key: "started" } },
              baseRefName: "main",
              headRefName: "tidy",
              isCrossRepository: true,
              headRepositoryOwner: { login: "hubot" },
              additions: 12,
              deletions: 3,
              changedFiles: 2,
              commits: { totalCount: 1 },
              files: {
                nodes: [
                  { path: "src/tidy.ts", additions: 10, deletions: 3, changeType: "MODIFIED" },
                  { path: "docs/tidy.md", additions: 2, deletions: 0, changeType: "ADDED" },
                ],
              },
              mergeable: "MERGEABLE",
              mergeStateStatus: "BLOCKED",
              reviewDecision: "REVIEW_REQUIRED",
              autoMergeRequest: { mergeMethod: "SQUASH" },
              statusCheckRollup: {
                state: "FAILURE",
                contexts: {
                  nodes: [
                    {
                      __typename: "CheckRun",
                      name: "Lint",
                      status: "COMPLETED",
                      conclusion: "FAILURE",
                      detailsUrl: "https://ci.example/1",
                      checkSuite: { workflowRun: { databaseId: 99 } },
                    },
                    { __typename: "CheckRun", name: "Tests", status: "IN_PROGRESS", conclusion: null },
                    { __typename: "StatusContext", context: "deploy/preview", statusState: "SUCCESS" },
                  ],
                },
              },
              reviewRequests: { nodes: [{ requestedReviewer: { name: "Platform" } }] },
              latestOpinionatedReviews: { nodes: [{ state: "APPROVED", author: hubot }] },
              assignees: { nodes: [octocat] },
              labels: { nodes: [{ name: "chore", color: "ededed" }] },
              milestone: null,
              projectItems: { nodes: [] },
              closingIssuesReferences: {
                nodes: [
                  {
                    id: "I_5",
                    number: 5,
                    title: "Ship the thing",
                    url: "https://github.com/example/app/issues/5",
                    state: "OPEN",
                    repository: { name: "app", owner: { login: "example" } },
                  },
                ],
              },
              participants: { nodes: [octocat, hubot] },
              reactionGroups: [],
              comments: { totalCount: 1 },
              timelineItems: {
                pageInfo: { hasNextPage: false, endCursor: null },
                nodes: [
                  {
                    __typename: "PullRequestCommit",
                    added: {
                      abbreviatedOid: "abc1234",
                      url: "https://github.com/example/app/commit/abc1234",
                      messageHeadline: "Tidy up",
                      committedDate: "2026-03-01T05:00:00Z",
                      author: { name: "Someone Else", user: null },
                    },
                  },
                  {
                    __typename: "ReviewRequestedEvent",
                    createdAt: "2026-03-01T05:10:00Z",
                    actor: octocat,
                    requestedReviewer: { name: "Platform" },
                  },
                  {
                    __typename: "PullRequestReview",
                    id: "PRR_1",
                    createdAt: "2026-03-01T06:00:00Z",
                    reviewState: "APPROVED",
                    bodyHTML: "<p>Looks right</p>",
                    url: "https://github.com/example/app/pull/7#pullrequestreview-1",
                    author: hubot,
                    comments: { totalCount: 2 },
                  },
                  {
                    __typename: "PullRequestReview",
                    id: "PRR_2",
                    createdAt: "2026-03-01T06:30:00Z",
                    reviewState: "PENDING",
                    bodyHTML: "<p>Not sent yet</p>",
                    url: "",
                    author: octocat,
                  },
                  {
                    __typename: "IssueComment",
                    id: "IC_9",
                    createdAt: "2026-03-01T07:00:00Z",
                    body: "Thanks",
                    bodyHTML: "<p>Thanks</p>",
                    isMinimized: false,
                    author: octocat,
                    viewerCanUpdate: true,
                    viewerCanReact: true,
                    reactionGroups: [],
                  },
                  {
                    __typename: "HeadRefForcePushedEvent",
                    createdAt: "2026-03-01T08:00:00Z",
                    actor: octocat,
                    beforeCommit: { abbreviatedOid: "abc1234" },
                    afterCommit: {
                      abbreviatedOid: "def5678",
                      url: "https://github.com/example/app/commit/def5678",
                      messageHeadline: "Tidy up",
                    },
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
            viewerPermission: "WRITE",
            defaultBranchRef: { target: { oid: "c".repeat(40) } },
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
              status: { name: "In review", category: { key: "started" } },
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
              linkedBranches: { nodes: [{ id: "LB_1", ref: { name: "fix/thing" } }] },
              participants: { nodes: [{ login: "octocat", avatarUrl: "https://avatars.example/octocat" }] },
              body: "The **body** as written",
              viewerCanUpdate: true,
              viewerCanClose: true,
              viewerCanReopen: true,
              viewerCanReact: true,
              viewerCanDelete: true,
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
                    userContentEdits: {
                      nodes: [
                        { editedAt: "2026-01-03T00:00:00Z", editor: { login: "hubot" }, diff: "First *thoughts*" },
                        { editedAt: "2026-01-02T00:00:00Z", editor: { login: "hubot" }, diff: "Frist <thoughts>" },
                      ],
                    },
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
    if (body.query.includes("issueTemplates")) {
      return Response.json({
        data: {
          repository: {
            id: "R_1",
            hasIssuesEnabled: true,
            viewerCanCreateIssues: body.variables.name === "app",
            viewerPermission: "WRITE",
            issueTypes: { nodes: [{ id: "IT_1", name: "Bug", color: "RED" }] },
            labels: { nodes: [{ id: "L_1", name: "chore", color: "ededed" }] },
            assignableUsers: { nodes: [{ id: "U_1", login: "octocat", avatarUrl: "https://avatars.example/octocat" }] },
            milestones: { nodes: [{ id: "M_1", title: "Launch" }] },
            issueTemplates: [
              { filename: "bug.md", name: "Bug report", about: "Broken", title: "Bug: ", body: "Steps" },
            ],
          },
        },
      });
    }
    if (body.query.includes("type: REPOSITORY")) {
      return Response.json({
        data: {
          search: {
            nodes: [
              { name: "app", owner: { login: "example" }, hasIssuesEnabled: true, viewerCanCreateIssues: true },
              { name: "site", owner: { login: "example" }, hasIssuesEnabled: true, viewerCanCreateIssues: true },
              { name: "locked", owner: { login: "example" }, hasIssuesEnabled: true, viewerCanCreateIssues: false },
            ],
          },
        },
      });
    }
    if (body.query.includes("search(query: $search, type: ISSUE")) {
      const isPulls = String(body.variables.search).includes("is:pr");
      const common = {
        updatedAt: "2026-03-04T05:06:07Z",
        repository: { name: "app", owner: { login: "example" } },
        author: { login: "octocat" },
        labels: { nodes: [{ name: "bug", color: "d73a4a" }] },
        assignees: { nodes: [{ login: "hubot", avatarUrl: "https://avatars.example/hubot" }] },
        comments: { totalCount: 3 },
      };
      const node = isPulls
        ? { __typename: "PullRequest", title: "Tidy <things> up", number: 7, pullRequestState: "OPEN", ...common }
        : {
            __typename: "Issue",
            title: "Ship <the> thing",
            number: 5,
            state: "OPEN",
            issueType: { name: "Epic", color: "BLUE" },
            status: { name: "In review", category: { key: "started" } },
            ...common,
          };
      return Response.json({
        data: {
          search: {
            issueCount: 61,
            pageInfo: { hasNextPage: !body.variables.after, endCursor: "Y3Vyc29yOjUw" },
            nodes: [node],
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
        repository: { name: "app", owner: { login: "example" } },
        author: { login: "octocat" },
        isDraft: true,
      };
      const issue = {
        ...pull,
        __typename: "Issue",
        title: "Ship <the> thing",
        number: 5,
        url: "https://github.com/example/app/issues/5",
      };
      const list = { issueCount: 12, nodes: [pull] };
      return Response.json({
        data: {
          pulls: list,
          issues: { issueCount: 61, nodes: [issue] },
          review: { issueCount: 0, nodes: [] },
          assigned: list,
        },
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
    if (body.query.includes("issueOrPullRequest"))
      return Response.json({ data: { repository: { issueOrPullRequest: { id: "I_9" } } } });
    // The project's own details come in one answer; only its items come in pages.
    if (!body.query.includes("items(")) return Response.json(page([], null));
    return Response.json(body.variables.after ? page([draft, archived], null) : page([issue], "cursor-1"));
  };
}

export function move(body: unknown, origin = "http://localhost", cookie = "") {
  return app.request(
    "http://localhost/items/PVTI_1/field",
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

export const goodMove = { projectId: "PVT_1", fieldId: "PVTSSF_1", kind: "single", value: "a" };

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

/** Posts an edit form as octocat, for issue 5 unless another page is named. */
export async function edit(
  fields: [string, string][],
  origin = "http://localhost",
  page = "/example/app/issues/5",
): Promise<Response> {
  const body = new URLSearchParams(fields);
  return app.request(
    `http://localhost${page}/edit`,
    { method: "POST", body, headers: { Cookie: await signIn(), Origin: origin } },
    env,
    context,
  );
}
