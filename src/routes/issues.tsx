/** One issue's page, and every change made from it. */

import { Hono } from "hono";
import { type AppBindings, type AppContext, github, organization, render, sameOrigin, viewerOf } from "../app";
import type { GitHub } from "../github/app";
import {
  editing,
  type FieldChange,
  type FieldKind,
  setAssignees,
  setFields,
  setLabels,
  setMilestone,
  setProjectFields,
  setStatus,
  setType,
} from "../github/issue-editing";
import {
  ADD_BLOCKED_BY,
  ADD_RELATED,
  ADD_SUB_ISSUE,
  ARTIFACT_TYPES,
  CLOSE_AS_DUPLICATE,
  CREATE_BRANCH,
  createArtifact,
  DELETE_ISSUE,
  deleteArtifact,
  find,
  MOVE_SUB_ISSUE,
  PIN,
  REMOVE_BLOCKED_BY,
  REMOVE_RELATED,
  REMOVE_SUB_ISSUE,
  transfer,
  UNLINK_BRANCH,
  UNPIN,
  updateArtifact,
} from "../github/issue-links";
import {
  ADD_REACTION,
  addComment,
  CLOSE,
  CLOSE_REASONS,
  DELETE_COMMENT,
  HIDE_COMMENT,
  HIDE_REASONS,
  LOCK,
  LOCK_REASONS,
  PIN_COMMENT,
  REACTION_CONTENTS,
  REMOVE_REACTION,
  REOPEN,
  SUBSCRIBE,
  UNHIDE_COMMENT,
  UNLOCK,
  UNPIN_COMMENT,
  UPDATE_COMMENT,
  UPDATE_ISSUE,
} from "../github/issue-writing";
import { issue } from "../github/issues";
import { issuePath, pullPath } from "../github/projects";
import { IssuePage } from "../pages/Issue";
import { track } from "../telemetry";

export const issues = new Hono<AppBindings>();

const REPOSITORY = /^[A-Za-z0-9._-]{1,100}$/;
const NODE_ID = /^[A-Za-z0-9_=-]{1,200}$/;
const COMMIT = /^[0-9a-f]{40,64}$/;
const KINDS = new Set(["single", "multi", "text", "number", "date", "iteration"]);

/** Each tie between this issue and another: the write, and which of the two goes where. */
const TIES = {
  "parent-set": {
    mutation: ADD_SUB_ISSUE,
    variables: (issue: string, other: string) => ({ parent: other, child: issue }),
  },
  "parent-remove": {
    mutation: REMOVE_SUB_ISSUE,
    variables: (issue: string, other: string) => ({ parent: other, child: issue }),
  },
  "sub-add": {
    mutation: ADD_SUB_ISSUE,
    variables: (issue: string, other: string) => ({ parent: issue, child: other }),
  },
  "sub-remove": {
    mutation: REMOVE_SUB_ISSUE,
    variables: (issue: string, other: string) => ({ parent: issue, child: other }),
  },
  "sub-move": {
    mutation: MOVE_SUB_ISSUE,
    variables: (issue: string, other: string, before?: string) => ({ parent: issue, child: other, before }),
  },
  "blocked-add": {
    mutation: ADD_BLOCKED_BY,
    variables: (issue: string, other: string) => ({ blocked: issue, blocking: other }),
  },
  "blocked-remove": {
    mutation: REMOVE_BLOCKED_BY,
    variables: (issue: string, other: string) => ({ blocked: issue, blocking: other }),
  },
  "blocking-add": {
    mutation: ADD_BLOCKED_BY,
    variables: (issue: string, other: string) => ({ blocked: other, blocking: issue }),
  },
  "blocking-remove": {
    mutation: REMOVE_BLOCKED_BY,
    variables: (issue: string, other: string) => ({ blocked: other, blocking: issue }),
  },
  "related-add": { mutation: ADD_RELATED, variables: (issue: string, other: string) => ({ issue, other }) },
  "related-remove": { mutation: REMOVE_RELATED, variables: (issue: string, other: string) => ({ issue, other }) },
  duplicate: { mutation: CLOSE_AS_DUPLICATE, variables: (issue: string, other: string) => ({ issue, of: other }) },
} as const;

/** The issue an address names, when the address is well formed. */
export function named(c: AppContext): { org: string; repo: string; number: number } | undefined {
  const org = organization(c);
  const repo = c.req.param("repo") ?? "";
  return org && REPOSITORY.test(repo) ? { org, repo, number: Number(c.req.param("number")) } : undefined;
}

