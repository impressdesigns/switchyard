/** Reading one issue: everything GitHub shows on its page. */

import type { GitHub } from "./app";
import {
  ISSUE_FIELD_VALUES,
  issuePath,
  type Person,
  type Pill,
  PROJECT_FIELD_VALUES,
  type Reference,
  SHOWN_ELSEWHERE,
  toPills,
  type ValueNode,
} from "./projects";

/** Another issue or pull request, with the page for it here when it is an issue. */
export interface Linked extends Reference {
  path?: string;
}

export interface Comment {
  id: string;
  author?: Person;
  createdAt: string;
  /** HTML as GitHub renders and sanitizes it. */
  bodyHTML: string;
  /** Why it is hidden, when it is. */
  hidden?: string;
  url: string;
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
  bodyHTML: string;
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
  branches: string[];
  participants: Person[];
  reactions: { content: string; count: number }[];
  comments: Comment[];
  commentCount: number;
  artifacts: Artifact[];
}

const LINKED = "number title url state stateReason repository { name owner { login } }";

const ISSUE = `
  query($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      planningStatuses(first: 20) { nodes { name } }
      issue(number: $number) {
        id title number url state stateReason createdAt updatedAt closedAt bodyHTML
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
        parent { ${LINKED} }
        subIssues(first: 50) { nodes { ${LINKED} } }
        subIssuesSummary { total completed percentCompleted }
        blockedBy(first: 20) { nodes { ${LINKED} } }
        blocking(first: 20) { nodes { ${LINKED} } }
        relatesTo(first: 20) { nodes { ${LINKED} } }
        closedByPullRequestsReferences(first: 10) {
          nodes { number title url pullRequestState: state isDraft repository { name owner { login } } }
        }
        linkedBranches(first: 10) { nodes { ref { name } } }
        participants(first: 20) { nodes { login avatarUrl } }
        reactionGroups { content reactors { totalCount } }
        comments(first: 100) {
          totalCount
          nodes { id url createdAt bodyHTML isMinimized minimizedReason author { login avatarUrl } }
        }
      }
    }
  }
`;

interface LinkedNode {
  number: number;
  title: string;
  url: string;
  state?: string;
  pullRequestState?: string;
  stateReason?: string | null;
  isDraft?: boolean;
  repository?: { name: string; owner?: { login: string } };
}

interface List<T> {
  nodes: (T | null)[];
}

interface IssueAnswer {
  repository: {
    planningStatuses?: List<{ name: string }> | null;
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
      bodyHTML: string;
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
      linkedBranches?: List<{ ref?: { name: string } | null }> | null;
      participants?: List<Person> | null;
      reactionGroups?: { content: string; reactors: { totalCount: number } }[] | null;
      comments?: {
        totalCount: number;
        nodes: ({
          id: string;
          url: string;
          createdAt: string;
          bodyHTML: string;
          isMinimized: boolean;
          minimizedReason?: string | null;
          author?: Person | null;
        } | null)[];
      } | null;
    } | null;
  } | null;
}

function present<T>(list: List<T> | null | undefined): T[] {
  return (list?.nodes ?? []).filter((node): node is T => node !== null);
}

function toLinked(node: LinkedNode, isIssue: boolean): Linked {
  const owner = node.repository?.owner?.login;
  return {
    repository: node.repository?.name,
    number: node.number,
    title: node.title,
    url: node.url,
    state: node.state ?? node.pullRequestState,
    isDraft: node.isDraft,
    path: isIssue && owner && node.repository ? issuePath(owner, node.repository.name, node.number) : undefined,
  };
}

/** Artifacts have no GraphQL type. A repository without them answers 404, which is no artifacts. */
async function artifacts(github: GitHub, owner: string, name: string, number: number): Promise<Artifact[]> {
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
    bodyHTML: found.bodyHTML,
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
    branches: present(found.linkedBranches).flatMap((branch) => (branch.ref ? [branch.ref.name] : [])),
    participants: present(found.participants),
    reactions: (found.reactionGroups ?? [])
      .map((group) => ({ content: group.content, count: group.reactors.totalCount }))
      .filter((group) => group.count > 0),
    comments: present(found.comments).map((comment) => ({
      id: comment.id,
      author: comment.author ?? undefined,
      createdAt: comment.createdAt,
      bodyHTML: comment.bodyHTML,
      hidden: comment.isMinimized ? (comment.minimizedReason ?? "hidden") : undefined,
      url: comment.url,
    })),
    commentCount: found.comments?.totalCount ?? 0,
    artifacts: attached,
  };
}
