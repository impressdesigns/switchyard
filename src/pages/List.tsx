import { Avatar } from "../components/Avatar";
import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel } from "../components/Panel";
import { Pill } from "../components/Pill";
import { Row, Rows } from "../components/Rows";
import { State } from "../components/State";
import { day } from "../components/words";
import type { Kind, Listed, Listing } from "../github/lists";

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
export function listPath(kind: Kind, filter?: string, after?: string, within?: string): string {
  const query = new URLSearchParams();
  if (filter !== undefined) query.set("q", filter);
  if (after) query.set("after", after);
  const asked = query.toString();
  return `${within ? `/${within}` : ""}${kind === "issue" ? "/issues" : "/pulls"}${asked ? `?${asked}` : ""}`;
}

function ListedRow({ item, several }: { item: Listed; several: boolean }) {
  return (
    <Row
      title={item.title}
      href={item.path}
      leading={<State {...item} pull={item.kind === "pull request"} />}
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
  /** The one repository the list is of, as owner/name. Without it the list is of the chosen organizations. */
  within?: string;
  viewer: Viewer;
}

/** The issues, or the pull requests, of the chosen organizations or of one repository. */
export function ListPage({ kind, listing, filter, within, viewer }: ListPageProps) {
  const name = kind === "issue" ? "Issues" : "Pull requests";
  return (
    <Layout
      title={within ? `${name} · ${within}` : name}
      section={within ? undefined : name}
      viewer={viewer}
      path={listPath(kind, filter, undefined, within)}
      width="wide"
    >
      {within ? (
        <header class="issue-head">
          <h1 class="issue-title">{name}</h1>
          <div class="issue-about">
            <a href={`/${within}`}>{within}</a>
          </div>
        </header>
      ) : null}
      <form class="list-filter" method="get" action={listPath(kind, undefined, undefined, within)}>
        <input class="field" name="q" value={filter} aria-label="Filter" spellcheck={false} />
        <button class="button" type="submit">
          Filter
        </button>
        {kind === "issue" ? (
          <a class="button" href={within ? `/${within}/issues/new` : "/issues/new"}>
            New issue
          </a>
        ) : null}
      </form>
      <nav class="list-ready">
        {READY_MADE[kind].map((ready) => (
          <a
            href={listPath(kind, ready.filter, undefined, within)}
            aria-current={ready.filter === filter ? "page" : undefined}
          >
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
              <ListedRow item={item} several={!within && viewer.scope.selected.length > 1} />
            ))}
          </Rows>
        )}
      </Panel>
      {listing.next ? (
        <a class="button list-next" href={listPath(kind, filter, listing.next, within)}>
          Next
        </a>
      ) : null}
    </Layout>
  );
}
