import { expect, test } from "vitest";
import app from "../src/index";
import { context, env, fakeGitHub, signIn, visit } from "./support";

test("the lists show what a search finds, and open each thing here", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const issues = await (await visit("/issues")).text();
  expect(sent.at(-1)?.variables.search).toBe("org:Alpha org:zeta is:issue archived:false is:open sort:updated-desc");
  for (const shown of [
    "Ship &lt;the&gt; thing",
    'href="/orgs/example/app/issues/5"',
    "Epic",
    "In review",
    "bug",
    "61",
  ]) {
    expect(issues).toContain(shown);
  }
  expect(issues).toContain('href="/issues?q=is%3Aopen&amp;after=Y3Vyc29yOjUw"');
  expect(issues).toContain('href="/issues/new"');

  const pulls = await (
    await visit("/pulls?q=is%3Amerged+org%3Aelsewhere+is%3Aissue+label%3Abug&after=Y3Vyc29yOjUw")
  ).text();
  expect(sent.at(-1)?.variables).toEqual({
    search: "org:Alpha org:zeta is:pr archived:false is:merged label:bug sort:updated-desc",
    after: "Y3Vyc29yOjUw",
  });
  expect(pulls).toContain('href="/orgs/example/app/pull/7"');
  expect(pulls).not.toContain(">Next<");
});

test("a new issue is opened in a repository that allows it, with what it was given, and its page comes next", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const where = await (await visit("/issues/new")).text();
  expect(where).toContain('href="/orgs/example/app/issues/new"');
  expect(where).not.toContain("example/locked");
  expect((await visit("/issues/new?repo=example/app")).headers.get("Location")).toBe("/orgs/example/app/issues/new");
  expect((await visit("/orgs/example/locked/issues/new")).status).toBe(404);

  const form = await (await visit("/orgs/example/app/issues/new?template=bug.md&parent=I_5")).text();
  for (const shown of [
    'value="Bug: "',
    "Steps",
    'name="parent" value="I_5"',
    "Bug report",
    'name="label" value="L_1"',
  ]) {
    expect(form).toContain(shown);
  }

  const post = (path: string, fields: [string, string][], origin = "http://localhost") =>
    signIn().then((cookie) =>
      app.request(
        `http://localhost${path}`,
        { method: "POST", body: new URLSearchParams(fields), headers: { Cookie: cookie, Origin: origin } },
        env,
        context,
      ),
    );
  const made = await post("/orgs/example/app/issues/new", [
    ["repository", "R_1"],
    ["title", " A thing "],
    ["body", "Why"],
    ["type", "IT_1"],
    ["label", "L_1"],
    ["parent", "I_5"],
  ]);
  expect(made.status).toBe(303);
  expect(made.headers.get("Location")).toBe("/orgs/example/app/issues/13");
  expect(sent.at(-1)?.variables).toEqual({
    input: {
      repositoryId: "R_1",
      title: "A thing",
      body: "Why",
      issueTypeId: "IT_1",
      labelIds: ["L_1"],
      assigneeIds: [],
      parentIssueId: "I_5",
    },
  });
  expect(
    (
      await post("/orgs/example/app/issues/new", [
        ["repository", "R_1"],
        ["title", " "],
      ])
    ).status,
  ).toBe(400);
  expect(
    (
      await post(
        "/orgs/example/app/issues/new",
        [
          ["repository", "R_1"],
          ["title", "A"],
        ],
        "https://elsewhere.example",
      )
    ).status,
  ).toBe(403);

  const shown = await post("/preview", [
    ["text", "As *GitHub* has it"],
    ["repository", "example/app"],
  ]);
  expect(await shown.text()).toBe("<p>As <em>GitHub</em> has it</p>");
});
