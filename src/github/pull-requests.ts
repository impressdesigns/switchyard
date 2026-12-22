/** Reading one pull request: what GitHub shows on its conversation page, with the changed files by name. */

import type { GitHub } from "./app";
import {
  type Artifact,
  artifacts,
  LINKED_FIELDS,
  type Linked,
  type LinkedNode,
  type List,
  type ProjectPlace,
  present,
  toLinked,
} from "./issues";
import { type Person, type Pill, PROJECT_FIELD_VALUES, SHOWN_ELSEWHERE, toPills, type ValueNode } from "./projects";
import {
  MORE_PULL_TIMELINE,
  PULL_TIMELINE,
  REACTIONS,
  type Reaction,
  type ReactionGroupNode,
  type TimelineItem,
  type TimelinePage,
  toReactions,
  toTimeline,
} from "./timeline";

/** One check or commit status on the newest commit. */
export interface Check {
  name: string;
  /** SUCCESS, FAILURE, PENDING and the like, in GitHub's words. */
  state: string;
  url?: string;
  /** The Actions workflow run it belongs to, when it has one, for running it again. */
  run?: number;
}

export interface Reviewer {
  name: string;
  avatarUrl?: string;
  /** REQUESTED, or the verdict of their latest review. */
  state: string;
}

export interface ChangedFile {
  path: string;
  additions: number;
  deletions: number;
  /** ADDED, MODIFIED, DELETED, RENAMED and the like. */
  change: string;
}

export interface PullRequest {
  id: string;
  organization: string;
  repository: string;
  number: number;
  title: string;
  url: string;
  /** OPEN, CLOSED or MERGED. */
  state: string;
  isDraft: boolean;
  /** The planning status, where the repository has them and GitHub returns one. */
  status?: string;
  author?: Person;
  createdAt: string;
  mergedAt?: string;
  mergedBy?: string;
  /** The Markdown as written, for editing. */
  body: string;
  bodyHTML: string;
  /** What the signed-in person may do to the pull request itself. */
  can: { update: boolean; close: boolean; reopen: boolean; react: boolean; subscribe: boolean };
  locked: boolean;
  subscription?: string;
  /** Whether the signed-in person opened it. */
  mine: boolean;
  base: string;
  /** The branch the changes come from, with its owner when that is a fork. */
  head: string;
  additions: number;
  deletions: number;
  commitCount: number;
  files: ChangedFile[];
  fileCount: number;
  /** MERGEABLE, CONFLICTING or UNKNOWN. */
  mergeable: string;
  /** CLEAN, BLOCKED, BEHIND, DIRTY, UNSTABLE and the like. */
  mergeState: string;
  /** APPROVED, CHANGES_REQUESTED or REVIEW_REQUIRED, where reviews are asked for. */
  reviewDecision?: string;
  /** The merge method auto-merge will use, when it is on. */
  autoMerge?: string;
  /** All the checks taken together. */
  checkState?: string;
  checks: Check[];
  reviewers: Reviewer[];
  assignees: Person[];
  labels: Pill[];
  milestone?: string;
  projects: ProjectPlace[];
  /** The issues this closes when it merges. */
  issues: Linked[];
  participants: Person[];
  reactions: Reaction[];
  /** Comments, reviews, commits and the events between them, oldest first. */
  timeline: TimelineItem[];
  commentCount: number;
  artifacts: Artifact[];
}

const MOST_PAGES = 10;

