/** What can be changed on a pull request: the choices on offer, what is set, and the writes. */

import type { GitHub } from "./app";
import { present } from "./connections";
import { graphql } from "./generated";
import type { PullEditingQuery } from "./generated/graphql";
import { type Choice, type EditableProject, type Selection, statusChoice, toEditableProjects } from "./issue-editing";

export const MERGE_METHODS = ["MERGE", "SQUASH", "REBASE"] as const;
export const REVIEW_EVENTS = ["COMMENT", "APPROVE", "REQUEST_CHANGES"] as const;
export const UPDATE_METHODS = ["MERGE", "REBASE"] as const;

/** Each part is present only when the signed-in person may change it. */
export interface PullEditing {
  assignees?: Selection;
  labels?: Selection;
  milestone?: Selection;
  status?: Selection;
  /** The people and the teams who can be asked. */
  reviewers?: { people: Selection; teams: Selection };
  projects: EditableProject[];
  /** The ways this repository merges, the usual one first, for someone who may push to it. */
  merge?: { methods: string[]; auto: boolean; stopAuto: boolean };
  /** Whether the person may push to the repository, which dismissing a review takes. */
  push: boolean;
  /** Whether the branch can be brought up to date with its base. */
  updateBranch: boolean;
  /** The branch's id, when it can be deleted. */
  branch?: string;
  /** The newest commit, so a merge is of what the page showed. */
  head?: string;
}

export const PULL_EDITING = graphql(`
  query PullEditing($owner: String!, $name: String!, $number: Int!) {
    organization(login: $owner) {
      teams(first: 100, orderBy: { field: NAME, direction: ASC }) { nodes { id name } }
    }
    repository(owner: $owner, name: $name) {
      viewerPermission viewerDefaultMergeMethod
      mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed autoMergeAllowed
      assignableUsers(first: 100) { nodes { id login avatarUrl name } }
      labels(first: 100, orderBy: { field: NAME, direction: ASC }) { nodes { id name color description } }
      milestones(first: 50, states: [OPEN]) { nodes { id title } }
      planningStatuses(first: 30) { nodes { id name category { key } } }
      pullRequest(number: $number) {
        state isDraft headRefOid
        headRef { id }
        author { login }
        viewerCanAssign viewerCanLabel viewerCanUpdate viewerCanSetPlanningStatus viewerCanUpdateBranch
        viewerCanEnableAutoMerge viewerCanDisableAutoMerge viewerCanDeleteHeadRef
        assignees(first: 20) { nodes { id } }
        labels(first: 50) { nodes { id } }
        milestone { id }
        planningStatus { id }
        reviewRequests(first: 20) {
          nodes { requestedReviewer { ... on User { id } ... on Team { id name } } }
        }
        projectItems(first: 10) { nodes { ...EditableProjectItem } }
      }
    }
  }
`);

interface Identified {
  id: string;
}

const MAY_PUSH = new Set(["WRITE", "MAINTAIN", "ADMIN"]);

/**
 * The choices for a pull request's page. Anything GitHub withholds, or that
 * the person may not change, is left out, and the page shows that part as read.
 */
export async function pullEditing(github: GitHub, owner: string, name: string, number: number): Promise<PullEditing> {
  const nothing = { projects: [], push: false, updateBranch: false };
  let answer: PullEditingQuery;
  try {
    answer = await github.graphql(PULL_EDITING, { owner, name, number }, true);
  } catch (error) {
    console.warn("The choices for editing could not be read:", error instanceof Error ? error.message : error);
    return nothing;
  }
  const repository = answer.repository;
  const pull = repository?.pullRequest;
  if (!repository || !pull) return nothing;
  const selection = (options: Choice[], current: (Identified | null | undefined)[]): Selection => ({
    options,
    current: current.flatMap((each) => (each ? [each.id] : [])),
  });
  const people = present(repository.assignableUsers).map((user) => ({
    id: user.id,
    name: user.login,
    avatarUrl: user.avatarUrl,
    description: user.name,
  }));
  const statuses = present(repository.planningStatuses).map(statusChoice);
  const asked = present(pull.reviewRequests).flatMap((request): { id: string; name?: string }[] => {
    const reviewer = request.requestedReviewer;
    if (!reviewer || !("id" in reviewer)) return [];
    return [{ id: reviewer.id, name: "name" in reviewer ? reviewer.name : undefined }];
  });
  const askedTeams = asked.flatMap((each) => (each.name ? [{ id: each.id, name: each.name }] : []));
  const teams = [
    ...askedTeams,
    ...present(answer.organization?.teams).filter((team) => !askedTeams.some((each) => each.id === team.id)),
  ];
  const allowed = [
    repository.mergeCommitAllowed ? "MERGE" : "",
    repository.squashMergeAllowed ? "SQUASH" : "",
    repository.rebaseMergeAllowed ? "REBASE" : "",
  ].filter((method) => method !== "");
  const usual = repository.viewerDefaultMergeMethod ?? "";
  const open = pull.state === "OPEN";
  return {
    assignees: pull.viewerCanAssign ? selection(people, present(pull.assignees)) : undefined,
    labels: pull.viewerCanLabel ? selection(present(repository.labels), present(pull.labels)) : undefined,
    milestone: pull.viewerCanUpdate
      ? selection(
          present(repository.milestones).map((each) => ({ id: each.id, name: each.title })),
          [pull.milestone],
        )
      : undefined,
    // Where a repository has no statuses there is nothing to choose.
    status:
      pull.viewerCanSetPlanningStatus && statuses.length > 0 ? selection(statuses, [pull.planningStatus]) : undefined,
    reviewers:
      open && pull.viewerCanAssign
        ? {
            // Nobody reviews their own pull request.
            people: selection(
              people.filter((person) => person.name !== pull.author?.login),
              asked.filter((each) => !each.name),
            ),
            teams: selection(teams, askedTeams),
          }
        : undefined,
    projects: toEditableProjects(pull.projectItems),
    merge:
      open && !pull.isDraft && MAY_PUSH.has(repository.viewerPermission ?? "") && allowed.length > 0
        ? {
            methods: [...allowed].sort((a, b) => Number(b === usual) - Number(a === usual)),
            auto: Boolean(repository.autoMergeAllowed && pull.viewerCanEnableAutoMerge),
            stopAuto: pull.viewerCanDisableAutoMerge ?? false,
          }
        : undefined,
    push: MAY_PUSH.has(repository.viewerPermission ?? ""),
    updateBranch: open && (pull.viewerCanUpdateBranch ?? false),
    branch: !open && pull.viewerCanDeleteHeadRef ? pull.headRef?.id : undefined,
    head: pull.headRefOid,
  };
}

