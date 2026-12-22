/** An organization's projects, their boards, and moving a card. */

import { Hono } from "hono";
import { type AppBindings, github, organization, render, sameOrigin, viewerOf } from "../app";
import { Projects, setOption } from "../github/projects";
import { BoardPage } from "../pages/Board";
import { ProjectsPage } from "../pages/Projects";
import { track } from "../telemetry";

export const projects = new Hono<AppBindings>();

projects.get("/orgs/:org/projects", async (c) => {
  const org = organization(c);
  const list = org && (await new Projects(github(c), org).list());
  if (!org || !list) return c.notFound();
  track(c, "projects viewed", { projects: list.length });
  return render(c, <ProjectsPage organization={org} projects={list} viewer={viewerOf(c)} />);
});

projects.get("/orgs/:org/projects/:number{[0-9]+}", async (c) => {
  const org = organization(c);
  const board = org && (await new Projects(github(c), org).board(Number(c.req.param("number")), c.env.BOARD_FIELD));
  if (!org || !board) return c.notFound();
  track(c, "board viewed", { cards: board.columns.reduce((total, column) => total + column.cards.length, 0) });
  return render(c, <BoardPage organization={org} board={board} viewer={viewerOf(c)} />);
});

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
  await setOption(github(c), projectId, itemId, fieldId, optionId);
  track(c, "card moved", { cleared: optionId === "" });
  return c.json({ ok: true });
});
