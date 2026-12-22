import { bindings, defineConfig } from "cf/config";

// This file runs in Node at build time; the Worker's own code has no Node types.
declare const process: { env: Record<string, string | undefined> };

// A deployment's own values come from the build's environment, so the
// repository names no organization or domain. See the README.
const domain = process.env.SWITCHYARD_DOMAIN;

export default defineConfig({
  worker: {
    name: "switchyard",
    // With a custom domain set, that is the only address the Worker answers on.
    ...(domain ? { domains: [domain], workersDev: false } : {}),
    compatibilityDate: "2026-12-22",
    entrypoint: "src/index.ts",
    observability: { enabled: true },
    env: {
      // The organization and the number of the project board to show.
      GITHUB_ORG: bindings.text(process.env.GITHUB_ORG ?? ""),
      GITHUB_PROJECT_NUMBER: bindings.text(process.env.GITHUB_PROJECT_NUMBER ?? ""),
      // The GitHub App that reads and writes the project. Neither id is a secret.
      GITHUB_APP_ID: bindings.text(process.env.GITHUB_APP_ID ?? ""),
      GITHUB_APP_INSTALLATION_ID: bindings.text(process.env.GITHUB_APP_INSTALLATION_ID ?? ""),
      // Optional. With the client secret set on the Worker, people sign in with
      // GitHub and what they change is recorded under their own name.
      GITHUB_APP_CLIENT_ID: bindings.text(process.env.GITHUB_APP_CLIENT_ID ?? ""),
      SENTRY_ENVIRONMENT: bindings.text(process.env.SENTRY_ENVIRONMENT ?? ""),
      // The single select field whose options become the board's columns.
      BOARD_FIELD: bindings.text("Status"),
      POSTHOG_HOST: bindings.text("https://us.i.posthog.com"),

      // Secrets are set on the Worker with `cf workers secret put` and are not
      // declared here, so a first deploy can go out before they exist:
      //   GITHUB_APP_PRIVATE_KEY and, optionally, GITHUB_APP_CLIENT_SECRET,
      //   SENTRY_DSN, POSTHOG_PROJECT_TOKEN

      // Lets Sentry name each release after the deployed version.
      CF_VERSION_METADATA: bindings.versionMetadata(),
    },
  },
});
