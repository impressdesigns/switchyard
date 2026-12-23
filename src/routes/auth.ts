/** Signing in through the GitHub App, and out again. */

import { Hono } from "hono";
import { type AppBindings, localPath, sameOrigin } from "../app";
import { GitHub } from "../github/app";
import { authorizeUrl, exchangeCode } from "../github/oauth";
import { crossSite, problem } from "../problems";
import { clearSession, takeState, writeSession, writeState } from "../session";
import { track } from "../telemetry";

export const auth = new Hono<AppBindings>();

auth.get("/auth/github/login", (c) => {
  const client = c.get("client");
  const state = crypto.randomUUID();
  writeState(c, `${state} ${localPath(c.req.query("return_to"))}`);
  return c.redirect(authorizeUrl(client, new URL("/auth/github/callback", c.req.url).toString(), state));
});

auth.get("/auth/github/callback", async (c) => {
  const client = c.get("client");
  const [expected, returnTo] = (takeState(c) ?? "").split(" ");
  const code = c.req.query("code");
  if (!code || !expected || c.req.query("state") !== expected)
    return problem(c, 400, "That sign-in link has expired", "Go back and try again.");

  const tokens = await exchangeCode(client, code, new URL("/auth/github/callback", c.req.url).toString());
  const user = await GitHub.asUser(tokens.accessToken).rest<{ login: string; avatar_url: string }>("GET", "/user");
  await writeSession(c, client, { ...tokens, login: user.login, avatarUrl: user.avatar_url });
  track(c, "signed in");
  return c.redirect(localPath(returnTo));
});

auth.post("/auth/logout", (c) => {
  if (!sameOrigin(c)) return crossSite(c);
  clearSession(c);
  return c.redirect("/", 303);
});
