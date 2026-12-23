import { Layout, type Viewer } from "../components/Layout";
import { PanelRow } from "../components/Panel";
import { Pill } from "../components/Pill";
import type { Repository } from "../github/repositories";
import type { Work } from "../github/work";
import { WorkPanel } from "./Dashboard";
import { listPath } from "./List";

interface RepositoryPageProps {
  repository: Repository;
  work: Work;
  viewer: Viewer;
}

/** One repository: what is open in it, and the way to its labels and milestones. */
export function RepositoryPage({ repository, work, viewer }: RepositoryPageProps) {
  const within = `${repository.organization}/${repository.name}`;
  return (
    <Layout title={within} viewer={viewer} path={`/${within}`} width="full">
      <header class="issue-head">
        <h1 class="issue-title">
          <a href={`/${repository.organization}`}>{repository.organization}</a>
          <span class="issue-number"> / </span>
          {repository.name}
        </h1>
        <div class="issue-about">
          {repository.private ? <Pill text="Private" quiet /> : null}
          {repository.archived ? <Pill text="Archived" quiet /> : null}
          {repository.description ? <span>{repository.description}</span> : null}
          <a href={`/${within}/labels`}>Labels</a>
          <a href={`/${within}/milestones`}>Milestones</a>
          <a href={repository.url} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          {repository.canOpenIssues ? (
            <span class="issue-about-end">
              <a class="button button-go" href={`/${within}/issues/new`}>
                New issue
              </a>
            </span>
          ) : null}
        </div>
      </header>
      <PanelRow>
        <WorkPanel
          title="Waiting on your review"
          list={work.reviewRequested}
          empty="Nobody is waiting on your review."
          all={listPath("pull request", "is:open review-requested:@me", undefined, within)}
          several={false}
        />
        <WorkPanel
          title="Assigned to you"
          list={work.assigned}
          empty="Nothing open is assigned to you."
          all={listPath("issue", "is:open assignee:@me", undefined, within)}
          several={false}
        />
        <WorkPanel
          title="Open issues"
          list={work.issues}
          empty="There are no open issues."
          all={listPath("issue", "is:open", undefined, within)}
          several={false}
        />
        <WorkPanel
          title="Open pull requests"
          list={work.pullRequests}
          empty="There are no open pull requests."
          all={listPath("pull request", "is:open", undefined, within)}
          several={false}
        />
      </PanelRow>
    </Layout>
  );
}
