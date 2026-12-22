/** Choosing an organization, and an organization's dashboard. */

import { Hono } from "hono";
import { type AppBindings, github, organization, render, viewerOf } from "../app";
import { organizations as listOrganizations } from "../github/organizations";
import { Projects } from "../github/projects";
import { work } from "../github/work";
import { DashboardPage } from "../pages/Dashboard";
import { OrganizationsPage } from "../pages/Organizations";
import { track } from "../telemetry";

export const organizations = new Hono<AppBindings>();

// The home page goes straight to the organization when there is only one.
organizations.get("/", async (c) => {
  if (!c.get("session")) return c.redirect(`/orgs/${c.env.GITHUB_ORG}`);
  const list = await listOrganizations(github(c));
  const [only, ...others] = list;
  if (only && others.length === 0) return c.redirect(`/orgs/${only.login}`);
  return render(c, <OrganizationsPage organizations={list} viewer={viewerOf(c)} />);
});

organizations.get("/orgs", async (c) => {
  const list = c.get("session")
    ? await listOrganizations(github(c))
    : [{ login: c.env.GITHUB_ORG, avatarUrl: `https://github.com/${c.env.GITHUB_ORG}.png?size=48` }];
  return render(c, <OrganizationsPage organizations={list} viewer={viewerOf(c)} />);
});

organizations.get("/orgs/:org", async (c) => {
  const org = organization(c);
  if (!org) return c.notFound();
  const client = github(c);
  const [projects, lists] = await Promise.all([
    new Projects(client, org).list(),
    work(client, org, Boolean(c.get("session"))),
  ]);
  if (!projects) return c.notFound();
  track(c, "dashboard viewed", { projects: projects.length, pull_requests: lists.pullRequests.total });
  return render(c, <DashboardPage organization={org} projects={projects} work={lists} viewer={viewerOf(c)} />);
});
