import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "switchyard",
    compatibilityDate: "2026-12-01",
    entrypoint: "src/index.ts",
    observability: { enabled: true },
    env: {
      // The organization and the number of the project board to show.
      GITHUB_ORG: bindings.text(""),
      GITHUB_PROJECT_NUMBER: bindings.text(""),
      // The single select field whose options become the board's columns.
      BOARD_FIELD: bindings.text("Status"),
      POSTHOG_HOST: bindings.text("https://us.i.posthog.com"),

      // Set with `cf workers secret put`.
      GITHUB_APP_ID: bindings.secret(),
      GITHUB_APP_INSTALLATION_ID: bindings.secret(),
      GITHUB_APP_PRIVATE_KEY: bindings.secret(),
      // Optional secrets, read when present: SENTRY_DSN, SENTRY_ENVIRONMENT, POSTHOG_PROJECT_TOKEN.

      // Lets Sentry name each release after the deployed version.
      CF_VERSION_METADATA: bindings.versionMetadata(),
    },
  },
});