export const PULL_REQUEST = `
  query($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      pullRequest(number: $number) {
        id title number url state isDraft createdAt mergedAt body bodyHTML
        viewerCanUpdate viewerCanClose viewerCanReopen viewerCanReact viewerCanSubscribe
        locked viewerSubscription viewerDidAuthor
        author { login avatarUrl }
        mergedBy { login }
        planningStatus { name }
        baseRefName headRefName isCrossRepository headRepositoryOwner { login }
        additions deletions changedFiles
        commits { totalCount }
        files(first: 100) { nodes { path additions deletions changeType } }
        mergeable mergeStateStatus reviewDecision
        autoMergeRequest { mergeMethod }
        statusCheckRollup {
          state
          contexts(first: 100) {
            nodes {
              __typename
              ... on CheckRun { name status conclusion detailsUrl checkSuite { workflowRun { databaseId } } }
              ... on StatusContext { context statusState: state targetUrl }
            }
          }
        }
        reviewRequests(first: 20) {
          nodes {
            requestedReviewer {
              ... on User { login avatarUrl } ... on Bot { login avatarUrl } ... on Mannequin { login avatarUrl }
              ... on Team { name } ... on EnterpriseTeam { name }
            }
          }
        }
        latestOpinionatedReviews(first: 20) { nodes { state author { login avatarUrl } } }
        assignees(first: 20) { nodes { login avatarUrl } }
        labels(first: 50) { nodes { name color } }
        milestone { title }
        projectItems(first: 10) {
          nodes {
            project { title number owner { ... on Organization { login } } }
            ${PROJECT_FIELD_VALUES}
          }
        }
        closingIssuesReferences(first: 20) { nodes { ${LINKED_FIELDS} } }
        participants(first: 20) { nodes { login avatarUrl } }
        ${REACTIONS}
        comments { totalCount }
        timelineItems(first: 100) { ${PULL_TIMELINE} }
      }
    }
  }
`;

interface CheckNode {
  __typename: string;
  name?: string;
  status?: string;
  conclusion?: string | null;
  detailsUrl?: string | null;
  checkSuite?: { workflowRun?: { databaseId?: number | null } | null } | null;
  context?: string;
  statusState?: string;
  targetUrl?: string | null;
}

interface PullRequestAnswer {
  repository: {
    pullRequest: {
      id: string;
      title: string;
      number: number;
      url: string;
      state: string;
      isDraft?: boolean;
      createdAt: string;
      mergedAt?: string | null;
      body?: string;
      bodyHTML: string;
      viewerCanUpdate?: boolean;
      viewerCanClose?: boolean;
      viewerCanReopen?: boolean;
      viewerCanReact?: boolean;
      viewerCanSubscribe?: boolean;
      locked?: boolean;
      viewerSubscription?: string | null;
      viewerDidAuthor?: boolean;
      author?: Person | null;
      mergedBy?: { login: string } | null;
      planningStatus?: { name: string } | null;
      baseRefName: string;
      headRefName: string;
      isCrossRepository?: boolean;
      headRepositoryOwner?: { login: string } | null;
      additions?: number;
      deletions?: number;
      changedFiles?: number;
      commits?: { totalCount: number } | null;
      files?: List<{ path: string; additions: number; deletions: number; changeType: string }> | null;
      mergeable?: string;
      mergeStateStatus?: string;
      reviewDecision?: string | null;
      autoMergeRequest?: { mergeMethod: string } | null;
      statusCheckRollup?: { state: string; contexts?: List<CheckNode> | null } | null;
      reviewRequests?: List<{
        requestedReviewer?: { login?: string; avatarUrl?: string; name?: string } | null;
      }> | null;
      latestOpinionatedReviews?: List<{ state: string; author?: Person | null }> | null;
      assignees?: List<Person>;
      labels?: List<{ name: string; color: string }> | null;
      milestone?: { title: string } | null;
      projectItems?: List<{
        project?: { title: string; number: number; owner?: { login?: string } } | null;
        fieldValues?: List<ValueNode> | null;
      }> | null;
      closingIssuesReferences?: List<LinkedNode> | null;
      participants?: List<Person> | null;
      reactionGroups?: ReactionGroupNode[] | null;
      comments?: { totalCount: number } | null;
      timelineItems?: TimelinePage | null;
    } | null;
  } | null;
}

function toCheck(node: CheckNode): Check {
  if (node.__typename === "StatusContext") {
    return { name: node.context ?? "", state: node.statusState ?? "PENDING", url: node.targetUrl ?? undefined };
  }
  // A check run that has finished has a conclusion; one still going has only its status.
  return {
    name: node.name ?? "",
    state: node.conclusion ?? node.status ?? "PENDING",
    url: node.detailsUrl ?? undefined,
    run: node.checkSuite?.workflowRun?.databaseId ?? undefined,
  };
}

