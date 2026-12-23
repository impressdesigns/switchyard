/** What an issue and a pull request have in common, read the same way for both. */

import type { Artifact } from "./artifacts";
import { present } from "./connections";
import { graphql } from "./generated";
import type { IssueQuery } from "./generated/graphql";
import { type Person, type Pill, SHOWN_ELSEWHERE, toPills } from "./projects";
import { type Edit, type Page, type Reaction, type TimelineItem, toEdits, toReactions, toTimeline } from "./timeline";

graphql(`fragment Edits on Comment { userContentEdits(first: 10) { nodes { editedAt editor { login } diff } } }`);
graphql(`fragment Person on User { login avatarUrl name }`);
graphql(`
  fragment Place on ProjectV2Item {
    project { title number owner { ... on Organization { login } } }
    ...ProjectFieldValues
  }
`);

export interface ProjectPlace {
  title: string;
  /** The board for it here, when the project belongs to an organization. */
  path?: string;
  fields: Pill[];
}

/** The part of an issue's or a pull request's model that the two share. */
export interface Item {
  id: string;
  organization: string;
  repository: string;
  number: number;
  title: string;
  url: string;
  /** Each time the description was changed, newest first. */
  edits: Edit[];
  author?: Person;
  createdAt: string;
  /** The Markdown as written, for editing. */
  body: string;
  bodyHTML: string;
  /** What the signed-in person may do to it. */
  can: { update: boolean; close: boolean; reopen: boolean; react: boolean; subscribe: boolean };
  locked: boolean;
  subscription?: string;
  assignees: Person[];
  labels: Pill[];
  milestone?: string;
  projects: ProjectPlace[];
  participants: Person[];
  reactions: Reaction[];
  /** Comments and the events between them, oldest first. */
  timeline: TimelineItem[];
  commentCount: number;
  artifacts: Artifact[];
}

type IssueNode = NonNullable<NonNullable<IssueQuery["repository"]>["issue"]>;

/** The fields both queries ask for under the same names. */
type ItemNode = Pick<
  IssueNode,
  | "id"
  | "number"
  | "title"
  | "url"
  | "userContentEdits"
  | "author"
  | "createdAt"
  | "body"
  | "bodyHTML"
  | "viewerCanUpdate"
  | "viewerCanClose"
  | "viewerCanReopen"
  | "viewerCanReact"
  | "viewerCanSubscribe"
  | "locked"
  | "viewerSubscription"
  | "assignees"
  | "labels"
  | "milestone"
  | "projectItems"
  | "participants"
  | "reactionGroups"
  | "comments"
>;

interface Rest {
  owner: string;
  name: string;
  timeline: TimelineItem[];
  artifacts: Artifact[];
  /** Fields shown elsewhere on the page, which a project's own fields leave out. */
  taken?: Set<string>;
}

/** The shared part of the model, from the shared part of the answer. */
export function toItem(found: ItemNode, { owner, name, timeline, artifacts, taken }: Rest): Item {
  const shown = taken ?? new Set(SHOWN_ELSEWHERE);
  return {
    id: found.id,
    organization: owner,
    repository: name,
    number: found.number,
    title: found.title,
    url: found.url,
    edits: toEdits(found.userContentEdits),
    author: found.author ?? undefined,
    createdAt: found.createdAt,
    body: found.body ?? "",
    bodyHTML: found.bodyHTML,
    can: {
      update: found.viewerCanUpdate ?? false,
      close: found.viewerCanClose ?? false,
      reopen: found.viewerCanReopen ?? false,
      react: found.viewerCanReact ?? false,
      subscribe: found.viewerCanSubscribe ?? false,
    },
    locked: found.locked ?? false,
    subscription: found.viewerSubscription ?? undefined,
    assignees: present(found.assignees),
    labels: present(found.labels).map((label) => ({ text: label.name, color: label.color })),
    milestone: found.milestone?.title,
    projects: present(found.projectItems).flatMap((item) =>
      item.project
        ? [
            {
              title: item.project.title,
              path: item.project.owner?.login
                ? `/${item.project.owner.login}/projects/${item.project.number}`
                : undefined,
              fields: toPills(item.fieldValues?.nodes, shown),
            },
          ]
        : [],
    ),
    participants: present(found.participants),
    reactions: toReactions(found.reactionGroups),
    timeline,
    commentCount: found.comments?.totalCount ?? 0,
    artifacts,
  };
}

const MOST_PAGES = 10;

type Entries = Parameters<typeof toTimeline>[0];

interface TimelinePage {
  nodes?: Entries | null;
  pageInfo: Page;
}

/**
 * A whole timeline, from its first page and a way to read the page after a cursor.
 * A long one comes in pages; this reads up to a thousand entries.
 */
export async function wholeTimeline(
  first: TimelinePage | null | undefined,
  number: number,
  after: (cursor: string) => Promise<TimelinePage | null | undefined>,
): Promise<TimelineItem[]> {
  const timeline = toTimeline(first?.nodes ?? [], number);
  let page = first?.pageInfo;
  for (let pages = 1; page?.hasNextPage && page.endCursor && pages < MOST_PAGES; pages++) {
    const more = await after(page.endCursor);
    timeline.push(...toTimeline(more?.nodes ?? [], number));
    page = more?.pageInfo;
  }
  return timeline;
}

/** Whether GitHub turned a read down because there is nothing by that number. */
export function missing(error: unknown): boolean {
  return error instanceof Error && /Could not resolve/.test(error.message);
}
