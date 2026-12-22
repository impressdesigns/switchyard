/** An issue's ties to other issues, and its artifacts: the writes, and finding an issue someone names. */

import type { GitHub } from "./app";
import { issuePath } from "./projects";

export const FIND = `
  query($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) { issue(number: $number) { id } }
  }
`;
export const ADD_SUB_ISSUE = `
  mutation($parent: ID!, $child: ID!) {
    addSubIssue(input: { issueId: $parent, subIssueId: $child, replaceParent: true }) { clientMutationId }
  }
`;
export const REMOVE_SUB_ISSUE = `
  mutation($parent: ID!, $child: ID!) {
    removeSubIssue(input: { issueId: $parent, subIssueId: $child }) { clientMutationId }
  }
`;
export const MOVE_SUB_ISSUE = `
  mutation($parent: ID!, $child: ID!, $before: ID!) {
    reprioritizeSubIssue(input: { issueId: $parent, subIssueId: $child, beforeId: $before }) { clientMutationId }
  }
`;
export const ADD_BLOCKED_BY = `
  mutation($blocked: ID!, $blocking: ID!) {
    addBlockedBy(input: { issueId: $blocked, blockingIssueId: $blocking }) { clientMutationId }
  }
`;
export const REMOVE_BLOCKED_BY = `
  mutation($blocked: ID!, $blocking: ID!) {
    removeBlockedBy(input: { issueId: $blocked, blockingIssueId: $blocking }) { clientMutationId }
  }
`;
export const ADD_RELATED = `
  mutation($issue: ID!, $other: ID!) {
    addRelatesTo(input: { issueId: $issue, relatedIssueId: $other }) { clientMutationId }
  }
`;
export const REMOVE_RELATED = `
  mutation($issue: ID!, $other: ID!) {
    removeRelatesTo(input: { issueId: $issue, relatedIssueId: $other }) { clientMutationId }
  }
`;
export const CLOSE_AS_DUPLICATE = `
  mutation($issue: ID!, $of: ID!) {
    closeIssue(input: { issueId: $issue, stateReason: DUPLICATE, duplicateIssueId: $of }) { clientMutationId }
  }
`;

export const CREATE_BRANCH = `
  mutation($issue: ID!, $from: GitObjectID!, $name: String) {
    createLinkedBranch(input: { issueId: $issue, oid: $from, name: $name }) { clientMutationId }
  }
`;
export const UNLINK_BRANCH = `
  mutation($branch: ID!) { deleteLinkedBranch(input: { linkedBranchId: $branch }) { clientMutationId } }
`;
export const PIN = `
  mutation($issue: ID!) { pinIssue(input: { issueId: $issue }) { clientMutationId } }
`;
export const UNPIN = `
  mutation($issue: ID!) { unpinIssue(input: { issueId: $issue }) { clientMutationId } }
`;
export const DELETE_ISSUE = `
  mutation($issue: ID!) { deleteIssue(input: { issueId: $issue }) { clientMutationId } }
`;
export const FIND_REPOSITORY = `
  query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { id } }
`;
export const TRANSFER = `
  mutation($issue: ID!, $repository: ID!) {
    transferIssue(input: { issueId: $issue, repositoryId: $repository, createLabelsIfMissing: true }) {
      issue { number repository { name owner { login } } }
    }
  }
`;

const NAME = "[A-Za-z0-9._-]+";
const URL_FORM = new RegExp(`^https://github\\.com/(${NAME})/(${NAME})/issues/([0-9]+)`);
const SHORT_FORM = new RegExp(`^(?:(?:(${NAME})/)?(${NAME}))?#([0-9]+)$`);

/**
 * The id of the issue someone named, as its address on GitHub, `owner/repo#12`,
 * `repo#12` or `#12`. A shorter form is read from the issue the page is about.
 */
export async function find(github: GitHub, named: string, owner: string, name: string): Promise<string | undefined> {
  const match = URL_FORM.exec(named.trim()) ?? SHORT_FORM.exec(named.trim());
  if (!match) return undefined;
  try {
    const answer = await github.graphql<{ repository?: { issue?: { id: string } | null } | null }>(FIND, {
      owner: match[1] ?? owner,
      name: match[2] ?? name,
      number: Number(match[3]),
    });
    return answer.repository?.issue?.id;
  } catch {
    return undefined;
  }
}

export const ARTIFACT_TYPES = ["generic", "plan", "link", "embedded_html"];

function artifactsPath(owner: string, name: string, issue: number, artifact?: number): string {
  return `/repos/${owner}/${name}/issues/${issue}/artifacts${artifact === undefined ? "" : `/${artifact}`}`;
}

export interface ArtifactAt {
  owner: string;
  name: string;
  issue: number;
}

export async function createArtifact(
  github: GitHub,
  at: ArtifactAt,
  artifact: { type: string; name: string; body: string },
): Promise<void> {
  await github.request("POST", artifactsPath(at.owner, at.name, at.issue), artifact);
}

/** An artifact's type is fixed when it is made; its name and body can change. */
export async function updateArtifact(
  github: GitHub,
  at: ArtifactAt,
  number: number,
  artifact: { name: string; body: string },
): Promise<void> {
  await github.request("PATCH", artifactsPath(at.owner, at.name, at.issue, number), artifact);
}

export async function deleteArtifact(github: GitHub, at: ArtifactAt, number: number): Promise<void> {
  await github.request("DELETE", artifactsPath(at.owner, at.name, at.issue, number));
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
  const match = new RegExp(`^(?:(${NAME})/)?(${NAME})$`).exec(named.trim());
  if (!match) return undefined;
  const found = await github
    .graphql<{ repository?: { id: string } | null }>(FIND_REPOSITORY, { owner: match[1] ?? owner, name: match[2] })
    .catch(() => undefined);
  if (!found?.repository) return undefined;
  const answer = await github.graphql<{
    transferIssue?: { issue?: { number: number; repository: { name: string; owner: { login: string } } } | null };
  }>(TRANSFER, { issue, repository: found.repository.id });
  const moved = answer.transferIssue?.issue;
  return moved ? issuePath(moved.repository.owner.login, moved.repository.name, moved.number) : undefined;
}
