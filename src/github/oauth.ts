/**
 * Signing a person in through the GitHub App, which yields a user access
 * token: what they change is then theirs in GitHub's own history. Octokit
 * makes the exchanges.
 */

import { exchangeWebFlowCode, getWebFlowAuthorizationUrl, refreshToken } from "@octokit/oauth-methods";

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

/** What Octokit answers for a GitHub App's user token, whose expiry parts are there only when tokens expire. */
interface Authentication {
  token: string;
  expiresAt?: string;
  refreshToken?: string;
  refreshTokenExpiresAt?: string;
}

function toTokens(authentication: Authentication): UserTokens {
  const instant = (value: string | undefined) => (value ? Date.parse(value) : undefined);
  return {
    accessToken: authentication.token,
    accessExpiresAt: instant(authentication.expiresAt),
    refreshToken: authentication.refreshToken,
    refreshExpiresAt: instant(authentication.refreshTokenExpiresAt),
  };
}

const APP = { clientType: "github-app" } as const;

export function authorizeUrl(client: OAuthClient, redirectUri: string, state: string): string {
  return getWebFlowAuthorizationUrl({ ...APP, clientId: client.clientId, redirectUrl: redirectUri, state }).url;
}

/** Trades the code GitHub sent back to the callback for the person's tokens. */
export async function exchangeCode(client: OAuthClient, code: string, redirectUri: string): Promise<UserTokens> {
  const { authentication } = await exchangeWebFlowCode({ ...APP, ...client, code, redirectUrl: redirectUri });
  return toTokens(authentication);
}

export async function refresh(client: OAuthClient, token: string): Promise<UserTokens> {
  const { authentication } = await refreshToken({ ...APP, ...client, refreshToken: token });
  return toTokens(authentication);
}
