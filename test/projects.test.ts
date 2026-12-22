import { expect, test } from "vitest";
import app from "../src/index";
import {
  context,
  cookies,
  draft,
  env,
  fakeGitHub,
  goodMove,
  issue,
  move,
  page,
  redirect,
  signIn,
  visit,
} from "./support";

test("the board shows each card under its column, across pages", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const html = await (await visit("/orgs/example/projects/1")).text();

  expect(html).toContain("<title>Roadmap · Switchyard</title>");
  expect(html.indexOf("Done")).toBeLessThan(html.indexOf("Ship &lt;the&gt; thing"));
  expect(html).toContain("No Status");
  expect(html).toContain("An idea");
  expect(html).not.toContain("Old news");
});

test("a card shows what GitHub knows about it, and the View menu offers each field", async () => {
  const rich = {
    ...issue,
    fieldValues: {
      nodes: [
        { name: "Done", color: "GREEN", optionId: "b", field: { name: "Status" } },
        { title: "Sprint 4", iterationId: "it4", startDate: "2026-01-05", duration: 14, field: { name: "Iteration" } },
        {},
      ],
    },
    content: {
      ...issue.content,
      state: "OPEN",
      createdAt: "2026-01-02T03:04:05Z",
      milestone: { title: "Launch" },
      issueType: { name: "Epic", color: "BLUE" },
      issueFieldValues: { nodes: [{ name: "High", color: "red", field: { name: "Priority" } }] },
      parent: {
        number: 2,
        title: "The bigger thing",
        url: "https://github.com/example/app/issues/2",
        state: "OPEN",
        repository: { name: "app" },
      },
      subIssuesSummary: { total: 4, completed: 1, percentCompleted: 25 },
      closedByPullRequestsReferences: {
        nodes: [
          {
            number: 9,
            title: "Do it",
            url: "https://github.com/example/app/pull/9",
            state: "OPEN",
            isDraft: true,
            repository: { name: "app" },
          },
        ],
      },
    },
  };
  globalThis.fetch = fakeGitHub([], [page([rich], null)]) as typeof fetch;

  const html = await (await visit("/orgs/example/projects/1")).text();

  for (const shown of [
    "Epic",
    "High",
    "Iteration: Sprint 4",
    "Milestone: Launch",
    "The bigger thing",
    "1 / 4",
    "#9",
    "Created: 2026-01-02",
  ]) {
    expect(html).toContain(shown);
  }
  for (const field of ["Status", "Priority", "Iteration", "Type", "Sub-issues progress", "Closed"]) {
    expect(html).toContain(`data-field-toggle="${field}"`);
  }
});

test("the projects page lists the projects of each organization", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  const page = await (await visit("/projects")).text();
  expect(page).toContain('href="/orgs/Alpha/projects/1"');
  expect(page).toContain("What is next");
  expect(page.indexOf("What is next")).toBeLessThan(page.indexOf("Old plan"));
  expect(page).toContain("Closed");
});

test("moving a card writes the option to GitHub", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const cookie = await signIn();
  sent.length = 0;
  const response = await move({ projectId: "PVT_1", fieldId: "PVTSSF_1", optionId: "a" }, "http://localhost", cookie);

  expect(response.status).toBe(200);
  expect(sent).toHaveLength(1);
  expect(sent[0]?.query).toContain("updateProjectV2ItemFieldValue");
  expect(sent[0]?.variables).toEqual({
    project: "PVT_1",
    item: "PVTI_1",
    field: "PVTSSF_1",
    value: { singleSelectOptionId: "a" },
  });
});

test("moving a card to the column with no value clears it", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const cookie = await signIn();
  sent.length = 0;
  await move({ projectId: "PVT_1", fieldId: "PVTSSF_1", optionId: "" }, "http://localhost", cookie);

  expect(sent[0]?.query).toContain("clearProjectV2ItemFieldValue");
});

test("a move from another site is refused", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  expect((await move({}, "https://elsewhere.example", await signIn())).status).toBe(403);
});

