import { ARTIFACT_TYPES, PULL_ARTIFACT_TYPES } from "../github/issue-links";
import type { Artifact } from "../github/issues";
import { Icon } from "./Icon";
import { Panel } from "./Panel";
import { Pill } from "./Pill";
import { Row, Rows } from "./Rows";
import { day, words } from "./words";

interface ArtifactFormProps {
  action: string;
  /** The artifact to change. A new one is made without it. */
  artifact?: Artifact;
  pull?: boolean;
  /** When it stands in for something on the page: the ids Cancel brings back and puts away. */
  cancel?: { shows: string; hides: string };
}

/** Makes an artifact, or changes one. */
export function ArtifactForm({ action, artifact, pull, cancel }: ArtifactFormProps) {
  return (
    <form class="write" method="post" action={action}>
      <input type="hidden" name="what" value={artifact ? "artifact-edit" : "artifact-add"} />
      {artifact ? (
        <input type="hidden" name="artifact" value={String(artifact.number)} />
      ) : (
        <select class="field" name="type" aria-label="Type">
          {(pull ? PULL_ARTIFACT_TYPES : ARTIFACT_TYPES).map((type) => (
            <option value={type}>{words(type)}</option>
          ))}
        </select>
      )}
      <input
        class="field"
        name="name"
        value={artifact?.name ?? ""}
        placeholder="Name"
        aria-label="Name"
        required
        // A pull request's artifact keeps the name it was made under.
        readonly={pull && artifact !== undefined}
      />
      <textarea class="field" name="body" rows={artifact ? 20 : 6} aria-label="Body">
        {artifact?.body ?? ""}
      </textarea>
      <div class="write-foot">
        {cancel ? (
          <button class="button" type="button" data-shows={cancel.shows} data-hides={cancel.hides}>
            Cancel
          </button>
        ) : null}
        <button class="button button-go" type="submit">
          Save
        </button>
      </div>
    </form>
  );
}

interface ArtifactsProps {
  artifacts: Artifact[];
  /** The issue's or pull request's own address, which each artifact's page hangs off. */
  path: string;
  /** Where its edits post, when the person may add an artifact. */
  action?: string;
  pull?: boolean;
}

/** The artifacts of an issue or pull request, one to a row. Each opens on a page of its own. */
export function Artifacts({ artifacts, path, action, pull }: ArtifactsProps) {
  if (artifacts.length === 0 && !action) return null;
  return (
    <Panel title="Artifacts" count={artifacts.length}>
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
      {action ? (
        <details class="artifact-add">
          <summary>Add an artifact</summary>
          <ArtifactForm action={action} pull={pull} />
        </details>
      ) : null}
    </Panel>
  );
}
