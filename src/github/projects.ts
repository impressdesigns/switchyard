/**
 * Reading and writing an organization's project board. This goes through
 * GraphQL: the REST items endpoint lists nothing to an app installation for
 * a project whose items GraphQL returns in full.
 */

import type { GitHub } from "./app";

/** Where an issue's page is on this site. */
export function issuePath(owner: string, repository: string, number: number): string {
  return `/orgs/${owner}/${repository}/issues/${number}`;
}

/** The address of a pull request's page here. */
export function pullPath(owner: string, repository: string, number: number): string {
  return `/orgs/${owner}/${repository}/pull/${number}`;
}

export interface Person {
  login: string;
  avatarUrl: string;
}

/** A named value shown as a pill: an issue type, a label, or a field's value. */
export interface Pill {
  /** The field the value belongs to, when it has one. */
  field?: string;
  text: string;
  /** One of GitHub's named colors, or a six digit hex color from a label. */
  color?: string;
}

export interface Reference {
  repository?: string;
  number: number;
  title: string;
  url: string;
  state?: string;
  isDraft?: boolean;
}

export interface Card {
  itemId: string;
  kind: string;
  title: string;
  number?: number;
  url?: string;
  /** The page for it on this site, when there is one. */
  path?: string;
  repository?: string;
  state?: string;
  stateReason?: string;
  isDraft?: boolean;
  createdAt?: string;
  updatedAt?: string;
  closedAt?: string;
  assignees: Person[];
  /** People asked to review a pull request. */
  reviewers: Person[];
  type?: Pill;
  /** Values of the organization's issue fields, then of the project's own fields. */
  fields: Pill[];
  labels: Pill[];
  milestone?: string;
  parent?: Reference;
  subIssues?: { total: number; completed: number; percentCompleted: number };
  /** Pull requests that will close this issue. */
  pullRequests: Reference[];
}

export interface ProjectSummary {
  number: number;
  title: string;
  description: string;
  closed: boolean;
  items: number;
}

export interface Column {
  /** Empty for the column of cards that have no value. */
  optionId: string;
  name: string;
  description: string;
  color: string;
  cards: Card[];
}

export interface Board {
  projectId: string;
  title: string;
  field: { id: string; name: string };
  columns: Column[];
}

/** The values of an organization's issue fields on an issue. */
export const ISSUE_FIELD_VALUES = `
  issueFieldValues(first: 20) {
    nodes {
      ... on IssueFieldSingleSelectValue { name color field { ... on IssueFieldCommon { name } } }
      ... on IssueFieldMultiSelectValue { options { name color } field { ... on IssueFieldCommon { name } } }
      ... on IssueFieldTextValue { text: value field { ... on IssueFieldCommon { name } } }
      ... on IssueFieldNumberValue { number: value field { ... on IssueFieldCommon { name } } }
      ... on IssueFieldDateValue { date: value field { ... on IssueFieldCommon { name } } }
    }
  }
`;

/** The values of a project's own fields on one of its items. */
export const PROJECT_FIELD_VALUES = `
  fieldValues(first: 20) {
    nodes {
      ... on ProjectV2ItemFieldSingleSelectValue { name color field { ... on ProjectV2FieldCommon { name } } }
      ... on ProjectV2ItemFieldTextValue { text field { ... on ProjectV2FieldCommon { name } } }
      ... on ProjectV2ItemFieldNumberValue { number field { ... on ProjectV2FieldCommon { name } } }
      ... on ProjectV2ItemFieldDateValue { date field { ... on ProjectV2FieldCommon { name } } }
      ... on ProjectV2ItemFieldIterationValue { title field { ... on ProjectV2FieldCommon { name } } }
    }
  }
`;

const SHARED = `
  title number url createdAt updatedAt closedAt
  repository { name owner { login } }
  assignees(first: 5) { nodes { login avatarUrl } }
  labels(first: 10) { nodes { name color } }
  milestone { title }
`;

const ISSUE = `
  ${SHARED}
  state stateReason
  issueType { name color }
  ${ISSUE_FIELD_VALUES}
  parent { number title url state repository { name } }
  subIssuesSummary { total completed percentCompleted }
  closedByPullRequestsReferences(first: 5) { nodes { number title url state isDraft repository { name } } }
`;

const PULL_REQUEST = `
  ${SHARED}
  pullRequestState: state
  isDraft
  reviewRequests(first: 5) { nodes { requestedReviewer { ... on User { login avatarUrl } } } }
`;

const BOARD = `
  query($org: String!, $number: Int!, $field: String!, $after: String) {
    organization(login: $org) {
      projectV2(number: $number) {
        id
        title
        field(name: $field) {
          ... on ProjectV2SingleSelectField { id name options { id name color description } }
        }
        items(first: 100, after: $after) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id
            type
            isArchived
            fieldValueByName(name: $field) {
              ... on ProjectV2ItemFieldSingleSelectValue { optionId }
            }
            ${PROJECT_FIELD_VALUES}
            content {
              ... on Issue { ${ISSUE} }
              ... on PullRequest { ${PULL_REQUEST} }
              ... on DraftIssue { title }
            }
          }
        }
      }
    }
  }
`;

