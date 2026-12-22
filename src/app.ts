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
  client: OAuthClient;
  /** Absent only on the few addresses open without sign-in. */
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

/** The client that reads and writes as the signed-in person. */
export function github(c: AppContext): GitHub {
  const session = c.get("session");
  if (!session) throw new Error("This address needs a signed-in person.");
  return GitHub.asUser(session.accessToken);
}

const ORGANIZATION = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/** The organization a page is about, from its address. GitHub shows a person only what they may see. */
export function organization(c: AppContext): string | undefined {
  const name = c.req.param("org") ?? "";
  return ORGANIZATION.test(name) ? name : undefined;
}

const SCOPE_COOKIE = "__Host-switchyard-organizations";
/** How many organizations one page reads at a time. */
export const MOST_SELECTED = 10;

async function readScope(c: AppContext): Promise<Scope> {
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
  if (!session) throw new Error("This address needs a signed-in person.");
  return { person: { login: session.login, avatarUrl: session.avatarUrl }, scope: await scopeOf(c) };
}

/** Whether a request that changes something came from this site's own pages. */
export function sameOrigin(c: AppContext): boolean {
  return c.req.header("Origin") === new URL(c.req.url).origin;
}

/** Where to send someone after sign-in: a path on this site, and nowhere else. */
export function localPath(value: string | undefined): string {
  return value && /^\/(?![/\\])/.test(value) ? value : "/";
}
