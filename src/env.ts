/** The bindings in cloudflare.config.ts plus the optional secrets it does not declare. */
export interface AppEnv extends Env {
  /** Optional. Errors, traces and logs go to Sentry when this is set. */
  SENTRY_DSN?: string;
  SENTRY_ENVIRONMENT?: string;
  /** Optional. Product events go to PostHog when this is set. */
  POSTHOG_PROJECT_TOKEN?: string;
}
