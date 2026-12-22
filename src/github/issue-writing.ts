/** Writes to an issue's conversation: its title and body, its comments, reactions, and whether it is open. */

import type { GitHub } from "./app";

export const UPDATE_ISSUE = `
  mutation($input: UpdateIssueInput!) { updateIssue(input: $input) { clientMutationId } }
`;
export const ADD_COMMENT = `
  mutation($subject: ID!, $body: String!) {
    addComment(input: { subjectId: $subject, body: $body }) { commentEdge { node { id } } }
  }
`;
export const UPDATE_COMMENT = `
  mutation($id: ID!, $body: String!) { updateIssueComment(input: { id: $id, body: $body }) { clientMutationId } }
`;
export const DELETE_COMMENT = `
  mutation($id: ID!) { deleteIssueComment(input: { id: $id }) { clientMutationId } }
`;
export const HIDE_COMMENT = `
  mutation($id: ID!, $reason: ReportedContentClassifiers!) {
    minimizeComment(input: { subjectId: $id, classifier: $reason }) { clientMutationId }
  }
`;
export const UNHIDE_COMMENT = `
  mutation($id: ID!) { unminimizeComment(input: { subjectId: $id }) { clientMutationId } }
`;
export const PIN_COMMENT = `
  mutation($id: ID!) { pinIssueComment(input: { issueCommentId: $id }) { clientMutationId } }
`;
export const UNPIN_COMMENT = `
  mutation($id: ID!) { unpinIssueComment(input: { issueCommentId: $id }) { clientMutationId } }
`;
export const ADD_REACTION = `
  mutation($subject: ID!, $content: ReactionContent!) {
    addReaction(input: { subjectId: $subject, content: $content }) { clientMutationId }
  }
`;
export const REMOVE_REACTION = `
  mutation($subject: ID!, $content: ReactionContent!) {
    removeReaction(input: { subjectId: $subject, content: $content }) { clientMutationId }
  }
`;
export const CLOSE = `
  mutation($issue: ID!, $reason: IssueClosedStateReason!) {
    closeIssue(input: { issueId: $issue, stateReason: $reason }) { clientMutationId }
  }
`;
export const REOPEN = `
  mutation($issue: ID!) { reopenIssue(input: { issueId: $issue }) { clientMutationId } }
`;
export const LOCK = `
  mutation($id: ID!, $reason: LockReason) {
    lockLockable(input: { lockableId: $id, lockReason: $reason }) { clientMutationId }
  }
`;
export const UNLOCK = `
  mutation($id: ID!) { unlockLockable(input: { lockableId: $id }) { clientMutationId } }
`;
export const SUBSCRIBE = `
  mutation($id: ID!, $state: SubscriptionState!) {
    updateSubscription(input: { subscribableId: $id, state: $state }) { clientMutationId }
  }
`;

export const REACTION_CONTENTS = ["THUMBS_UP", "THUMBS_DOWN", "LAUGH", "HOORAY", "CONFUSED", "HEART", "ROCKET", "EYES"];
export const HIDE_REASONS = ["OUTDATED", "RESOLVED", "DUPLICATE", "OFF_TOPIC", "LOW_QUALITY", "SPAM", "ABUSE"];
export const CLOSE_REASONS = ["COMPLETED", "NOT_PLANNED"];
export const LOCK_REASONS = ["OFF_TOPIC", "TOO_HEATED", "RESOLVED", "SPAM"];

/** Adds a comment and returns its id, to come back to it. */
export async function addComment(github: GitHub, subject: string, body: string): Promise<string | undefined> {
  const answer = await github.graphql<{ addComment?: { commentEdge?: { node?: { id: string } } } }>(ADD_COMMENT, {
    subject,
    body,
  });
  return answer.addComment?.commentEdge?.node?.id;
}
