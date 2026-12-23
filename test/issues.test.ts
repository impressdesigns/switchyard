import { expect, test } from "vitest";
import { edit, fakeGitHub, rest, visit } from "./support";

test("an issue's page shows what GitHub holds for it", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const response = await visit("/example/app/issues/5");
  const page = await response.text();

  expect(response.status).toBe(200);
  for (const shown of [
    "Ship &lt;the&gt; thing",
    "Closed: not planned",
    "In review",
    "<p>The <strong>body</strong> as GitHub rendered it</p>",
    "hubot",
    "bug",
    "Epic",
    "High",
    'href="/example/projects/1"',
    "Launch",
    'href="/example/app/issues/2"',
    "A smaller thing",
    "Blocker",
    "Do it",
    "fix/thing",
    "🚀 2",
    "First thoughts",
    "Hidden as spam",
    "added",
    "mentioned this in",
    'href="/example/app/issues/12"',
    "First *thoughts*",
    "Frist &lt;thoughts&gt;",
    "Reopen",
    "Rollout plan",
    'href="/example/app/issues/5/artifacts/1"',
  ]) {
    expect(page).toContain(shown);
  }
  expect(page).not.toContain("<p>Buy things</p>");
  expect(page.match(/class="side-none"/g)).toHaveLength(3);
  // Milestone is the one part octocat may not change here.
  expect(page.match(/class="side-open"/g)).toHaveLength(13);
  expect(page).toContain('name="was:F_2" value="2026-02-03"');
  expect(page).not.toContain("PF_0");
});

test("an artifact's own HTML runs only in a frame with an origin of its own", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const page = await (await visit("/example/app/issues/5/artifacts/2")).text();

  expect(page).toContain('sandbox="allow-scripts"');
  expect(page).toContain('src="/example/app/issues/5/artifacts/2/embedded?version=');
  expect(page).not.toContain("<script>alert(1)");

  const embedded = await visit("/example/app/issues/5/artifacts/2/embedded");
  const policy = embedded.headers.get("Content-Security-Policy") ?? "";
  expect(await embedded.text()).toBe("<script>alert(1)</script><p>Hi</p>");
  // The header holds even when the address is opened outside the frame.
  expect(policy).toMatch(/(^|; )sandbox allow-scripts(;|$)/);
  expect(policy).toContain("connect-src data: blob:");
  expect(policy).toContain("frame-ancestors 'self'");

  // Anything that is not an embedded page has no such address.
  expect((await visit("/example/app/issues/5/artifacts/1/embedded")).status).toBe(404);
});

test("an artifact opens on a page of its own, rendered, at any version GitHub keeps", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  const list = await (await visit("/example/app/issues/5/artifacts")).text();
  expect(list).toContain('href="/example/app/issues/5/artifacts/2"');

  const newest = await (await visit("/example/app/issues/5/artifacts/1")).text();
  expect(newest).toContain("<p>Version 2 as GitHub rendered it</p>");
  expect(newest).toContain('href="/example/app/issues/5/artifacts/1?version=1"');
  expect(newest).toContain('name="what" value="artifact-edit"');

  const older = await (await visit("/example/app/issues/5/artifacts/1?version=1")).text();
  expect(older).toContain("<p>Version 1 as GitHub rendered it</p>");
  expect(older).not.toContain('name="what" value="artifact-edit"');

  // A pull request's artifact comes as Markdown only, so GitHub is asked to render it.
  const pull = await (await visit("/example/app/pull/7/artifacts/1")).text();
  expect(pull).toContain('<a href="https://github.com/example/app/blob/main/a.py">a file</a>');
  expect(pull).toContain("example/app/commit/2222222");

  expect((await visit("/example/app/issues/5/artifacts/1?version=9")).status).toBe(404);
});

test("an issue that is not there is not found, and a board card opens the issue here", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect((await visit("/example/app/issues/6")).status).toBe(404);
  expect(await (await visit("/example/projects/1")).text()).toContain('href="/example/app/issues/5"');
});

