/** An organization's projects, each with its saved views, and moving a card. */

import { Hono } from "hono";
import { type AppBindings, type AppContext, github, organization, render, sameOrigin, scopeOf, viewerOf } from "../app";
import { setProjectFields } from "../github/issue-editing";
import {
  arrange,
  type Choice,
  columnable,
  datable,
  items,
  LAYOUTS,
  type Layout,
  type Project,
  project,
  type View,
} from "../github/project-views";
import { projectsAcross } from "../github/projects";
import { ProjectPage } from "../pages/Project";
import { ProjectsPage } from "../pages/Projects";
import { track } from "../telemetry";

export const projects = new Hono<AppBindings>();

projects.get("/projects", async (c) => {
  const { selected } = await scopeOf(c);
  const list = await projectsAcross(github(c), selected);
  track(c, "projects viewed", { organizations: selected.length });
  return render(c, <ProjectsPage projects={list} viewer={await viewerOf(c)} />);
});

// The longest filter taken from an address.
const LONGEST_FILTER = 500;

/** A saved view's settings, with each one the address names put in its place. */
function choose(c: AppContext, found: Project, view: View | undefined): Choice {
  const named = new Set(found.fields.map((field) => field.name));
  /** A field named in the address: nothing when the address does not say, and no field when it names none. */
  const field = (name: string, saved: string | undefined): string | undefined => {
    const asked = c.req.query(name);
    if (asked === undefined) return saved;
    return named.has(asked) ? asked : undefined;
  };
  const columns = columnable(found);
  const column =
    field("columns", view?.columns) ??
    columns.find((each) => each.name === c.env.BOARD_FIELD)?.name ??
    columns.find((each) => each.dataType === "SINGLE_SELECT")?.name;
  const asked = c.req.query("layout") as Layout | undefined;
  const wanted = asked && LAYOUTS.includes(asked) ? asked : (view?.layout ?? "table");
  // GitHub does not say which dates a saved roadmap uses, so it starts from the first date fields.
  const dates = datable(found);
  const start = field("start", (dates.find((each) => each.dataType === "DATE") ?? dates[0])?.name);
  const end = field("end", dates.filter((each) => each.dataType === "DATE")[1]?.name);
  // A board needs a field to take its columns from, and a roadmap one to take its days from.
  const layout = (wanted === "board" && !column) || (wanted === "roadmap" && !start) ? "table" : wanted;
  const sort = c.req.query("sort");
  return {
    layout,
    start,
    end: end === start ? undefined : end,
    filter: (c.req.query("q") ?? view?.filter ?? "").slice(0, LONGEST_FILTER),
    group: field("group", view?.group),
    columns: column ?? "",
    sort:
      sort === undefined
        ? (view?.sort ?? [])
        : named.has(sort)
          ? [{ field: sort, descending: c.req.query("desc") === "1" }]
          : [],
    slice: field("slice", undefined),
    only: c.req.query("only"),
    archived: c.req.query("archived") === "1",
  };
}

async function show(c: AppContext): Promise<Response> {
  const org = organization(c);
  const number = Number(c.req.param("number"));
  const found = org && (await project(github(c), org, number));
  if (!org || !found) return c.notFound();
  const asked = c.req.param("view");
  const view = asked ? found.views.find((each) => each.number === Number(asked)) : found.views[0];
  if (asked && !view) return c.notFound();

  const choice = choose(c, found, view);
  const list = await items(github(c), org, number, choice.filter, choice.archived);
  const arranged = arrange(found, list, choice);
  track(c, "project viewed", { layout: choice.layout, items: arranged.total });
  return render(
    c,
    <ProjectPage
      organization={org}
      project={found}
      view={view}
      choice={choice}
      arranged={arranged}
      viewer={await viewerOf(c)}
      path={c.req.path}
      query={new URL(c.req.url).searchParams}
      today={new Date().toISOString().slice(0, 10)}
    />,
  );
}

projects.get("/orgs/:org/projects/:number{[0-9]+}", show);
projects.get("/orgs/:org/projects/:number{[0-9]+}/views/:view{[0-9]+}", show);

const NODE_ID = /^[A-Za-z0-9_-]{1,100}$/;

projects.post("/items/:id/move", async (c) => {
  // A write must come from this site's own pages.
  if (!sameOrigin(c)) return c.json({ error: "Cross-site request refused." }, 403);

  const itemId = c.req.param("id");
  const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const { projectId, fieldId, optionId } = body;
  const isId = (value: unknown): value is string => typeof value === "string" && NODE_ID.test(value);
  if (!isId(itemId) || !isId(projectId) || !isId(fieldId) || !(optionId === "" || isId(optionId))) {
    return c.json({ error: "Expected an item, a projectId, a fieldId and an optionId." }, 400);
  }
  // An empty option clears the value.
  const change = {
    id: fieldId,
    kind: "single" as const,
    iteration: body.iteration === true,
    value: optionId === "" ? [] : [optionId],
  };
  await setProjectFields(github(c), projectId, itemId, [change]);
  track(c, "card moved", { cleared: optionId === "" });
  return c.json({ ok: true });
});
