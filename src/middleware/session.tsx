import * as Sentry from "@sentry/cloudflare";
import { createMiddleware } from "hono/factory";
import { type AppBindings, localPath, render } from "../app";
import { SignInPage } from "../pages/SignIn";
import { oauthClient, readSession } from "../session";
import { viewer } from "../telemetry";

/**
 * Reads the session for every request. Nothing is shown or changed without
 * one: a page becomes the sign-in page, and a request that changes something
 * is refused.
 */
export const session = createMiddleware<AppBindings>(async (c, next) => {
  const email = viewer(c);
  if (email) Sentry.setUser({ email });

  const path = c.req.path;
  if (path === "/healthz") return next();

  const client = oauthClient(c.env);
  const current = await readSession(c, client);
  c.set("client", client);
  c.set("session", current);
  if (current) Sentry.setUser({ username: current.login, email });

  if (current || path.startsWith("/auth/github/")) return next();
  if (c.req.method !== "GET") return c.json({ error: "Sign in with GitHub first." }, 401);
  const url = new URL(c.req.url);
  return render(c, <SignInPage returnTo={localPath(url.pathname + url.search)} />, 401);
});
