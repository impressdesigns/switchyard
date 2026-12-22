import * as Sentry from "@sentry/cloudflare";
import { Hono } from "hono";
import type { AppEnv } from "./env";
import { GitHub, GitHubError } from "./github/app";
import { authorizeUrl, exchangeCode } from "./github/oauth";
import { Projects } from "./github/projects";
import { clearSession, oauthClient, readSession, takeState, writeSession, writeState } from "./session";
import { track, viewer } from "./telemetry";
import { boardPage } from "./views/board";

const app = new Hono<{ Bindings: AppEnv }>();

app.use(async (c, next) => {
  const person = viewer(c);
  if (person) Sentry.setUser({ email: person });
  await next();
});

const REQUIRED = ["GITHUB_ORG", "GITHUB_PROJECT_NUMBER", "GITHUB_APP_ID", "GITHUB_APP_INSTALLATION_ID", "GITHUB_APP_PRIVATE_KEY"] as const;

/** The project, read and written as the app, or as a person when given their token. */
function projects(env: AppEnv, userToken?: string): Projects {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`Not configured: ${missing.join(", ")} must be set.`);
  const github = userToken
    ? GitHub.asUser(userToken)
    : GitHub.asInstallation({
        appId: env.GITHUB_APP_ID,
        installationId: env.GITHUB_APP_INSTALLATION_ID,
        privateKey: env.GITHUB_APP_PRIVATE_KEY,
      });
  return new Projects(github, env.GITHUB_ORG, env.GITHUB_PROJECT_NUMBER);
}

function sameOrigin(c: { req: { header(name: string): string | undefined; url: string } }): boolean {
  return c.req.header("Origin") === new URL(c.req.url).origin;
}

app.get("/", async (c) => {
  const client = oauthClient(c.env);
  const session = client ? await readSession(c, client) : undefined;
  const board = await projects(c.env).board(c.env.BOARD_FIELD);
  track(c, "board viewed", { cards: board.columns.reduce((total, column) => total + column.cards.length, 0), signed_in: Boolean(session) });
  return c.html(boardPage(board, { signInOffered: Boolean(client), person: session && { login: session.login, avatarUrl: session.avatarUrl } }));
});

app.get("/auth/github/login", (c) => {
  const client = oauthClient(c.env);
  if (!client) return c.notFound();
  const state = crypto.randomUUID();
  writeState(c, state);
  return c.redirect(authorizeUrl(client, new URL("/auth/github/callback", c.req.url).toString(), state));
});

app.get("/auth/github/callback", async (c) => {
  const client = oauthClient(c.env);
  if (!client) return c.notFound();
  const expected = takeState(c);
  const code = c.req.query("code");
  if (!code || !expected || c.req.query("state") !== expected) return c.text("That sign-in link has expired. Go back and try again.", 400);

  const tokens = await exchangeCode(client, code, new URL("/auth/github/callback", c.req.url).toString());
  const user = await GitHub.asUser(tokens.accessToken).json<{ login: string; avatar_url: string }>("GET", "/user");
  await writeSession(c, client, { ...tokens, login: user.login, avatarUrl: user.avatar_url });
  track(c, "signed in");
  return c.redirect("/");
});

app.post("/auth/logout", (c) => {
  if (!sameOrigin(c)) return c.text("Cross-site request refused.", 403);
  clearSession(c);
  return c.redirect("/", 303);
});

const NODE_ID = /^[A-Za-z0-9_-]{1,100}$/;

app.post("/items/:id/move", async (c) => {
  // A write must come from this site's own pages.
  if (!sameOrigin(c)) return c.json({ error: "Cross-site request refused." }, 403);

  // Where sign-in is set up, a move is made as the person, never as the app.
  const client = oauthClient(c.env);
  const session = client ? await readSession(c, client) : undefined;
  if (client && !session) return c.json({ error: "Sign in with GitHub to move cards." }, 401);

  const itemId = c.req.param("id");
  const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const { projectId, fieldId, optionId } = body;
  const isId = (value: unknown): value is string => typeof value === "string" && NODE_ID.test(value);
  if (!isId(itemId) || !isId(projectId) || !isId(fieldId) || !(optionId === "" || isId(optionId))) {
    return c.json({ error: "Expected an item, a projectId, a fieldId and an optionId." }, 400);
  }
  await projects(c.env, session?.accessToken).setOption(projectId, itemId, fieldId, optionId);
  track(c, "card moved", { cleared: optionId === "" });
  return c.json({ ok: true });
});

app.get("/healthz", (c) => c.text("ok"));

app.onError((error, c) => {
  if (error instanceof GitHubError) {
    Sentry.logger.error("GitHub refused a request", { status: error.status, path: error.path, body: error.body });
    return c.json({ error: error.message }, 502);
  }
  return c.json({ error: error.message }, 500);
});

export default app;
