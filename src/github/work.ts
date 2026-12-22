/** Lists of open issues and pull requests across the organization, by search. */

import type { GitHub } from "./app";

export interface WorkItem {
  kind: "issue" | "pull request";
  title: string;
  number: number;
  url: string;
  repository: string;
  author?: string;
  isDraft: boolean;
  updatedAt: string;
}

export interface WorkList {
  /** How many GitHub found; the list holds only the most recently updated. */
  total: number;
  items: WorkItem[];
  /** The same search on GitHub, for the rest. */
  url: string;
}

const ITEM = `
  title number url updatedAt
  repository { name }
  author { login }
`;

const LISTS = `
  query($pulls: String!, $review: String!, $assigned: String!, $personal: Boolean!) {
    pulls: search(query: $pulls, type: ISSUE, first: 10) { ...list }
    review: search(query: $review, type: ISSUE, first: 10) @include(if: $personal) { ...list }
    assigned: search(query: $assigned, type: ISSUE, first: 10) @include(if: $personal) { ...list }
  }
  fragment list on SearchResultItemConnection {
    issueCount
    nodes {
      __typename
      ... on Issue { ${ITEM} }
      ... on PullRequest { ${ITEM} isDraft }
    }
  }
`;

interface ListNode {
  __typename: string;
  title?: string;
  number?: number;
  url?: string;
  updatedAt?: string;
  repository?: { name: string };
  author?: { login: string } | null;
  isDraft?: boolean;
}

interface ListAnswer {
  issueCount: number;
  nodes: (ListNode | null)[];
}

function toList(answer: ListAnswer | undefined | null, query: string): WorkList {
  const items: WorkItem[] = [];
  for (const node of answer?.nodes ?? []) {
    if (!node?.title || node.number === undefined || !node.url) continue;
    items.push({
      kind: node.__typename === "PullRequest" ? "pull request" : "issue",
      title: node.title,
      number: node.number,
      url: node.url,
      repository: node.repository?.name ?? "",
      author: node.author?.login,
      isDraft: node.isDraft ?? false,
      updatedAt: node.updatedAt ?? "",
    });
  }
  return {
    total: answer?.issueCount ?? 0,
    items,
    url: `https://github.com/search?type=issues&q=${encodeURIComponent(query)}`,
  };
}

export interface Work {
  pullRequests: WorkList;
  /** Only for a signed-in person. */
  reviewRequested?: WorkList;
  assigned?: WorkList;
}

/**
 * The organization's open pull requests and, for a signed-in person, what
 * waits on them. The app itself is nobody, so it has no lists of its own.
 */
export async function work(github: GitHub, org: string, personal: boolean): Promise<Work> {
  const scope = `org:${org} is:open archived:false sort:updated-desc`;
  const queries = {
    pulls: `${scope} is:pr`,
    review: `${scope} is:pr review-requested:@me`,
    assigned: `${scope} assignee:@me`,
  };
  const answer = await github.graphql<{ pulls?: ListAnswer; review?: ListAnswer; assigned?: ListAnswer }>(
    LISTS,
    { ...queries, personal },
    true,
  );
  return {
    pullRequests: toList(answer.pulls, queries.pulls),
    reviewRequested: personal ? toList(answer.review, queries.review) : undefined,
    assigned: personal ? toList(answer.assigned, queries.assigned) : undefined,
  };
}

export interface RateLimit {
  limit: number;
  remaining: number;
  /** Milliseconds since the epoch. */
  resetsAt: number;
}

/** How much of the caller's hourly GraphQL allowance is left. Asking is free. */
export async function rateLimit(github: GitHub): Promise<RateLimit> {
  const answer = await github.json<{ resources: { graphql: { limit: number; remaining: number; reset: number } } }>(
    "GET",
    "/rate_limit",
  );
  const { limit, remaining, reset } = answer.resources.graphql;
  return { limit, remaining, resetsAt: reset * 1000 };
}
