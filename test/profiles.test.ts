import { expect, test } from "vitest";
import { fakeGitHub, visit } from "./support";

test("a person's page gives their name and what of theirs is open in the chosen organizations", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const html = await (await visit("/hubot")).text();

  expect(html).toContain("Hu Bot");
  expect(html).toContain("Reviews &lt;things&gt;");
  const lists = sent.findLast((each) => each.variables?.review !== undefined);
  expect(lists?.variables.review).toContain("review-requested:hubot");
  expect(lists?.variables.pulls).toContain("org:Alpha org:zeta");
});

test("an organization's page is about that organization alone, under its profile name", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const html = await (await visit("/Alpha")).text();

  expect(html).toContain("Alpha Works");
  expect(sent.findLast((each) => each.variables?.pulls !== undefined)?.variables.pulls).toContain("org:Alpha is:open");
});

test("nobody by that name is not found", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect((await visit("/nobody")).status).toBe(404);
});
