import { expect, test } from "vitest";
import app from "../src/index";
import { context, env, fakeGitHub, signIn, visit } from "./support";

test("a page that is not there, and a change that cannot be made, are answered with a page", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const cookie = await signIn();
  const browser = { Cookie: cookie, Accept: "text/html,application/xhtml+xml" };

  const missing = await app.request("http://localhost/example/nothing", { headers: browser }, env, context);
  expect(missing.status).toBe(404);
  expect(await missing.text()).toContain("There is no page here");

  const refused = await app.request(
    "http://localhost/example/app/issues/5/edit",
    {
      method: "POST",
      body: new URLSearchParams({ what: "nonsense", issue: "I_5" }),
      headers: { ...browser, Origin: "http://localhost", Referer: "http://localhost/example/app/issues/5?x=<1>" },
    },
    env,
    context,
  );
  expect(refused.status).toBe(400);
  const page = await refused.text();
  expect(page).toContain("The request names nothing to change.");
  expect(page).toContain('href="/example/app/issues/5?x=%3C1%3E"');

  // A script gets the same answer as JSON.
  const script = await app.request("http://localhost/example/nothing", { headers: { Cookie: cookie } }, env, context);
  expect(await script.json()).toEqual({ error: "There is no page here: Or it is one you cannot see." });
});

test("every page limits what it may load to this site's own scripts and forms", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  const policy = (await visit("/example/app/issues/5")).headers.get("Content-Security-Policy") ?? "";
  expect(policy).toContain("script-src 'self'");
  expect(policy).toContain("form-action 'self'");
  expect(policy).toContain("frame-ancestors 'none'");
});
