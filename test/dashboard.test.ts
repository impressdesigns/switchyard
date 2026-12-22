import { expect, test } from "vitest";
import app from "../src/index";
import { context, env, fakeGitHub, signIn, withSignIn } from "./support";

test("the dashboard covers the chosen organizations, with a person's own lists once they are signed in", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect((await app.request("http://localhost/orgs/example", {}, env, context)).headers.get("Location")).toBe("/");
  const asApp = await (await app.request("http://localhost/", {}, env, context)).text();
  expect(asApp).toContain('href="/orgs/example/projects/1"');
  expect(asApp).not.toContain("Old plan");
  expect(asApp).toContain("Tidy &lt;things&gt; up");
  expect(asApp).toContain("All on GitHub");
  expect(asApp).not.toContain("Assigned to you");
  expect(asApp.indexOf("Open pull requests")).toBeLessThan(asApp.indexOf("All projects"));

  const cookie = await signIn();

  // Every organization the person can open is shown until they choose.
  const everything = await (
    await app.request("http://localhost/", { headers: { Cookie: cookie } }, withSignIn, context)
  ).text();
  expect(everything).toContain("All organizations");
  expect(everything).toContain('href="/orgs/Alpha/projects/1"');
  expect(everything).toContain('href="/orgs/zeta/projects/1"');
  expect(everything).not.toContain('value="octocat"');
  expect(everything).toContain("Assigned to you");
  expect(everything).toContain("Nobody is waiting on your review.");

  const form = new URLSearchParams({ organization: "zeta", return_to: "/projects" });
  const refused = await app.request(
    "http://localhost/organizations",
    { method: "POST", body: form, headers: { Cookie: cookie, Origin: "https://elsewhere.example" } },
    withSignIn,
    context,
  );
  expect(refused.status).toBe(403);
  const chosen = await app.request(
    "http://localhost/organizations",
    { method: "POST", body: form, headers: { Cookie: cookie, Origin: "http://localhost" } },
    withSignIn,
    context,
  );
  expect(chosen.headers.get("Location")).toBe("/projects");
  const choice = (chosen.headers.get("Set-Cookie") ?? "").split(";")[0];

  const narrowed = await (
    await app.request("http://localhost/", { headers: { Cookie: `${cookie}; ${choice}` } }, withSignIn, context)
  ).text();
  expect(narrowed).toContain('href="/orgs/zeta/projects/1"');
  expect(narrowed).not.toContain('href="/orgs/Alpha/projects/1"');

  const signedIn = { headers: { Cookie: cookie } };
  const session = await (await app.request("http://localhost/session", signedIn, withSignIn, context)).text();
  expect(session).toContain("octocat");
  expect(session).not.toContain("user-token");
});
