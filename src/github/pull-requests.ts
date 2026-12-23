/** Reading one pull request: what GitHub shows on its conversation page, with the changed files by name. */

import type { GitHub } from "./app";
import { artifacts } from "./artifacts";
import { present } from "./connections";
import { graphql } from "./generated";
import { statusColor } from "./issue-editing";
import { type Linked, toLinked } from "./issues";
import { type Item, missing, toItem, wholeTimeline } from "./item";
import { MORE_PULL_TIMELINE } from "./timeline";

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
  /** A person's login, or a team's name. */
  name: string;
  /** A person, by login and the name on their profile. A team has none. */
  person?: { login: string; name?: string | null };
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

export interface PullRequest extends Item {
  /** OPEN, CLOSED or MERGED. */
  state: string;
  isDraft: boolean;
  /** The planning status, where the repository has them and GitHub returns one. */
  status?: string;
  statusColor?: string;
  mergedAt?: string;
  mergedBy?: string;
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
  /** The issues this closes when it merges. */
  issues: Linked[];
}

export const PULL_REQUEST = graphql(`
  query PullRequest($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      pullRequest(number: $number) {
        id title number url state isDraft createdAt mergedAt body bodyHTML
        ...Edits
        viewerCanUpdate viewerCanClose viewerCanReopen viewerCanReact viewerCanSubscribe
        locked viewerSubscription viewerDidAuthor
        author { ...Actor }
        mergedBy { login }
        planningStatus { name category { key } }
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
              ... on User { login avatarUrl fullName: name } ... on Bot { login avatarUrl } ... on Mannequin { login avatarUrl }
              ... on Team { name } ... on EnterpriseTeam { name }
            }
          }
        }
        latestOpinionatedReviews(first: 20) { nodes { state author { ...Actor } } }
        assignees(first: 20) { nodes { ...Person } }
        labels(first: 50) { nodes { name color } }
        milestone { title }
        projectItems(first: 10) {
          nodes { ...Place }
        }
        closingIssuesReferences(first: 20) { nodes { ...Linked } }
        participants(first: 20) { nodes { ...Person } }
        ...Reactions
        comments { totalCount }
        timelineItems(first: 100) { ...PullTimeline }
      }
    }
  }
`);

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
    github.graphql(PULL_REQUEST, { owner, name, number }, true).catch((error: unknown) => {
      if (missing(error)) return undefined;
      throw error;
    }),
    artifacts(github, owner, name, number, true),
  ]);
  const found = answer?.repository?.pullRequest;
  if (!found) return undefined;
  const timeline = await wholeTimeline(found.timelineItems, found.number, async (after) => {
    const more = await github.graphql(MORE_PULL_TIMELINE, { id: found.id, after }, true);
    return more.node?.timelineItems;
  });
  const asked = present(found.reviewRequests).flatMap((request): Reviewer[] => {
    const reviewer = request.requestedReviewer;
    if (!reviewer) return [];
    return "login" in reviewer
      ? [
          {
            name: reviewer.login,
            person: { login: reviewer.login, name: "fullName" in reviewer ? reviewer.fullName : undefined },
            avatarUrl: reviewer.avatarUrl,
            state: "REQUESTED",
          },
        ]
      : [{ name: reviewer.name, state: "REQUESTED" }];
  });
  const answered = present(found.latestOpinionatedReviews).flatMap((review) =>
    review.author && !asked.some((each) => each.name === review.author?.login)
      ? [
          {
            name: review.author.login,
            person: { login: review.author.login, name: "name" in review.author ? review.author.name : undefined },
            avatarUrl: review.author.avatarUrl,
            state: review.state,
          },
        ]
      : [],
  );
  return {
    ...toItem(found, { owner, name, timeline, artifacts: attached }),
    state: found.state,
    isDraft: found.isDraft ?? false,
    status: found.planningStatus?.name,
    statusColor: found.planningStatus ? statusColor(found.planningStatus.category.key) : undefined,
    mergedAt: found.mergedAt ?? undefined,
    mergedBy: found.mergedBy?.login,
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
    issues: present(found.closingIssuesReferences).map((node) => toLinked(node, true)),
  };
}