export const UPDATE_PULL = graphql(`
  mutation UpdatePull($input: UpdatePullRequestInput!) { updatePullRequest(input: $input) { clientMutationId } }
`);
export const CLOSE_PULL = graphql(`
  mutation ClosePull($pull: ID!) { closePullRequest(input: { pullRequestId: $pull }) { clientMutationId } }
`);
export const REOPEN_PULL = graphql(`
  mutation ReopenPull($pull: ID!) { reopenPullRequest(input: { pullRequestId: $pull }) { clientMutationId } }
`);
export const READY = graphql(`
  mutation Ready($pull: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $pull }) { clientMutationId } }
`);
export const TO_DRAFT = graphql(`
  mutation ToDraft($pull: ID!) { convertPullRequestToDraft(input: { pullRequestId: $pull }) { clientMutationId } }
`);
export const MERGE = graphql(`
  mutation Merge($pull: ID!, $how: PullRequestMergeMethod!, $head: GitObjectID) {
    mergePullRequest(input: { pullRequestId: $pull, mergeMethod: $how, expectedHeadOid: $head }) {
      clientMutationId
    }
  }
`);
export const AUTO_MERGE = graphql(`
  mutation AutoMerge($pull: ID!, $how: PullRequestMergeMethod!, $head: GitObjectID) {
    enablePullRequestAutoMerge(input: { pullRequestId: $pull, mergeMethod: $how, expectedHeadOid: $head }) {
      clientMutationId
    }
  }
`);
export const STOP_AUTO_MERGE = graphql(`
  mutation StopAutoMerge($pull: ID!) { disablePullRequestAutoMerge(input: { pullRequestId: $pull }) { clientMutationId } }
`);
export const UPDATE_BRANCH = graphql(`
  mutation UpdateBranch($pull: ID!, $how: PullRequestBranchUpdateMethod!, $head: GitObjectID) {
    updatePullRequestBranch(input: { pullRequestId: $pull, updateMethod: $how, expectedHeadOid: $head }) {
      clientMutationId
    }
  }
`);
export const REQUEST_REVIEWS = graphql(`
  mutation RequestReviews($pull: ID!, $people: [ID!], $teams: [ID!]) {
    requestReviews(input: { pullRequestId: $pull, userIds: $people, teamIds: $teams, union: false }) {
      clientMutationId
    }
  }
`);
export const SET_PULL_STATUS = graphql(`
  mutation SetPullStatus($pull: ID!, $status: ID!) {
    setPullRequestStatus(input: { pullRequestId: $pull, statusId: $status }) { clientMutationId }
  }
`);
export const ADD_REVIEW = graphql(`
  mutation AddReview($pull: ID!, $event: PullRequestReviewEvent!, $body: String) {
    addPullRequestReview(input: { pullRequestId: $pull, event: $event, body: $body }) {
      pullRequestReview { id }
    }
  }
`);
export const DISMISS_REVIEW = graphql(`
  mutation DismissReview($review: ID!, $message: String!) {
    dismissPullRequestReview(input: { pullRequestReviewId: $review, message: $message }) { clientMutationId }
  }
`);
export const DELETE_BRANCH = graphql(`
  mutation DeleteBranch($branch: ID!) { deleteRef(input: { refId: $branch }) { clientMutationId } }
`);

/** Sends a review with no comments on the code, and returns its id, to come back to it. */
export async function addReview(
  github: GitHub,
  pull: string,
  event: (typeof REVIEW_EVENTS)[number],
  body: string | undefined,
): Promise<string | undefined> {
  const answer = await github.graphql(ADD_REVIEW, { pull, event, body });
  return answer.addPullRequestReview?.pullRequestReview?.id;
}
