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
function fakeGitHub(sent: { query: string; variables: Record<string, unknown>; authorization?: string | null }[], board?: unknown[]) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    if (path.endsWith("/access_tokens")) {
      return Response.json({ token: "app-token", expires_at: new Date(Date.now() + 3_600_000).toISOString() });
    }
    if (path === "/login/oauth/access_token") {
      return Response.json({ access_token: "user-token", expires_in: 28800, refresh_token: "r", refresh_token_expires_in: 15_000_000 });
    }
    if (path === "/rate_limit") return Response.json({ resources: { graphql: { limit: 5000, remaining: 4990, reset: 1_800_000_000 } } });
    if (path === "/user/installations") {
      const names = request.headers.get("Authorization") === "Bearer user-token" ? ["zeta", "Alpha"] : [];
      return Response.json({
        total_count: names.length + 1,
        installations: [
          ...names.map((login) => ({ target_type: "Organization", account: { login, avatar_url: `https://avatars.example/${login}` } })),
          { target_type: "User", account: { login: "octocat", avatar_url: "" } },
        ],
      });
    }
    if (path === "/user") return Response.json({ login: "octocat", avatar_url: "https://avatars.example/octocat" });
    const body = (await request.json()) as { query: string; variables: Record<string, unknown> };
    sent.push({ ...body, authorization: request.headers.get("Authorization") });
    if (body.query.includes("mutation")) return Response.json({ data: {} });
    if (body.query.includes("search(")) {
      const pull = { __typename: "PullRequest", title: "Tidy <things> up", number: 7, url: "https://github.com/example/app/pull/7", updatedAt: "2026-03-04T05:06:07Z", repository: { name: "app" }, author: { login: "octocat" }, isDraft: true };
      const list = { issueCount: 12, nodes: [pull] };
      return Response.json({ data: body.variables.personal ? { pulls: list, review: { issueCount: 0, nodes: [] }, assigned: list } : { pulls: list } });
    }
    if (body.query.includes("projectsV2(first")) {
      return Response.json({
        data: {
          organization: {
            projectsV2: {
              pageInfo: { hasNextPage: false, endCursor: null },
              nodes: [
                { number: 1, title: "Roadmap", shortDescription: "What is next", closed: false, items: { totalCount: 3 } },
                { number: 2, title: "Old plan", shortDescription: null, closed: true, items: { totalCount: 1 } },
              ],
            },
          },
        },
      });
    }
    if (board) return Response.json(board[0]);
    return Response.json(body.variables.after ? page([draft, archived], null) : page([issue], "cursor-1"));
  };
}

test("the board shows each card under its column, across pages", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const html = await (await app.request("/orgs/example/projects/1", {}, env, context)).text();

  expect(html).toContain("<title>Roadmap · Switchyard</title>");
  expect(html.indexOf("Done")).toBeLessThan(html.indexOf("Ship &lt;the&gt; thing"));
  expect(html).toContain("No Status");
  expect(html).toContain("An idea");
  expect(html).not.toContain("Old news");
});

function move(body: unknown, origin = "http://localhost", settings: Record<string, string> = env, cookie = "") {
  return app.request(
    "http://localhost/items/PVTI_1/move",
    { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify(body) },
    settings,
    context,
  );
}

/** The name=value pairs a response sets, ready to send back as a Cookie header. */
function cookies(response: Response): string {
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
}

test("moving a card writes the option to GitHub", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;
  const response = await move({ projectId: "PVT_1", fieldId: "PVTSSF_1", optionId: "a" });

  expect(response.status).toBe(200);
  expect(sent).toHaveLength(1);
  expect(sent[0]!.query).toContain("updateProjectV2ItemFieldValue");
  expect(sent[0]!.variables).toEqual({ project: "PVT_1", item: "PVTI_1", field: "PVTSSF_1", option: "a" });
});

