/** One issue's page, and changing what its side column holds. */

import { Hono } from "hono";
import { type AppBindings, type AppContext, github, organization, render, sameOrigin, viewerOf } from "../app";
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
import { issue } from "../github/issues";
import { issuePath } from "../github/projects";
import { IssuePage } from "../pages/Issue";
import { track } from "../telemetry";

export const issues = new Hono<AppBindings>();

const REPOSITORY = /^[A-Za-z0-9._-]{1,100}$/;
const NODE_ID = /^[A-Za-z0-9_=-]{1,200}$/;
const KINDS = new Set(["single", "multi", "text", "number", "date", "iteration"]);

/** The issue an address names, when the address is well formed. */
function named(c: AppContext): { org: string; repo: string; number: number } | undefined {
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

issues.post("/orgs/:org/:repo/issues/:number{[0-9]+}/edit", async (c) => {
  if (!sameOrigin(c)) return c.text("Cross-site request refused.", 403);
  const at = named(c);
  if (!at) return c.notFound();
  const form = await c.req.formData();
  const id = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" && NODE_ID.test(value) ? value : undefined;
  };
  const ids = form.getAll("id").filter((each): each is string => typeof each === "string" && NODE_ID.test(each));
  const what = form.get("what");
  const target = id("issue");
  const client = github(c);

  try {
    if (what === "project") {
      const project = id("project");
      const item = id("item");
      if (!project || !item) return c.text("The request names no project item.", 400);
      await setProjectFields(client, project, item, changedFields(form));
    } else if (!target) return c.text("The request names no issue.", 400);
    else if (what === "assignees") await setAssignees(client, target, ids);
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
  track(c, "issue edited", { what: String(what) });
  return c.redirect(issuePath(at.org, at.repo, at.number), 303);
});