issues.get("/orgs/:org/:repo/issues/:number{[0-9]+}", async (c) => {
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

/** The fields of a form whose value differs from what the page showed, as changes to write. */
function changedFields(form: FormData): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const id of form.getAll("field")) {
    const kind = form.get(`kind:${id}`);
    if (typeof id !== "string" || !NODE_ID.test(id) || typeof kind !== "string" || !KINDS.has(kind)) continue;
    const value = form
      .getAll(`value:${id}`)
      .filter((each): each is string => typeof each === "string" && each.trim() !== "")
      .map((each) => each.trim());
    if (value.join(",") === form.get(`was:${id}`)) continue;
    if (kind === "number" && value.some((each) => !Number.isFinite(Number(each)))) continue;
    changes.push({
      id,
      kind: kind === "iteration" ? "single" : (kind as FieldKind),
      iteration: kind === "iteration",
      value,
    });
  }
  return changes;
}

issues.post("/orgs/:org/:repo/issues/:number{[0-9]+}/edit", (c) => change(c));

/** A form's request, read and checked, for a page's own writes. */
export interface Asked {
  what: string;
  /** The id of the issue or pull request. */
  target: string;
  /** The repository's owner and name, for a write that goes by address. */
  at: { org: string; repo: string; number: number };
  client: GitHub;
  /** A value that is not blank. */
  text: (name: string) => string | undefined;
  /** One of a fixed set of words. */
  one: (name: string, allowed: string[]) => string | undefined;
  id: (name: string) => string | undefined;
  /** Every id sent under a name. */
  all: (name: string) => string[];
}

/** A page's own writes. It answers with where on the page to come back to, or nothing when the change is not its. */
export type Own = (asked: Asked) => Promise<{ anchor: string } | undefined>;

/**
 * Makes the one change a form on an issue's or a pull request's page asks for, then shows the page again.
 * A pull request's page passes the writes that are its own, which are tried before an issue's.
 */
