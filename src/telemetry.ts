/**
 * Sentry and PostHog. Both are optional: each stays silent until its
 * variable is set, so a fresh checkout sends nothing anywhere.
 */

import type { CloudflareOptions } from "@sentry/cloudflare";
import type { Context } from "hono";
import { PostHog } from "posthog-node";
import type { AppEnv } from "./env";

export function sentryOptions(env: AppEnv): CloudflareOptions {
  return {
    dsn: env.SENTRY_DSN || undefined,
    environment: env.SENTRY_ENVIRONMENT || undefined,
    tracesSampleRate: 1.0,
    dataCollection: {
      // GitHub's answers carry access tokens and project content. Neither belongs in Sentry.
      httpBodies: [],
      cookies: false,
    },
  };
}

/** The signed-in person, when Cloudflare Access sits in front of the Worker. */
export function viewer(c: Context): string | undefined {
  return c.req.header("Cf-Access-Authenticated-User-Email") || undefined;
}

/** Records one product event. Never delays or fails the response. */
export function track(c: Context<{ Bindings: AppEnv }>, event: string, properties: Record<string, unknown> = {}): void {
  if (!c.env.POSTHOG_PROJECT_TOKEN) return;
  // A Worker can stop before a batch is sent, so each event goes out on its own.
  const posthog = new PostHog(c.env.POSTHOG_PROJECT_TOKEN, {
    host: c.env.POSTHOG_HOST || "https://us.i.posthog.com",
    flushAt: 1,
    flushInterval: 0,
  });
  const person = viewer(c);
  c.executionCtx.waitUntil(
    posthog
      .captureImmediate({
        distinctId: person ?? "anonymous",
        event,
        properties: { ...properties, ...(person ? {} : { $process_person_profile: false }) },
      })
      .then(() => posthog.shutdown())
      .catch((error: unknown) => console.warn("PostHog did not accept an event", error)),
  );
}
