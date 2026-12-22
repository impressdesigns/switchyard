import * as Sentry from "@sentry/cloudflare";
import { Hono } from "hono";
import type { AppEnv } from "./env";
import { GitHub, GitHubError } from "./github/app";
import { Projects } from "./github/projects";
import { sentryOptions, track, viewer } from "./telemetry";
import { boardPage } from "./views/board";

const app = new Hono<{ Bindings: AppEnv }>();

app.use(Sentry.honoMiddleware(app));
app.use(async (c, next) => {
  const person = viewer(c);
  if (person) Sentry.setUser({ email: person });
  await next();
});

const REQUIRED = ["GITHUB_ORG", "GITHUB_PROJECT_NUMBER", "GITHUB_APP_ID", "GITHUB_APP_INSTALLATION_ID", "GITHUB_APP_PRIVATE_KEY"] as const;

function projects(env: AppEnv): Projects {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`Not configured: ${missing.join(", ")} must be set.`);
  const github = new GitHub({
    appId: env.GITHUB_APP_ID,
    installationId: env.GITHUB_APP_INSTALLATION_ID,
    privateKey: env.GITHUB_APP_PRIVATE_KEY,
  });
  return new Projects(github, env.GITHUB_ORG, env.GITHUB_PROJECT_NUMBER);
}

app.get("/", async (c) => {
  const board = await projects(c.env).board(c.env.BOARD_FIELD);
  track(c, "board viewed", { cards: board.columns.reduce((total, column) => total + column.cards.length, 0) });
  return c.html(boardPage(`${c.env.GITHUB_ORG} project ${c.env.GITHUB_PROJECT_NUMBER}`, board));
});

app.post("/items/:id/move", async (c) => {
  // A write must come from this site's own pages.
  if (c.req.header("Origin") !== new URL(c.req.url).origin) return c.json({ error: "Cross-site request refused." }, 403);

  const itemId = Number(c.req.param("id"));
  const body = await c.req.json<{ fieldId?: unknown; optionId?: unknown }>().catch(() => ({}) as Record<string, unknown>);
  if (!Number.isInteger(itemId) || !Number.isInteger(body.fieldId) || typeof body.optionId !== "string") {
    return c.json({ error: "Expected an item id, a fieldId and an optionId." }, 400);
  }
  await projects(c.env).setOption(itemId, body.fieldId as number, body.optionId);
  track(c, "card moved", { cleared: body.optionId === "" });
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

export default Sentry.withSentry((env: AppEnv) => sentryOptions(env), app);
export { app };
