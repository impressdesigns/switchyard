/**
 * The signed-in person, kept in an encrypted cookie so the Worker needs no
 * storage. The key is derived from the app's client secret: rotating that
 * secret signs everyone out.
 */

import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppContext } from "./app";
import type { AppEnv } from "./env";
import { type OAuthClient, refresh, type UserTokens } from "./github/oauth";

export interface Session extends UserTokens {
  login: string;
  avatarUrl: string;
}

const SESSION_COOKIE = "__Host-switchyard-session";
const STATE_COOKIE = "__Host-switchyard-state";
const COOKIE = { path: "/", secure: true, httpOnly: true, sameSite: "Lax" } as const;
// A refresh token lasts about six months; without one, ask again after a week.
const DEFAULT_LIFETIME_SECONDS = 7 * 24 * 60 * 60;

/** The app's own identity for sign-in. Nothing works without it. */
export function oauthClient(env: AppEnv): OAuthClient {
  if (!env.GITHUB_APP_CLIENT_ID || !env.GITHUB_APP_CLIENT_SECRET) {
    throw new Error("Not configured: GITHUB_APP_CLIENT_ID and GITHUB_APP_CLIENT_SECRET must be set.");
  }
  return { clientId: env.GITHUB_APP_CLIENT_ID, clientSecret: env.GITHUB_APP_CLIENT_SECRET };
}

async function key(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: new TextEncoder().encode("switchyard session v1") },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function seal(session: Session, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(secret),
    new TextEncoder().encode(JSON.stringify(session)),
  );
  return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(sealed))}`;
}

export async function unseal(cookie: string, secret: string): Promise<Session | undefined> {
  try {
    const [iv, sealed] = cookie.split(".");
    if (!iv || !sealed) return undefined;
    const opened = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64Url(iv) },
      await key(secret),
      fromBase64Url(sealed),
    );
    return JSON.parse(new TextDecoder().decode(opened)) as Session;
  } catch {
    // Tampered with, or sealed under a secret that has since been rotated.
    return undefined;
  }
}

export async function writeSession(c: AppContext, client: OAuthClient, session: Session): Promise<void> {
  const seconds = session.refreshExpiresAt
    ? Math.floor((session.refreshExpiresAt - Date.now()) / 1000)
    : DEFAULT_LIFETIME_SECONDS;
  // A browser keeps a cookie for 400 days at most.
  setCookie(c, SESSION_COOKIE, await seal(session, client.clientSecret), {
    ...COOKIE,
    maxAge: Math.min(seconds, 400 * 24 * 60 * 60),
  });
}

export function clearSession(c: AppContext): void {
  deleteCookie(c, SESSION_COOKIE, COOKIE);
}

/** The signed-in person, with their access token renewed first if it has run out. */
export async function readSession(c: AppContext, client: OAuthClient): Promise<Session | undefined> {
  const cookie = getCookie(c, SESSION_COOKIE);
  const session = cookie ? await unseal(cookie, client.clientSecret) : undefined;
  if (!session) return undefined;
  // Renew a minute early so a token does not run out mid-request.
  if (!session.accessExpiresAt || session.accessExpiresAt - Date.now() > 60_000) return session;
  if (!session.refreshToken || (session.refreshExpiresAt && session.refreshExpiresAt <= Date.now())) {
    clearSession(c);
    return undefined;
  }
  try {
    const renewed: Session = { ...session, ...(await refresh(client, session.refreshToken)) };
    await writeSession(c, client, renewed);
    return renewed;
  } catch {
    clearSession(c);
    return undefined;
  }
}

/** Remembers a one-time value for the trip to GitHub and back. */
export function writeState(c: AppContext, state: string): void {
  setCookie(c, STATE_COOKIE, state, { ...COOKIE, maxAge: 600 });
}

/** Reads that value back, and forgets it. */
export function takeState(c: AppContext): string | undefined {
  const state = getCookie(c, STATE_COOKIE);
  deleteCookie(c, STATE_COOKIE, COOKIE);
  return state;
}