/** One pull request, or nothing when there is none by that number that the caller may see. */
export async function pullRequest(
  github: GitHub,
  owner: string,
  name: string,
  number: number,
): Promise<PullRequest | undefined> {
  const [answer, attached] = await Promise.all([
    github.graphql<PullRequestAnswer>(PULL_REQUEST, { owner, name, number }, true).catch((error: unknown) => {
      // GitHub answers a missing pull request with an error and no data.
      if (error instanceof Error && /Could not resolve/.test(error.message)) return undefined;
      throw error;
    }),
    artifacts(github, owner, name, number),
  ]);
  const found = answer?.repository?.pullRequest;
  if (!found) return undefined;
  const timeline = toTimeline(found.timelineItems?.nodes ?? [], found.number);
  let page = found.timelineItems?.pageInfo;
  for (let pages = 1; page?.hasNextPage && page.endCursor && pages < MOST_PAGES; pages++) {
    const more = await github.graphql<{ node?: { timelineItems?: TimelinePage } | null }>(
      MORE_PULL_TIMELINE,
      { id: found.id, after: page.endCursor },
      true,
    );
    timeline.push(...toTimeline(more.node?.timelineItems?.nodes ?? [], found.number));
    page = more.node?.timelineItems?.pageInfo;
  }
  const asked = present(found.reviewRequests).flatMap((request) => {
    const reviewer = request.requestedReviewer;
    const called = reviewer?.login ?? reviewer?.name;
    return called ? [{ name: called, avatarUrl: reviewer?.avatarUrl, state: "REQUESTED" }] : [];
  });
  const answered = present(found.latestOpinionatedReviews).flatMap((review) =>
    review.author && !asked.some((each) => each.name === review.author?.login)
      ? [{ name: review.author.login, avatarUrl: review.author.avatarUrl, state: review.state }]
      : [],
  );
  const taken = new Set(SHOWN_ELSEWHERE);
  return {
    id: found.id,
    organization: owner,
    repository: name,
    number: found.number,
    title: found.title,
    url: found.url,
    state: found.state,
    isDraft: found.isDraft ?? false,
    status: found.planningStatus?.name,
    author: found.author ?? undefined,
    createdAt: found.createdAt,
    mergedAt: found.mergedAt ?? undefined,
    mergedBy: found.mergedBy?.login,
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
    mine: found.viewerDidAuthor ?? false,
    base: found.baseRefName,
    head:
      found.isCrossRepository && found.headRepositoryOwner
        ? `${found.headRepositoryOwner.login}:${found.headRefName}`
        : found.headRefName,
    additions: found.additions ?? 0,
    deletions: found.deletions ?? 0,
    commitCount: found.commits?.totalCount ?? 0,
    files: present(found.files).map((file) => ({
      path: file.path,
      additions: file.additions,
      deletions: file.deletions,
      change: file.changeType,
    })),
    fileCount: found.changedFiles ?? 0,
    mergeable: found.mergeable ?? "UNKNOWN",
    mergeState: found.mergeStateStatus ?? "UNKNOWN",
    reviewDecision: found.reviewDecision ?? undefined,
    autoMerge: found.autoMergeRequest?.mergeMethod,
    checkState: found.statusCheckRollup?.state,
    checks: present(found.statusCheckRollup?.contexts).map(toCheck),
    reviewers: [...asked, ...answered],
    assignees: present(found.assignees),
    labels: present(found.labels).map((label) => ({ text: label.name, color: label.color })),
    milestone: found.milestone?.title,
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
    issues: present(found.closingIssuesReferences).map((node) => toLinked(node, true)),
    participants: present(found.participants),
    reactions: toReactions(found.reactionGroups),
    timeline,
    commentCount: found.comments?.totalCount ?? 0,
    artifacts: attached,
  };
}
