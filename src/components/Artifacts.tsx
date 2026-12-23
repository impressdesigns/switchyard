import type { Artifact } from "../github/artifacts";
import { ARTIFACT_TYPES, PULL_ARTIFACT_TYPES } from "../github/issue-links";
import { Icon } from "./Icon";
import { Panel } from "./Panel";
import { Pill } from "./Pill";
import { Row, Rows } from "./Rows";
import { MarkdownBox } from "./Write";
import { day, words } from "./words";

interface ArtifactFormProps {
  action: string;
  /** The artifact to change. A new one is made without it. */
  artifact?: Artifact;
  pull?: boolean;
  /** When it stands in for something on the page: the ids Cancel brings back and puts away. */
  cancel?: { shows: string; hides: string };
  /** Where Cancel goes, when the form has a page to itself. */
  back?: string;
}

/** Makes an artifact, or changes one. */
export function ArtifactForm({ action, artifact, pull, cancel, back }: ArtifactFormProps) {
  return (
    <form class="write" method="post" action={action}>
      <input type="hidden" name="what" value={artifact ? "artifact-edit" : "artifact-add"} />
      {artifact ? <input type="hidden" name="artifact" value={String(artifact.number)} /> : null}
      <input
        class="field"
        name="name"
        value={artifact?.name ?? ""}
        placeholder="Name"
        aria-label="Name"
        required
        autofocus={!artifact}
        // A pull request's artifact keeps the name it was made under.
        readonly={pull && artifact !== undefined}
      />
      {artifact ? null : (
        <fieldset class="artifact-types">
          <legend>Type</legend>
          {(pull ? PULL_ARTIFACT_TYPES : ARTIFACT_TYPES).map((type, index) => (
            <label class="artifact-type">
              <input type="radio" name="type" value={type} checked={index === 0} />
              {words(type)}
            </label>
          ))}
        </fieldset>
      )}
      <MarkdownBox body={artifact?.body ?? ""} rows={20} />
      <div class="write-foot">
        {cancel ? (
          <button class="button" type="button" data-shows={cancel.shows} data-hides={cancel.hides}>
            Cancel
          </button>
        ) : null}
        {back ? (
          <a class="button" href={back}>
            Cancel
          </a>
        ) : null}
        <button class="button button-go" type="submit">
          {artifact ? "Save" : "Create artifact"}
        </button>
      </div>
    </form>
  );
}

interface ArtifactsProps {
  artifacts: Artifact[];
  /** The issue's or pull request's own address, which each artifact's page hangs off. */
  path: string;
  /** Whether the person may add an artifact. */
  action?: boolean;
}

/** The artifacts of an issue or pull request, one to a row. Each opens on a page of its own. */
export function Artifacts({ artifacts, path, action }: ArtifactsProps) {
  if (artifacts.length === 0 && !action) return null;
  return (
    <Panel
      title="Artifacts"
      count={artifacts.length}
      action={action ? { label: "New", href: `${path}/artifacts/new` } : undefined}
    >
      <Rows>
        {artifacts.map((artifact) => (
          <Row
            title={artifact.name}
            href={`${path}/artifacts/${artifact.number}`}
            leading={
              <span class="artifact-mark">
                <Icon name="file" />
              </span>
            }
            badge={<Pill text={words(artifact.type)} quiet />}
            trailing={
              <span class="artifact-by">
                {[artifact.creator, artifact.updatedAt ? day(artifact.updatedAt) : ""].filter(Boolean).join(" · ")}
              </span>
            }
          />
        ))}
      </Rows>
    </Panel>
  );
}
