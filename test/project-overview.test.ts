import { expect, test } from "vitest";
import app from "../src/index";
import { context, env, fakeGitHub, issue, page, signIn, visit } from "./support";

type Sent = Parameters<typeof fakeGitHub>[0];

const ago = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

function item(
  id: string,
  title: string,
  status: "In progress" | "Todo" | "Done",
  priority?: "High" | "Low",
  closed?: { at: string; reason?: string },
) {
  return {
    ...issue,
    id,
    fieldValues: {
      nodes: [
        { name: status, optionId: { Todo: "a", Done: "b", "In progress": "c" }[status], field: { name: "Status" } },
      ],
    },
    content: {
      ...issue.content,
      id: `I_${id}`,
      title,
      state: closed ? "CLOSED" : "OPEN",
      stateReason: closed?.reason ?? (closed ? "COMPLETED" : null),
      closedAt: closed?.at ?? null,
      issueFieldValues: {
        nodes: priority
          ? [{ name: priority, optionId: priority === "High" ? "IFO_1" : "IFO_2", field: { name: "Priority" } }]
          : [],
      },
    },
  };
}

const ITEMS = [
  item("PVTI_A", "Under way and urgent", "In progress", "High"),
  item("PVTI_B", "Under way, unranked", "In progress"),
  item("PVTI_C", "Finished yesterday", "Done", "Low", { at: ago(1) }),
  item("PVTI_D", "Finished long ago", "Done", "Low", { at: ago(30) }),
  item("PVTI_E", "Not begun", "Todo", "High"),
  item("PVTI_F", "Set aside yesterday", "Done", "High", { at: ago(1), reason: "NOT_PLANNED" }),
];

/** GitHub with a project that holds the items above. */
function withItems(sent: Sent) {
  const fake = fakeGitHub(sent);
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (new URL(request.url).pathname === "/graphql") {
      const body = (await request.clone().json()) as { query: string };
      if (body.query.includes("items(") && body.query.includes("projectV2")) {
        sent.push({ query: body.query, variables: {} });
        return Response.json(page(ITEMS, null));
      }
    }
    return fake(request);
  };
}

test("the overview shows what is under way and what was lately finished, by priority", async () => {
  globalThis.fetch = withItems([]) as typeof fetch;
  const html = await (await visit("/example/projects/1/overview")).text();

  const underway = html.slice(html.indexOf("<h2>In progress"), html.indexOf("<h2>Done in the last 7 days"));
  const done = html.slice(html.indexOf("<h2>Done in the last 7 days"));
  expect(underway).toContain("Under way and urgent");
  expect(underway.indexOf("High")).toBeLessThan(underway.indexOf("No Priority"));
  expect(underway.indexOf("No Priority")).toBeLessThan(underway.indexOf("Under way, unranked"));
  expect(underway).not.toContain("Not begun");
  expect(done).toContain("Finished yesterday");
  expect(done).not.toContain("Finished long ago");
  expect(done).not.toContain("Set aside yesterday");
  // Each row under way offers every choice, with its own one pressed.
  expect(underway).toMatch(/value="IFO_1" aria-pressed="true"[^>]*>High/);
  expect(done).not.toContain('class="rank"');
  // The views of the project lead to it.
  expect(await (await visit("/example/projects/1")).text()).toContain('href="/example/projects/1/overview"');
});

test("one press on the overview gives an issue another priority, on the issue", async () => {
  const sent: Sent = [];
  globalThis.fetch = withItems(sent) as typeof fetch;
  const post = async (fields: Record<string, string>, origin = "http://localhost") =>
    app.request(
      "http://localhost/example/projects/1/overview",
      { method: "POST", body: new URLSearchParams(fields), headers: { Cookie: await signIn(), Origin: origin } },
      env,
      context,
    );
  const asked = {
    item: "PVTI_A",
    content: "I_PVTI_A",
    by: "Priority",
    value: "IFO_2",
    back: "/example/projects/1/overview",
  };

  const answer = await post(asked);
  expect(answer.status).toBe(303);
  expect(answer.headers.get("Location")).toBe("/example/projects/1/overview#PVTI_A");
  const write = sent.find((each) => each.query.includes("setIssueFieldValue"));
  expect(JSON.stringify(write?.variables)).toContain("IFO_2");
  expect(JSON.stringify(write?.variables)).toContain("I_PVTI_A");

  // A choice the field does not have, and a request from elsewhere, change nothing.
  expect((await post({ ...asked, value: "IFO_9" })).status).toBe(400);
  expect((await post(asked, "https://elsewhere.example")).status).toBe(403);
});
