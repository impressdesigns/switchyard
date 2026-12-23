/** An issue's ties to other issues, and its artifacts: the writes, and finding an issue someone names. */

import type { GitHub } from "./app";
import { graphql } from "./generated";
import { issuePath } from "./projects";
import { reference } from "./references";

export const FIND = graphql(`
  query Find($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) { issue(number: $number) { id } }
  }
`);
export const ADD_SUB_ISSUE = graphql(`
  mutation AddSubIssue($parent: ID!, $child: ID!) {
    addSubIssue(input: { issueId: $parent, subIssueId: $child, replaceParent: true }) { clientMutationId }
  }
`);
export const REMOVE_SUB_ISSUE = graphql(`
  mutation RemoveSubIssue($parent: ID!, $child: ID!) {
    removeSubIssue(input: { issueId: $parent, subIssueId: $child }) { clientMutationId }
  }
`);
export const MOVE_SUB_ISSUE = graphql(`
  mutation MoveSubIssue($parent: ID!, $child: ID!, $before: ID!) {
    reprioritizeSubIssue(input: { issueId: $parent, subIssueId: $child, beforeId: $before }) { clientMutationId }
  }
`);
export const ADD_BLOCKED_BY = graphql(`
  mutation AddBlockedBy($blocked: ID!, $blocking: ID!) {
    addBlockedBy(input: { issueId: $blocked, blockingIssueId: $blocking }) { clientMutationId }
  }
`);
export const REMOVE_BLOCKED_BY = graphql(`
  mutation RemoveBlockedBy($blocked: ID!, $blocking: ID!) {
    removeBlockedBy(input: { issueId: $blocked, blockingIssueId: $blocking }) { clientMutationId }
  }
`);
export const ADD_RELATED = graphql(`
  mutation AddRelated($issue: ID!, $other: ID!) {
    addRelatesTo(input: { issueId: $issue, relatedIssueId: $other }) { clientMutationId }
  }
`);
export const REMOVE_RELATED = graphql(`
  mutation RemoveRelated($issue: ID!, $other: ID!) {
    removeRelatesTo(input: { issueId: $issue, relatedIssueId: $other }) { clientMutationId }
  }
`);
export const CLOSE_AS_DUPLICATE = graphql(`
  mutation CloseAsDuplicate($issue: ID!, $of: ID!) {
    closeIssue(input: { issueId: $issue, stateReason: DUPLICATE, duplicateIssueId: $of }) { clientMutationId }
  }
`);

export const CREATE_BRANCH = graphql(`
  mutation CreateBranch($issue: ID!, $from: GitObjectID!, $name: String) {
    createLinkedBranch(input: { issueId: $issue, oid: $from, name: $name }) { clientMutationId }
  }
`);
export const UNLINK_BRANCH = graphql(`
  mutation UnlinkBranch($branch: ID!) { deleteLinkedBranch(input: { linkedBranchId: $branch }) { clientMutationId } }
`);
export const PIN = graphql(`
  mutation Pin($issue: ID!) { pinIssue(input: { issueId: $issue }) { clientMutationId } }
`);
export const UNPIN = graphql(`
  mutation Unpin($issue: ID!) { unpinIssue(input: { issueId: $issue }) { clientMutationId } }
`);
export const DELETE_ISSUE = graphql(`
  mutation DeleteIssue($issue: ID!) { deleteIssue(input: { issueId: $issue }) { clientMutationId } }
`);
export const FIND_REPOSITORY = graphql(`
  query FindRepository($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { id } }
`);
export const TRANSFER = graphql(`
  mutation Transfer($issue: ID!, $repository: ID!) {
    transferIssue(input: { issueId: $issue, repositoryId: $repository, createLabelsIfMissing: true }) {
      issue { number repository { name owner { login } } }
    }
  }
`);

/** The id of the issue someone named. A short form is read from the issue the page is about. */
export async function find(github: GitHub, named: string, owner: string, name: string): Promise<string | undefined> {
  const at = reference(named);
  if (!at) return undefined;
  try {
    const answer = await github.graphql(FIND, {
      owner: at.owner ?? owner,
      name: at.name ?? name,
      number: at.number,
    });
    return answer.repository?.issue?.id;
  } catch {
    return undefined;
  }
}

export const ARTIFACT_TYPES = ["generic", "plan", "link", "embedded_html"] as const;
/** A pull request's artifact is one of fewer types. */
export const PULL_ARTIFACT_TYPES = ["generic", "embedded_html"] as const;
/** What GitHub allows as the name of a pull request's artifact, which is part of its address. */
export const PULL_ARTIFACT_NAME = /^(?![0-9]+$)[\p{L}\p{N}](?:[\p{L}\p{N}\p{M} ._-]{0,229}[\p{L}\p{N}\p{M}])?$/u;

export interface ArtifactAt {
  owner: string;
  name: string;
  /** The number of the issue or pull request. */
  issue: number;
  /** Whether it is a pull request, whose artifacts are kept at an address of their own. */
  pull: boolean;
}

function artifactsPath(at: ArtifactAt, artifact?: number | string): string {
  const all = `/repos/${at.owner}/${at.name}/${at.pull ? "pulls" : "issues"}/${at.issue}/artifacts`;
  return artifact === undefined ? all : `${all}/${encodeURIComponent(artifact)}`;
}

/** An issue's artifact is numbered by GitHub. A pull request's is made under its name. */
export async function createArtifact(
  github: GitHub,
  at: ArtifactAt,
  artifact: { type: string; name: string; body: string },
): Promise<number | undefined> {
  const made = at.pull
    ? await github.rest<{ number?: number }>("PUT", artifactsPath(at, artifact.name), {
        type: artifact.type,
        body: artifact.body,
      })
    : await github.rest<{ number?: number }>("POST", artifactsPath(at), artifact);
  return typeof made?.number === "number" ? made.number : undefined;
}

/** An artifact's type is fixed when it is made. On a pull request so is its name. */
export async function updateArtifact(
  github: GitHub,
  at: ArtifactAt,
  number: number,
  artifact: { name: string; body: string },
): Promise<void> {
  await github.rest("PATCH", artifactsPath(at, number), at.pull ? { body: artifact.body } : artifact);
}

export async function deleteArtifact(github: GitHub, at: ArtifactAt, number: number): Promise<void> {
  await github.rest("DELETE", artifactsPath(at, number));
}

/**
 * Moves an issue to the repository someone named, as `owner/repo` or `repo`
 * for one beside it, and answers with the issue's new address here.
 */
export async function transfer(
  github: GitHub,
  issue: string,
  named: string,
  owner: string,
): Promise<string | undefined> {
  const match = /^(?:([A-Za-z0-9._-]+)\/)?([A-Za-z0-9._-]+)$/.exec(named.trim());
  const name = match?.[2];
  if (!match || !name) return undefined;
  const found = await github.graphql(FIND_REPOSITORY, { owner: match[1] ?? owner, name }).catch(() => undefined);
  if (!found?.repository) return undefined;
  const answer = await github.graphql(TRANSFER, { issue, repository: found.repository.id });
  const moved = answer.transferIssue?.issue;
  return moved ? issuePath(moved.repository.owner.login, moved.repository.name, moved.number) : undefined;
}
