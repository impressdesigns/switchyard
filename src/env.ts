/** Variables from wrangler.jsonc plus the secrets wrangler cannot see. */
export interface AppEnv extends Env {
  GITHUB_APP_ID: string;
  GITHUB_APP_INSTALLATION_ID: string;
  GITHUB_APP_PRIVATE_KEY: string;
  /** Optional. Errors, traces and logs go to Sentry when this is set. */
  SENTRY_DSN?: string;
  SENTRY_ENVIRONMENT?: string;
  /** Optional. Product events go to PostHog when this is set. */
  POSTHOG_PROJECT_TOKEN?: string;
}
