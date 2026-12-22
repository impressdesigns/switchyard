/** The dashboard, and choosing which organizations the pages show. */

import { Hono } from "hono";
import {
  type AppBindings,
  chooseOrganizations,
  github,
  localPath,
  render,
  sameOrigin,
  scopeOf,
  viewerOf,
} from "../app";
import { projectsAcross } from "../github/projects";
import { work } from "../github/work";
import { DashboardPage } from "../pages/Dashboard";
import { track } from "../telemetry";

export const dashboard = new Hono<AppBindings>();

dashboard.get("/", async (c) => {
  const { selected } = await scopeOf(c);
  const client = github(c);
  const [projects, lists] = await Promise.all([
    projectsAcross(client, selected),
    work(client, selected, Boolean(c.get("session"))),
  ]);
  track(c, "dashboard viewed", { organizations: selected.length, pull_requests: lists.pullRequests.total });
  return render(c, <DashboardPage projects={projects} work={lists} viewer={await viewerOf(c)} />);
});

// The header's organization filter posts here. The choice is the browser's own.
dashboard.post("/organizations", async (c) => {
  if (!sameOrigin(c)) return c.text("Cross-site request refused.", 403);
  const form = await c.req.formData();
  chooseOrganizations(
    c,
    form.getAll("organization").filter((value): value is string => typeof value === "string"),
  );
  const returnTo = form.get("return_to");
  return c.redirect(localPath(typeof returnTo === "string" ? returnTo : undefined), 303);
});

// Addresses from before the organization filter.
dashboard.get("/orgs", (c) => c.redirect("/"));
dashboard.get("/orgs/:org", (c) => c.redirect("/"));
dashboard.get("/orgs/:org/projects", (c) => c.redirect("/projects"));
