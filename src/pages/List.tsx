import { Avatar } from "../components/Avatar";
import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel } from "../components/Panel";
import { Pill } from "../components/Pill";
import { Row, Rows } from "../components/Rows";
import { State } from "../components/State";
import { day } from "../components/words";
import type { Kind, Listed, Listing, RepositoryChoice } from "../github/lists";

const READY_MADE: Record<Kind, { name: string; filter: string }[]> = {
  issue: [
    { name: "Open", filter: "is:open" },
    { name: "Closed", filter: "is:closed" },
    { name: "Assigned to you", filter: "is:open assignee:@me" },
    { name: "Opened by you", filter: "is:open author:@me" },
    { name: "Mentioning you", filter: "is:open mentions:@me" },
  ],
  "pull request": [
    { name: "Open", filter: "is:open" },
    { name: "Merged", filter: "is:merged" },
    { name: "Closed", filter: "is:closed is:unmerged" },
    { name: "Waiting on your review", filter: "is:open review-requested:@me" },
    { name: "Opened by you", filter: "is:open author:@me" },
    { name: "Assigned to you", filter: "is:open assignee:@me" },
  ],
};

/** Where a list is, with a filter and a place in it. */
export function listPath(kind: Kind, filter?: string, after?: string): string {
  const query = new URLSearchParams();
  if (filter !== undefined) query.set("q", filter);
  if (after) query.set("after", after);
  const asked = query.toString();
  return `${kind === "issue" ? "/issues" : "/pulls"}${asked ? `?${asked}` : ""}`;
}

function ListedRow({ item, several }: { item: Listed; several: boolean }) {
  return (
    <Row
      title={item.title}
      href={item.path}
      leading={<State {...item} />}
      badge={
        <>
          {item.isDraft ? <Pill text="Draft" quiet /> : null}
          {item.type ? <Pill {...item.type} /> : null}
          {item.status ? <Pill text={item.status} field="Status" /> : null}
          {item.labels.map((label) => (
            <Pill {...label} />
          ))}
        </>
      }
      about={
        <>
          {several ? `${item.organization}/` : ""}
          {item.repository} #{item.number}
          {item.author ? ` by ${item.author}` : ""} · updated{" "}
          <time datetime={item.updatedAt}>{day(item.updatedAt)}</time>
          {item.comments > 0 ? ` · ${item.comments} ${item.comments === 1 ? "comment" : "comments"}` : ""}
        </>
      }
      trailing={
        item.assignees.length > 0 ? (
          <span class="side-people">
            {item.assignees.map((person) => (
              <span title={person.login}>
                <Avatar src={person.avatarUrl} size="small" />
              </span>
            ))}
          </span>
        ) : undefined
      }
    />
  );
}

interface ListPageProps {
  kind: Kind;
  listing: Listing;
  filter: string;
  viewer: Viewer;
}

/** The issues, or the pull requests, of the chosen organizations. */
export function ListPage({ kind, listing, filter, viewer }: ListPageProps) {
  const name = kind === "issue" ? "Issues" : "Pull requests";
  return (
    <Layout title={name} section={name} viewer={viewer} path={listPath(kind, filter)} width="wide">
      <form class="list-filter" method="get" action={listPath(kind)}>
        <input class="field" name="q" value={filter} aria-label="Filter" spellcheck={false} />
        <button class="button" type="submit">
          Filter
        </button>
        {kind === "issue" ? (
          <a class="button" href="/issues/new">
            New issue
          </a>
        ) : null}
      </form>
      <nav class="list-ready">
        {READY_MADE[kind].map((ready) => (
          <a href={listPath(kind, ready.filter)} aria-current={ready.filter === filter ? "page" : undefined}>
            {ready.name}
          </a>
        ))}
      </nav>
      <Panel title={name} count={listing.total}>
        {listing.items.length === 0 ? (
          <Empty>Nothing matches.</Empty>
        ) : (
          <Rows>
            {listing.items.map((item) => (
              <ListedRow item={item} several={viewer.scope.selected.length > 1} />
            ))}
          </Rows>
        )}
      </Panel>
      {listing.next ? (
        <a class="button list-next" href={listPath(kind, filter, listing.next)}>
          Next
        </a>
      ) : null}
    </Layout>
  );
}

interface NewIssuePageProps {
  repositories: RepositoryChoice[];
  /** The repository to start on, as owner/name. */
  chosen?: string;
  viewer: Viewer;
}

export function NewIssuePage({ repositories, chosen, viewer }: NewIssuePageProps) {
  return (
    <Layout title="New issue" section="Issues" viewer={viewer} path="/issues/new">
      <Panel title="New issue">
        {repositories.length === 0 ? (
          <Empty>There is no repository you can open an issue in.</Empty>
        ) : (
          <form class="write new-issue" method="post" action="/issues/new">
            <select class="field" name="repository" aria-label="Repository">
              {repositories.map((repository) => (
                <option value={repository.id} selected={repository.name === chosen}>
                  {repository.name}
                </option>
              ))}
            </select>
            <input class="field" name="title" placeholder="Title" aria-label="Title" required />
            <textarea class="field" name="body" rows={10} aria-label="Markdown" />
            <button class="button" type="submit">
              Open issue
            </button>
          </form>
        )}
      </Panel>
    </Layout>
  );
}
