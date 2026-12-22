import { cloudflare } from "@cloudflare/vite-plugin";
import { sentryCloudflareVitePlugin } from "@sentry/cloudflare/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // The Sentry plugin wraps the Worker with the options in src/instrument.server.ts.
  plugins: [cloudflare(), sentryCloudflareVitePlugin()],
  build: { sourcemap: "hidden" },
});