test("a signed-in person moves a card under their own name", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const login = await app.request("http://localhost/auth/github/login", {}, env, context);
  const github = redirect(login);
  expect(github.origin + github.pathname).toBe("https://github.com/login/oauth/authorize");
  expect(github.searchParams.get("redirect_uri")).toBe("http://localhost/auth/github/callback");

  const callback = await app.request(
    `http://localhost/auth/github/callback?code=abc&state=${github.searchParams.get("state")}`,
    { headers: { Cookie: cookies(login) } },
    env,
    context,
  );
  expect(callback.status).toBe(302);
  const session = cookies(callback);
  expect(session).not.toContain("user-token");

  const board = await (
    await app.request("http://localhost/orgs/example/projects/1", { headers: { Cookie: session } }, env, context)
  ).text();
  expect(board).toContain("octocat");

  sent.length = 0;
  expect((await move(goodMove, "http://localhost", session)).status).toBe(200);
  expect(sent[0]?.authorization).toBe("Bearer user-token");
});

test("nobody moves a card without signing in", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  expect((await move(goodMove, "http://localhost")).status).toBe(401);
  expect(sent).toHaveLength(0);
});

test("a saved table view lists its items in groups, with the view's own filter and sort", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  const estimated = (id: string, title: string, estimate: number, option: string) => ({
    ...issue,
    id,
    fieldValues: {
      nodes: [
        { name: option === "a" ? "Todo" : "Done", color: "GREEN", optionId: option, field: { name: "Status" } },
        { number: estimate, field: { name: "Estimate" } },
      ],
    },
    content: { ...issue.content, title },
  });
  const rows = [estimated("PVTI_7", "Small one", 1, "b"), estimated("PVTI_8", "Big one", 8, "b"), draft];
  globalThis.fetch = fakeGitHub(sent, [page(rows, null)]) as typeof fetch;

  const html = await (await visit("/orgs/example/projects/1/views/2")).text();

  expect(sent.at(-1)?.variables.filter).toBe("is:open");
  expect(html).toContain("<table>");
  expect(html.indexOf("Big one")).toBeLessThan(html.indexOf("Small one"));
  expect(html.indexOf("Small one")).toBeLessThan(html.indexOf("No Status"));
  expect(html).toContain('href="/orgs/example/projects/1/views/1"');
});

test("the address changes how a view is laid out, and slices it by a field", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent, [page([issue, draft], null)]) as typeof fetch;

  const html = await (
    await visit("/orgs/example/projects/1?layout=table&q=label%3Abug&group=&slice=Status&only=Done")
  ).text();

  expect(sent.at(-1)?.variables.filter).toBe("label:bug");
  expect(html).toContain("Ship &lt;the&gt; thing");
  expect(html).not.toContain("An idea");
  expect(html).toContain("only=Done");
  expect((await visit("/orgs/example/projects/1/views/9")).status).toBe(404);
});

test("a board whose columns are iterations moves a card by its iteration", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const cookie = await signIn();
  const html = await (await visit("/orgs/example/projects/1?columns=Iteration")).text();
  expect(html).toContain("Sprint 4");
  expect(html).toContain('data-iteration="true"');

  sent.length = 0;
  await move({ projectId: "PVT_1", fieldId: "PVTIF_1", optionId: "it4", iteration: true }, "http://localhost", cookie);
  expect(sent[0]?.variables.value).toEqual({ iterationId: "it4" });
});

test("a roadmap draws each item over the days its iteration covers", async () => {
  const planned = {
    ...issue,
    fieldValues: {
      nodes: [
        { title: "Sprint 4", iterationId: "it4", startDate: "2026-01-05", duration: 14, field: { name: "Iteration" } },
      ],
    },
  };
  globalThis.fetch = fakeGitHub([], [page([planned, draft], null)]) as typeof fetch;

  const html = await (await visit("/orgs/example/projects/1?layout=roadmap")).text();

  expect(html).toContain("2026-01-05 to 2026-01-18");
  expect(html).toContain("An idea");
});
