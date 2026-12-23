/** One issue's page. */

import { Hono } from "hono";
import { type AppBindings, github, render, viewerOf } from "../app";
import { editing } from "../github/issue-editing";
import { issue } from "../github/issues";
import { IssuePage } from "../pages/Issue";
import { track } from "../telemetry";
import { change, named } from "./changes";

export const issues = new Hono<AppBindings>();

issues.get("/:org/:repo/issues/:number{[0-9]+}", async (c) => {
  const at = named(c);
  if (!at) return c.notFound();
  const client = github(c);
  const [found, choices] = await Promise.all([
    issue(client, at.org, at.repo, at.number),
    editing(client, at.org, at.repo, at.number),
  ]);
  if (!found) return c.notFound();
  track(c, "issue viewed", { comments: found.commentCount, artifacts: found.artifacts.length });
  return render(c, <IssuePage issue={found} editing={choices} viewer={await viewerOf(c)} path={c.req.path} />);
});

issues.post("/:org/:repo/issues/:number{[0-9]+}/edit", (c) => change(c));
