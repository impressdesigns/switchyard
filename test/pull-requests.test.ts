import { expect, test } from "vitest";
import { edit, fakeGitHub, visit } from "./support";

test("a pull request's page shows what GitHub holds for it", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const response = await visit("/orgs/example/app/pull/7");
  const page = await response.text();

  expect(response.status).toBe(200);
  for (const shown of [
    "Tidy &lt;things&gt; up",
    "<code>main</code>",
    "<code>hubot:tidy</code>",
    "In review",
    "<p>What <strong>changed</strong></p>",
    "src/tidy.ts",
    "added",
    "Review required",
    "Merging is blocked",
    "Auto-merge: squash",
    "1 of 3 checks failed",
    'href="https://ci.example/1"',
    "deploy/preview",
    "Platform",
    "approved these changes",
    "2 comments on the code",
    "<p>Looks right</p>",
    "Someone Else",
    "abc1234 Tidy up",
    "requested a review from Platform",
    "force-pushed the branch from abc1234 to",
    'href="/orgs/example/app/issues/5"',
    "<p>Thanks</p>",
    "chore",
  ]) {
    expect(page).toContain(shown);
  }
  expect(page).not.toContain("Not sent yet");
});

test("a pull request that is not there is not found, and the dashboard opens one here", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect((await visit("/orgs/example/app/pull/8")).status).toBe(404);
  expect(await (await visit("/")).text()).toContain('href="/orgs/example/app/pull/7"');
});

test("a comment on a pull request is written to it, and the page comes back to the comment", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const response = await edit(
    [
      ["what", "comment"],
      ["issue", "PR_7"],
      ["body", "Nice"],
    ],
    "http://localhost",
    "/orgs/example/app/pull/7",
  );

  expect(response.status).toBe(303);
  expect(response.headers.get("Location")).toMatch(/^\/orgs\/example\/app\/pull\/7/);
  expect(sent.find((each) => each.query.includes("addComment"))?.variables).toMatchObject({ body: "Nice" });
});
