/** The issues or the pull requests of the chosen organizations, found by search, and opening a new issue. */

import type { GitHub } from "./app";
import { issuePath, type Person, type Pill, pullPath } from "./projects";

export type Kind = "issue" | "pull request";

export interface Listed {
  kind: Kind;
  title: string;
  number: number;
  /** Its page here. */
  path: string;
  organization: string;
  repository: string;
  author?: string;
  state: string;
  stateReason?: string;
  isDraft: boolean;
  updatedAt: string;
  labels: Pill[];
  assignees: Person[];
  comments: number;
  type?: Pill;
  /** The planning status, where there is one. */
  status?: string;
}

export interface Listing {
  /** How many GitHub found in all. */
  total: number;
  items: Listed[];
  /** Where the next page starts, when there is one. */
  next?: string;
}

const COMMON = `
  title number updatedAt
  repository { name owner { login } }
  author { login }
  labels(first: 5) { nodes { name color } }
  assignees(first: 3) { nodes { login avatarUrl } }
  comments { totalCount }
`;

export const LIST = `
  query($search: String!, $after: String) {
    search(query: $search, type: ISSUE, first: 50, after: $after) {
      issueCount
      pageInfo { hasNextPage endCursor }
      nodes {
        __typename
        ... on Issue { ${COMMON} state stateReason issueType { name color } status { name } }
        ... on PullRequest { ${COMMON} pullRequestState: state isDraft status: planningStatus { name } }
      }
    }
  }
`;

interface ListedNode {
  __typename: string;
  title?: string;
  number?: number;
  updatedAt?: string;
  repository?: { name: string; owner?: { login: string } };
  author?: { login: string } | null;
  labels?: { nodes: ({ name: string; color: string } | null)[] } | null;
  assignees?: { nodes: (Person | null)[] } | null;
  comments?: { totalCount: number } | null;
  state?: string;
  pullRequestState?: string;
  stateReason?: string | null;
  isDraft?: boolean;
  issueType?: { name: string; color: string } | null;
  status?: { name: string } | null;
}

interface ListAnswer {
  search?: {
    issueCount: number;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
    nodes: (ListedNode | null)[];
  } | null;
}

// GitHub refuses a search longer than this.
const LONGEST_SEARCH = 256;
const LONGEST_FILTER = 120;

export const DEFAULT_FILTER = "is:open";

/**
 * What someone typed to narrow a list, in GitHub's search words. Terms that
 * would change which organizations or which kind the list holds are dropped.
 */
export function tidy(filter: string | undefined): string {
  const terms = (filter ?? DEFAULT_FILTER)
    .slice(0, LONGEST_FILTER)
    .split(/\s+/)
    .filter((term) => term !== "" && !/^-?(org|user|type):/i.test(term) && !/^-?is:(pr|issue)$/i.test(term));
  return terms.join(" ");
}

/** The organizations in groups whose `org:` terms each fit one search beside the rest of it. */
function groups(orgs: string[], rest: string): string[][] {
  const found: string[][] = [];
  let current: string[] = [];
  let length = rest.length;
  for (const org of orgs) {
    const term = `org:${org} `;
    if (current.length > 0 && length + term.length > LONGEST_SEARCH) {
      found.push(current);
      current = [];
      length = rest.length;
    }
    current.push(org);
    length += term.length;
  }
  if (current.length > 0) found.push(current);
  return found;
}

function toListed(node: ListedNode | null): Listed[] {
  const owner = node?.repository?.owner?.login;
  if (!node?.title || node.number === undefined || !node.repository || !owner) return [];
  const kind: Kind = node.__typename === "PullRequest" ? "pull request" : "issue";
  return [
    {
      kind,
      title: node.title,
      number: node.number,
      path: (kind === "issue" ? issuePath : pullPath)(owner, node.repository.name, node.number),
      organization: owner,
      repository: node.repository.name,
      author: node.author?.login,
      state: node.state ?? node.pullRequestState ?? "",
      stateReason: node.stateReason ?? undefined,
      isDraft: node.isDraft ?? false,
      updatedAt: node.updatedAt ?? "",
      labels: (node.labels?.nodes ?? []).flatMap((label) => (label ? [{ text: label.name, color: label.color }] : [])),
      assignees: (node.assignees?.nodes ?? []).filter((person): person is Person => person !== null),
      comments: node.comments?.totalCount ?? 0,
      type: node.issueType ? { text: node.issueType.name, color: node.issueType.color } : undefined,
      status: node.status?.name,
    },
  ];
}

/**
 * One page of the issues or pull requests in the organizations that match the
 * filter. Organizations too many for one search are searched in groups and the
 * newest of each shown, without further pages.
 */
export async function list(
  github: GitHub,
  orgs: string[],
  kind: Kind,
  filter: string,
  after?: string,
): Promise<Listing> {
  const sort = /(^|\s)sort:/.test(filter) ? "" : " sort:updated-desc";
  const rest = `${kind === "issue" ? "is:issue" : "is:pr"} archived:false ${filter}${sort}`;
  const searches = groups(orgs, rest);
  const one = searches.length === 1;
  const answers = await Promise.all(
    searches.map((group) =>
      github.graphql<ListAnswer>(
        LIST,
        { search: `${group.map((org) => `org:${org}`).join(" ")} ${rest}`, after: one ? (after ?? null) : null },
        true,
      ),
    ),
  );
  const items = answers.flatMap((answer) => (answer.search?.nodes ?? []).flatMap(toListed));
  const page = answers[0]?.search?.pageInfo;
  return {
    total: answers.reduce((total, answer) => total + (answer.search?.issueCount ?? 0), 0),
    items: one ? items : items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 50),
    next: one && page?.hasNextPage && page.endCursor ? page.endCursor : undefined,
  };
}

