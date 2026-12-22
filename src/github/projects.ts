/**
 * Reading and writing an organization's project board. This goes through
 * GraphQL: the REST items endpoint lists nothing to an app installation for
 * a project whose items GraphQL returns in full.
 */

import type { GitHub } from "./app";

export interface Card {
  itemId: string;
  kind: string;
  title: string;
  number?: number;
  url?: string;
  repository?: string;
  state?: string;
  assignees: { login: string; avatarUrl: string }[];
  labels: { name: string; color: string }[];
}

export interface Column {
  /** Empty for the column of cards that have no value. */
  optionId: string;
  name: string;
  color: string;
  cards: Card[];
}

export interface Board {
  projectId: string;
  title: string;
  field: { id: string; name: string };
  columns: Column[];
}

const CONTENT = `
  title number url state
  repository { name }
  assignees(first: 5) { nodes { login avatarUrl } }
  labels(first: 10) { nodes { name color } }
`;

const BOARD = `
  query($org: String!, $number: Int!, $field: String!, $after: String) {
    organization(login: $org) {
      projectV2(number: $number) {
        id
        title
        field(name: $field) {
          ... on ProjectV2SingleSelectField { id name options { id name color } }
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
            content {
              ... on Issue { ${CONTENT} }
              ... on PullRequest { ${CONTENT} }
              ... on DraftIssue { title }
            }
          }
        }
      }
    }
  }
`;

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

interface ItemNode {
  id: string;
  type: string;
  isArchived: boolean;
  fieldValueByName: { optionId?: string } | null;
  content: {
    title?: string;
    number?: number;
    url?: string;
    state?: string;
    repository?: { name: string };
    assignees?: { nodes: { login: string; avatarUrl: string }[] };
    labels?: { nodes: { name: string; color: string }[] };
  } | null;
}

interface BoardAnswer {
  organization: {
    projectV2: {
      id: string;
      title: string;
      field: { id?: string; name?: string; options?: { id: string; name: string; color: string }[] } | null;
      items: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ItemNode[] };
    } | null;
  } | null;
}

function toCard(item: ItemNode): Card {
  const content = item.content ?? {};
  return {
    itemId: item.id,
    kind: item.type,
    // GitHub hides the content of an item the app may not read.
    title: content.title ?? "(hidden)",
    number: content.number,
    url: content.url,
    repository: content.repository?.name,
    state: content.state,
    assignees: content.assignees?.nodes ?? [],
    labels: content.labels?.nodes ?? [],
  };
}

export class Projects {
  constructor(
    private readonly github: GitHub,
    private readonly org: string,
    private readonly projectNumber: string,
  ) {}

  private async graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const answer = await this.github.json<{ data?: T; errors?: { message: string }[] }>("POST", "/graphql", { query, variables });
    if (answer.errors?.length || !answer.data) {
      throw new Error(`GitHub refused the request: ${(answer.errors ?? []).map((error) => error.message).join("; ") || "no data"}`);
    }
    return answer.data;
  }

  /** The board, with one column per option of the named single select field. */
  async board(fieldName: string): Promise<Board> {
    const variables = { org: this.org, number: Number(this.projectNumber), field: fieldName };
    const items: ItemNode[] = [];
    let after: string | null = null;
    let project: NonNullable<NonNullable<BoardAnswer["organization"]>["projectV2"]>;
    do {
      const answer: BoardAnswer = await this.graphql<BoardAnswer>(BOARD, { ...variables, after });
      const found = answer.organization?.projectV2;
      if (!found) throw new Error(`Project ${this.projectNumber} was not found in ${this.org}.`);
      project = found;
      items.push(...project.items.nodes);
      after = project.items.pageInfo.hasNextPage ? project.items.pageInfo.endCursor : null;
    } while (after);

    const field = project.field;
    if (!field?.id || !field.options) throw new Error(`The project has no single select field named "${fieldName}".`);

    const columns: Column[] = [
      { optionId: "", name: `No ${fieldName}`, color: "GRAY", cards: [] },
      ...field.options.map((option) => ({ optionId: option.id, name: option.name, color: option.color, cards: [] as Card[] })),
    ];
    const byOption = new Map(columns.map((column) => [column.optionId, column]));
    for (const item of items) {
      if (item.isArchived) continue;
      (byOption.get(item.fieldValueByName?.optionId ?? "") ?? columns[0]!).cards.push(toCard(item));
    }
    return { projectId: project.id, title: project.title, field: { id: field.id, name: fieldName }, columns };
  }

  /** Moves a card to another column. An empty option clears the value. */
  async setOption(projectId: string, itemId: string, fieldId: string, optionId: string): Promise<void> {
    const ids = { project: projectId, item: itemId, field: fieldId };
    if (optionId === "") await this.graphql(CLEAR_OPTION, ids);
    else await this.graphql(SET_OPTION, { ...ids, option: optionId });
  }
}
