import { Hono } from "hono";
import { type AppBindings, type AppContext, github, render, viewerOf } from "../app";
import { artifact, rendered } from "../github/artifacts";
import { artifacts as allArtifacts } from "../github/issues";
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

artifacts.get("/:org/:repo/:kind{issues|pull}/:number{[0-9]+}/artifacts/:artifact{[0-9]+}", async (c) => {
  const found = homeOf(c);
  if (!found) return c.notFound();
  const { home, kept } = found;
  const client = github(c);
  const history = await artifact(client, kept, Number(c.req.param("artifact")));
  if (!history) return c.notFound();
  const wanted = c.req.query("version");
  const shown = wanted ? history.versions.find((each) => String(each.version) === wanted) : history.versions[0];
  if (!shown) return c.notFound();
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
