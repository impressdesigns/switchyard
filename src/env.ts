/** The bindings in cloudflare.config.ts plus the secrets set on the Worker. */
export interface AppEnv extends Env {
  GITHUB_APP_PRIVATE_KEY: string;
  /** Optional. With the client id, turns on GitHub sign-in. */
  GITHUB_APP_CLIENT_SECRET?: string;
  /** Optional. Errors, traces and logs go to Sentry when this is set. */
  SENTRY_DSN?: string;
  /** Optional. Product events go to PostHog when this is set. */
  POSTHOG_PROJECT_TOKEN?: string;
}
