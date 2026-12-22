import { beforeEach, expect, test } from "vitest";
import app from "../src/index";
import { context, env, fakeGitHub, rest, signIn, visit } from "./support";

beforeEach(() => {
  rest.length = 0;
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
});

async function post(path: string, fields: Record<string, string>, origin = "http://localhost") {
  return app.request(
    `http://localhost${path}`,
    { method: "POST", headers: { Origin: origin, Cookie: await signIn() }, body: new URLSearchParams(fields) },
    env,
    context,
  );
}

test("a repository's labels are listed, and one is renamed and recolored", async () => {
  const labels = "/orgs/example/app/labels";
  const html = await (await visit(labels)).text();
  expect(html).toContain("good first issue");
  expect(html).toContain("Easy &lt;to&gt; start on");

  const fields = { what: "update", was: "good first issue", name: "starter", color: "#00ff00", description: "" };
  const response = await post(labels, fields);
  expect(response.headers.get("Location")).toBe(labels);
  expect(rest.at(-1)).toEqual({
    method: "PATCH",
    path: "/repos/example/app/labels/good%20first%20issue",
    body: { new_name: "starter", color: "00ff00", description: "" },
  });

  expect((await post(labels, { what: "create", name: "x", color: "green" })).status).toBe(400);
  expect((await post(labels, fields, "https://elsewhere.example")).status).toBe(403);
});

test("milestones come open first and by due date, and one is given a date, closed and deleted", async () => {
  const milestones = "/orgs/example/app/milestones";
  const html = await (await visit(milestones)).text();
  expect(html.indexOf("Launch")).toBeLessThan(html.indexOf("Later"));
  expect(html.indexOf("Later")).toBeLessThan(html.indexOf("Done already"));
  expect(html).toContain("3 / 4");

  await post(milestones, { what: "create", title: "Next", due: "2026-06-01", description: "" });
  expect(rest.at(-1)?.body).toMatchObject({ title: "Next", due_on: "2026-06-01T08:00:00Z" });

  await post(milestones, { what: "close", number: "1" });
  expect(rest.at(-1)).toEqual({ method: "PATCH", path: "/repos/example/app/milestones/1", body: { state: "closed" } });

  await post(milestones, { what: "delete", number: "1" });
  expect(rest.at(-1)).toMatchObject({ method: "DELETE", path: "/repos/example/app/milestones/1" });
});
