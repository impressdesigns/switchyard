import { defineCloudflareOptions } from "@sentry/cloudflare";
import type { AppEnv } from "./env";

/** Sentry's options. With no DSN set, nothing is sent. */
export default defineCloudflareOptions((env: AppEnv) => ({
  dsn: env.SENTRY_DSN || undefined,
  environment: env.SENTRY_ENVIRONMENT || undefined,
  tracesSampleRate: 1.0,
  dataCollection: {
    // GitHub's answers carry access tokens and project content. Neither belongs in Sentry.
    httpBodies: [],
    cookies: false,
    // The sign-in callback carries a one-time code in its query string.
    urlQueryParams: false,
  },
}));
