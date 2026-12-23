import { expect, test } from "vitest";
import { fakeGitHub, visit } from "./support";

test("a repository's page gathers what is open in it", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const html = await (await visit("/example/app")).text();

  expect(html).toContain("An &lt;app&gt;");
  expect(html).toContain('href="/example/app/issues/new"');
  expect(html).toContain('href="/example/app/labels"');
  expect(html).toContain('href="/example/app/issues?q=is%3Aopen"');
  expect(sent.findLast((each) => each.variables?.pulls !== undefined)?.variables.pulls).toContain("repo:example/app");
  expect((await visit("/example/nothing")).status).toBe(404);
});

test("the addresses above an issue and a pull request list that repository's own", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const issues = await (await visit("/example/app/issues?q=is:open+repo:other/place")).text();
  expect(sent.findLast((each) => each.variables?.search !== undefined)?.variables.search).toBe(
    "repo:example/app is:issue archived:false is:open sort:updated-desc",
  );
  expect(issues).toContain('action="/example/app/issues"');

  for (const path of ["/example/app/pulls", "/example/app/pull"]) {
    expect((await visit(path)).status).toBe(200);
    expect(sent.findLast((each) => each.variables?.search !== undefined)?.variables.search).toContain(
      "repo:example/app is:pr",
    );
  }
});

test("the addresses above a project and its views are pages too", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect((await visit("/Alpha/projects")).status).toBe(200);
  expect((await visit("/example/projects/1/views")).status).toBe(200);
});
