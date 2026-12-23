import { expect, test } from "vitest";
import app from "../src/index";
import { context, env, fakeGitHub, visit } from "./support";

test("a page links the stylesheet and its scripts, which are served to keep without signing in", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  const html = await (await visit("/example/app/issues/5")).text();
  const stylesheet = html.match(/<link rel="stylesheet" href="(\/assets\/site\.[0-9a-f]{8}\.css)"/)?.[1];
  const script = html.match(/<script src="(\/assets\/preview\.[0-9a-f]{8}\.js)"/)?.[1];
  expect(stylesheet).toBeDefined();
  expect(script).toBeDefined();
  expect(html).not.toContain("<style");

  const styles = await app.request(`http://localhost${stylesheet}`, {}, env, context);
  expect(styles.status).toBe(200);
  expect(styles.headers.get("Content-Type")).toContain("text/css");
  expect(styles.headers.get("Cache-Control")).toContain("immutable");
  expect(await styles.text()).toContain(".panel");

  const code = await app.request(`http://localhost${script}`, {}, env, context);
  expect(code.headers.get("Content-Type")).toContain("text/javascript");

  expect((await app.request("http://localhost/assets/site.00000000.css", {}, env, context)).status).toBe(404);
});
