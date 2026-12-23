import { expect, test } from "vitest";
import { edit, fakeGitHub, rest, visit } from "./support";

test("a pull request's page shows what GitHub holds for it", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const response = await visit("/example/app/pull/7");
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
    "1 failed, 1 running, 1 passed",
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
    'href="/example/app/issues/5"',
    "<p>Thanks</p>",
    "chore",
  ]) {
    expect(page).toContain(shown);
  }
  expect(page).not.toContain("Not sent yet");
});

test("a pull request's page offers what the person may change", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const page = await (await visit("/example/app/pull/7")).text();

  for (const shown of [
    "Edit the title",
    'name="person" value="U_2"',
    'name="team" value="T_1" checked',
    '<option value="SQUASH">Squash</option><option value="MERGE">Merge commit</option>',
    'name="what" value="merge"',
    "Turn off auto-merge",
    "Update branch",
    'name="runs" value="99"',
    "Change base",
    "Submit review",
    "Convert to draft",
    'name="what" value="review-dismiss"',
    `name="head" value="${"a".repeat(40)}"`,
  ]) {
    expect(page).toContain(shown);
  }
  // Nobody is asked to review their own pull request, and it is open, so its branch stays.
  expect(page).not.toContain('name="person" value="U_1"');
  expect(page).not.toContain("Rebase</option>");
  expect(page).not.toContain("Delete branch");
});

test("a pull request that is not there is not found, and the dashboard opens one here", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect((await visit("/example/app/pull/8")).status).toBe(404);
  expect(await (await visit("/")).text()).toContain('href="/example/app/pull/7"');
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
    "/example/app/pull/7",
  );

  expect(response.status).toBe(303);
  expect(response.headers.get("Location")).toMatch(/^\/example\/app\/pull\/7/);
  expect(sent.find((each) => each.query.includes("addComment"))?.variables).toMatchObject({ body: "Nice" });
});

test("a pull request's own changes go to GitHub as a pull request's", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const write = async (fields: [string, string][]) => {
    sent.length = 0;
    const response = await edit([["issue", "PR_7"], ...fields], "http://localhost", "/example/app/pull/7");
    const made = sent.filter((each) => each.query.includes("mutation"));
    return { status: response.status, query: made[0]?.query ?? "", variables: made[0]?.variables };
  };
  const head = "b".repeat(40);

  const merged = await write([
    ["what", "merge"],
    ["method", "SQUASH"],
    ["head", head],
  ]);
  expect(merged.query).toContain("mergePullRequest");
  expect(merged.variables).toEqual({ pull: "PR_7", how: "SQUASH", head });

  const titled = await write([
    ["what", "title"],
    ["title", "Tidier"],
  ]);
  expect(titled.query).toContain("updatePullRequest");
  expect(titled.variables).toEqual({ input: { pullRequestId: "PR_7", title: "Tidier" } });

  expect((await write([["what", "close"]])).query).toContain("closePullRequest");
  expect(
    (
      await write([
        ["what", "reviewers"],
        ["person", "U_2"],
        ["team", "T_1"],
      ])
    ).variables,
  ).toEqual({
    pull: "PR_7",
    people: ["U_2"],
    teams: ["T_1"],
  });
  expect(
    (
      await write([
        ["what", "review"],
        ["event", "APPROVE"],
      ])
    ).variables,
  ).toMatchObject({ event: "APPROVE" });
  // Asking for changes says what to change, and a merge names how.
  expect(
    (
      await write([
        ["what", "review"],
        ["event", "REQUEST_CHANGES"],
      ])
    ).status,
  ).toBe(400);
  expect(
    (
      await write([
        ["what", "merge"],
        ["method", "FAST"],
      ])
    ).status,
  ).toBe(400);

  rest.length = 0;
  await write([
    ["what", "rerun"],
    ["runs", "99,nonsense"],
  ]);
  expect(rest).toEqual([{ method: "POST", path: "/repos/example/app/actions/runs/99/rerun-failed-jobs" }]);
  expect(
    (
      await write([
        ["what", "base"],
        ["base", "release"],
      ])
    ).variables,
  ).toEqual({
    input: { pullRequestId: "PR_7", baseRefName: "release" },
  });
});

test("a pull request's artifacts are read and written at a pull request's own address", async () => {
  const asked: string[] = [];
  const github = fakeGitHub([]);
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    asked.push(new URL(new Request(input, init).url).pathname);
    return github(input, init);
  }) as typeof fetch;
  expect(await (await visit("/example/app/pull/7")).text()).toContain("Rollout plan");
  expect(asked).toContain("/repos/example/app/pulls/7/artifacts");
  rest.length = 0;
  const page = "/example/app/pull/7";
  await edit(
    [
      ["issue", "PR_7"],
      ["what", "artifact-add"],
      ["type", "generic"],
      ["name", "Test results"],
      ["body", "Fine"],
    ],
    "http://localhost",
    page,
  );
  await edit(
    [
      ["issue", "PR_7"],
      ["what", "artifact-edit"],
      ["artifact", "2"],
      ["name", "Mockup"],
      ["body", "New"],
    ],
    "http://localhost",
    page,
  );
  const refused = await edit(
    [
      ["issue", "PR_7"],
      ["what", "artifact-add"],
      ["type", "plan"],
      ["name", "Plan"],
      ["body", ""],
    ],
    "http://localhost",
    page,
  );
  expect(refused.status).not.toBe(303);
  expect(rest).toEqual([
    {
      method: "PUT",
      path: "/repos/example/app/pulls/7/artifacts/Test%20results",
      body: { type: "generic", body: "Fine" },
    },
    { method: "PATCH", path: "/repos/example/app/pulls/7/artifacts/2", body: { body: "New" } },
  ]);
});
