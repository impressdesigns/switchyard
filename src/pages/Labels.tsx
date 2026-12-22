import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel } from "../components/Panel";
import { Pill } from "../components/Pill";
import { Progress } from "../components/Progress";
import { Row, Rows } from "../components/Rows";
import { Act } from "../components/Timeline";
import type { Label, Milestone } from "../github/labels";

interface RepositoryPageProps {
  organization: string;
  repository: string;
  /** Whether the person may change what the page lists. */
  canEdit: boolean;
  viewer: Viewer;
  path: string;
}

function LabelForm({ action, label }: { action: string; label?: Label }) {
  return (
    <form class="edit-form" method="post" action={action}>
      <input type="hidden" name="what" value={label ? "update" : "create"} />
      {label ? <input type="hidden" name="was" value={label.name} /> : null}
      <input class="field" name="name" value={label?.name} placeholder="Name" aria-label="Name" required />
      <input type="color" name="color" value={`#${label?.color ?? "0969da"}`} aria-label="Color" />
      <input
        class="field"
        name="description"
        value={label?.description}
        placeholder="Description"
        aria-label="Description"
      />
      <button class="button" type="submit">
        {label ? "Save" : "Add"}
      </button>
    </form>
  );
}

export function LabelsPage({ labels, ...page }: RepositoryPageProps & { labels: Label[] }) {
  const { organization, repository, canEdit, viewer, path } = page;
  return (
    <Layout title={`Labels · ${repository}`} heading={`${organization} / ${repository}`} viewer={viewer} path={path}>
      <Panel title="Labels" count={labels.length}>
        {labels.length === 0 ? <Empty>There are no labels.</Empty> : null}
        <Rows>
          {labels.map((label) => (
            <Row
              title=""
              badge={<Pill text={label.name} color={label.color} />}
              about={label.description || undefined}
              trailing={
                canEdit ? (
                  <details class="side-edit row-edit">
                    <summary>Edit</summary>
                    <LabelForm action={path} label={label} />
                    <Act action={path} what="delete" values={{ was: label.name }} label="Delete" />
                  </details>
                ) : undefined
              }
            />
          ))}
        </Rows>
      </Panel>
      {canEdit ? (
        <Panel title="New label">
          <div class="panel-form">
            <LabelForm action={path} />
          </div>
        </Panel>
      ) : null}
    </Layout>
  );
}

function MilestoneForm({ action, milestone }: { action: string; milestone?: Milestone }) {
  return (
    <form class="edit-form" method="post" action={action}>
      <input type="hidden" name="what" value={milestone ? "update" : "create"} />
      {milestone ? <input type="hidden" name="number" value={String(milestone.number)} /> : null}
      <input class="field" name="title" value={milestone?.title} placeholder="Title" aria-label="Title" required />
      <input class="field" type="date" name="due" value={milestone?.due} aria-label="Due" />
      <textarea class="field" name="description" placeholder="Description" aria-label="Description">
        {milestone?.description}
      </textarea>
      <button class="button" type="submit">
        {milestone ? "Save" : "Add"}
      </button>
    </form>
  );
}

export function MilestonesPage({ milestones, ...page }: RepositoryPageProps & { milestones: Milestone[] }) {
  const { organization, repository, canEdit, viewer, path } = page;
  return (
    <Layout
      title={`Milestones · ${repository}`}
      heading={`${organization} / ${repository}`}
      viewer={viewer}
      path={path}
    >
      <Panel title="Milestones" count={milestones.length}>
        {milestones.length === 0 ? <Empty>There are no milestones.</Empty> : null}
        <Rows>
          {milestones.map((milestone) => {
            const total = milestone.open + milestone.done;
            const number = { number: String(milestone.number) };
            return (
              <Row
                title={milestone.title}
                href={`/issues?q=${encodeURIComponent(`repo:${organization}/${repository} milestone:"${milestone.title}"`)}`}
                badge={milestone.closed ? <Pill text="Closed" quiet /> : null}
                about={
                  <>
                    {milestone.due ? `Due ${milestone.due}` : null} {milestone.description}
                    {total > 0 ? (
                      <Progress
                        completed={milestone.done}
                        total={total}
                        percent={Math.round((milestone.done / total) * 100)}
                      />
                    ) : null}
                  </>
                }
                trailing={
                  canEdit ? (
                    <details class="side-edit row-edit">
                      <summary>Edit</summary>
                      <MilestoneForm action={path} milestone={milestone} />
                      <Act
                        action={path}
                        what={milestone.closed ? "reopen" : "close"}
                        values={number}
                        label={milestone.closed ? "Reopen" : "Close"}
                      />
                      <Act action={path} what="delete" values={number} label="Delete" />
                    </details>
                  ) : undefined
                }
              />
            );
          })}
        </Rows>
      </Panel>
      {canEdit ? (
        <Panel title="New milestone">
          <div class="panel-form">
            <MilestoneForm action={path} />
          </div>
        </Panel>
      ) : null}
    </Layout>
  );
}