const PROJECTS = `
  query($org: String!, $after: String) {
    organization(login: $org) {
      projectsV2(first: 50, after: $after, orderBy: { field: TITLE, direction: ASC }) {
        pageInfo { hasNextPage endCursor }
        nodes { number title shortDescription closed items { totalCount } }
      }
    }
  }
`;

interface ProjectsAnswer {
  organization: {
    projectsV2: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      nodes: ({
        number: number;
        title: string;
        shortDescription: string | null;
        closed: boolean;
        items: { totalCount: number };
      } | null)[];
    };
  } | null;
}

const SET_OPTION = `
  mutation($project: ID!, $item: ID!, $field: ID!, $option: String!) {
    updateProjectV2ItemFieldValue(
      input: { projectId: $project, itemId: $item, fieldId: $field, value: { singleSelectOptionId: $option } }
    ) { clientMutationId }
  }
`;

const CLEAR_OPTION = `
  mutation($project: ID!, $item: ID!, $field: ID!) {
    clearProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field }) { clientMutationId }
  }
`;

/** One value of an issue field or a project field, in whichever shape its type has. */
export interface ValueNode {
  field?: { name?: string } | null;
  name?: string;
  color?: string;
  options?: { name: string; color: string }[];
  text?: string | null;
  number?: number | null;
  date?: string | null;
  title?: string;
}

interface ReferenceNode {
  number: number;
  title: string;
  url: string;
  state?: string;
  isDraft?: boolean;
  repository?: { name: string };
}

interface ItemNode {
  id: string;
  type: string;
  isArchived: boolean;
  fieldValueByName: { optionId?: string } | null;
  fieldValues?: { nodes: (ValueNode | null)[] } | null;
  content: {
    title?: string;
    number?: number;
    url?: string;
    state?: string;
    /** A pull request's state, under its own name: the two states are different types. */
    pullRequestState?: string;
    stateReason?: string | null;
    isDraft?: boolean;
    createdAt?: string;
    updatedAt?: string;
    closedAt?: string | null;
    repository?: { name: string; owner?: { login: string } };
    assignees?: { nodes: Person[] };
    labels?: { nodes: { name: string; color: string }[] };
    milestone?: { title: string } | null;
    issueType?: { name: string; color: string } | null;
    issueFieldValues?: { nodes: (ValueNode | null)[] } | null;
    parent?: ReferenceNode | null;
    subIssuesSummary?: { total: number; completed: number; percentCompleted: number } | null;
    closedByPullRequestsReferences?: { nodes: (ReferenceNode | null)[] } | null;
    reviewRequests?: { nodes: ({ requestedReviewer: Partial<Person> | null } | null)[] } | null;
  } | null;
}

interface BoardAnswer {
  organization: {
    projectV2: {
      id: string;
      title: string;
      field: {
        id?: string;
        name?: string;
        options?: { id: string; name: string; color: string; description?: string }[];
      } | null;
      items: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ItemNode[] };
    } | null;
  } | null;
}

// Fields a card already shows in a place of its own.
export const SHOWN_ELSEWHERE = new Set([
  "Title",
  "Assignees",
  "Labels",
  "Milestone",
  "Repository",
  "Reviewers",
  "Linked pull requests",
  "Parent issue",
  "Sub-issues progress",
]);

export function toPills(nodes: (ValueNode | null)[] | undefined, skip: Set<string>): Pill[] {
  const pills: Pill[] = [];
  for (const node of nodes ?? []) {
    const field = node?.field?.name;
    // A value of a kind this query does not ask about comes back empty.
    if (!node || !field || skip.has(field)) continue;
    if (node.options) pills.push(...node.options.map((option) => ({ field, text: option.name, color: option.color })));
    else if (node.name !== undefined) pills.push({ field, text: node.name, color: node.color });
    else {
      const value = node.text ?? node.number ?? node.date ?? node.title;
      if (value !== undefined && value !== null && value !== "") pills.push({ field, text: `${field}: ${value}` });
    }
  }
  return pills;
}

function toReference(node: ReferenceNode): Reference {
  return {
    repository: node.repository?.name,
    number: node.number,
    title: node.title,
    url: node.url,
    state: node.state,
    isDraft: node.isDraft,
  };
}

