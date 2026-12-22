import { expect, test } from "vitest";
import { fakeGitHub, visit } from "./support";

test("an issue's page shows what GitHub holds for it", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const response = await visit("/orgs/example/app/issues/5");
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
    'href="/orgs/example/projects/1"',
    "Launch",
    'href="/orgs/example/app/issues/2"',
    "A smaller thing",
    "Blocker",
    "Do it",
    "fix/thing",
    "🚀 2",
    "First thoughts",
    "Hidden as spam",
    "Rollout plan",
    "1. Ship &lt;it&gt;",
  ]) {
    expect(page).toContain(shown);
  }
  expect(page).not.toContain("Buy things");
  expect(page.match(/class="side-none"/g)).toHaveLength(2);
});

test("an artifact's own HTML is kept inside a frame that runs nothing", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const page = await (await visit("/orgs/example/app/issues/5")).text();

  expect(page).toContain('sandbox=""');
  expect(page).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  expect(page).not.toContain("<script>alert(1)</script>");
});

test("an issue that is not there is not found, and a board card opens the issue here", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect((await visit("/orgs/example/app/issues/6")).status).toBe(404);
  expect(await (await visit("/orgs/example/projects/1")).text()).toContain('href="/orgs/example/app/issues/5"');
});
