import { ARTIFACT_TYPES, PULL_ARTIFACT_TYPES } from "../github/issue-links";
import type { Artifact } from "../github/issues";
import { Act } from "./Editors";
import { Panel } from "./Panel";
import { Pill } from "./Pill";
import { day, words } from "./words";

function ArtifactForm({ action, artifact, pull }: { action: string; artifact?: Artifact; pull?: boolean }) {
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
      <textarea class="field" name="body" rows={6} aria-label="Body">
        {artifact?.body ?? ""}
      </textarea>
      <button class="button" type="submit">
        Save
      </button>
    </form>
  );
}

function ArtifactEntry({ artifact, action, pull }: { artifact: Artifact; action?: string; pull?: boolean }) {
  return (
    <div class="artifact">
      <div class="artifact-head">
        {artifact.name} <Pill text={words(artifact.type)} quiet />
        {artifact.creator ? (
          <span class="artifact-by">
            {artifact.creator}
            {artifact.updatedAt ? ` · ${day(artifact.updatedAt)}` : ""}
          </span>
        ) : null}
        {action ? (
          <details class="more more-end">
            <summary class="button" title="Change this artifact">
              …
            </summary>
            <div class="more-items">
              <ArtifactForm action={action} artifact={artifact} pull={pull} />
              <Act
                action={action}
                what="artifact-delete"
                values={{ artifact: String(artifact.number) }}
                label="Delete"
              />
            </div>
          </details>
        ) : null}
      </div>
      {artifact.type === "embedded_html" ? (
        // An empty sandbox runs no script and reaches nothing of this site.
        <iframe class="artifact-frame" sandbox="" srcdoc={artifact.body} title={artifact.name} />
      ) : artifact.type === "link" && /^https:\/\//.test(artifact.body.trim()) ? (
        <p class="artifact-body">
          <a href={artifact.body.trim()} target="_blank" rel="noopener noreferrer">
            {artifact.body.trim()}
          </a>
        </p>
      ) : (
        <pre class="artifact-body">{artifact.body}</pre>
      )}
    </div>
  );
}

/** The artifacts of an issue or pull request. With an action, they can be added, changed and deleted. */
export function Artifacts({ artifacts, action, pull }: { artifacts: Artifact[]; action?: string; pull?: boolean }) {
  if (artifacts.length === 0 && !action) return null;
  return (
    <Panel title="Artifacts" count={artifacts.length}>
      {artifacts.map((artifact) => (
        <ArtifactEntry artifact={artifact} action={action} pull={pull} />
      ))}
      {action ? (
        <details class="artifact-add">
          <summary>Add an artifact</summary>
          <ArtifactForm action={action} pull={pull} />
        </details>
      ) : null}
    </Panel>
  );
}
