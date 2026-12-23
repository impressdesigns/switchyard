/** The lists of issues and of pull requests across the chosen organizations, and opening a new issue. */

import { Hono } from "hono";
import { type AppBindings, type AppContext, github, render, sameOrigin, scopeOf, viewerOf } from "../app";
import { fields, NODE_ID, repositoryOf } from "../forms";
import { createIssue, type Kind, list, newIssueChoices, repositories, tidy } from "../github/lists";
import { ListPage } from "../pages/List";
import { ChooseRepositoryPage, NewIssuePage } from "../pages/NewIssue";
import { crossSite, refused, unusable } from "../problems";
import { track } from "../telemetry";

export const lists = new Hono<AppBindings>();

const CURSOR = /^[A-Za-z0-9+/=_:-]{1,200}$/;

async function show(c: AppContext, kind: Kind): Promise<Response> {
  const { selected } = await scopeOf(c);
  const filter = tidy(c.req.query("q"));
  const after = c.req.query("after");
  const listing = await list(github(c), selected, kind, filter, after && CURSOR.test(after) ? after : undefined);
  track(c, "list viewed", { kind, found: listing.total });
  return render(c, <ListPage kind={kind} listing={listing} filter={filter} viewer={await viewerOf(c)} />);
}

lists.get("/issues", (c) => show(c, "issue"));
lists.get("/pulls", (c) => show(c, "pull request"));

// Choosing where a new issue goes. With one repository to choose from, or one named, its form comes straight away.
lists.get("/issues/new", async (c) => {
  const named = /^([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/.exec(c.req.query("repo") ?? "");
  if (named) return c.redirect(`/${named[1]}/${named[2]}/issues/new`);
  const { selected } = await scopeOf(c);
  const choices = await repositories(github(c), selected);
  const only = choices.length === 1 ? choices[0] : undefined;
  if (only) return c.redirect(`/${only.owner}/${only.name}/issues/new`);
  return render(c, <ChooseRepositoryPage repositories={choices} viewer={await viewerOf(c)} />);
});

lists.get("/:org/:repo/issues/new", async (c) => {
  const at = repositoryOf(c);
  const choices = at && (await newIssueChoices(github(c), at.org, at.repo));
  if (!at || !choices) return c.notFound();
  const parent = c.req.query("parent");
  return render(
    c,
    <NewIssuePage
      organization={at.org}
      repository={at.repo}
      choices={choices}
      template={choices.templates.find((template) => template.file === c.req.query("template"))}
      parent={parent && NODE_ID.test(parent) ? parent : undefined}
      viewer={await viewerOf(c)}
      path={c.req.path}
    />,
  );
});

lists.post("/:org/:repo/issues/new", async (c) => {
  if (!sameOrigin(c)) return crossSite(c);
  const { text, id, ids } = await fields(c);
  const title = text("title")?.trim();
  const repository = id("repository");
  if (!repository || !title) return unusable(c, "An issue needs a repository and a title.");
  let made: string | undefined;
  try {
    made = await createIssue(github(c), {
      repositoryId: repository,
      title,
      body: text("body"),
      issueTypeId: id("type"),
      labelIds: ids("label"),
      assigneeIds: ids("assignee"),
      milestoneId: id("milestone"),
      parentIssueId: id("parent"),
    });
  } catch (error) {
    return refused(c, error);
  }
  track(c, "issue opened", {});
  return c.redirect(made ?? "/issues", 303);
});

// A Markdown box asks here how its text will look. GitHub renders it, and sanitizes what it sends back.
lists.post("/preview", async (c) => {
  if (!sameOrigin(c)) return crossSite(c);
  const form = await c.req.formData();
  const text = form.get("text");
  const context = form.get("repository");
  if (typeof text !== "string") return c.text("", 400);
  const answer = await github(c).rest<string>("POST", "/markdown", {
    text,
    mode: "gfm",
    context: typeof context === "string" && /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(context) ? context : undefined,
  });
  return c.html(answer);
});
