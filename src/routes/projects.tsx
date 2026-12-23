/** An organization's projects, each with its saved views, and moving a card. */

import { Hono } from "hono";
import {
  type AppBindings,
  type AppContext,
  github,
  localPath,
  organization,
  render,
  sameOrigin,
  scopeOf,
  viewerOf,
} from "../app";
import { fields, NODE_ID } from "../forms";
import { setFields, setProjectFields } from "../github/issue-editing";
import { addItem, changeItems, createView, deleteView, ITEM_KINDS, updateView } from "../github/project-editing";
import { overview } from "../github/project-overview";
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
import { ProjectOverviewPage } from "../pages/ProjectOverview";
import { ProjectsPage } from "../pages/Projects";
import { crossSite, refused, unusable } from "../problems";
import { track } from "../telemetry";

export const projects = new Hono<AppBindings>();

projects.get("/projects", async (c) => {
  const { selected } = await scopeOf(c);
  const list = await projectsAcross(github(c), selected);
  track(c, "projects viewed", { organizations: selected.length });
  return render(c, <ProjectsPage projects={list} viewer={await viewerOf(c)} />);
});

projects.get("/:org/projects", async (c) => {
  const org = organization(c);
  if (!org) return c.notFound();
  const list = await projectsAcross(github(c), [org]);
  track(c, "projects viewed", { organizations: 1 });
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

projects.get("/:org/projects/:number{[0-9]+}", show);
projects.get("/:org/projects/:number{[0-9]+}/views", show);
projects.get("/:org/projects/:number{[0-9]+}/views/:view{[0-9]+}", show);

projects.get("/:org/projects/:number{[0-9]+}/overview", async (c) => {
  const org = organization(c);
  const number = Number(c.req.param("number"));
  const found = org && (await project(github(c), org, number));
  if (!org || !found) return c.notFound();
  const list = await items(github(c), org, number, "");
  const summary = overview(
    found,
    list,
    { by: c.req.query("by"), started: c.req.query("started"), status: c.env.BOARD_FIELD },
    new Date(),
  );
  track(c, "project overview viewed", { grouped: summary.by !== undefined });
  return render(
    c,
    <ProjectOverviewPage
      organization={org}
      project={found}
      overview={summary}
      viewer={await viewerOf(c)}
      path={c.req.path}
      query={new URL(c.req.url).searchParams}
    />,
  );
});

// Giving an item another of a field's choices from the overview: an issue field on the issue, a project's own on the item.
projects.post("/:org/projects/:number{[0-9]+}/overview", async (c) => {
  if (!sameOrigin(c)) return crossSite(c);
  const org = organization(c);
  const { text, id } = await fields(c);
  const item = id("item");
  const value = id("value");
  const found = org && (await project(github(c), org, Number(c.req.param("number"))));
  if (!org || !found) return c.notFound();
  const field = found.fields.find((each) => each.name === text("by"));
  const edit = field?.edit;
  if (!item || !value || !field || edit?.kind !== "single" || !edit.options.some((option) => option.id === value)) {
    return unusable(c, "The request names no item, field or choice of this project.");
  }
  const content = id("content");
  try {
    if (edit.issueField) {
      if (!content) return unusable(c, "The request names no issue.");
      await setFields(github(c), content, [{ id: edit.issueField, kind: "single", value: [value] }]);
    } else {
      await setProjectFields(github(c), found.id, item, [
        { id: field.id, kind: "single", iteration: edit.iteration, value: [value] },
      ]);
    }
  } catch (error) {
    return refused(c, error);
  }
  track(c, "project edited", { what: "overview field" });
  const home = `${c.req.path}`;
  const back = localPath(text("back"));
  return c.redirect(`${back.startsWith(home) ? back : home}#${item}`, 303);
});

const VALUE_KINDS = ["single", "text", "number", "date"] as const;
// The longest text taken for a field's value.
const LONGEST_TEXT = 1000;

// Adding to a project, and archiving, restoring or removing the items ticked in its table.
projects.post("/:org/projects/:number{[0-9]+}/items", async (c) => {
  if (!sameOrigin(c)) return crossSite(c);
  const org = organization(c);
  const { text, one, id, ids } = await fields(c);
  const project = id("project");
  const what = one("what", ["add", ...ITEM_KINDS]);
  const named = text("named")?.trim();
  if (!org || !project) return unusable(c, "The request names no project.");
  try {
    if (what === "add" && named) await addItem(github(c), project, org, named);
    else if (what && what !== "add") await changeItems(github(c), project, ids("item"), what);
    else return unusable(c, "The request names nothing to change.");
  } catch (error) {
    return refused(c, error);
  }
  track(c, "project edited", { what: what ?? "" });
  const home = `/${org}/projects/${c.req.param("number")}`;
  const back = localPath(text("back"));
  return c.redirect(back.startsWith(home) ? back : home, 303);
});

// Saving what is on show to its view, as a new view, or deleting the view.
projects.post("/:org/projects/:number{[0-9]+}/views", async (c) => {
  if (!sameOrigin(c)) return crossSite(c);
  const org = organization(c);
  const { text, one, id } = await fields(c);
  const project = id("project");
  const view = id("view");
  const what = one("what", ["save", "new", "delete"]);
  const layout = one("layout", LAYOUTS);
  const settings = { name: text("name")?.trim(), layout, filter: (text("filter") ?? "").slice(0, LONGEST_FILTER) };
  const { name } = settings;
  const home = `/${org}/projects/${c.req.param("number")}`;
  let to = home;
  if (!org || !project) return unusable(c, "The request names no project.");
  try {
    if (what === "save" && view && name) {
      await updateView(github(c), view, settings);
      to = `${home}/views/${Number(text("number")) || ""}`;
    } else if (what === "new" && name && layout) {
      const number = await createView(github(c), project, { ...settings, name, layout });
      if (number) to = `${home}/views/${number}`;
    } else if (what === "delete" && view) await deleteView(github(c), view);
    else return unusable(c, "The request names nothing to change.");
  } catch (error) {
    return refused(c, error);
  }
  track(c, "project edited", { what: `view ${what}` });
  return c.redirect(to, 303);
});

// Changing one field's value from its cell: a project's own field on the item, an issue field on the issue.
projects.post("/items/:id/field", async (c) => {
  if (!sameOrigin(c)) return c.json({ error: "Cross-site request refused." }, 403);
  const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const isId = (value: unknown): value is string => typeof value === "string" && NODE_ID.test(value);
  const item = c.req.param("id");
  const { projectId, fieldId, issue, value } = body;
  const kind = VALUE_KINDS.find((each) => each === body.kind);
  const fine =
    typeof value === "string" &&
    value.length <= LONGEST_TEXT &&
    (kind !== "number" || value === "" || Number.isFinite(Number(value))) &&
    (kind !== "date" || value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value)) &&
    (kind !== "single" || value === "" || isId(value));
  if (!isId(item) || !isId(projectId) || !isId(fieldId) || !kind || !fine || !(issue === undefined || isId(issue))) {
    return c.json({ error: "Expected an item, a projectId, a fieldId, a kind and a value." }, 400);
  }
  const change = { id: fieldId, kind, iteration: body.iteration === true, value: value === "" ? [] : [value] };
  try {
    if (issue) await setFields(github(c), issue, [change]);
    else await setProjectFields(github(c), projectId, item, [change]);
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "GitHub refused the change." }, 502);
  }
  track(c, "project edited", { what: "field" });
  return c.json({ ok: true });
});
