/** Reading and writing an organization's project board through the REST API. */

import * as Sentry from "@sentry/cloudflare";
import type { GitHub } from "./app";

interface Text {
  raw: string;
  html: string;
}

export interface FieldOption {
  id: string;
  name: Text;
  color: string;
}

export interface ProjectField {
  id: number;
  name: string;
  data_type: string;
  options?: FieldOption[];
}

interface ItemField {
  id: number;
  name: string;
  data_type: string;
  value: unknown;
}

interface ProjectItem {
  id: number;
  content_type: string;
  content?: {
    title?: string;
    number?: number;
    html_url?: string;
    state?: string;
    draft?: boolean;
    repository_url?: string;
    assignees?: { login: string; avatar_url: string }[];
    labels?: { name: string; color: string }[];
  };
  fields?: ItemField[];
}

export interface Card {
  itemId: number;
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
  field: { id: number; name: string };
  columns: Column[];
}

function toCard(item: ProjectItem): Card {
  const content = item.content ?? {};
  const title = item.fields?.find((field) => field.data_type === "title")?.value;
  return {
    itemId: item.id,
    kind: item.content_type,
    title: content.title ?? (typeof title === "string" ? title : "(untitled)"),
    number: content.number,
    url: content.html_url,
    repository: content.repository_url?.split("/").slice(-1)[0],
    state: content.state,
    assignees: (content.assignees ?? []).map((user) => ({ login: user.login, avatarUrl: user.avatar_url })),
    labels: (content.labels ?? []).map((label) => ({ name: label.name, color: label.color })),
  };
}

export class Projects {
  constructor(
    private readonly github: GitHub,
    private readonly org: string,
    private readonly projectNumber: string,
  ) {}

  private get base(): string {
    return `/orgs/${encodeURIComponent(this.org)}/projectsV2/${encodeURIComponent(this.projectNumber)}`;
  }

  fields(): Promise<ProjectField[]> {
    return this.github.list<ProjectField>(`${this.base}/fields?per_page=100`);
  }

  /** The board, with one column per option of the named single select field. */
  async board(fieldName: string): Promise<Board> {
    const field = (await this.fields()).find(
      (candidate) => candidate.name === fieldName && candidate.data_type === "single_select",
    );
    if (!field) throw new Error(`The project has no single select field named "${fieldName}".`);

    const items = await this.github.list<ProjectItem>(`${this.base}/items?per_page=100&fields=${field.id}`);

    if (items.length === 0) await this.reportEmptyBoard(field.id);

    const columns: Column[] = [
      { optionId: "", name: `No ${field.name}`, color: "GRAY", cards: [] },
      ...(field.options ?? []).map((option) => ({
        optionId: option.id,
        name: option.name.raw,
        color: option.color,
        cards: [] as Card[],
      })),
    ];
    const byOption = new Map(columns.map((column) => [column.optionId, column]));
    for (const item of items) {
      const value = item.fields?.find((candidate) => candidate.id === field.id)?.value as { id?: string } | null;
      (byOption.get(value?.id ?? "") ?? columns[0]!).cards.push(toCard(item));
    }
    return { field: { id: field.id, name: field.name }, columns };
  }

  /**
   * Temporary: a project with no items at all is unusual, so record how GitHub
   * answers a few variations of the request. Counts only, never content.
   */
  private async reportEmptyBoard(fieldId: number): Promise<void> {
    const count = async (path: string): Promise<string> => {
      try {
        const body: unknown = await (await this.github.request("GET", path)).json();
        return Array.isArray(body) ? String(body.length) : `not a list: ${Object.keys(body as object).join(",")}`;
      } catch (error) {
        return error instanceof Error ? error.message : "failed";
      }
    };
    const graphql = async (): Promise<string> => {
      try {
        const query = `query($org: String!, $number: Int!) { organization(login: $org) { projectV2(number: $number) { items(first: 20) { totalCount nodes { type isArchived } } } } }`;
        const answer = await this.github.json<{
          data?: { organization?: { projectV2?: { items?: { totalCount: number; nodes: { type: string; isArchived: boolean }[] } } } };
          errors?: { message: string }[];
        }>("POST", "/graphql", { query, variables: { org: this.org, number: Number(this.projectNumber) } });
        const items = answer.data?.organization?.projectV2?.items;
        if (!items) return `no items: ${(answer.errors ?? []).map((error) => error.message).join("; ")}`;
        const types = new Map<string, number>();
        for (const node of items.nodes) types.set(node.type, (types.get(node.type) ?? 0) + 1);
        return `total ${items.totalCount}; first 20: ${[...types].map(([type, total]) => `${type} ${total}`).join(", ")}`;
      } catch (error) {
        return error instanceof Error ? error.message : "failed";
      }
    };
    Sentry.logger.warn("The project returned no items", {
      rest_plain: await count(`${this.base}/items?per_page=5`),
      rest_field: await count(`${this.base}/items?per_page=5&fields[]=${fieldId}`),
      graphql: await graphql(),
    });
  }

  /** Moves a card to another column. An empty option clears the value. */
  async setOption(itemId: number, fieldId: number, optionId: string): Promise<void> {
    await this.github.request("PATCH", `${this.base}/items/${itemId}`, {
      fields: [{ id: fieldId, value: optionId === "" ? null : optionId }],
    });
  }
}
