/** Reading one issue: everything GitHub shows on its page. */

import type { GitHub } from "./app";
import { present } from "./connections";
import { graphql } from "./generated";
import type { MoreTimelineQuery } from "./generated/graphql";
import { statusColor } from "./issue-editing";
import { issuePath, type Person, type Pill, pullPath, type Reference, SHOWN_ELSEWHERE, toPills } from "./projects";
import {
  type Edit,
  MORE_TIMELINE,
  type Page,
  type Reaction,
  type TimelineItem,
  toEdits,
  toReactions,
  toTimeline,
} from "./timeline";

/** Another issue or pull request, with the page for it here. */
export interface Linked extends Reference {
  /** Its id on GitHub, for a write that names it. */
  id?: string;
  path?: string;
}

export interface ProjectPlace {
  title: string;
  /** The board for it here, when the project belongs to an organization. */
  path?: string;
  fields: Pill[];
}

export interface Artifact {
  number: number;
  type: string;
  name: string;
  body: string;
  /** Who added it. */
  creator?: string;
  updatedAt?: string;
}

export interface Issue {
  id: string;
  organization: string;
  repository: string;
  number: number;
  title: string;
  url: string;
  state: string;
  stateReason?: string;
  /** The planning status, where the repository has them and GitHub returns one. */
  status?: string;
  statusColor?: string;
  /** Each time the description was changed, newest first. */
  edits: Edit[];
  author?: Person;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  /** The Markdown as written, for editing. */
  body: string;
  bodyHTML: string;
  /** What the signed-in person may do to the issue itself. */
  can: {
    update: boolean;
    close: boolean;
    reopen: boolean;
    react: boolean;
    subscribe: boolean;
    delete: boolean;
    /** Pinning, transferring and making branches, which take write access to the repository. */
    push: boolean;
  };
  locked: boolean;
  pinned: boolean;
  subscription?: string;
  type?: Pill;
  assignees: Person[];
  labels: Pill[];
  milestone?: string;
  fields: Pill[];
  projects: ProjectPlace[];
  parent?: Linked;
  subIssues: Linked[];
  subIssuesSummary?: { total: number; completed: number; percentCompleted: number };
  blockedBy: Linked[];
  blocking: Linked[];
  related: Linked[];
  pullRequests: Linked[];
  /** Branches made for this issue. */
  branches: { id: string; name: string }[];
  /** The newest commit of the default branch, which a new branch for the issue starts from. */
  head?: string;
  participants: Person[];
  reactions: Reaction[];
  /** Comments and the events between them, oldest first. */
  timeline: TimelineItem[];
  commentCount: number;
  artifacts: Artifact[];
}

const MOST_PAGES = 10;

graphql(`fragment Linked on Issue { id number title url state stateReason repository { name owner { login } } }`);

export const ISSUE = graphql(`
  query Issue($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      planningStatuses(first: 20) { nodes { name } }
      viewerPermission
      defaultBranchRef { target { oid } }
      issue(number: $number) {
        id title number url state stateReason createdAt updatedAt closedAt body bodyHTML
        userContentEdits(first: 10) { nodes { editedAt editor { login } diff } }
        viewerCanUpdate viewerCanClose viewerCanReopen viewerCanReact viewerCanSubscribe viewerCanDelete
        locked isPinned viewerSubscription
        author { ...Actor }
        status { name category { key } }
        issueType { name color }
        assignees(first: 20) { nodes { login avatarUrl name } }
        labels(first: 50) { nodes { name color } }
        milestone { title }
        ...IssueFieldValues
        projectItems(first: 10) {
          nodes {
            project { title number owner { ... on Organization { login } } }
            ...ProjectFieldValues
          }
        }
        parent { ...Linked }
        subIssues(first: 50) { nodes { ...Linked } }
        subIssuesSummary { total completed percentCompleted }
        blockedBy(first: 20) { nodes { ...Linked } }
        blocking(first: 20) { nodes { ...Linked } }
        relatesTo(first: 20) { nodes { ...Linked } }
        closedByPullRequestsReferences(first: 10) {
          nodes { number title url pullRequestState: state isDraft repository { name owner { login } } }
        }
        linkedBranches(first: 10) { nodes { id ref { name } } }
        participants(first: 20) { nodes { login avatarUrl name } }
        ...Reactions
        comments { totalCount }
        timelineItems(first: 100) { ...IssueTimeline }
      }
    }
  }
`);

export interface LinkedNode {
  id?: string;
  number: number;
  title: string;
  url: string;
  state?: string;
  pullRequestState?: string;
  stateReason?: string | null;
  isDraft?: boolean;
  repository?: { name: string; owner?: { login: string } };
}

export function toLinked(node: LinkedNode, isIssue: boolean): Linked {
  const owner = node.repository?.owner?.login;
  return {
    id: node.id,
    repository: node.repository?.name,
    number: node.number,
    title: node.title,
    url: node.url,
    state: node.state ?? node.pullRequestState,
    isDraft: node.isDraft,
    pull: !isIssue,
    path:
      owner && node.repository ? (isIssue ? issuePath : pullPath)(owner, node.repository.name, node.number) : undefined,
  };
}

interface ArtifactNode {
  number?: number;
  type?: string;
  name?: string;
  body?: string;
  creator?: { login?: string } | null;
  updated_at?: string;
}

