/** A person's or an organization's page. */

import { Hono } from "hono";
import { type AppBindings, github, organization, render, scopeOf, viewerOf } from "../app";
import { profile } from "../github/profiles";
import { work, workOf } from "../github/work";
import { ProfilePage } from "../pages/Profile";
import { track } from "../telemetry";

export const profiles = new Hono<AppBindings>();

// This goes last among the routes: every other one-part address is a section of the site.
profiles.get("/:org", async (c) => {
  const login = organization(c);
  if (!login) return c.notFound();
  const client = github(c);
  const found = await profile(client, login);
  if (!found) return c.notFound();
  const { selected } = await scopeOf(c);
  const person = found.kind === "person";
  // A person's work is looked for in the organizations the pages show. An organization's is its own.
  const lists = await (person ? workOf(client, selected, found.login) : work(client, [found.login]));
  track(c, "profile viewed", { kind: found.kind });
  return render(
    c,
    <ProfilePage profile={found} work={lists} several={person && selected.length > 1} viewer={await viewerOf(c)} />,
  );
});
