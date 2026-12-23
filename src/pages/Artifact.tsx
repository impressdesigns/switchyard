import { scripts } from "../assets";
import { ConfirmDialog, ConfirmRow, SwapRow } from "../components/Actions";
import { ArtifactForm, Artifacts } from "../components/Artifacts";
import { More } from "../components/Controls";
import { Layout, type Viewer } from "../components/Layout";
import { Pill } from "../components/Pill";
import { Prose } from "../components/Prose";
import { WithSide } from "../components/Side";
import { day, words } from "../components/words";
import type { Artifact, ArtifactHistory, ArtifactVersion } from "../github/artifacts";

/** Where an artifact belongs: the issue or pull request, and its page here. */
interface Home {
  organization: string;
  repository: string;
  number: number;
  pull: boolean;
  /** The issue's or pull request's own address on this site. */
  path: string;
}

function HomeLink({ home }: { home: Home }) {
  return (
    <a href={home.path}>
      {home.organization}/{home.repository}#{home.number}
    </a>
  );
}

interface ArtifactsPageProps {
  artifacts: Artifact[];
  home: Home;
  viewer: Viewer;
  path: string;
}

/** Every artifact of one issue or pull request. */
export function ArtifactsPage({ artifacts, home, viewer, path }: ArtifactsPageProps) {
  return (
    <Layout title={`Artifacts · ${home.repository} #${home.number}`} viewer={viewer} path={path}>
      <header class="issue-head">
        <h1 class="issue-title">Artifacts</h1>
        <div class="issue-about">
          <HomeLink home={home} />
        </div>
      </header>
      <Artifacts artifacts={artifacts} path={home.path} action />
    </Layout>
  );
}

interface NewArtifactPageProps {
  home: Home;
  viewer: Viewer;
  path: string;
}

/** The form that makes an artifact. */
export function NewArtifactPage({ home, viewer, path }: NewArtifactPageProps) {
  return (
    <Layout
      title={`New artifact · ${home.repository} #${home.number}`}
      viewer={viewer}
      path={path}
      scripts={[scripts.preview]}
    >
      <header class="issue-head">
        <h1 class="issue-title">New artifact</h1>
        <div class="issue-about">
          <HomeLink home={home} />
        </div>
      </header>
      <ArtifactForm action={`${home.path}/edit`} pull={home.pull} back={home.path} />
    </Layout>
  );
}

interface ArtifactPageProps {
  artifact: ArtifactHistory;
  /** The version shown. */
  shown: ArtifactVersion;
  /** Its Markdown as GitHub rendered it, where it is Markdown. */
  html?: string;
  home: Home;
  viewer: Viewer;
  path: string;
}

/** One artifact, rendered, at a version of the reader's choosing. */
export function ArtifactPage({ artifact, shown, html, home, viewer, path }: ArtifactPageProps) {
  const newest = artifact.versions[0];
  const current = shown.version === newest?.version;
  const action = `${home.path}/edit`;
  const link = artifact.type === "link" && /^https:\/\//.test(shown.body.trim()) ? shown.body.trim() : undefined;
  return (
    <Layout
      title={`${shown.name} · ${home.repository} #${home.number}`}
      viewer={viewer}
      path={path}
      width="wide"
      scripts={[scripts.preview]}
    >
      <header class="issue-head">
        <h1 class="issue-title">{shown.name}</h1>
        <div class="issue-about">
          <Pill text={words(artifact.type)} quiet />
          <span>
            <HomeLink home={home} />
            {shown.actor ? ` · ${shown.actor}` : ""}
            {shown.createdAt ? (
              <>
                {" · "}
                <time datetime={shown.createdAt}>{day(shown.createdAt)}</time>
              </>
            ) : null}
            {shown.commit ? (
              <>
                {" · "}
                <a
                  href={`https://github.com/${home.organization}/${home.repository}/commit/${shown.commit}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <code>{shown.commit.slice(0, 7)}</code>
                </a>
              </>
            ) : null}
          </span>
          {current ? (
            <More id="more-artifact" title="Change this artifact">
              <SwapRow icon="pencil" label="Edit" shows="artifact-edit" hides="artifact-shown" />
              <ConfirmRow id="artifact-delete" icon="trash" label="Delete" />
            </More>
          ) : null}
        </div>
      </header>
      {current ? (
        <ConfirmDialog
          id="artifact-delete"
          question="Delete this artifact? It cannot be brought back."
          action={action}
          what="artifact-delete"
          values={{ artifact: String(artifact.number) }}
          label="Delete"
        />
      ) : null}
      <WithSide
        side={
          <section class="side-item">
            <h3 class="side-title">Versions</h3>
            <ol class="versions">
              {artifact.versions.map((each) => (
                <li>
                  <a
                    class="version"
                    href={each.version === newest?.version ? path : `${path}?version=${each.version}`}
                    aria-current={each.version === shown.version ? "page" : undefined}
                  >
                    <span class="version-name">Version {each.version}</span>
                    <span class="version-about">
                      {[each.createdAt ? day(each.createdAt) : "", each.actor, each.commit?.slice(0, 7)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </section>
        }
      >
        <section class="panel" id="artifact-shown">
          {artifact.type === "embedded_html" ? (
            // Its scripts run, in an origin of its own that holds no session and reaches nothing of this site.
            <iframe
              class="artifact-frame"
              sandbox="allow-scripts"
              src={`${path}/embedded?version=${shown.version}`}
              title={shown.name}
            />
          ) : link ? (
            <p class="artifact-body">
              <a href={link} target="_blank" rel="noopener noreferrer">
                {link}
              </a>
            </p>
          ) : (
            <Prose html={html ?? ""} />
          )}
        </section>
        {current ? (
          <section class="panel" id="artifact-edit" hidden>
            <ArtifactForm
              action={action}
              artifact={{ ...shown, number: artifact.number, type: artifact.type }}
              pull={home.pull}
              cancel={{ shows: "artifact-shown", hides: "artifact-edit" }}
            />
          </section>
        ) : null}
      </WithSide>
    </Layout>
  );
}
