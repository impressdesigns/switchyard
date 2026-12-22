import * as Sentry from "@sentry/cloudflare";
import { type Context, Hono } from "hono";
import type { AppEnv } from "./env";
import { GitHub, GitHubError } from "./github/app";
import { organizations } from "./github/organizations";
import { authorizeUrl, exchangeCode, type OAuthClient } from "./github/oauth";
import { Projects, setOption } from "./github/projects";
import { clearSession, oauthClient, readSession, type Session, takeState, writeSession, writeState } from "./session";
import { track, viewer } from "./telemetry";
import { rateLimit, work } from "./github/work";
import { boardPage } from "./views/board";
import { dashboardPage } from "./views/dashboard";
import { factsPage } from "./views/status";
import type { Viewer } from "./views/layout";
import { loginPage } from "./views/login";
import { organizationsPage } from "./views/organizations";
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

// What the app needs to act as itself, which it does only without sign-in.
const REQUIRED = ["GITHUB_ORG", "GITHUB_APP_ID", "GITHUB_APP_INSTALLATION_ID", "GITHUB_APP_PRIVATE_KEY"] as const;

const ORGANIZATION = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/**
 * The organization a page is about, from its address. A signed-in person may
 * name any: GitHub shows them only what they may see. Without sign-in the app
 * serves the one organization it was set up for.
 */
function organization(c: AppContext): string | undefined {
  const name = c.req.param("org") ?? "";
  if (!ORGANIZATION.test(name)) return undefined;
  if (c.get("session")) return name;
  return name.toLowerCase() === c.env.GITHUB_ORG.toLowerCase() ? c.env.GITHUB_ORG : undefined;
}

function who(c: AppContext): Viewer {
  const session = c.get("session");
  return { signInOffered: Boolean(c.get("client")), person: session && { login: session.login, avatarUrl: session.avatarUrl } };
}

function sameOrigin(c: AppContext): boolean {
  return c.req.header("Origin") === new URL(c.req.url).origin;
}

/** The client that reads and writes as the signed-in person, or as the app without sign-in. */
function github(c: AppContext): GitHub {
  const session = c.get("session");
  if (session) return GitHub.asUser(session.accessToken);
  const env = c.env;
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`Not configured: ${missing.join(", ")} must be set.`);
  return GitHub.asInstallation({ appId: env.GITHUB_APP_ID, installationId: env.GITHUB_APP_INSTALLATION_ID, privateKey: env.GITHUB_APP_PRIVATE_KEY });
}

// The home page goes straight to the organization when there is only one.
app.get("/", async (c) => {
  if (!c.get("session")) return c.redirect(`/orgs/${c.env.GITHUB_ORG}`);
  const list = await organizations(github(c));
  if (list.length === 1) return c.redirect(`/orgs/${list[0]!.login}`);
  return c.html(organizationsPage(list, who(c)));
});

app.get("/orgs", async (c) => {
  const list = c.get("session") ? await organizations(github(c)) : [{ login: c.env.GITHUB_ORG, avatarUrl: `https://github.com/${c.env.GITHUB_ORG}.png?size=48` }];
  return c.html(organizationsPage(list, who(c)));
});

app.get("/orgs/:org", async (c) => {
  const org = organization(c);
  if (!org) return c.notFound();
  const client = github(c);
  const [list, lists] = await Promise.all([new Projects(client, org).list(), work(client, org, Boolean(c.get("session")))]);
  if (!list) return c.notFound();
  track(c, "dashboard viewed", { projects: list.length, pull_requests: lists.pullRequests.total });
  return c.html(dashboardPage(org, list, lists, who(c)));
});

function instant(milliseconds: number | undefined): string | undefined {
  return milliseconds === undefined ? undefined : new Date(milliseconds).toISOString();
}

// Build and service facts, shown as read. Nothing here is a secret: a
// setting that holds one is shown only as set or not set.
app.get("/status", async (c) => {
  const version = c.env.CF_VERSION_METADATA;
  const limit = await rateLimit(github(c)).catch(() => undefined);
  const set = (value: string | undefined) => (value ? "set" : "not set");
  return c.html(
    factsPage(
      "Status",
      [
        { title: "Build", facts: [["Version", version?.id], ["Tag", version?.tag], ["Deployed", version?.timestamp]] },
        {
          title: "Settings",
          facts: [
            ["Organization without sign-in", c.env.GITHUB_ORG],
            ["Board field", c.env.BOARD_FIELD],
            ["GitHub sign-in", c.get("client") ? "on" : "off"],
            ["Sentry", set(c.env.SENTRY_DSN)],
            ["Sentry environment", c.env.SENTRY_ENVIRONMENT],
            ["PostHog", set(c.env.POSTHOG_PROJECT_TOKEN)],
          ],
        },
        {
          title: "GitHub",
          facts: [
            ["Reached", limit ? "yes" : "no"],
            ["Requests as", c.get("session") ? "the signed-in person" : "the app"],
            ["GraphQL points left this hour", limit && `${limit.remaining} of ${limit.limit}`],
            ["Allowance resets", instant(limit?.resetsAt)],
          ],
        },
      ],
      who(c),
    ),
  );
});

// The viewer's own session and the request it came in on, and nobody else's.
app.get("/session", (c) => {
  const session = c.get("session");
  const cf = c.req.raw.cf as IncomingRequestCfProperties | undefined;
  return c.html(
    factsPage(
      "Session",
      [
        {
          title: "Session",
          facts: [
            ["GitHub login", session?.login],
            ["Access token renews", instant(session?.accessExpiresAt)],
            ["Sign-in lasts until", instant(session?.refreshExpiresAt)],
          ],
        },
        {
          title: "Request",
          facts: [
            ["Ray", c.req.header("cf-ray")],
            ["Data center", cf?.colo],
            ["Country", cf?.country],
            ["City", cf?.city],
            ["Region", cf?.region],
            ["Time zone", cf?.timezone],
            ["Network number", cf?.asn],
            ["Network", cf?.asOrganization],
            ["HTTP protocol", cf?.httpProtocol],
            ["TLS version", cf?.tlsVersion],
            ["TLS cipher", cf?.tlsCipher],
            ["Round trip, ms", cf?.clientTcpRtt],
          ],
        },
      ],
      who(c),
    ),
  );
});

app.get("/orgs/:org/projects", async (c) => {
  const org = organization(c);
  const list = org && (await new Projects(github(c), org).list());
  if (!org || !list) return c.notFound();
  track(c, "projects viewed", { projects: list.length });
  return c.html(projectsPage(org, list, who(c)));
});

app.get("/orgs/:org/projects/:number{[0-9]+}", async (c) => {
  const org = organization(c);
  const board = org && (await new Projects(github(c), org).board(Number(c.req.param("number")), c.env.BOARD_FIELD));
  if (!org || !board) return c.notFound();
  track(c, "board viewed", { cards: board.columns.reduce((total, column) => total + column.cards.length, 0) });
  return c.html(boardPage(org, board, who(c)));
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
  await setOption(github(c), projectId, itemId, fieldId, optionId);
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
