/** Writes to an issue's conversation: its title and body, its comments, reactions, and whether it is open. */

import type { GitHub } from "./app";
import { graphql } from "./generated";

export const UPDATE_ISSUE = graphql(`
  mutation UpdateIssue($input: UpdateIssueInput!) { updateIssue(input: $input) { clientMutationId } }
`);
export const ADD_COMMENT = graphql(`
  mutation AddComment($subject: ID!, $body: String!) {
    addComment(input: { subjectId: $subject, body: $body }) { commentEdge { node { id } } }
  }
`);
export const UPDATE_COMMENT = graphql(`
  mutation UpdateComment($id: ID!, $body: String!) { updateIssueComment(input: { id: $id, body: $body }) { clientMutationId } }
`);
export const DELETE_COMMENT = graphql(`
  mutation DeleteComment($id: ID!) { deleteIssueComment(input: { id: $id }) { clientMutationId } }
`);
export const HIDE_COMMENT = graphql(`
  mutation HideComment($id: ID!, $reason: ReportedContentClassifiers!) {
    minimizeComment(input: { subjectId: $id, classifier: $reason }) { clientMutationId }
  }
`);
export const UNHIDE_COMMENT = graphql(`
  mutation UnhideComment($id: ID!) { unminimizeComment(input: { subjectId: $id }) { clientMutationId } }
`);
export const PIN_COMMENT = graphql(`
  mutation PinComment($id: ID!) { pinIssueComment(input: { issueCommentId: $id }) { clientMutationId } }
`);
export const UNPIN_COMMENT = graphql(`
  mutation UnpinComment($id: ID!) { unpinIssueComment(input: { issueCommentId: $id }) { clientMutationId } }
`);
export const ADD_REACTION = graphql(`
  mutation AddReaction($subject: ID!, $content: ReactionContent!) {
    addReaction(input: { subjectId: $subject, content: $content }) { clientMutationId }
  }
`);
export const REMOVE_REACTION = graphql(`
  mutation RemoveReaction($subject: ID!, $content: ReactionContent!) {
    removeReaction(input: { subjectId: $subject, content: $content }) { clientMutationId }
  }
`);
export const CLOSE = graphql(`
  mutation Close($issue: ID!, $reason: IssueClosedStateReason!) {
    closeIssue(input: { issueId: $issue, stateReason: $reason }) { clientMutationId }
  }
`);
export const REOPEN = graphql(`
  mutation Reopen($issue: ID!) { reopenIssue(input: { issueId: $issue }) { clientMutationId } }
`);
export const LOCK = graphql(`
  mutation Lock($id: ID!, $reason: LockReason) {
    lockLockable(input: { lockableId: $id, lockReason: $reason }) { clientMutationId }
  }
`);
export const UNLOCK = graphql(`
  mutation Unlock($id: ID!) { unlockLockable(input: { lockableId: $id }) { clientMutationId } }
`);
export const SUBSCRIBE = graphql(`
  mutation Subscribe($id: ID!, $state: SubscriptionState!) {
    updateSubscription(input: { subscribableId: $id, state: $state }) { clientMutationId }
  }
`);

export const REACTION_CONTENTS = [
  "THUMBS_UP",
  "THUMBS_DOWN",
  "LAUGH",
  "HOORAY",
  "CONFUSED",
  "HEART",
  "ROCKET",
  "EYES",
] as const;
export const HIDE_REASONS = ["OUTDATED", "RESOLVED", "DUPLICATE", "OFF_TOPIC", "LOW_QUALITY", "SPAM", "ABUSE"] as const;
export const CLOSE_REASONS = ["COMPLETED", "NOT_PLANNED"] as const;
export const LOCK_REASONS = ["OFF_TOPIC", "TOO_HEATED", "RESOLVED", "SPAM"] as const;

/** Adds a comment and returns its id, to come back to it. */
export async function addComment(github: GitHub, subject: string, body: string): Promise<string | undefined> {
  const answer = await github.graphql(ADD_COMMENT, {
    subject,
    body,
  });
  return answer.addComment?.commentEdge?.node?.id;
}
