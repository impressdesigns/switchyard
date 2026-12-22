/** One issue's page. */

import { Hono } from "hono";
import { type AppBindings, github, organization, render, viewerOf } from "../app";
import { issue } from "../github/issues";
import { IssuePage } from "../pages/Issue";
import { track } from "../telemetry";

export const issues = new Hono<AppBindings>();

const REPOSITORY = /^[A-Za-z0-9._-]{1,100}$/;

issues.get("/orgs/:org/:repo/issues/:number{[0-9]+}", async (c) => {
  const org = organization(c);
  const repo = c.req.param("repo");
  if (!org || !REPOSITORY.test(repo)) return c.notFound();
  const found = await issue(github(c), org, repo, Number(c.req.param("number")));
  if (!found) return c.notFound();
  track(c, "issue viewed", { comments: found.commentCount, artifacts: found.artifacts.length });
  return render(c, <IssuePage issue={found} viewer={await viewerOf(c)} path={c.req.path} />);
});
