/** One repository's page, and its own lists of issues and pull requests. */

import { Hono } from "hono";
import { type AppBindings, type AppContext, github, render, viewerOf } from "../app";
import { repositoryOf } from "../forms";
import { type Kind, list, tidy } from "../github/lists";
import { repository } from "../github/repositories";
import { workIn } from "../github/work";
import { ListPage } from "../pages/List";
import { RepositoryPage } from "../pages/Repository";
import { track } from "../telemetry";

export const repositories = new Hono<AppBindings>();

const CURSOR = /^[A-Za-z0-9+/=_:-]{1,200}$/;

repositories.get("/:org/:repo", async (c) => {
  const at = repositoryOf(c);
  if (!at) return c.notFound();
  const client = github(c);
  const [found, lists] = await Promise.all([repository(client, at.org, at.repo), workIn(client, at.org, at.repo)]);
  if (!found) return c.notFound();
  track(c, "repository viewed", {});
  return render(c, <RepositoryPage repository={found} work={lists} viewer={await viewerOf(c)} />);
});

async function show(c: AppContext, kind: Kind): Promise<Response> {
  const at = repositoryOf(c);
  if (!at) return c.notFound();
  const within = `${at.org}/${at.repo}`;
  const filter = tidy(c.req.query("q"));
  const after = c.req.query("after");
  const listing = await list(github(c), [], kind, filter, after && CURSOR.test(after) ? after : undefined, within);
  track(c, "list viewed", { kind, found: listing.total });
  return render(
    c,
    <ListPage kind={kind} listing={listing} filter={filter} within={within} viewer={await viewerOf(c)} />,
  );
}

repositories.get("/:org/:repo/issues", (c) => show(c, "issue"));
repositories.get("/:org/:repo/pulls", (c) => show(c, "pull request"));
// One pull request is at /pull/<number>, so the address above it lists them too.
repositories.get("/:org/:repo/pull", (c) => show(c, "pull request"));
