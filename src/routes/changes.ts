/** The changes a form on an issue's or a pull request's page can ask for, and the one route that makes them. */

import { type AppContext, github, sameOrigin } from "../app";
import { COMMIT, fields, NODE_ID, repositoryOf } from "../forms";
import type { GitHub } from "../github/app";
import {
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
  PULL_ARTIFACT_NAME,
  PULL_ARTIFACT_TYPES,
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
import { issuePath, pullPath } from "../github/projects";
import { crossSite, refused, unusable } from "../problems";
import { track } from "../telemetry";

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

/** The issue or pull request an address names, when the address is well formed. */
export function named(c: AppContext): { org: string; repo: string; number: number } | undefined {
  const at = repositoryOf(c);
  return at && { ...at, number: Number(c.req.param("number")) };
}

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

/** A form's request, read and checked. */
export interface Asked {
  what: string;
  /** The id of the issue or pull request. */
  target: string;
  /** The repository's owner and name, for a write that goes by address. */
  at: { org: string; repo: string; number: number };
  /** Whether the page is a pull request's. */
  pull: boolean;
  client: GitHub;
  /** The form itself, for fields whose names are made from ids. */
  form: FormData;
  /** A value that is not blank. */
  text: (name: string) => string | undefined;
  /** One of a fixed set of words. */
  one: <Word extends string>(name: string, allowed: readonly Word[]) => Word | undefined;
  id: (name: string) => string | undefined;
  /** Every id sent under a name. */
  all: (name: string) => string[];
}

/** Where to go once a change is made: a place on the page, or another page when this one has gone. */
export interface Done {
  anchor?: string;
  to?: string;
}

/** One group of changes. It answers nothing when the change is not one of its own. */
export type Changes = (asked: Asked) => Promise<Done | undefined>;

/** A request that cannot be carried out as it was sent. */
class Unusable extends Error {}

/** Changes to what hangs off the page rather than the issue itself, which need no issue id. */
async function attached(asked: Omit<Asked, "target">): Promise<Done | undefined> {
  const { what, at, pull, client, form, text, one, id } = asked;
  const comment = id("id");
  const body = text("body");
  const here = { anchor: comment ? `#${comment}` : "" };
  const kept = { owner: at.org, name: at.repo, issue: at.number, pull };
  const name = text("name")?.trim();
  const number = Number(text("artifact")) || undefined;
  switch (what) {
    case "project": {
      const project = id("project");
      const item = id("item");
      if (!project || !item) throw new Unusable("The request names no project item.");
      await setProjectFields(client, project, item, changedFields(form));
      return {};
    }
    case "comment-edit":
      if (!comment || !body) return undefined;
      await client.graphql(UPDATE_COMMENT, { id: comment, body });
      return here;
    case "comment-delete":
      if (!comment) return undefined;
      await client.graphql(DELETE_COMMENT, { id: comment });
      return {};
    case "comment-hide": {
      const reason = one("reason", HIDE_REASONS);
      if (!comment || !reason) return undefined;
      await client.graphql(HIDE_COMMENT, { id: comment, reason });
      return here;
    }
    case "comment-unhide":
      if (!comment) return undefined;
      await client.graphql(UNHIDE_COMMENT, { id: comment });
      return here;
    case "comment-pin":
      if (!comment) return undefined;
      await client.graphql(PIN_COMMENT, { id: comment });
      return here;
    case "comment-unpin":
      if (!comment) return undefined;
      await client.graphql(UNPIN_COMMENT, { id: comment });
      return here;
    case "react": {
      const subject = id("subject");
      const content = one("content", REACTION_CONTENTS);
      if (!subject || !content) return undefined;
      await client.graphql(form.get("on") ? ADD_REACTION : REMOVE_REACTION, { subject, content });
      // A reaction to the description has no place of its own to come back to.
      return { anchor: subject === id("issue") ? "" : `#${subject}` };
    }
    case "artifact-add": {
      const type = one("type", pull ? PULL_ARTIFACT_TYPES : ARTIFACT_TYPES);
      if (!type || !name) return undefined;
      if (pull && !PULL_ARTIFACT_NAME.test(name)) throw new Unusable("GitHub does not allow that name.");
      const made = await createArtifact(client, kept, { type, name, body: body ?? "" });
      // The new artifact's own page, when GitHub says which it is.
      return made ? { to: `${(pull ? pullPath : issuePath)(at.org, at.repo, at.number)}/artifacts/${made}` } : {};
    }
    case "artifact-edit":
      if (!number || !name) return undefined;
      await updateArtifact(client, kept, number, { name, body: body ?? "" });
      return { to: `${(pull ? pullPath : issuePath)(at.org, at.repo, at.number)}/artifacts/${number}` };
    case "artifact-delete":
      if (!number) return undefined;
      await deleteArtifact(client, kept, number);
      return {};
    default:
      return undefined;
  }
}

/** Changes to an issue. A pull request's page falls back on these for what the two share. */
async function ofIssue(asked: Asked): Promise<Done | undefined> {
  const { what, target, at, client, form, text, one, id, all } = asked;
  const ids = all("id");
  const body = text("body");
  if (what in TIES) {
    // The other issue comes as an id from a button, or as words someone typed.
    const other = id("other") ?? (await find(client, text("named") ?? "", at.org, at.repo));
    if (!other) throw new Unusable("No issue by that name was found.");
    const tie = TIES[what as keyof typeof TIES];
    await client.graphql(tie.mutation, tie.variables(target, other, id("before")));
    return {};
  }
  switch (what) {
    case "comment": {
      if (!body) return undefined;
      const added = await addComment(client, target, body);
      return { anchor: added ? `#${added}` : "" };
    }
    case "title":
      if (!text("title")) return undefined;
      await client.graphql(UPDATE_ISSUE, { input: { id: target, title: text("title") } });
      return {};
    case "body":
      await client.graphql(UPDATE_ISSUE, { input: { id: target, body: body ?? "" } });
      return {};
    case "close": {
      const reason = one("reason", CLOSE_REASONS);
      if (!reason) return undefined;
      await client.graphql(CLOSE, { issue: target, reason });
      return {};
    }
    case "reopen":
      await client.graphql(REOPEN, { issue: target });
      return {};
    case "lock":
      await client.graphql(LOCK, { id: target, reason: one("reason", LOCK_REASONS) ?? null });
      return {};
    case "unlock":
      await client.graphql(UNLOCK, { id: target });
      return {};
    case "pin":
      await client.graphql(PIN, { issue: target });
      return {};
    case "unpin":
      await client.graphql(UNPIN, { issue: target });
      return {};
    case "subscribe": {
      const state = one("state", ["SUBSCRIBED", "UNSUBSCRIBED"]);
      if (!state) return undefined;
      await client.graphql(SUBSCRIBE, { id: target, state });
      return {};
    }
    case "branch-add": {
      const head = text("head");
      if (!head || !COMMIT.test(head)) return undefined;
      await client.graphql(CREATE_BRANCH, { issue: target, from: head, name: text("name")?.trim() ?? null });
      return {};
    }
    case "branch-remove": {
      const branch = id("branch");
      if (!branch) return undefined;
      await client.graphql(UNLINK_BRANCH, { branch });
      return {};
    }
    case "transfer": {
      if (!text("named")) return undefined;
      const to = await transfer(client, target, text("named") ?? "", at.org);
      if (!to) throw new Unusable("No repository by that name was found.");
      return { to };
    }
    case "delete":
      await client.graphql(DELETE_ISSUE, { issue: target });
      return { to: "/issues" };
    case "assignees":
      await setAssignees(client, target, ids);
      return {};
    case "labels":
      await setLabels(client, target, ids);
      return {};
    case "milestone":
      await setMilestone(client, target, ids[0]);
      return {};
    case "type":
      await setType(client, target, ids[0]);
      return {};
    case "status":
      // A status can be changed but not taken away.
      if (ids[0]) await setStatus(client, target, ids[0]);
      return {};
    case "fields": {
      const changes = changedFields(form);
      if (changes.length > 0) await setFields(client, target, changes);
      return {};
    }
    default:
      return undefined;
  }
}

/**
 * Makes the one change a form on an issue's or a pull request's page asks for, then shows the page again.
 * A pull request's page passes the changes that are its own, which are tried before an issue's.
 */
export async function change(c: AppContext, own?: Changes): Promise<Response> {
  const pull = own !== undefined;
  if (!sameOrigin(c)) return crossSite(c);
  const at = named(c);
  if (!at) return c.notFound();
  const { form, text, one, id, ids: all } = await fields(c);
  const what = text("what") ?? "";
  const asked = { what, at, pull, client: github(c), form, text, one, id, all };
  const target = id("issue");
  let done: Done | undefined;
  try {
    done = await attached(asked);
    if (!done) {
      if (!target) return unusable(c, "The request names no issue.");
      done = (await own?.({ ...asked, target })) ?? (await ofIssue({ ...asked, target }));
    }
  } catch (error) {
    return error instanceof Unusable ? unusable(c, error.message) : refused(c, error);
  }
  if (!done) return unusable(c, "The request names nothing to change.");
  track(c, pull ? "pull request edited" : "issue edited", { what });
  return c.redirect(done.to ?? `${(pull ? pullPath : issuePath)(at.org, at.repo, at.number)}${done.anchor ?? ""}`, 303);
}