test("the side column's forms write only what changed, each to its own place", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const writes = async (fields: [string, string][]) => {
    const response = await edit(fields);
    expect(response.headers.get("Location")).toBe("/example/app/issues/5");
    return sent.filter((each) => each.query.includes("mutation")).map((each) => each.variables);
  };

  expect((await edit([["what", "labels"]], "https://elsewhere.example")).status).toBe(403);
  expect(sent.filter((each) => each.query.includes("mutation"))).toHaveLength(0);

  expect(
    await writes([
      ["what", "labels"],
      ["issue", "I_5"],
      ["id", "L_1"],
    ]),
  ).toEqual([{ input: { id: "I_5", labelIds: ["L_1"] } }]);

  sent.length = 0;
  expect(
    await writes([
      ["what", "type"],
      ["issue", "I_5"],
      ["id", ""],
    ]),
  ).toEqual([{ issue: "I_5", type: null }]);

  sent.length = 0;
  expect(
    await writes([
      ["what", "fields"],
      ["issue", "I_5"],
      ["field", "F_1"],
      ["kind:F_1", "single"],
      ["was:F_1", "O_1"],
      ["value:F_1", "O_1"],
      ["field", "F_2"],
      ["kind:F_2", "date"],
      ["was:F_2", "2026-02-03"],
      ["value:F_2", ""],
    ]),
  ).toEqual([{ issue: "I_5", fields: [{ fieldId: "F_2", delete: true }] }]);

  sent.length = 0;
  expect(
    await writes([
      ["what", "project"],
      ["project", "PVT_1"],
      ["item", "PVTI_1"],
      ["field", "PF_1"],
      ["kind:PF_1", "text"],
      ["was:PF_1", "Old note"],
      ["value:PF_1", ""],
      ["field", "PF_2"],
      ["kind:PF_2", "iteration"],
      ["was:PF_2", ""],
      ["value:PF_2", "it1"],
    ]),
  ).toEqual([
    { project: "PVT_1", item: "PVTI_1", field: "PF_1" },
    { project: "PVT_1", item: "PVTI_1", field: "PF_2", value: { iterationId: "it1" } },
  ]);
});

test("the conversation's forms write to GitHub and come back to where they were", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const write = async (fields: [string, string][]) => {
    sent.length = 0;
    const response = await edit(fields);
    const made = sent.filter((each) => each.query.includes("mutation"));
    return {
      to: response.headers.get("Location"),
      status: response.status,
      variables: made[0]?.variables,
      query: made[0]?.query,
    };
  };

  const edited = await write([
    ["what", "comment-edit"],
    ["id", "IC_1"],
    ["body", "Better"],
  ]);
  expect(edited.to).toBe("/example/app/issues/5#IC_1");
  expect(edited.variables).toEqual({ id: "IC_1", body: "Better" });

  const reacted = await write([
    ["what", "react"],
    ["subject", "IC_1"],
    ["content", "HEART"],
    ["on", "1"],
  ]);
  expect(reacted.query).toContain("addReaction");
  const unreacted = await write([
    ["what", "react"],
    ["issue", "I_5"],
    ["subject", "I_5"],
    ["content", "ROCKET"],
    ["on", ""],
  ]);
  expect(unreacted.query).toContain("removeReaction");
  expect(unreacted.to).toBe("/example/app/issues/5");

  const closed = await write([
    ["what", "close"],
    ["issue", "I_5"],
    ["reason", "NOT_PLANNED"],
  ]);
  expect(closed.variables).toEqual({ issue: "I_5", reason: "NOT_PLANNED" });

  const refused = await write([
    ["what", "close"],
    ["issue", "I_5"],
    ["reason", "BECAUSE"],
  ]);
  expect(refused.status).toBe(400);
  expect(refused.variables).toBeUndefined();
});

