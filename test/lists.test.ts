import { expect, test } from "vitest";
import app from "../src/index";
import { context, env, fakeGitHub, signIn, visit } from "./support";

test("the lists show what a search finds, and open each thing here", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const issues = await (await visit("/issues")).text();
  expect(sent.at(-1)?.variables.query).toBe("org:Alpha org:zeta is:issue archived:false is:open sort:updated-desc");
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
    query: "org:Alpha org:zeta is:pr archived:false is:merged label:bug sort:updated-desc",
    after: "Y3Vyc29yOjUw",
  });
  expect(pulls).toContain('href="/orgs/example/app/pull/7"');
  expect(pulls).not.toContain(">Next<");
});

test("a new issue is opened in a repository that allows it, and its page comes next", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const form = await (await visit("/issues/new?repo=example/app")).text();
  expect(form).toContain('<option value="R_1" selected="">example/app</option>');
  expect(form).not.toContain("example/locked");

  const open = (fields: Record<string, string>, origin = "http://localhost") =>
    signIn().then((cookie) =>
      app.request(
        "http://localhost/issues/new",
        { method: "POST", body: new URLSearchParams(fields), headers: { Cookie: cookie, Origin: origin } },
        env,
        context,
      ),
    );
  const made = await open({ repository: "R_1", title: " A thing ", body: "Why" });
  expect(made.status).toBe(303);
  expect(made.headers.get("Location")).toBe("/orgs/example/app/issues/13");
  expect(sent.at(-1)?.variables).toEqual({ repository: "R_1", title: "A thing", body: "Why" });
  expect((await open({ repository: "R_1", title: " " })).status).toBe(400);
  expect((await open({ repository: "R_1", title: "A thing" }, "https://elsewhere.example")).status).toBe(403);
});