test("moving a card to the column with no value clears it", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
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

const withSignIn = { ...env, GITHUB_APP_CLIENT_ID: "client", GITHUB_APP_CLIENT_SECRET: "secret" };
const goodMove = { projectId: "PVT_1", fieldId: "PVTSSF_1", optionId: "a" };

test("a signed-in person moves a card under their own name", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  const login = await app.request("http://localhost/auth/github/login", {}, withSignIn, context);
  const github = new URL(login.headers.get("Location")!);
  expect(github.origin + github.pathname).toBe("https://github.com/login/oauth/authorize");
  expect(github.searchParams.get("redirect_uri")).toBe("http://localhost/auth/github/callback");

  const callback = await app.request(
    `http://localhost/auth/github/callback?code=abc&state=${github.searchParams.get("state")}`,
    { headers: { Cookie: cookies(login) } },
    withSignIn,
    context,
  );
  expect(callback.status).toBe(302);
  const session = cookies(callback);
  expect(session).not.toContain("user-token");

  const board = await (await app.request("http://localhost/orgs/example/projects/1", { headers: { Cookie: session } }, withSignIn, context)).text();
  expect(board).toContain("octocat");

  sent.length = 0;
  expect((await move(goodMove, "http://localhost", withSignIn, session)).status).toBe(200);
  expect(sent[0]!.authorization).toBe("Bearer user-token");
});

test("where sign-in is set up, nobody moves a card without signing in", async () => {
  const sent: Parameters<typeof fakeGitHub>[0] = [];
  globalThis.fetch = fakeGitHub(sent) as typeof fetch;

  expect((await move(goodMove, "http://localhost", withSignIn)).status).toBe(401);
  expect(sent).toHaveLength(0);
});

test("a sign-in answer that does not match the one started is refused", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const login = await app.request("http://localhost/auth/github/login", {}, withSignIn, context);
  const callback = await app.request("http://localhost/auth/github/callback?code=abc&state=forged", { headers: { Cookie: cookies(login) } }, withSignIn, context);

  expect(callback.status).toBe(400);
});

test("a card shows what GitHub knows about it, and the View menu offers each field", async () => {
  const rich = {
    ...issue,
    fieldValues: {
      nodes: [
        { name: "Done", color: "GREEN", field: { name: "Status" } },
        { title: "Sprint 4", field: { name: "Iteration" } },
        {},
      ],
    },
    content: {
      ...issue.content,
      state: "OPEN",
      createdAt: "2026-01-02T03:04:05Z",
      milestone: { title: "Launch" },
      issueType: { name: "Epic", color: "BLUE" },
      issueFieldValues: { nodes: [{ name: "High", color: "red", field: { name: "Priority" } }] },
      parent: { number: 2, title: "The bigger thing", url: "https://github.com/example/app/issues/2", state: "OPEN", repository: { name: "app" } },
      subIssuesSummary: { total: 4, completed: 1, percentCompleted: 25 },
      closedByPullRequestsReferences: { nodes: [{ number: 9, title: "Do it", url: "https://github.com/example/app/pull/9", state: "OPEN", isDraft: true, repository: { name: "app" } }] },
    },
  };
  globalThis.fetch = fakeGitHub([], [page([rich], null)]) as typeof fetch;

  const html = await (await app.request("http://localhost/orgs/example/projects/1", {}, env, context)).text();

  for (const shown of ["Epic", "High", "Iteration: Sprint 4", "Milestone: Launch", "The bigger thing", "1 / 4", "#9", "Created: 2026-01-02"]) {
    expect(html).toContain(shown);
  }
  for (const field of ["Status", "Priority", "Iteration", "Type", "Sub-issues progress", "Closed"]) {
    expect(html).toContain(`data-field-toggle="${field}"`);
  }
});