function toCard(item: ItemNode, boardField: string): Card {
  const content = item.content ?? {};
  const issueFields = toPills(content.issueFieldValues?.nodes, new Set());
  // A project field that mirrors an issue field of the same name would show twice.
  const taken = new Set([boardField, ...SHOWN_ELSEWHERE, ...issueFields.map((pill) => pill.field ?? "")]);
  return {
    itemId: item.id,
    kind: item.type,
    // GitHub hides the content of an item the app may not read.
    title: content.title ?? "(hidden)",
    number: content.number,
    url: content.url,
    path:
      (item.type === "ISSUE" || item.type === "PULL_REQUEST") &&
      content.repository?.owner &&
      content.number !== undefined
        ? (item.type === "ISSUE" ? issuePath : pullPath)(
            content.repository.owner.login,
            content.repository.name,
            content.number,
          )
        : undefined,
    repository: content.repository?.name,
    state: content.state ?? content.pullRequestState,
    createdAt: content.createdAt,
    updatedAt: content.updatedAt,
    closedAt: content.closedAt ?? undefined,
    stateReason: content.stateReason ?? undefined,
    isDraft: content.isDraft,
    assignees: content.assignees?.nodes ?? [],
    reviewers: (content.reviewRequests?.nodes ?? []).flatMap((request) => {
      const reviewer = request?.requestedReviewer;
      return reviewer?.login && reviewer.avatarUrl ? [{ login: reviewer.login, avatarUrl: reviewer.avatarUrl }] : [];
    }),
    type: content.issueType ? { text: content.issueType.name, color: content.issueType.color } : undefined,
    fields: [...issueFields, ...toPills(item.fieldValues?.nodes, taken)],
    labels: (content.labels?.nodes ?? []).map((label) => ({ text: label.name, color: label.color })),
    milestone: content.milestone?.title,
    parent: content.parent ? toReference(content.parent) : undefined,
    subIssues: content.subIssuesSummary && content.subIssuesSummary.total > 0 ? content.subIssuesSummary : undefined,
    pullRequests: (content.closedByPullRequestsReferences?.nodes ?? []).flatMap((node) =>
      node ? [toReference(node)] : [],
    ),
  };
}

export class Projects {
  constructor(
    private readonly github: GitHub,
    private readonly org: string,
  ) {}

  /** Every project of the organization that the caller may see, or nothing when there is no such organization for them. */
  async list(): Promise<ProjectSummary[] | undefined> {
    const projects: ProjectSummary[] = [];
    let after: string | null = null;
    do {
      const answer: ProjectsAnswer = await this.github.graphql<ProjectsAnswer>(
        PROJECTS,
        { org: this.org, after },
        true,
      );
      const found = answer.organization?.projectsV2;
      if (!found) return undefined;
      for (const node of found.nodes) {
        if (node)
          projects.push({
            number: node.number,
            title: node.title,
            description: node.shortDescription ?? "",
            closed: node.closed,
            items: node.items.totalCount,
          });
      }
      after = found.pageInfo.hasNextPage ? found.pageInfo.endCursor : null;
    } while (after);
    return projects;
  }

  /** A project's board, with one column per option of the named single select field. */
  async board(projectNumber: number, fieldName: string): Promise<Board | undefined> {
    const variables = { org: this.org, number: projectNumber, field: fieldName };
    const items: ItemNode[] = [];
    let after: string | null = null;
    let project: NonNullable<NonNullable<BoardAnswer["organization"]>["projectV2"]>;
    do {
      const answer: BoardAnswer = await this.github.graphql<BoardAnswer>(BOARD, { ...variables, after }, true);
      const found = answer.organization?.projectV2;
      if (!found) return undefined;
      project = found;
      items.push(...project.items.nodes);
      after = project.items.pageInfo.hasNextPage ? project.items.pageInfo.endCursor : null;
    } while (after);

    const field = project.field;
    if (!field?.id || !field.options) throw new Error(`The project has no single select field named "${fieldName}".`);

    const unset: Column = { optionId: "", name: `No ${fieldName}`, description: "", color: "GRAY", cards: [] };
    const columns: Column[] = [
      unset,
      ...field.options.map((option) => ({
        optionId: option.id,
        name: option.name,
        description: option.description ?? "",
        color: option.color,
        cards: [] as Card[],
      })),
    ];
    const byOption = new Map(columns.map((column) => [column.optionId, column]));
    for (const item of items) {
      if (item.isArchived) continue;
      (byOption.get(item.fieldValueByName?.optionId ?? "") ?? unset).cards.push(toCard(item, fieldName));
    }
    return { projectId: project.id, title: project.title, field: { id: field.id, name: fieldName }, columns };
  }
}

/** Moves a card to another column of its project. An empty option clears the value. */
export async function setOption(
  github: GitHub,
  projectId: string,
  itemId: string,
  fieldId: string,
  optionId: string,
): Promise<void> {
  const ids = { project: projectId, item: itemId, field: fieldId };
  if (optionId === "") await github.graphql(CLEAR_OPTION, ids);
  else await github.graphql(SET_OPTION, { ...ids, option: optionId });
}

export interface OrganizationProjects {
  organization: string;
  projects: ProjectSummary[];
}

/** The projects of each of the given organizations that the caller may see. */
export async function projectsAcross(github: GitHub, orgs: string[]): Promise<OrganizationProjects[]> {
  const lists = await Promise.all(orgs.map((org) => new Projects(github, org).list()));
  return orgs.map((organization, index) => ({ organization, projects: lists[index] ?? [] }));
}
