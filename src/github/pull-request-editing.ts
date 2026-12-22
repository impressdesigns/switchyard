/** What can be changed on a pull request: the choices on offer, what is set, and the writes. */

import type { GitHub } from "./app";
import {
  type Choice,
  EDITABLE_PROJECT_ITEMS,
  type EditableProject,
  type List,
  type ProjectItemNode,
  type Selection,
  toEditableProjects,
} from "./issue-editing";

export const MERGE_METHODS = ["MERGE", "SQUASH", "REBASE"];
export const REVIEW_EVENTS = ["COMMENT", "APPROVE", "REQUEST_CHANGES"];
export const UPDATE_METHODS = ["MERGE", "REBASE"];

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

export const PULL_EDITING = `
  query($owner: String!, $name: String!, $number: Int!) {
    organization(login: $owner) {
      teams(first: 100, orderBy: { field: NAME, direction: ASC }) { nodes { id name } }
    }
    repository(owner: $owner, name: $name) {
      viewerPermission viewerDefaultMergeMethod
      mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed autoMergeAllowed
      assignableUsers(first: 100) { nodes { id login avatarUrl } }
      labels(first: 100, orderBy: { field: NAME, direction: ASC }) { nodes { id name color } }
      milestones(first: 50, states: [OPEN]) { nodes { id title } }
      planningStatuses(first: 30) { nodes { id name } }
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
        ${EDITABLE_PROJECT_ITEMS}
      }
    }
  }
`;

interface Identified {
  id: string;
}

interface PullEditingAnswer {
  /** Absent where the owner is a person, who has no teams. */
  organization?: { teams?: List<{ id: string; name: string }> | null } | null;
  repository: {
    viewerPermission?: string | null;
    viewerDefaultMergeMethod?: string;
    mergeCommitAllowed?: boolean;
    squashMergeAllowed?: boolean;
    rebaseMergeAllowed?: boolean;
    autoMergeAllowed?: boolean;
    assignableUsers?: List<{ id: string; login: string; avatarUrl: string }> | null;
    labels?: List<{ id: string; name: string; color: string }> | null;
    milestones?: List<{ id: string; title: string }> | null;
    planningStatuses?: List<{ id: string; name: string }> | null;
    pullRequest: {
      state: string;
      isDraft?: boolean;
      headRefOid?: string;
      headRef?: Identified | null;
      author?: { login: string } | null;
      viewerCanAssign?: boolean;
      viewerCanLabel?: boolean;
      viewerCanUpdate?: boolean;
      viewerCanSetPlanningStatus?: boolean;
      viewerCanUpdateBranch?: boolean;
      viewerCanEnableAutoMerge?: boolean;
      viewerCanDisableAutoMerge?: boolean;
      viewerCanDeleteHeadRef?: boolean;
      assignees?: List<Identified> | null;
      labels?: List<Identified> | null;
      milestone?: Identified | null;
      planningStatus?: Identified | null;
      reviewRequests?: List<{ requestedReviewer?: { id?: string; name?: string } | null }> | null;
      projectItems?: List<ProjectItemNode> | null;
    } | null;
  } | null;
}

function present<T>(list: List<T> | null | undefined): T[] {
  return (list?.nodes ?? []).filter((node): node is T => node !== null);
}

const MAY_PUSH = new Set(["WRITE", "MAINTAIN", "ADMIN"]);

/**
 * The choices for a pull request's page. Anything GitHub withholds, or that
 * the person may not change, is left out, and the page shows that part as read.
 */
export async function pullEditing(github: GitHub, owner: string, name: string, number: number): Promise<PullEditing> {
  const nothing = { projects: [], push: false, updateBranch: false };
  let answer: PullEditingAnswer;
  try {
    answer = await github.graphql<PullEditingAnswer>(PULL_EDITING, { owner, name, number }, true);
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
  }));
  const statuses = present(repository.planningStatuses);
  const asked = present(pull.reviewRequests).flatMap((request) =>
    request.requestedReviewer?.id ? [{ id: request.requestedReviewer.id, name: request.requestedReviewer.name }] : [],
  );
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

export const UPDATE_PULL = `
  mutation($input: UpdatePullRequestInput!) { updatePullRequest(input: $input) { clientMutationId } }
`;
export const CLOSE_PULL = `
  mutation($pull: ID!) { closePullRequest(input: { pullRequestId: $pull }) { clientMutationId } }
`;
export const REOPEN_PULL = `
  mutation($pull: ID!) { reopenPullRequest(input: { pullRequestId: $pull }) { clientMutationId } }
`;
export const READY = `
  mutation($pull: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $pull }) { clientMutationId } }
`;
export const TO_DRAFT = `
  mutation($pull: ID!) { convertPullRequestToDraft(input: { pullRequestId: $pull }) { clientMutationId } }
`;
export const MERGE = `
  mutation($pull: ID!, $method: PullRequestMergeMethod!, $head: GitObjectID) {
    mergePullRequest(input: { pullRequestId: $pull, mergeMethod: $method, expectedHeadOid: $head }) {
      clientMutationId
    }
  }
`;
export const AUTO_MERGE = `
  mutation($pull: ID!, $method: PullRequestMergeMethod!, $head: GitObjectID) {
    enablePullRequestAutoMerge(input: { pullRequestId: $pull, mergeMethod: $method, expectedHeadOid: $head }) {
      clientMutationId
    }
  }
`;
export const STOP_AUTO_MERGE = `
  mutation($pull: ID!) { disablePullRequestAutoMerge(input: { pullRequestId: $pull }) { clientMutationId } }
`;
export const UPDATE_BRANCH = `
  mutation($pull: ID!, $method: PullRequestBranchUpdateMethod!, $head: GitObjectID) {
    updatePullRequestBranch(input: { pullRequestId: $pull, updateMethod: $method, expectedHeadOid: $head }) {
      clientMutationId
    }
  }
`;
export const REQUEST_REVIEWS = `
  mutation($pull: ID!, $people: [ID!], $teams: [ID!]) {
    requestReviews(input: { pullRequestId: $pull, userIds: $people, teamIds: $teams, union: false }) {
      clientMutationId
    }
  }
`;
export const SET_PULL_STATUS = `
  mutation($pull: ID!, $status: ID!) {
    setPullRequestStatus(input: { pullRequestId: $pull, statusId: $status }) { clientMutationId }
  }
`;
export const ADD_REVIEW = `
  mutation($pull: ID!, $event: PullRequestReviewEvent!, $body: String) {
    addPullRequestReview(input: { pullRequestId: $pull, event: $event, body: $body }) {
      pullRequestReview { id }
    }
  }
`;
export const DISMISS_REVIEW = `
  mutation($review: ID!, $message: String!) {
    dismissPullRequestReview(input: { pullRequestReviewId: $review, message: $message }) { clientMutationId }
  }
`;
export const DELETE_BRANCH = `
  mutation($branch: ID!) { deleteRef(input: { refId: $branch }) { clientMutationId } }
`;

/** Sends a review with no comments on the code, and returns its id, to come back to it. */
export async function addReview(
  github: GitHub,
  pull: string,
  event: string,
  body: string | undefined,
): Promise<string | undefined> {
  const answer = await github.graphql<{ addPullRequestReview?: { pullRequestReview?: { id: string } | null } }>(
    ADD_REVIEW,
    { pull, event, body },
  );
  return answer.addPullRequestReview?.pullRequestReview?.id;
}
