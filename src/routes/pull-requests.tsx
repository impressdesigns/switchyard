/** One pull request's page, and the changes that are a pull request's own. */

import { Hono } from "hono";
import { type AppBindings, github, render, viewerOf } from "../app";
import { COMMIT } from "../forms";
import {
  AUTO_MERGE,
  addReview,
  CLOSE_PULL,
  DELETE_BRANCH,
  DISMISS_REVIEW,
  MERGE,
  MERGE_METHODS,
  pullEditing,
  READY,
  REOPEN_PULL,
  REQUEST_REVIEWS,
  REVIEW_EVENTS,
  SET_PULL_STATUS,
  STOP_AUTO_MERGE,
  TO_DRAFT,
  UPDATE_BRANCH,
  UPDATE_METHODS,
  UPDATE_PULL,
} from "../github/pull-request-editing";
import { pullRequest } from "../github/pull-requests";
import { PullRequestPage } from "../pages/PullRequest";
import { track } from "../telemetry";
import { type Asked, change, named } from "./issues";

export const pullRequests = new Hono<AppBindings>();

pullRequests.get("/orgs/:org/:repo/pull/:number{[0-9]+}", async (c) => {
  const at = named(c);
  if (!at) return c.notFound();
  const client = github(c);
  const [found, choices] = await Promise.all([
    pullRequest(client, at.org, at.repo, at.number),
    pullEditing(client, at.org, at.repo, at.number),
  ]);
  if (!found) return c.notFound();
  track(c, "pull request viewed", { comments: found.commentCount, checks: found.checks.length });
  return render(c, <PullRequestPage pull={found} editing={choices} viewer={await viewerOf(c)} path={c.req.path} />);
});

/** The writes that differ from an issue's. Comments, reactions, artifacts and the rest are the same for both. */
async function own({ what, target, at, client, text, one, id, all }: Asked): Promise<{ anchor: string } | undefined> {
  const update = (input: Record<string, unknown>) =>
    client.graphql(UPDATE_PULL, { input: { pullRequestId: target, ...input } });
  // The commit the page showed, so nothing pushed since is merged unseen.
  const head = COMMIT.test(text("head") ?? "") ? text("head") : undefined;
  const method = one("method", MERGE_METHODS);
  const updating = one("method", UPDATE_METHODS);
  const chosen = id("id");
  const review = id("review");
  const message = text("message");
  const branch = id("branch");
  const done = { anchor: "" };
  switch (what) {
    case "title":
      if (!text("title")) return undefined;
      await update({ title: text("title") });
      return done;
    case "body":
      await update({ body: text("body") ?? "" });
      return done;
    case "assignees":
      await update({ assigneeIds: all("id") });
      return done;
    case "labels":
      await update({ labelIds: all("id") });
      return done;
    case "milestone":
      await update({ milestoneId: id("id") ?? null });
      return done;
    case "status":
      // A status can be changed but not taken away.
      if (chosen) await client.graphql(SET_PULL_STATUS, { pull: target, status: chosen });
      return done;
    case "reviewers":
      await client.graphql(REQUEST_REVIEWS, { pull: target, people: all("person"), teams: all("team") });
      return done;
    case "close":
      await client.graphql(CLOSE_PULL, { pull: target });
      return done;
    case "reopen":
      await client.graphql(REOPEN_PULL, { pull: target });
      return done;
    case "ready":
      await client.graphql(READY, { pull: target });
      return done;
    case "draft":
      await client.graphql(TO_DRAFT, { pull: target });
      return done;
    case "merge":
    case "auto-merge":
      if (!method) return undefined;
      await client.graphql(what === "merge" ? MERGE : AUTO_MERGE, { pull: target, how: method, head });
      return done;
    case "auto-merge-stop":
      await client.graphql(STOP_AUTO_MERGE, { pull: target });
      return done;
    case "update-branch":
      if (!updating) return undefined;
      await client.graphql(UPDATE_BRANCH, { pull: target, how: updating, head });
      return done;
    case "review": {
      const event = one("event", REVIEW_EVENTS);
      // Only an approval can go without words.
      if (!event || (event !== "APPROVE" && !text("body"))) return undefined;
      const review = await addReview(client, target, event, text("body"));
      return { anchor: review ? `#${review}` : "" };
    }
    case "review-dismiss":
      if (!review || !message) return undefined;
      await client.graphql(DISMISS_REVIEW, { review, message });
      return { anchor: `#${review}` };
    case "base":
      if (!text("base")) return undefined;
      await update({ baseRefName: text("base")?.trim() });
      return done;
    case "rerun": {
      const runs = (text("runs") ?? "").split(",").filter((run) => /^[0-9]{1,20}$/.test(run));
      if (runs.length === 0) return undefined;
      // Running a workflow again is REST only.
      for (const run of runs.slice(0, 20)) {
        await client.rest("POST", `/repos/${at.org}/${at.repo}/actions/runs/${run}/rerun-failed-jobs`);
      }
      return done;
    }
    case "branch-delete":
      if (!branch) return undefined;
      await client.graphql(DELETE_BRANCH, { branch });
      return done;
    default:
      return undefined;
  }
}

pullRequests.post("/orgs/:org/:repo/pull/:number{[0-9]+}/edit", (c) => change(c, own));
