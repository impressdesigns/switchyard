/** A repository's labels and its milestones: listing them, and changing them. */

import { Hono } from "hono";
import { type AppBindings, type AppContext, github, organization, render, sameOrigin, viewerOf } from "../app";
import { GitHubError } from "../github/app";
import {
  canManage,
  createLabel,
  createMilestone,
  deleteLabel,
  deleteMilestone,
  labels,
  milestones,
  updateLabel,
  updateMilestone,
} from "../github/labels";
import { LabelsPage, MilestonesPage } from "../pages/Labels";
import { track } from "../telemetry";

export const labelRoutes = new Hono<AppBindings>();

const REPOSITORY = /^[A-Za-z0-9._-]{1,100}$/;
const COLOR = /^#?([0-9a-fA-F]{6})$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// The longest name or description taken from a form.
const LONGEST = 1000;

function repositoryOf(c: AppContext): { org: string; repo: string } | undefined {
  const org = organization(c);
  const repo = c.req.param("repo") ?? "";
  return org && REPOSITORY.test(repo) ? { org, repo } : undefined;
}

/** Reads a page's list, or says there is no such repository for this person. */
async function show<T>(c: AppContext, read: (org: string, repo: string) => Promise<T>) {
  const at = repositoryOf(c);
  if (!at) return undefined;
  try {
    const [list, canEdit] = await Promise.all([read(at.org, at.repo), canManage(github(c), at.org, at.repo)]);
    return { organization: at.org, repository: at.repo, list, canEdit, viewer: await viewerOf(c), path: c.req.path };
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) return undefined;
    throw error;
  }
}

labelRoutes.get("/orgs/:org/:repo/labels", async (c) => {
  const found = await show(c, (org, repo) => labels(github(c), org, repo));
  if (!found) return c.notFound();
  const { list, ...page } = found;
  return render(c, <LabelsPage labels={list} {...page} />);
});

labelRoutes.get("/orgs/:org/:repo/milestones", async (c) => {
  const found = await show(c, (org, repo) => milestones(github(c), org, repo));
  if (!found) return c.notFound();
  const { list, ...page } = found;
  return render(c, <MilestonesPage milestones={list} {...page} />);
});

/** One change to a repository, from a form on one of its pages, and back to that page. */
async function change(
  c: AppContext,
  write: (at: { org: string; repo: string }, text: (name: string) => string) => Promise<boolean>,
): Promise<Response> {
  if (!sameOrigin(c)) return c.text("Cross-site request refused.", 403);
  const at = repositoryOf(c);
  if (!at) return c.notFound();
  const form = await c.req.formData();
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim().slice(0, LONGEST) : "";
  };
  try {
    if (!(await write(at, text))) return c.text("The request names nothing to change.", 400);
  } catch (error) {
    return c.text(`GitHub did not make the change: ${error instanceof Error ? error.message : "unknown error"}`, 502);
  }
  track(c, "repository edited", { what: text("what") });
  return c.redirect(c.req.path, 303);
}

labelRoutes.post("/orgs/:org/:repo/labels", (c) =>
  change(c, async ({ org, repo }, text) => {
    const what = text("what");
    const color = COLOR.exec(text("color"))?.[1];
    const label = { name: text("name"), color: color ?? "", description: text("description") };
    if (what === "delete" && text("was")) await deleteLabel(github(c), org, repo, text("was"));
    else if (!label.name || !color) return false;
    else if (what === "create") await createLabel(github(c), org, repo, label);
    else if (what === "update" && text("was")) await updateLabel(github(c), org, repo, text("was"), label);
    else return false;
    return true;
  }),
);

labelRoutes.post("/orgs/:org/:repo/milestones", (c) =>
  change(c, async ({ org, repo }, text) => {
    const what = text("what");
    const number = Number(text("number"));
    const known = Number.isInteger(number) && number > 0;
    const due = text("due");
    if (due && !DAY.test(due)) return false;
    const milestone = { title: text("title"), description: text("description"), due: due || null };
    if (what === "create" && milestone.title) await createMilestone(github(c), org, repo, milestone);
    else if (!known) return false;
    else if (what === "update" && milestone.title) await updateMilestone(github(c), org, repo, number, milestone);
    else if (what === "close" || what === "reopen")
      await updateMilestone(github(c), org, repo, number, { closed: what === "close" });
    else if (what === "delete") await deleteMilestone(github(c), org, repo, number);
    else return false;
    return true;
  }),
);