/**
 * Artifacts have no GraphQL type. An issue's and a pull request's are kept at
 * different addresses, and a pull request's are those of its newest commit, as
 * on GitHub. A repository without them answers 404, which is no artifacts.
 */
export async function artifacts(
  github: GitHub,
  owner: string,
  name: string,
  number: number,
  pull = false,
): Promise<Artifact[]> {
  try {
    const list = await github.rest<ArtifactNode[]>(
      "GET",
      `/repos/${owner}/${name}/${pull ? "pulls" : "issues"}/${number}/artifacts?per_page=100`,
    );
    return (Array.isArray(list) ? list : []).map((each) => ({
      number: each.number ?? 0,
      type: each.type ?? "",
      name: each.name ?? "",
      body: each.body ?? "",
      creator: each.creator?.login,
      updatedAt: each.updated_at,
    }));
  } catch (error) {
    console.warn("Artifacts could not be read:", error instanceof Error ? error.message : error);
    return [];
  }
}

/** One issue, or nothing when there is none by that number that the caller may see. */
export async function issue(github: GitHub, owner: string, name: string, number: number): Promise<Issue | undefined> {
  const [answer, attached] = await Promise.all([
    github.graphql(ISSUE, { owner, name, number }, true).catch((error: unknown) => {
      // GitHub answers a missing issue with an error and no data.
      if (error instanceof Error && /Could not resolve/.test(error.message)) return undefined;
      throw error;
    }),
    artifacts(github, owner, name, number),
  ]);
  const found = answer?.repository?.issue;
  if (!found) return undefined;
  // Statuses are in preview: note what the repository offers until a page of ours depends on them.
  const offered = present(answer?.repository?.planningStatuses).map((status) => status.name);
  console.log(
    `Planning statuses in ${owner}/${name}: ${offered.join(", ") || "none"}; this issue: ${found.status?.name ?? "none"}`,
  );
  const timeline = toTimeline(found.timelineItems?.nodes ?? [], found.number);
  // A long issue's timeline comes in pages; this reads up to a thousand entries.
  let page: Page | undefined = found.timelineItems?.pageInfo;
  for (let pages = 1; page?.hasNextPage && page.endCursor && pages < MOST_PAGES; pages++) {
    const more: MoreTimelineQuery = await github.graphql(MORE_TIMELINE, { id: found.id, after: page.endCursor }, true);
    timeline.push(...toTimeline(more.node?.timelineItems?.nodes ?? [], found.number));
    page = more.node?.timelineItems?.pageInfo;
  }
  const fields = toPills(found.issueFieldValues?.nodes, new Set());
  const taken = new Set([...SHOWN_ELSEWHERE, ...fields.map((pill) => pill.field ?? "")]);
  return {
    id: found.id,
    organization: owner,
    repository: name,
    number: found.number,
    title: found.title,
    url: found.url,
    state: found.state,
    stateReason: found.stateReason ?? undefined,
    status: found.status?.name,
    statusColor: found.status ? statusColor(found.status.category.key) : undefined,
    edits: toEdits(found.userContentEdits),
    author: found.author ?? undefined,
    createdAt: found.createdAt,
    updatedAt: found.updatedAt,
    closedAt: found.closedAt ?? undefined,
    body: found.body ?? "",
    bodyHTML: found.bodyHTML,
    can: {
      update: found.viewerCanUpdate ?? false,
      close: found.viewerCanClose ?? false,
      reopen: found.viewerCanReopen ?? false,
      react: found.viewerCanReact ?? false,
      subscribe: found.viewerCanSubscribe ?? false,
      delete: found.viewerCanDelete ?? false,
      push: ["WRITE", "MAINTAIN", "ADMIN"].includes(answer?.repository?.viewerPermission ?? ""),
    },
    locked: found.locked ?? false,
    pinned: found.isPinned ?? false,
    subscription: found.viewerSubscription ?? undefined,
    type: found.issueType ? { text: found.issueType.name, color: found.issueType.color } : undefined,
    assignees: present(found.assignees),
    labels: present(found.labels).map((label) => ({ text: label.name, color: label.color })),
    milestone: found.milestone?.title,
    fields,
    projects: present(found.projectItems).flatMap((item) =>
      item.project
        ? [
            {
              title: item.project.title,
              path: item.project.owner?.login
                ? `/${item.project.owner.login}/projects/${item.project.number}`
                : undefined,
              fields: toPills(item.fieldValues?.nodes, taken),
            },
          ]
        : [],
    ),
    parent: found.parent ? toLinked(found.parent, true) : undefined,
    subIssues: present(found.subIssues).map((node) => toLinked(node, true)),
    subIssuesSummary: found.subIssuesSummary ?? undefined,
    blockedBy: present(found.blockedBy).map((node) => toLinked(node, true)),
    blocking: present(found.blocking).map((node) => toLinked(node, true)),
    related: present(found.relatesTo).map((node) => toLinked(node, true)),
    pullRequests: present(found.closedByPullRequestsReferences).map((node) => toLinked(node, false)),
    branches: present(found.linkedBranches).flatMap((branch) =>
      branch.ref ? [{ id: branch.id, name: branch.ref.name }] : [],
    ),
    head: answer?.repository?.defaultBranchRef?.target?.oid,
    participants: present(found.participants),
    reactions: toReactions(found.reactionGroups),
    timeline,
    commentCount: found.comments?.totalCount ?? 0,
    artifacts: attached,
  };
}
