import { expect, test } from "vitest";
import app from "../src/index";
import { context, env, fakeGitHub, signIn, withSignIn } from "./support";

test("the home page is a dashboard, with a person's own lists only once they are signed in", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect((await app.request("http://localhost/", {}, env, context)).headers.get("Location")).toBe("/orgs/example");
  expect((await app.request("http://localhost/orgs/another", {}, env, context)).status).toBe(404);
  const asApp = await (await app.request("http://localhost/orgs/example", {}, env, context)).text();
  expect(asApp).toContain('href="/orgs/example/projects/1"');
  expect(asApp).not.toContain("Old plan");
  expect(asApp).toContain("Tidy &lt;things&gt; up");
  expect(asApp).toContain("See all on GitHub");
  expect(asApp).not.toContain("Assigned to you");

  const signedIn = { headers: { Cookie: await signIn() } };

  const picker = await (await app.request("http://localhost/", signedIn, withSignIn, context)).text();
  expect(picker.indexOf('href="/orgs/Alpha"')).toBeGreaterThan(0);
  expect(picker.indexOf('href="/orgs/Alpha"')).toBeLessThan(picker.indexOf('href="/orgs/zeta"'));
  expect(picker).not.toContain('href="/orgs/octocat"');

  const asPerson = await (await app.request("http://localhost/orgs/zeta", signedIn, withSignIn, context)).text();
  expect(asPerson).toContain('href="/orgs/zeta/projects/1"');
  expect(asPerson).toContain("Assigned to you");
  expect(asPerson).toContain("Nobody is waiting on your review.");

  const session = await (await app.request("http://localhost/session", signedIn, withSignIn, context)).text();
  expect(session).toContain("octocat");
  expect(session).not.toContain("user-token");
});