test("where sign-in is set up, a visitor sees only the sign-in page, then lands where they were going", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  const wall = await app.request("http://localhost/orgs/example/projects/1", {}, withSignIn, context);
  expect(wall.status).toBe(401);
  const page = await wall.text();
  expect(page).toContain("Sign in with GitHub");
  expect(page).not.toContain("Ship");

  const login = await app.request("http://localhost/auth/github/login?return_to=%2Forgs%2Fexample%2Fprojects%2F1", {}, withSignIn, context);
  const state = new URL(login.headers.get("Location")!).searchParams.get("state");
  const callback = await app.request(`http://localhost/auth/github/callback?code=abc&state=${state}`, { headers: { Cookie: cookies(login) } }, withSignIn, context);
  expect(callback.headers.get("Location")).toBe("/orgs/example/projects/1");

  const elsewhere = await app.request("http://localhost/auth/github/login?return_to=%2F%2Fevil.example", {}, withSignIn, context);
  const back = await app.request(
    `http://localhost/auth/github/callback?code=abc&state=${new URL(elsewhere.headers.get("Location")!).searchParams.get("state")}`,
    { headers: { Cookie: cookies(elsewhere) } },
    withSignIn,
    context,
  );
  expect(back.headers.get("Location")).toBe("/");
});

test("the projects page lists the organization's projects", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  const page = await (await app.request("http://localhost/orgs/example/projects", {}, env, context)).text();
  expect(page).toContain('href="/orgs/example/projects/1"');
  expect(page).toContain("What is next");
  expect(page.indexOf("Closed")).toBeLessThan(page.indexOf("Old plan"));
});

test("the home page is a dashboard, with a person's own lists only once they are signed in", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;

  expect((await app.request("http://localhost/", {}, env, context)).headers.get("Location")).toBe("/orgs/example");
  expect((await app.request("http://localhost/orgs/another", {}, env, context)).status).toBe(404);
  const asApp = await (await app.request("http://localhost/orgs/example", {}, env, context)).text();
  expect(asApp).toContain('href="/orgs/example/projects/1"');
  expect(asApp).not.toContain("Old plan");
  expect(asApp).toContain("Tidy &lt;things&gt; up");
  expect(asApp).toContain("See all on GitHub");
  expect(asApp).not.toContain("Assigned to you");

  const login = await app.request("http://localhost/auth/github/login", {}, withSignIn, context);
  const state = new URL(login.headers.get("Location")!).searchParams.get("state");
  const callback = await app.request(`http://localhost/auth/github/callback?code=abc&state=${state}`, { headers: { Cookie: cookies(login) } }, withSignIn, context);
  const signedIn = { headers: { Cookie: cookies(callback) } };

  const picker = await (await app.request("http://localhost/", signedIn, withSignIn, context)).text();
  expect(picker.indexOf('href="/orgs/Alpha"')).toBeGreaterThan(0);
  expect(picker.indexOf('href="/orgs/Alpha"')).toBeLessThan(picker.indexOf('href="/orgs/zeta"'));
  expect(picker).not.toContain('href="/orgs/octocat"');

  const asPerson = await (await app.request("http://localhost/orgs/zeta", signedIn, withSignIn, context)).text();
  expect(asPerson).toContain('href="/orgs/zeta/projects/1"');
  expect(asPerson).toContain("Assigned to you");
  expect(asPerson).toContain("Nobody is waiting on your review.");

  const session = await (await app.request("http://localhost/session", signedIn, withSignIn, context)).text();
  expect(session).toContain("octocat");
  expect(session).not.toContain("user-token");
});

test("the status page shows the build and what is set, never a secret's value", async () => {
  globalThis.fetch = fakeGitHub([]) as typeof fetch;
  const settings = { ...env, SENTRY_DSN: "https://secret@example.invalid/1", CF_VERSION_METADATA: { id: "version-1", tag: "", timestamp: "2026-01-01T00:00:00Z" } };

  const page = await (await app.request("http://localhost/status", {}, settings, context)).text();

  expect(page).toContain("version-1");
  expect(page).toContain("4990 of 5000");
  expect(page).not.toContain("secret@example");
});