export interface RepositoryChoice {
  owner: string;
  name: string;
}

export const REPOSITORIES = `
  query($search: String!) {
    search(query: $search, type: REPOSITORY, first: 100) {
      nodes { ... on Repository { name owner { login } hasIssuesEnabled viewerCanCreateIssues } }
    }
  }
`;

interface RepositoriesAnswer {
  search?: {
    nodes: ({
      name?: string;
      owner?: { login: string };
      hasIssuesEnabled?: boolean;
      viewerCanCreateIssues?: boolean;
    } | null)[];
  } | null;
}

/** The repositories of the organizations where the person may open an issue, most recently pushed first. */
export async function repositories(github: GitHub, orgs: string[]): Promise<RepositoryChoice[]> {
  const rest = "archived:false sort:updated-desc";
  const answers = await Promise.all(
    groups(orgs, rest).map((group) =>
      github.graphql<RepositoriesAnswer>(
        REPOSITORIES,
        { search: `${group.map((org) => `org:${org}`).join(" ")} ${rest}` },
        true,
      ),
    ),
  );
  return answers
    .flatMap((answer) => answer.search?.nodes ?? [])
    .flatMap((node) =>
      node?.name && node.owner && node.hasIssuesEnabled && node.viewerCanCreateIssues
        ? [{ owner: node.owner.login, name: node.name }]
        : [],
    );
}

export interface Named {
  id: string;
  name: string;
  color?: string;
  avatarUrl?: string;
}

export interface Template {
  /** Its file, which names it in an address. */
  file: string;
  name: string;
  about?: string;
  title?: string;
  body?: string;
}

/** What a new issue in one repository can be given as it is opened. */
export interface NewIssueChoices {
  repository: string;
  types: Named[];
  labels: Named[];
  people: Named[];
  milestones: Named[];
  templates: Template[];
}

export const NEW_ISSUE = `
  query($owner: String!, $name: String!) {
    repository(owner: $owner, name: $name) {
      id hasIssuesEnabled viewerCanCreateIssues viewerPermission
      issueTypes(first: 50) { nodes { id name color } }
      labels(first: 100, orderBy: { field: NAME, direction: ASC }) { nodes { id name color } }
      assignableUsers(first: 100) { nodes { id login avatarUrl } }
      milestones(first: 50, states: [OPEN]) { nodes { id title } }
      issueTemplates { filename name about title body }
    }
  }
`;

interface Nodes<T> {
  nodes: (T | null)[];
}

interface TemplateNode {
  filename: string;
  name: string;
  about?: string | null;
  title?: string | null;
  body?: string | null;
}

interface NewIssueAnswer {
  repository?: {
    id: string;
    hasIssuesEnabled?: boolean;
    viewerCanCreateIssues?: boolean;
    viewerPermission?: string | null;
    issueTypes?: Nodes<Named> | null;
    labels?: Nodes<Named> | null;
    assignableUsers?: Nodes<{ id: string; login: string; avatarUrl: string }> | null;
    milestones?: Nodes<{ id: string; title: string }> | null;
    issueTemplates?: TemplateNode[] | null;
  } | null;
}

function all<T>(list: Nodes<T> | null | undefined): T[] {
  return (list?.nodes ?? []).filter((node): node is T => node !== null);
}

/**
 * The choices for a new issue in a repository, or nothing where the person
 * may not open one. Labels, people and milestones are offered to those who
 * may set them, which takes triage access; GitHub drops them from anyone else.
 */
export async function newIssueChoices(
  github: GitHub,
  owner: string,
  name: string,
): Promise<NewIssueChoices | undefined> {
  const answer = await github.graphql<NewIssueAnswer>(NEW_ISSUE, { owner, name }, true).catch(() => undefined);
  const repository = answer?.repository;
  if (!repository?.hasIssuesEnabled || !repository.viewerCanCreateIssues) return undefined;
  const sorts = ["TRIAGE", "WRITE", "MAINTAIN", "ADMIN"].includes(repository.viewerPermission ?? "");
  return {
    repository: repository.id,
    types: all(repository.issueTypes),
    labels: sorts ? all(repository.labels) : [],
    people: sorts
      ? all(repository.assignableUsers).map((user) => ({ id: user.id, name: user.login, avatarUrl: user.avatarUrl }))
      : [],
    milestones: sorts ? all(repository.milestones).map((each) => ({ id: each.id, name: each.title })) : [],
    templates: (repository.issueTemplates ?? []).map((template) => ({
      file: template.filename,
      name: template.name,
      about: template.about ?? undefined,
      title: template.title ?? undefined,
      body: template.body ?? undefined,
    })),
  };
}

export interface NewIssue {
  repositoryId: string;
  title: string;
  body?: string;
  issueTypeId?: string;
  labelIds?: string[];
  assigneeIds?: string[];
  milestoneId?: string;
  parentIssueId?: string;
}

export const CREATE_ISSUE = `
  mutation($input: CreateIssueInput!) {
    createIssue(input: $input) { issue { number repository { name owner { login } } } }
  }
`;

/** Opens an issue and returns the address of its page here. */
export async function createIssue(github: GitHub, input: NewIssue): Promise<string | undefined> {
  const answer = await github.graphql<{
    createIssue?: { issue?: { number: number; repository: { name: string; owner: { login: string } } } | null };
  }>(CREATE_ISSUE, { input });
  const made = answer.createIssue?.issue;
  return made ? issuePath(made.repository.owner.login, made.repository.name, made.number) : undefined;
}
