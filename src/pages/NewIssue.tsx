import preview from "../client/preview.js?raw";
import { ChooseMany, ChooseOne } from "../components/Editors";
import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel } from "../components/Panel";
import { Row, Rows } from "../components/Rows";
import type { NewIssueChoices, RepositoryChoice, Template } from "../github/lists";

/** Where a new issue goes, when there is more than one place it could. */
export function ChooseRepositoryPage({ repositories, viewer }: { repositories: RepositoryChoice[]; viewer: Viewer }) {
  return (
    <Layout title="New issue" section="Issues" viewer={viewer} path="/issues/new">
      <Panel title="New issue in" count={repositories.length}>
        {repositories.length === 0 ? (
          <Empty>There is no repository you can open an issue in.</Empty>
        ) : (
          <Rows>
            {repositories.map((repository) => (
              <Row
                title={`${repository.owner}/${repository.name}`}
                href={`/orgs/${repository.owner}/${repository.name}/issues/new`}
              />
            ))}
          </Rows>
        )}
      </Panel>
    </Layout>
  );
}

interface NewIssuePageProps {
  organization: string;
  repository: string;
  choices: NewIssueChoices;
  /** The template the form starts from, when one was chosen. */
  template?: Template;
  /** The id of the issue this one goes under. */
  parent?: string;
  viewer: Viewer;
  path: string;
}

export function NewIssuePage({ organization, repository, choices, template, parent, viewer, path }: NewIssuePageProps) {
  const within = parent ? `&parent=${parent}` : "";
  return (
    <Layout
      title="New issue"
      section="Issues"
      viewer={viewer}
      path={path}
      data={{ repository: `${organization}/${repository}` }}
      scripts={[preview]}
    >
      <Panel title={`New ${parent ? "sub-issue" : "issue"} in ${organization}/${repository}`}>
        {choices.templates.length > 0 ? (
          <nav class="list-ready new-issue-templates">
            {choices.templates.map((each) => (
              <a
                href={`${path}?template=${encodeURIComponent(each.file)}${within}`}
                title={each.about}
                aria-current={each.file === template?.file ? "page" : undefined}
              >
                {each.name}
              </a>
            ))}
          </nav>
        ) : null}
        <form class="write new-issue" method="post" action={path}>
          <input type="hidden" name="repository" value={choices.repository} />
          {parent ? <input type="hidden" name="parent" value={parent} /> : null}
          <input
            class="field"
            name="title"
            value={template?.title ?? ""}
            placeholder="Title"
            aria-label="Title"
            required
          />
          <textarea class="field" name="body" rows={12} aria-label="Markdown">
            {template?.body ?? ""}
          </textarea>
          {choices.types.length > 0 ? (
            <div class="new-issue-part">
              Type
              <ChooseOne name="type" label="Type" options={choices.types} current={[]} />
            </div>
          ) : null}
          {choices.milestones.length > 0 ? (
            <div class="new-issue-part">
              Milestone
              <ChooseOne name="milestone" label="Milestone" options={choices.milestones} current={[]} />
            </div>
          ) : null}
          {choices.labels.length > 0 ? (
            <details class="new-issue-part">
              <summary>Labels</summary>
              <ChooseMany name="label" options={choices.labels} current={[]} />
            </details>
          ) : null}
          {choices.people.length > 0 ? (
            <details class="new-issue-part">
              <summary>Assignees</summary>
              <ChooseMany name="assignee" options={choices.people} current={[]} />
            </details>
          ) : null}
          <button class="button" type="submit">
            Open issue
          </button>
        </form>
      </Panel>
    </Layout>
  );
}
