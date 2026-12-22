/** Reading one issue: everything GitHub shows on its page. */

import type { GitHub } from "./app";
import {
  ISSUE_FIELD_VALUES,
  issuePath,
  type Person,
  type Pill,
  PROJECT_FIELD_VALUES,
  pullPath,
  type Reference,
  SHOWN_ELSEWHERE,
  toPills,
  type ValueNode,
} from "./projects";
import {
  MORE_TIMELINE,
  REACTIONS,
  type Reaction,
  type ReactionGroupNode,
  TIMELINE,
  type TimelineItem,
  type TimelinePage,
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

export const LINKED_FIELDS = "id number title url state stateReason repository { name owner { login } }";

export const ISSUE = `
  query($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      planningStatuses(first: 20) { nodes { name } }
      viewerPermission
      defaultBranchRef { target { oid } }
      issue(number: $number) {
        id title number url state stateReason createdAt updatedAt closedAt body bodyHTML
        viewerCanUpdate viewerCanClose viewerCanReopen viewerCanReact viewerCanSubscribe viewerCanDelete
        locked isPinned viewerSubscription
        author { login avatarUrl }
        status { name }
        issueType { name color }
        assignees(first: 20) { nodes { login avatarUrl } }
        labels(first: 50) { nodes { name color } }
        milestone { title }
        ${ISSUE_FIELD_VALUES}
        projectItems(first: 10) {
          nodes {
            project { title number owner { ... on Organization { login } } }
            ${PROJECT_FIELD_VALUES}
          }
        }
        parent { ${LINKED_FIELDS} }
        subIssues(first: 50) { nodes { ${LINKED_FIELDS} } }
        subIssuesSummary { total completed percentCompleted }
        blockedBy(first: 20) { nodes { ${LINKED_FIELDS} } }
        blocking(first: 20) { nodes { ${LINKED_FIELDS} } }
        relatesTo(first: 20) { nodes { ${LINKED_FIELDS} } }
        closedByPullRequestsReferences(first: 10) {
          nodes { number title url pullRequestState: state isDraft repository { name owner { login } } }
        }
        linkedBranches(first: 10) { nodes { id ref { name } } }
        participants(first: 20) { nodes { login avatarUrl } }
        ${REACTIONS}
        comments { totalCount }
        timelineItems(first: 100) { ${TIMELINE} }
      }
    }
  }
`;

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

export interface List<T> {
  nodes: (T | null)[];
}

interface IssueAnswer {
  repository: {
    planningStatuses?: List<{ name: string }> | null;
    viewerPermission?: string | null;
    defaultBranchRef?: { target?: { oid: string } | null } | null;
    issue: {
      id: string;
      title: string;
      number: number;
      url: string;
      state: string;
      stateReason?: string | null;
      createdAt: string;
      updatedAt: string;
      closedAt?: string | null;
      body?: string;
      bodyHTML: string;
      viewerCanUpdate?: boolean;
      viewerCanClose?: boolean;
      viewerCanReopen?: boolean;
      viewerCanReact?: boolean;
      viewerCanSubscribe?: boolean;
      viewerCanDelete?: boolean;
      locked?: boolean;
      isPinned?: boolean | null;
      viewerSubscription?: string | null;
      author?: Person | null;
      status?: { name: string } | null;
      issueType?: { name: string; color: string } | null;
      assignees?: List<Person>;
      labels?: List<{ name: string; color: string }> | null;
      milestone?: { title: string } | null;
      issueFieldValues?: List<ValueNode> | null;
      projectItems?: List<{
        project?: { title: string; number: number; owner?: { login?: string } } | null;
        fieldValues?: List<ValueNode> | null;
      }> | null;
      parent?: LinkedNode | null;
      subIssues?: List<LinkedNode> | null;
      subIssuesSummary?: { total: number; completed: number; percentCompleted: number } | null;
      blockedBy?: List<LinkedNode> | null;
      blocking?: List<LinkedNode> | null;
      relatesTo?: List<LinkedNode> | null;
      closedByPullRequestsReferences?: List<LinkedNode> | null;
      linkedBranches?: List<{ id: string; ref?: { name: string } | null }> | null;
      participants?: List<Person> | null;
      reactionGroups?: ReactionGroupNode[] | null;
      comments?: { totalCount: number } | null;
      timelineItems?: TimelinePage | null;
    } | null;
  } | null;
}

export function present<T>(list: List<T> | null | undefined): T[] {
  return (list?.nodes ?? []).filter((node): node is T => node !== null);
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
    path:
      owner && node.repository ? (isIssue ? issuePath : pullPath)(owner, node.repository.name, node.number) : undefined,
  };
}

/** Artifacts have no GraphQL type. A repository without them answers 404, which is no artifacts. */
export async function artifacts(github: GitHub, owner: string, name: string, number: number): Promise<Artifact[]> {
  try {
    const answer = await github.json<unknown>("GET", `/repos/${owner}/${name}/issues/${number}/artifacts`);
    const list = Array.isArray(answer) ? answer : ((answer as { artifacts?: unknown[] }).artifacts ?? []);
    return (list as Partial<Artifact>[]).map((each) => ({
      number: each.number ?? 0,
      type: each.type ?? "",
      name: each.name ?? "",
      body: each.body ?? "",
    }));
  } catch (error) {
    console.warn("Artifacts could not be read:", error instanceof Error ? error.message : error);
    return [];
  }
}

/** One issue, or nothing when there is none by that number that the caller may see. */
export async function issue(github: GitHub, owner: string, name: string, number: number): Promise<Issue | undefined> {
  const [answer, attached] = await Promise.all([
    github.graphql<IssueAnswer>(ISSUE, { owner, name, number }, true).catch((error: unknown) => {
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
  let page = found.timelineItems?.pageInfo;
  for (let pages = 1; page?.hasNextPage && page.endCursor && pages < MOST_PAGES; pages++) {
    const more = await github.graphql<{ node?: { timelineItems?: TimelinePage } | null }>(
      MORE_TIMELINE,
      { id: found.id, after: page.endCursor },
      true,
    );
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
                ? `/orgs/${item.project.owner.login}/projects/${item.project.number}`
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
