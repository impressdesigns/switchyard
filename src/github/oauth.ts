/**
 * Signing a person in through the GitHub App, which yields a user access
 * token: what they change is then theirs in GitHub's own history.
 */

import type { Fetch } from "./app";

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
}

export interface UserTokens {
  accessToken: string;
  /** Milliseconds since the epoch. Absent when the app's tokens do not expire. */
  accessExpiresAt?: number;
  refreshToken?: string;
  refreshExpiresAt?: number;
}

export function authorizeUrl(client: OAuthClient, redirectUri: string, state: string): string {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", client.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  return url.toString();
}

async function tokenRequest(client: OAuthClient, grant: Record<string, string>, fetcher: Fetch): Promise<UserTokens> {
  const response = await fetcher("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "switchyard" },
    body: JSON.stringify({ client_id: client.clientId, client_secret: client.clientSecret, ...grant }),
  });
  const answer = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    refresh_token_expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!response.ok || !answer.access_token) {
    throw new Error(
      `GitHub did not sign the person in: ${answer.error_description ?? answer.error ?? response.status}`,
    );
  }
  const now = Date.now();
  return {
    accessToken: answer.access_token,
    accessExpiresAt: answer.expires_in ? now + answer.expires_in * 1000 : undefined,
    refreshToken: answer.refresh_token,
    refreshExpiresAt: answer.refresh_token_expires_in ? now + answer.refresh_token_expires_in * 1000 : undefined,
  };
}

/** Trades the code GitHub sent back to the callback for the person's tokens. */
export function exchangeCode(
  client: OAuthClient,
  code: string,
  redirectUri: string,
  fetcher: Fetch = fetch,
): Promise<UserTokens> {
  return tokenRequest(client, { code, redirect_uri: redirectUri }, fetcher);
}

export function refresh(client: OAuthClient, refreshToken: string, fetcher: Fetch = fetch): Promise<UserTokens> {
  return tokenRequest(client, { grant_type: "refresh_token", refresh_token: refreshToken }, fetcher);
}
