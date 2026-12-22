import { expect, test } from "vitest";
import app from "../src/index";
import { context, env, fakeGitHub } from "./support";

test("the session page shows the build and what is set, never a secret's value", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const settings = {
    ...env,
    SENTRY_DSN: "https://secret@example.invalid/1",
    CF_VERSION_METADATA: { id: "version-1", tag: "", timestamp: "2026-01-01T00:00:00Z" },
  };

  expect((await app.request("http://localhost/status", {}, settings, context)).headers.get("Location")).toBe(
    "/session",
  );
  const page = await (await app.request("http://localhost/session", {}, settings, context)).text();

  expect(page).toContain("version-1");
  expect(page).toContain("4990 of 5000");
  expect(page).not.toContain("secret@example");
});
