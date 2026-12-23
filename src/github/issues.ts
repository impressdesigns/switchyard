/** Reading one issue: everything GitHub shows on its page. */

import type { GitHub } from "./app";
import { artifacts } from "./artifacts";
import { present } from "./connections";
import { graphql } from "./generated";
import { statusColor } from "./issue-editing";
import { type Item, missing, toItem, wholeTimeline } from "./item";
import { issuePath, type Pill, pullPath, type Reference, SHOWN_ELSEWHERE, toPills } from "./projects";
import { MORE_TIMELINE } from "./timeline";

/** Another issue or pull request, with the page for it here. */
export interface Linked extends Reference {
  /** Its id on GitHub, for a write that names it. */
  id?: string;
  path?: string;
}

export interface Issue extends Item {
  state: string;
  stateReason?: string;
  /** The planning status, where the repository has them and GitHub returns one. */
  status?: string;
  statusColor?: string;
  updatedAt: string;
  closedAt?: string;
  can: Item["can"] & {
    delete: boolean;
    /** Pinning, transferring and making branches, which take write access to the repository. */
    push: boolean;
  };
  pinned: boolean;
  type?: Pill;
  fields: Pill[];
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
}

graphql(`fragment Linked on Issue { id number title url state stateReason repository { name owner { login } } }`);

export const ISSUE = graphql(`
  query Issue($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      planningStatuses(first: 20) { nodes { name } }
      viewerPermission
      defaultBranchRef { target { oid } }
      issue(number: $number) {
        id title number url state stateReason createdAt updatedAt closedAt body bodyHTML
        ...Edits
        viewerCanUpdate viewerCanClose viewerCanReopen viewerCanReact viewerCanSubscribe viewerCanDelete
        locked isPinned viewerSubscription
        author { ...Actor }
        status { name category { key } }
        issueType { name color }
        assignees(first: 20) { nodes { ...Person } }
        labels(first: 50) { nodes { name color } }
        milestone { title }
        ...IssueFieldValues
        projectItems(first: 10) {
          nodes { ...Place }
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
        participants(first: 20) { nodes { ...Person } }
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

/** One issue, or nothing when there is none by that number that the caller may see. */
export async function issue(github: GitHub, owner: string, name: string, number: number): Promise<Issue | undefined> {
  const [answer, attached] = await Promise.all([
    github.graphql(ISSUE, { owner, name, number }, true).catch((error: unknown) => {
      if (missing(error)) return undefined;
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
  const timeline = await wholeTimeline(found.timelineItems, found.number, async (after) => {
    const more = await github.graphql(MORE_TIMELINE, { id: found.id, after }, true);
    return more.node?.timelineItems;
  });
  const fields = toPills(found.issueFieldValues?.nodes, new Set());
  const taken = new Set([...SHOWN_ELSEWHERE, ...fields.map((pill) => pill.field ?? "")]);
  const item = toItem(found, { owner, name, timeline, artifacts: attached, taken });
  return {
    ...item,
    state: found.state,
    stateReason: found.stateReason ?? undefined,
    status: found.status?.name,
    statusColor: found.status ? statusColor(found.status.category.key) : undefined,
    updatedAt: found.updatedAt,
    closedAt: found.closedAt ?? undefined,
    can: {
      ...item.can,
      delete: found.viewerCanDelete ?? false,
      push: ["WRITE", "MAINTAIN", "ADMIN"].includes(answer?.repository?.viewerPermission ?? ""),
    },
    pinned: found.isPinned ?? false,
    type: found.issueType ? { text: found.issueType.name, color: found.issueType.color } : undefined,
    fields,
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
  };
}
