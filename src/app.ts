/** What every route shares: the app's types, and how a request reaches GitHub. */

import type { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { Child } from "hono/jsx";
import type { Viewer } from "./components/Layout";
import type { AppEnv } from "./env";
import { GitHub } from "./github/app";
import type { OAuthClient } from "./github/oauth";
import { type Organization, organizations } from "./github/organizations";
import type { Session } from "./session";

export interface Variables {
  /** Set when this deployment has GitHub sign-in set up. */
  client?: OAuthClient;
  session?: Session;
  /** The organizations of this request, once a route has asked for them. */
  scope?: Promise<Scope>;
}

/** Which organizations a person can open here, and which of them their pages show. */
export interface Scope {
  available: Organization[];
  selected: string[];
}

export interface AppBindings {
  Bindings: AppEnv;
  Variables: Variables;
}

export type AppContext = Context<AppBindings>;

/** Sends a page. */
export async function render(c: AppContext, page: Child, status: 200 | 401 = 200): Promise<Response> {
  return c.html(`<!doctype html>${await page}`, status);
}

// What the app needs to act as itself, which it does only without sign-in.
const REQUIRED = ["GITHUB_ORG", "GITHUB_APP_ID", "GITHUB_APP_INSTALLATION_ID", "GITHUB_APP_PRIVATE_KEY"] as const;

/** The client that reads and writes as the signed-in person, or as the app without sign-in. */
export function github(c: AppContext): GitHub {
  const session = c.get("session");
  if (session) return GitHub.asUser(session.accessToken);
  const env = c.env;
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`Not configured: ${missing.join(", ")} must be set.`);
  return GitHub.asInstallation({
    appId: env.GITHUB_APP_ID,
    installationId: env.GITHUB_APP_INSTALLATION_ID,
    privateKey: env.GITHUB_APP_PRIVATE_KEY,
  });
}

const ORGANIZATION = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/**
 * The organization a page is about, from its address. A signed-in person may
 * name any: GitHub shows them only what they may see. Without sign-in the app
 * serves the one organization it was set up for.
 */
export function organization(c: AppContext): string | undefined {
  const name = c.req.param("org") ?? "";
  if (!ORGANIZATION.test(name)) return undefined;
  if (c.get("session")) return name;
  return name.toLowerCase() === c.env.GITHUB_ORG.toLowerCase() ? c.env.GITHUB_ORG : undefined;
}

const SCOPE_COOKIE = "__Host-switchyard-organizations";
/** How many organizations one page reads at a time. */
export const MOST_SELECTED = 10;

async function readScope(c: AppContext): Promise<Scope> {
  // Without sign-in there is the one organization the app was set up for.
  if (!c.get("session")) {
    const login = c.env.GITHUB_ORG;
    return { available: [{ login, avatarUrl: `https://github.com/${login}.png?size=48` }], selected: [login] };
  }
  const available = await organizations(github(c));
  const wanted = new Set((getCookie(c, SCOPE_COOKIE) ?? "").toLowerCase().split(",").filter(Boolean));
  const chosen = available.filter((each) => wanted.has(each.login.toLowerCase()));
  // With no choice made, or one that no longer holds, show them all.
  const selected = (chosen.length > 0 ? chosen : available).slice(0, MOST_SELECTED).map((each) => each.login);
  return { available, selected };
}

/** The organizations this request is about. Asked of GitHub once per request. */
export function scopeOf(c: AppContext): Promise<Scope> {
  let scope = c.get("scope");
  if (!scope) {
    scope = readScope(c);
    c.set("scope", scope);
  }
  return scope;
}

/** Remembers which organizations this browser wants shown. */
export function chooseOrganizations(c: AppContext, logins: string[]): void {
  const valid = logins.filter((login) => ORGANIZATION.test(login)).slice(0, MOST_SELECTED);
  setCookie(c, SCOPE_COOKIE, valid.join(","), {
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "Lax",
    maxAge: 400 * 24 * 60 * 60,
  });
}

/** Who the page is drawn for, and the organizations its header offers. */
export async function viewerOf(c: AppContext): Promise<Viewer> {
  const session = c.get("session");
  return {
    signInOffered: Boolean(c.get("client")),
    person: session && { login: session.login, avatarUrl: session.avatarUrl },
    scope: await scopeOf(c),
  };
}

/** Whether a request that changes something came from this site's own pages. */
export function sameOrigin(c: AppContext): boolean {
  return c.req.header("Origin") === new URL(c.req.url).origin;
}

/** Where to send someone after sign-in: a path on this site, and nowhere else. */
export function localPath(value: string | undefined): string {
  return value && /^\/(?![/\\])/.test(value) ? value : "/";
}
