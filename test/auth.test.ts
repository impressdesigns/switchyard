import { expect, test } from "vitest";
import app from "../src/index";
import { context, cookies, fakeGitHub, redirect, withSignIn } from "./support";

test("where sign-in is set up, a visitor sees only the sign-in page, then lands where they were going", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  const wall = await app.request("http://localhost/orgs/example/projects/1", {}, withSignIn, context);
  expect(wall.status).toBe(401);
  const page = await wall.text();
  expect(page).toContain("Sign in with GitHub");
  expect(page).not.toContain("Ship");

  const login = await app.request(
    "http://localhost/auth/github/login?return_to=%2Forgs%2Fexample%2Fprojects%2F1",
    {},
    withSignIn,
    context,
  );
  const state = redirect(login).searchParams.get("state");
  const callback = await app.request(
    `http://localhost/auth/github/callback?code=abc&state=${state}`,
    { headers: { Cookie: cookies(login) } },
    withSignIn,
    context,
  );
  expect(callback.headers.get("Location")).toBe("/orgs/example/projects/1");

  const elsewhere = await app.request(
    "http://localhost/auth/github/login?return_to=%2F%2Fevil.example",
    {},
    withSignIn,
    context,
  );
  const back = await app.request(
    `http://localhost/auth/github/callback?code=abc&state=${redirect(elsewhere).searchParams.get("state")}`,
    { headers: { Cookie: cookies(elsewhere) } },
    withSignIn,
    context,
  );
  expect(back.headers.get("Location")).toBe("/");
});

test("a sign-in answer that does not match the one started is refused", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const login = await app.request("http://localhost/auth/github/login", {}, withSignIn, context);
  const callback = await app.request(
    "http://localhost/auth/github/callback?code=abc&state=forged",
    { headers: { Cookie: cookies(login) } },
    withSignIn,
    context,
  );

  expect(callback.status).toBe(400);
});
