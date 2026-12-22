import { expect, test } from "vitest";
import { createAppJwt } from "../src/github/app";
import app from "../src/index";

const pair = (await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"],
)) as CryptoKeyPair;
const der = new Uint8Array((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer);
const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----`;
const context = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const env = {
  GITHUB_ORG: "example",
  GITHUB_PROJECT_NUMBER: "1",
  BOARD_FIELD: "Status",
  GITHUB_APP_ID: "1",
  GITHUB_APP_INSTALLATION_ID: "2",
  GITHUB_APP_PRIVATE_KEY: pem,
};

const issue = {
  id: "PVTI_1",
  type: "ISSUE",
  isArchived: false,
  fieldValueByName: { optionId: "b" },
  content: { title: "Ship <the> thing", number: 5, url: "https://github.com/example/app/issues/5", repository: { name: "app" }, assignees: { nodes: [] }, labels: { nodes: [] } },
};
const draft = { id: "PVTI_2", type: "DRAFT_ISSUE", isArchived: false, fieldValueByName: null, content: { title: "An idea" } };
const archived = { ...issue, id: "PVTI_3", isArchived: true, content: { ...issue.content, title: "Old news" } };

function page(nodes: unknown[], next: string | null) {
  return {
    data: {
      organization: {
        projectV2: {
          id: "PVT_1",
          title: "Roadmap",
          field: { id: "PVTSSF_1", name: "Status", options: [{ id: "a", name: "Todo", color: "GREEN" }, { id: "b", name: "Done", color: "PURPLE" }] },
          items: { pageInfo: { hasNextPage: next !== null, endCursor: next }, nodes },
        },
      },
    },
  };
}

/** Stands in for GitHub, and records each GraphQL request it is sent. */
function fakeGitHub(sent: { query: string; variables: Record<string, unknown> }[]) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (new URL(request.url).pathname.endsWith("/access_tokens")) {
      return Response.json({ token: "t", expires_at: new Date(Date.now() + 3_600_000).toISOString() });
    }
    const body = (await request.json()) as { query: string; variables: Record<string, unknown> };
    sent.push(body);
    if (body.query.includes("mutation")) return Response.json({ data: {} });
    return Response.json(body.variables.after ? page([draft, archived], null) : page([issue], "cursor-1"));
  };
}

test("the board shows each card under its column, across pages", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const html = await (await app.request("/", {}, env, context)).text();

  expect(html).toContain("<title>Roadmap</title>");
  expect(html.indexOf("Done")).toBeLessThan(html.indexOf("Ship &lt;the&gt; thing"));
  expect(html).toContain("No Status");
  expect(html).toContain("An idea");
  expect(html).not.toContain("Old news");
});

function move(body: unknown, origin = "http://localhost") {
  return app.request(
    "http://localhost/items/PVTI_1/move",
    { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) },
    env,
    context,
  );
}

test("moving a card writes the option to GitHub", async () => {
  const sent: { query: string; variables: Record<string, unknown> }[] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const response = await move({ projectId: "PVT_1", fieldId: "PVTSSF_1", optionId: "a" });

  expect(response.status).toBe(200);
  expect(sent).toHaveLength(1);
  expect(sent[0]!.query).toContain("updateProjectV2ItemFieldValue");
  expect(sent[0]!.variables).toEqual({ project: "PVT_1", item: "PVTI_1", field: "PVTSSF_1", option: "a" });
});

test("moving a card to the column with no value clears it", async () => {
  const sent: { query: string; variables: Record<string, unknown> }[] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  await move({ projectId: "PVT_1", fieldId: "PVTSSF_1", optionId: "" });

  expect(sent[0]!.query).toContain("clearProjectV2ItemFieldValue");
});

test("a move from another site is refused", async () => {
  expect((await move({}, "https://elsewhere.example")).status).toBe(403);
});

test("a private key in the format GitHub downloads signs a token", async () => {
  // Strip the PKCS#8 envelope to get the PKCS#1 key inside it.
  const pkcs1 = der.slice(26);
  const rsaPem = `-----BEGIN RSA PRIVATE KEY-----\n${btoa(String.fromCharCode(...pkcs1))}\n-----END RSA PRIVATE KEY-----`;
  const jwt = await createAppJwt({ appId: "1", installationId: "2", privateKey: rsaPem });

  const [header, payload, signature] = jwt.split(".") as [string, string, string];
  const bytes = Uint8Array.from(atob(signature.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
  expect(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pair.publicKey, bytes, new TextEncoder().encode(`${header}.${payload}`))).toBe(true);
});
