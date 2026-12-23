import { Hono } from "hono";
import { type AppBindings, type AppContext, github, render, viewerOf } from "../app";
import { artifacts as allArtifacts, artifact, rendered } from "../github/artifacts";
import { issuePath, pullPath } from "../github/projects";
import { ArtifactPage, ArtifactsPage, NewArtifactPage } from "../pages/Artifact";
import { track } from "../telemetry";
import { named } from "./changes";

export const artifacts = new Hono<AppBindings>();

/** The issue or pull request an artifact's address names, and where its artifacts are kept. */
function homeOf(c: AppContext) {
  const at = named(c);
  if (!at) return undefined;
  const pull = c.req.param("kind") === "pull";
  return {
    home: {
      organization: at.org,
      repository: at.repo,
      number: at.number,
      pull,
      path: (pull ? pullPath : issuePath)(at.org, at.repo, at.number),
    },
    kept: { owner: at.org, name: at.repo, issue: at.number, pull },
  };
}

artifacts.get("/:org/:repo/:kind{issues|pull}/:number{[0-9]+}/artifacts", async (c) => {
  const found = homeOf(c);
  if (!found) return c.notFound();
  const { home, kept } = found;
  const list = await allArtifacts(github(c), kept.owner, kept.name, kept.issue, kept.pull);
  return render(c, <ArtifactsPage artifacts={list} home={home} viewer={await viewerOf(c)} path={c.req.path} />);
});

artifacts.get("/:org/:repo/:kind{issues|pull}/:number{[0-9]+}/artifacts/new", async (c) => {
  const found = homeOf(c);
  if (!found) return c.notFound();
  return render(c, <NewArtifactPage home={found.home} viewer={await viewerOf(c)} path={c.req.path} />);
});

/** One artifact's history and the version the address asks for: the newest when it names none. */
async function versionOf(c: AppContext) {
  const found = homeOf(c);
  if (!found) return undefined;
  const client = github(c);
  const history = await artifact(client, found.kept, Number(c.req.param("artifact")));
  if (!history) return undefined;
  const wanted = c.req.query("version");
  const shown = wanted ? history.versions.find((each) => String(each.version) === wanted) : history.versions[0];
  return shown ? { ...found, client, history, shown } : undefined;
}

artifacts.get("/:org/:repo/:kind{issues|pull}/:number{[0-9]+}/artifacts/:artifact{[0-9]+}", async (c) => {
  const found = await versionOf(c);
  if (!found) return c.notFound();
  const { home, kept, client, history, shown } = found;
  // An embedded page and a link are shown as they are. The rest is Markdown.
  const html = ["embedded_html", "link"].includes(history.type) ? undefined : await rendered(client, kept, shown);
  track(c, "artifact viewed", { type: history.type, versions: history.versions.length });
  return render(
    c,
    <ArtifactPage
      artifact={history}
      shown={shown}
      html={html}
      home={home}
      viewer={await viewerOf(c)}
      path={c.req.path}
    />,
  );
});

/**
 * An embedded artifact's own page, for the frame on its page. The security headers this address
 * gets (see `middleware/security.ts`) are what make it safe to send as written.
 */
artifacts.get("/:org/:repo/:kind{issues|pull}/:number{[0-9]+}/artifacts/:artifact{[0-9]+}/embedded", async (c) => {
  const found = await versionOf(c);
  if (found?.history.type !== "embedded_html") return c.notFound();
  return c.html(found.shown.body, 200, { "Cache-Control": "private, no-store" });
});
