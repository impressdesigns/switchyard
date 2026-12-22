import { expect, test } from "vitest";
import app from "../src/index";
import { context, cookies, env, fakeGitHub, redirect } from "./support";

test("a visitor sees only the sign-in page, then lands where they were going", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  const wall = await app.request("http://localhost/orgs/example/projects/1", {}, env, context);
  expect(wall.status).toBe(401);
  const page = await wall.text();
  expect(page).toContain("Sign in with GitHub");
  expect(page).not.toContain("Ship");

  const login = await app.request(
    "http://localhost/auth/github/login?return_to=%2Forgs%2Fexample%2Fprojects%2F1",
    {},
    env,
    context,
  );
  const state = redirect(login).searchParams.get("state");
  const callback = await app.request(
    `http://localhost/auth/github/callback?code=abc&state=${state}`,
    { headers: { Cookie: cookies(login) } },
    env,
    context,
  );
  expect(callback.headers.get("Location")).toBe("/orgs/example/projects/1");

  const elsewhere = await app.request(
    "http://localhost/auth/github/login?return_to=%2F%2Fevil.example",
    {},
    env,
    context,
  );
  const back = await app.request(
    `http://localhost/auth/github/callback?code=abc&state=${redirect(elsewhere).searchParams.get("state")}`,
    { headers: { Cookie: cookies(elsewhere) } },
    env,
    context,
  );
  expect(back.headers.get("Location")).toBe("/");
});

test("a sign-in answer that does not match the one started is refused", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const login = await app.request("http://localhost/auth/github/login", {}, env, context);
  const callback = await app.request(
    "http://localhost/auth/github/callback?code=abc&state=forged",
    { headers: { Cookie: cookies(login) } },
    env,
    context,
  );

  expect(callback.status).toBe(400);
});

test("without the app's sign-in settings, pages say what is missing and the health check still answers", async () => {
  expect((await app.request("http://localhost/healthz", {}, { BOARD_FIELD: "Status" }, context)).status).toBe(200);
  expect((await app.request("http://localhost/", {}, { BOARD_FIELD: "Status" }, context)).status).toBe(500);
});
