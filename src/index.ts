import * as Sentry from "@sentry/cloudflare";
import { type Context, Hono } from "hono";
import type { AppEnv } from "./env";
import { GitHub, GitHubError } from "./github/app";
import { authorizeUrl, exchangeCode, type OAuthClient } from "./github/oauth";
import { Projects } from "./github/projects";
import { clearSession, oauthClient, readSession, type Session, takeState, writeSession, writeState } from "./session";
import { track, viewer } from "./telemetry";
import { boardPage } from "./views/board";
import type { Viewer } from "./views/layout";
import { loginPage } from "./views/login";
import { projectsPage } from "./views/projects";

interface Variables {
  /** Set when this deployment has GitHub sign-in set up. */
  client?: OAuthClient;
  session?: Session;
}

const app = new Hono<{ Bindings: AppEnv; Variables: Variables }>();
type AppContext = Context<{ Bindings: AppEnv; Variables: Variables }>;

/** Where to send someone after sign-in: a path on this site, and nowhere else. */
function localPath(value: string | undefined): string {
  return value && /^\/(?![\/\\])/.test(value) ? value : "/";
}

// Where sign-in is set up, nothing is shown or changed without it.
app.use(async (c, next) => {
  const person = viewer(c);
  if (person) Sentry.setUser({ email: person });

  const client = oauthClient(c.env);
  const session = client ? await readSession(c, client) : undefined;
  c.set("client", client);
  c.set("session", session);
  if (session) Sentry.setUser({ username: session.login, email: person });

  const path = c.req.path;
  if (!client || session || path === "/healthz" || path.startsWith("/auth/github/")) return next();
  if (c.req.method !== "GET") return c.json({ error: "Sign in with GitHub first." }, 401);
  const url = new URL(c.req.url);
  return c.html(loginPage(localPath(url.pathname + url.search)), 401);
});

const REQUIRED = ["GITHUB_ORG", "GITHUB_APP_ID", "GITHUB_APP_INSTALLATION_ID", "GITHUB_APP_PRIVATE_KEY"] as const;

/**
 * The organization's projects, read and written as the signed-in person, so
 * GitHub decides what they may see and records what they change under their
 * name. Without sign-in, everything is done as the app.
 */
function projects(c: AppContext): Projects {
  const env = c.env;
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`Not configured: ${missing.join(", ")} must be set.`);
  const session = c.get("session");
  const github = session
    ? GitHub.asUser(session.accessToken)
    : GitHub.asInstallation({
        appId: env.GITHUB_APP_ID,
        installationId: env.GITHUB_APP_INSTALLATION_ID,
        privateKey: env.GITHUB_APP_PRIVATE_KEY,
      });
  return new Projects(github, env.GITHUB_ORG);
}

function who(c: AppContext): Viewer {
  const session = c.get("session");
  return { signInOffered: Boolean(c.get("client")), person: session && { login: session.login, avatarUrl: session.avatarUrl } };
}

function sameOrigin(c: AppContext): boolean {
  return c.req.header("Origin") === new URL(c.req.url).origin;
}

// The home page is the default project's board, where one is named.
app.get("/", (c) => c.redirect(/^\d+$/.test(c.env.GITHUB_PROJECT_NUMBER) ? `/projects/${c.env.GITHUB_PROJECT_NUMBER}` : "/projects"));

app.get("/projects", async (c) => {
  const list = await projects(c).list();
  track(c, "projects viewed", { projects: list.length });
  return c.html(projectsPage(c.env.GITHUB_ORG, list, who(c)));
});

app.get("/projects/:number{[0-9]+}", async (c) => {
  const board = await projects(c).board(Number(c.req.param("number")), c.env.BOARD_FIELD);
  if (!board) return c.notFound();
  track(c, "board viewed", { cards: board.columns.reduce((total, column) => total + column.cards.length, 0) });
  return c.html(boardPage(board, who(c)));
});

app.get("/auth/github/login", (c) => {
  const client = c.get("client");
  if (!client) return c.notFound();
  const state = crypto.randomUUID();
  writeState(c, `${state} ${localPath(c.req.query("return_to"))}`);
  return c.redirect(authorizeUrl(client, new URL("/auth/github/callback", c.req.url).toString(), state));
});

app.get("/auth/github/callback", async (c) => {
  const client = c.get("client");
  if (!client) return c.notFound();
  const [expected, returnTo] = (takeState(c) ?? "").split(" ");
  const code = c.req.query("code");
  if (!code || !expected || c.req.query("state") !== expected) return c.text("That sign-in link has expired. Go back and try again.", 400);

  const tokens = await exchangeCode(client, code, new URL("/auth/github/callback", c.req.url).toString());
  const user = await GitHub.asUser(tokens.accessToken).json<{ login: string; avatar_url: string }>("GET", "/user");
  await writeSession(c, client, { ...tokens, login: user.login, avatarUrl: user.avatar_url });
  track(c, "signed in");
  return c.redirect(localPath(returnTo));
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

  const itemId = c.req.param("id");
  const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const { projectId, fieldId, optionId } = body;
  const isId = (value: unknown): value is string => typeof value === "string" && NODE_ID.test(value);
  if (!isId(itemId) || !isId(projectId) || !isId(fieldId) || !(optionId === "" || isId(optionId))) {
    return c.json({ error: "Expected an item, a projectId, a fieldId and an optionId." }, 400);
  }
  await projects(c).setOption(projectId, itemId, fieldId, optionId);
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
