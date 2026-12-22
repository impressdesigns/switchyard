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

const text = (value: string) => ({ raw: value, html: value });
const status = {
  id: 7,
  name: "Status",
  data_type: "single_select",
  options: [
    { id: "a", name: text("Todo"), color: "GREEN" },
    { id: "b", name: text("Done"), color: "PURPLE" },
  ],
};
const items = [
  {
    id: 100,
    content_type: "Issue",
    content: { title: "Ship <the> thing", number: 5, html_url: "https://github.com/example/app/issues/5", repository_url: "https://api.github.com/repos/example/app" },
    fields: [{ id: 7, name: "Status", data_type: "single_select", value: { id: "b", name: text("Done") } }],
  },
  { id: 101, content_type: "DraftIssue", content: { title: "An idea" }, fields: [] },
];

function fakeGitHub(calls: Request[]) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    calls.push(request);
    const path = new URL(request.url).pathname;
    if (path.endsWith("/access_tokens")) return Response.json({ token: "t", expires_at: new Date(Date.now() + 3_600_000).toISOString() });
    if (path.endsWith("/fields")) return Response.json([status]);
    if (path.endsWith("/items")) return Response.json(items);
    return Response.json({});
  };
}

test("the board shows each card under its column", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const page = await (await app.request("/", {}, env, context)).text();

  expect(page.indexOf("Done")).toBeLessThan(page.indexOf("Ship &lt;the&gt; thing"));
  expect(page).toContain("No Status");
  expect(page).toContain("An idea");
});

test("moving a card writes the option to GitHub", async () => {
  const calls: Request[] = [];
  globalThis.fetch = fakeGitHub(calls) as typeof fetch;
  const response = await app.request(
    "http://localhost/items/100/move",
    { method: "POST", headers: { Origin: "http://localhost", "Content-Type": "application/json" }, body: JSON.stringify({ fieldId: 7, optionId: "a" }) },
    env,
    context,
  );

  expect(response.status).toBe(200);
  const write = calls.find((call) => call.method === "PATCH")!;
  expect(new URL(write.url).pathname).toBe("/orgs/example/projectsV2/1/items/100");
  expect(await write.json()).toEqual({ fields: [{ id: 7, value: "a" }] });
});

test("a move from another site is refused", async () => {
  const response = await app.request("http://localhost/items/100/move", { method: "POST", headers: { Origin: "https://elsewhere.example" } }, env);
  expect(response.status).toBe(403);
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