export async function change(c: AppContext, own?: Own): Promise<Response> {
  const isPullRequest = own !== undefined;
  if (!sameOrigin(c)) return c.text("Cross-site request refused.", 403);
  const at = named(c);
  if (!at) return c.notFound();
  const form = await c.req.formData();
  const id = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" && NODE_ID.test(value) ? value : undefined;
  };
  const all = (name: string) =>
    form.getAll(name).filter((each): each is string => typeof each === "string" && NODE_ID.test(each));
  const ids = all("id");
  let handled: { anchor: string } | undefined;
  // Another page to show afterwards, when the issue has gone from this address.
  let to: string | undefined;
  const what = form.get("what");
  const target = id("issue");
  const client = github(c);
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
  };
  /** One of a fixed set of words, such as a reaction or a reason. */
  const one = (name: string, allowed: string[]) => {
    const value = form.get(name);
    return typeof value === "string" && allowed.includes(value) ? value : undefined;
  };
  const comment = id("id");
  // Where on the page to come back to.
  let anchor = comment && typeof what === "string" && what.startsWith("comment-") ? `#${comment}` : "";

  const artifactAt = { owner: at.org, name: at.repo, issue: at.number };
  const artifactNumber = Number(text("artifact")) || undefined;

  try {
    if (what === "project") {
      const project = id("project");
      const item = id("item");
      if (!project || !item) return c.text("The request names no project item.", 400);
      await setProjectFields(client, project, item, changedFields(form));
    } else if (what === "comment-edit" && comment && text("body")) {
      await client.graphql(UPDATE_COMMENT, { id: comment, body: text("body") });
    } else if (what === "comment-delete" && comment) {
      await client.graphql(DELETE_COMMENT, { id: comment });
      anchor = "";
    } else if (what === "comment-hide" && comment && one("reason", HIDE_REASONS)) {
      await client.graphql(HIDE_COMMENT, { id: comment, reason: one("reason", HIDE_REASONS) });
    } else if (what === "comment-unhide" && comment) await client.graphql(UNHIDE_COMMENT, { id: comment });
    else if (what === "comment-pin" && comment) await client.graphql(PIN_COMMENT, { id: comment });
    else if (what === "comment-unpin" && comment) await client.graphql(UNPIN_COMMENT, { id: comment });
    else if (what === "react" && id("subject") && one("content", REACTION_CONTENTS)) {
      const reaction = { subject: id("subject"), content: one("content", REACTION_CONTENTS) };
      await client.graphql(form.get("on") ? ADD_REACTION : REMOVE_REACTION, reaction);
      anchor = reaction.subject === target ? "" : `#${reaction.subject}`;
    } else if (what === "artifact-add" && one("type", ARTIFACT_TYPES) && text("name")) {
      const artifact = { type: one("type", ARTIFACT_TYPES) ?? "", name: text("name") ?? "", body: text("body") ?? "" };
      await createArtifact(client, artifactAt, artifact);
    } else if (what === "artifact-edit" && artifactNumber && text("name")) {
      await updateArtifact(client, artifactAt, artifactNumber, { name: text("name") ?? "", body: text("body") ?? "" });
    } else if (what === "artifact-delete" && artifactNumber) await deleteArtifact(client, artifactAt, artifactNumber);
    else if (!target) return c.text("The request names no issue.", 400);
    else if (
      own &&
      typeof what === "string" &&
      // biome-ignore lint/suspicious/noAssignInExpressions: the answer is both the test and the result.
      (handled = await own({ what, target, at, client, text, one, id, all }))
    ) {
      anchor = handled.anchor;
    } else if (typeof what === "string" && what in TIES) {
      // The other issue comes as an id from a button, or as words someone typed.
      const other = id("other") ?? (await find(client, text("named") ?? "", at.org, at.repo));
      if (!other) return c.text("No issue by that name was found.", 400);
      const tie = TIES[what as keyof typeof TIES];
      await client.graphql(tie.mutation, tie.variables(target, other, id("before")));
    } else if (what === "comment" && text("body")) {
      const added = await addComment(client, target, text("body") ?? "");
      anchor = added ? `#${added}` : "";
    } else if (what === "title" && text("title")) {
      await client.graphql(UPDATE_ISSUE, { input: { id: target, title: text("title") } });
    } else if (what === "body") {
      await client.graphql(UPDATE_ISSUE, { input: { id: target, body: text("body") ?? "" } });
    } else if (what === "close" && one("reason", CLOSE_REASONS)) {
      await client.graphql(CLOSE, { issue: target, reason: one("reason", CLOSE_REASONS) });
    } else if (what === "reopen") await client.graphql(REOPEN, { issue: target });
    else if (what === "lock") await client.graphql(LOCK, { id: target, reason: one("reason", LOCK_REASONS) ?? null });
    else if (what === "pin") await client.graphql(PIN, { issue: target });
    else if (what === "unpin") await client.graphql(UNPIN, { issue: target });
    else if (what === "branch-add" && COMMIT.test(text("head") ?? "")) {
      await client.graphql(CREATE_BRANCH, { issue: target, from: text("head"), name: text("name")?.trim() ?? null });
    } else if (what === "branch-remove" && id("branch")) await client.graphql(UNLINK_BRANCH, { branch: id("branch") });
    else if (what === "transfer" && text("named")) {
      to = await transfer(client, target, text("named") ?? "", at.org);
      if (!to) return c.text("No repository by that name was found.", 400);
    } else if (what === "delete") {
      await client.graphql(DELETE_ISSUE, { issue: target });
      to = "/issues";
    } else if (what === "unlock") await client.graphql(UNLOCK, { id: target });
    else if (what === "subscribe" && one("state", ["SUBSCRIBED", "UNSUBSCRIBED"])) {
      await client.graphql(SUBSCRIBE, { id: target, state: one("state", ["SUBSCRIBED", "UNSUBSCRIBED"]) });
    } else if (what === "assignees") await setAssignees(client, target, ids);
    else if (what === "labels") await setLabels(client, target, ids);
    else if (what === "milestone") await setMilestone(client, target, ids[0]);
    else if (what === "type") await setType(client, target, ids[0]);
    else if (what === "status") {
      // A status can be changed but not taken away.
      if (ids[0]) await setStatus(client, target, ids[0]);
    } else if (what === "fields") {
      const changes = changedFields(form);
      if (changes.length > 0) await setFields(client, target, changes);
    } else return c.text("The request names nothing to change.", 400);
  } catch (error) {
    return c.text(`GitHub did not make the change: ${error instanceof Error ? error.message : "unknown error"}`, 502);
  }
  track(c, isPullRequest ? "pull request edited" : "issue edited", { what: String(what) });
  return c.redirect(to ?? `${(isPullRequest ? pullPath : issuePath)(at.org, at.repo, at.number)}${anchor}`, 303);
}
