/** The lists of issues and of pull requests across the chosen organizations, and opening a new issue. */

import { Hono } from "hono";
import { type AppBindings, type AppContext, github, render, sameOrigin, scopeOf, viewerOf } from "../app";
import { createIssue, type Kind, list, repositories, tidy } from "../github/lists";
import { ListPage, NewIssuePage } from "../pages/List";
import { track } from "../telemetry";

export const lists = new Hono<AppBindings>();

const CURSOR = /^[A-Za-z0-9+/=_:-]{1,200}$/;
const NODE_ID = /^[A-Za-z0-9_=-]{1,200}$/;

async function show(c: AppContext, kind: Kind): Promise<Response> {
  const { selected } = await scopeOf(c);
  const filter = tidy(c.req.query("q"));
  const after = c.req.query("after");
  const listing = await list(github(c), selected, kind, filter, after && CURSOR.test(after) ? after : undefined);
  track(c, "list viewed", { kind, found: listing.total });
  return render(c, <ListPage kind={kind} listing={listing} filter={filter} viewer={await viewerOf(c)} />);
}

lists.get("/issues", (c) => show(c, "issue"));
lists.get("/pulls", (c) => show(c, "pull request"));

lists.get("/issues/new", async (c) => {
  const { selected } = await scopeOf(c);
  const choices = await repositories(github(c), selected);
  return render(c, <NewIssuePage repositories={choices} chosen={c.req.query("repo")} viewer={await viewerOf(c)} />);
});

lists.post("/issues/new", async (c) => {
  if (!sameOrigin(c)) return c.text("Cross-site request refused.", 403);
  const form = await c.req.formData();
  const repository = form.get("repository");
  const title = form.get("title");
  const body = form.get("body");
  if (typeof repository !== "string" || !NODE_ID.test(repository) || typeof title !== "string" || !title.trim()) {
    return c.text("An issue needs a repository and a title.", 400);
  }
  let made: string | undefined;
  try {
    made = await createIssue(github(c), repository, title.trim(), typeof body === "string" && body ? body : undefined);
  } catch (error) {
    return c.text(`GitHub did not open the issue: ${error instanceof Error ? error.message : "unknown error"}`, 502);
  }
  track(c, "issue opened", {});
  return c.redirect(made ?? "/issues", 303);
});
