/** One pull request's page. Its changes post to the same place an issue's do. */

import { Hono } from "hono";
import { type AppBindings, github, render, viewerOf } from "../app";
import { pullRequest } from "../github/pull-requests";
import { PullRequestPage } from "../pages/PullRequest";
import { track } from "../telemetry";
import { change, named } from "./issues";

export const pullRequests = new Hono<AppBindings>();

pullRequests.get("/orgs/:org/:repo/pull/:number{[0-9]+}", async (c) => {
  const at = named(c);
  if (!at) return c.notFound();
  const found = await pullRequest(github(c), at.org, at.repo, at.number);
  if (!found) return c.notFound();
  track(c, "pull request viewed", { comments: found.commentCount, checks: found.checks.length });
  return render(c, <PullRequestPage pull={found} viewer={await viewerOf(c)} path={c.req.path} />);
});

pullRequests.post("/orgs/:org/:repo/pull/:number{[0-9]+}/edit", (c) => change(c, true));
