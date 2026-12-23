/** Lists of open issues and pull requests across the organization, by search. */

import type { GitHub } from "./app";
import type { List } from "./connections";
import { graphql } from "./generated";

export interface WorkItem {
  kind: "issue" | "pull request";
  title: string;
  number: number;
  url: string;
  organization: string;
  repository: string;
  author?: string;
  isDraft: boolean;
  updatedAt: string;
}

export interface WorkList {
  /** How many GitHub found; the list holds only the most recently updated. */
  total: number;
  items: WorkItem[];
}

export const LISTS = graphql(`
  query Lists($pulls: String!, $issues: String!, $review: String!, $assigned: String!) {
    pulls: search(query: $pulls, type: ISSUE, first: 10) { ...list }
    issues: search(query: $issues, type: ISSUE, first: 10) { ...list }
    review: search(query: $review, type: ISSUE, first: 10) { ...list }
    assigned: search(query: $assigned, type: ISSUE, first: 10) { ...list }
  }
  fragment list on SearchResultItemConnection {
    issueCount
    nodes {
      __typename
      ... on Issue { title number url updatedAt repository { name owner { login } } author { login } }
      ... on PullRequest { title number url updatedAt repository { name owner { login } } author { login } isDraft }
    }
  }
`);

interface ListNode {
  __typename: string;
  title?: string;
  number?: number;
  url?: string;
  updatedAt?: string;
  repository?: { name: string; owner?: { login: string } };
  author?: { login: string } | null;
  isDraft?: boolean;
}

interface ListAnswer extends List<ListNode> {
  issueCount: number;
}

function toList(answer: ListAnswer | undefined | null): WorkList {
  const items: WorkItem[] = [];
  for (const node of answer?.nodes ?? []) {
    if (!node?.title || node.number === undefined || !node.url) continue;
    items.push({
      kind: node.__typename === "PullRequest" ? "pull request" : "issue",
      title: node.title,
      number: node.number,
      url: node.url,
      organization: node.repository?.owner?.login ?? "",
      repository: node.repository?.name ?? "",
      author: node.author?.login,
      isDraft: node.isDraft ?? false,
      updatedAt: node.updatedAt ?? "",
    });
  }
  return { total: answer?.issueCount ?? 0, items };
}

export interface Work {
  pullRequests: WorkList;
  issues: WorkList;
  /** Only for a signed-in person. */
  reviewRequested: WorkList;
  assigned: WorkList;
}

// GitHub refuses a search longer than this.
const LONGEST_SEARCH = 256;
const FILTERS = " is:open archived:false sort:updated-desc is:pr review-requested:@me";

/** Splits organizations into groups whose `org:` terms each fit one search. */
function groups(orgs: string[]): string[][] {
  const found: string[][] = [];
  let current: string[] = [];
  let length = FILTERS.length;
  for (const org of orgs) {
    const term = `org:${org} `;
    if (current.length > 0 && length + term.length > LONGEST_SEARCH) {
      found.push(current);
      current = [];
      length = FILTERS.length;
    }
    current.push(org);
    length += term.length;
  }
  if (current.length > 0) found.push(current);
  return found;
}

function merge(lists: WorkList[]): WorkList {
  const [only, ...others] = lists;
  if (only && others.length === 0) return only;
  return {
    total: lists.reduce((total, list) => total + list.total, 0),
    items: lists
      .flatMap((list) => list.items)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 10),
  };
}

const OPEN = "is:open archived:false sort:updated-desc";

/** The four lists within one scope, such as a few organizations or one repository. */
async function read(github: GitHub, scope: string, about: { author?: string; who: string }): Promise<Work> {
  const author = about.author ? ` author:${about.author}` : "";
  const answer = await github.graphql(
    LISTS,
    {
      pulls: `${scope} ${OPEN} is:pr${author}`,
      issues: `${scope} ${OPEN} is:issue${author}`,
      review: `${scope} ${OPEN} is:pr review-requested:${about.who}`,
      assigned: `${scope} ${OPEN} assignee:${about.who}`,
    },
    true,
  );
  return {
    pullRequests: toList(answer.pulls),
    issues: toList(answer.issues),
    reviewRequested: toList(answer.review),
    assigned: toList(answer.assigned),
  };
}

/** The lists across organizations too many for one search, newest first. */
async function across(github: GitHub, orgs: string[], about: { author?: string; who: string }): Promise<Work> {
  const answers = await Promise.all(
    groups(orgs).map((group) => read(github, group.map((org) => `org:${org}`).join(" "), about)),
  );
  return {
    pullRequests: merge(answers.map((answer) => answer.pullRequests)),
    issues: merge(answers.map((answer) => answer.issues)),
    reviewRequested: merge(answers.map((answer) => answer.reviewRequested)),
    assigned: merge(answers.map((answer) => answer.assigned)),
  };
}

/** What is open in the given organizations, and what there waits on the signed-in person. */
export function work(github: GitHub, orgs: string[]): Promise<Work> {
  return across(github, orgs, { who: "@me" });
}

/** What is open in the given organizations that one person wrote, was asked to review, or is assigned. */
export function workOf(github: GitHub, orgs: string[], login: string): Promise<Work> {
  return across(github, orgs, { author: login, who: login });
}

/** What is open in one repository, and what there waits on the signed-in person. */
export function workIn(github: GitHub, owner: string, name: string): Promise<Work> {
  return read(github, `repo:${owner}/${name}`, { who: "@me" });
}

export interface Allowance {
  limit: number;
  remaining: number;
  /** Milliseconds since the epoch. */
  resetsAt: number;
}

export interface RateLimit {
  graphql: Allowance;
  rest: Allowance;
}

interface AllowanceNode {
  limit: number;
  remaining: number;
  reset: number;
}

/** How much of the caller's hourly allowances is left, for GraphQL and for REST. Asking is free. */
export async function rateLimit(github: GitHub): Promise<RateLimit> {
  const answer = await github.rest<{ resources: { graphql: AllowanceNode; core: AllowanceNode } }>(
    "GET",
    "/rate_limit",
  );
  const allowance = ({ limit, remaining, reset }: AllowanceNode) => ({ limit, remaining, resetsAt: reset * 1000 });
  return { graphql: allowance(answer.resources.graphql), rest: allowance(answer.resources.core) };
}