test("ties to other issues are written the right way round, and artifacts go over REST", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const write = async (fields: [string, string][]) => {
    sent.length = 0;
    const response = await edit([["issue", "I_5"], ...fields]);
    const made = sent.filter((each) => each.query.includes("mutation"));
    return { status: response.status, variables: made[0]?.variables };
  };

  expect(
    (
      await write([
        ["what", "parent-set"],
        ["named", "other#7"],
      ])
    ).variables,
  ).toEqual({
    parent: "I_other_7",
    child: "I_5",
  });
  expect(
    (
      await write([
        ["what", "sub-add"],
        ["named", "https://github.com/example/app/issues/8"],
      ])
    ).variables,
  ).toEqual({
    parent: "I_5",
    child: "I_app_8",
  });
  expect(
    (
      await write([
        ["what", "blocking-add"],
        ["named", "#9"],
      ])
    ).variables,
  ).toEqual({
    blocked: "I_app_9",
    blocking: "I_5",
  });
  expect(
    (
      await write([
        ["what", "blocked-remove"],
        ["other", "I_3"],
      ])
    ).variables,
  ).toEqual({
    blocked: "I_5",
    blocking: "I_3",
  });
  expect(
    (
      await write([
        ["what", "related-add"],
        ["named", "nonsense"],
      ])
    ).status,
  ).toBe(400);

  rest.length = 0;
  await write([
    ["what", "artifact-add"],
    ["type", "plan"],
    ["name", "Plan"],
    ["body", "Steps"],
  ]);
  await write([
    ["what", "artifact-edit"],
    ["artifact", "2"],
    ["name", "Mockup"],
    ["body", "<p>New</p>"],
  ]);
  await write([
    ["what", "artifact-delete"],
    ["artifact", "1"],
  ]);
  expect(rest).toEqual([
    {
      method: "POST",
      path: "/repos/example/app/issues/5/artifacts",
      body: { type: "plan", name: "Plan", body: "Steps" },
    },
    { method: "PATCH", path: "/repos/example/app/issues/5/artifacts/2", body: { name: "Mockup", body: "<p>New</p>" } },
    { method: "DELETE", path: "/repos/example/app/issues/5/artifacts/1", body: undefined },
  ]);
});

test("an issue can be moved, deleted and given a branch, and the page goes where the issue went", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const write = async (fields: [string, string][]) => {
    sent.length = 0;
    const response = await edit([["issue", "I_5"], ...fields]);
    const made = sent.filter((each) => each.query.includes("mutation"));
    return { status: response.status, to: response.headers.get("Location"), variables: made[0]?.variables };
  };

  const moved = await write([
    ["what", "transfer"],
    ["named", "other"],
  ]);
  expect(moved.to).toBe("/example/other/issues/3");
  expect(moved.variables).toEqual({ issue: "I_5", repository: "R_other" });
  expect((await write([["what", "delete"]])).to).toBe("/issues");
  expect(
    (
      await write([
        ["what", "branch-add"],
        ["head", "c".repeat(40)],
        ["name", " fix/it "],
      ])
    ).variables,
  ).toEqual({
    issue: "I_5",
    from: "c".repeat(40),
    name: "fix/it",
  });
  expect(
    (
      await write([
        ["what", "branch-add"],
        ["head", "main"],
      ])
    ).status,
  ).toBe(400);
  expect(
    (
      await write([
        ["what", "lock"],
        ["reason", "SPAM"],
      ])
    ).variables,
  ).toEqual({ id: "I_5", reason: "SPAM" });
});

test("an artifact is made on a page of its own, reached from the artifacts heading", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect(await (await visit("/example/app/issues/5")).text()).toContain('href="/example/app/issues/5/artifacts/new"');
  const html = await (await visit("/example/app/issues/5/artifacts/new")).text();
  expect(html).toContain('name="what" value="artifact-add"');
  expect(html).toContain('action="/example/app/issues/5/edit"');
});

test("a new artifact opens on its own page, and the comment box knows who can be mentioned", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  const made = await edit([
    ["what", "artifact-add"],
    ["type", "plan"],
    ["name", "Plan"],
    ["body", "Steps"],
  ]);
  expect(made.headers.get("Location")).toBe("/example/app/issues/5/artifacts/3");

  const html = await (await visit("/example/app/issues/5")).text();
  expect(html).toContain('<datalist id="mentionable">');
  expect(html).toContain('<option value="hubot"');
});
