/**
 * A whole project: its fields, its saved views and its items, and the
 * arranging of those items into a board's columns or a table's groups.
 */

import type { GitHub } from "./app";
import {
  type Card,
  type Column,
  ITEM_CONTENT,
  type ItemNode,
  PROJECT_FIELD_VALUES,
  toCard,
  type ValueNode,
} from "./projects";

export const LAYOUTS = ["table", "board", "roadmap"] as const;
export type Layout = (typeof LAYOUTS)[number];

export interface Option {
  id: string;
  name: string;
  color?: string;
  description?: string;
}

export interface Field {
  id: string;
  name: string;
  /** GitHub's name for what the field holds, such as SINGLE_SELECT or ASSIGNEES. */
  dataType: string;
  /** The choices of a single select field, or the iterations of an iteration field. */
  options: Option[];
  /** How its value is changed, when it can be changed from the project. */
  edit?: FieldEdit;
}

export interface FieldEdit {
  kind: "single" | "text" | "number" | "date";
  iteration?: boolean;
  /** The organization's issue field behind it, which is then what gets written, on the issue. */
  issueField?: string;
  options: Option[];
}

export interface Sort {
  field: string;
  descending: boolean;
}

export interface View {
  id: string;
  number: number;
  name: string;
  layout: Layout;
  filter: string;
  /** The names of the fields it shows. */
  fields: string[];
  group?: string;
  /** The field a board's columns come from. */
  columns?: string;
  sort: Sort[];
}

/** One value of one field on an item. */
export interface Value {
  text: string;
  color?: string;
  /** The option or iteration chosen, where the field has those. */
  id?: string;
  /** What the value sorts by, when that is not its text. */
  order?: number | string;
  /** The days a date or an iteration covers. */
  start?: string;
  end?: string;
}

export interface Item extends Card {
  /** The issue, pull request or draft itself. */
  contentId?: string;
  /** Values of the project's fields and of the organization's issue fields, by the field's name. */
  values: Record<string, Value[]>;
}

export interface Project {
  id: string;
  number: number;
  title: string;
  canEdit: boolean;
  fields: Field[];
  views: View[];
}

const NAMED = "... on ProjectV2FieldCommon { name }";
const ISSUE_FIELD = `
  issueField {
    ... on Node { id }
    ... on IssueFieldSingleSelect { options { id name color } }
  }
`;

export const PROJECT = `
  query($org: String!, $number: Int!) {
    organization(login: $org) {
      projectV2(number: $number) {
        id
        number
        title
        viewerCanUpdate
        fields(first: 100) {
          nodes {
            ... on ProjectV2FieldCommon { id name dataType }
            ... on ProjectV2Field { ${ISSUE_FIELD} }
            ... on ProjectV2SingleSelectField { options { id name color description } ${ISSUE_FIELD} }
            ... on ProjectV2IterationField {
              configuration {
                iterations { id title startDate duration }
                completedIterations { id title startDate duration }
              }
            }
          }
        }
        views(first: 50) {
          nodes {
            id
            number
            name
            layout
            filter
            fields(first: 50) { nodes { ${NAMED} } }
            groupByFields(first: 1) { nodes { ${NAMED} } }
            verticalGroupByFields(first: 1) { nodes { ${NAMED} } }
            sortByFields(first: 5) { nodes { direction field { ${NAMED} } } }
          }
        }
      }
    }
  }
`;

export const PROJECT_ITEMS = `
  query($org: String!, $number: Int!, $filter: String, $archived: [ProjectV2ItemArchivedState!], $after: String) {
    organization(login: $org) {
      projectV2(number: $number) {
        items(first: 100, after: $after, query: $filter, archivedStates: $archived) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id
            type
            isArchived
            ${PROJECT_FIELD_VALUES}
            ${ITEM_CONTENT}
          }
        }
      }
    }
  }
`;

interface Named {
  name?: string;
}

interface Iteration {
  id: string;
  title: string;
  startDate: string;
  duration: number;
}

interface FieldNode extends Named {
  id?: string;
  dataType?: string;
  options?: Option[];
  issueField?: { id?: string; options?: Option[] } | null;
  configuration?: { iterations: Iteration[]; completedIterations: Iteration[] };
}

interface ViewNode {
  id: string;
  number: number;
  name: string;
  layout: string;
  filter: string | null;
  fields: { nodes: (Named | null)[] } | null;
  groupByFields: { nodes: (Named | null)[] } | null;
  verticalGroupByFields: { nodes: (Named | null)[] } | null;
  sortByFields: { nodes: ({ direction: string; field: Named | null } | null)[] } | null;
}

interface ProjectAnswer {
  organization: {
    projectV2: {
      id: string;
      number: number;
      title: string;
      viewerCanUpdate: boolean;
      fields: { nodes: (FieldNode | null)[] };
      views: { nodes: (ViewNode | null)[] };
    } | null;
  } | null;
}

interface ItemsAnswer {
  organization: {
    projectV2: { items: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ItemNode[] } } | null;
  } | null;
}

const LAYOUT_NAMES: Record<string, Layout> = {
  TABLE_LAYOUT: "table",
  BOARD_LAYOUT: "board",
  ROADMAP_LAYOUT: "roadmap",
};

function names(list: { nodes: (Named | null)[] } | null): string[] {
  return (list?.nodes ?? []).flatMap((node) => (node?.name ? [node.name] : []));
}

/** The day after an iteration's last, which is where its bar ends. */
function endOf(start: string, days: number): string {
  const end = new Date(`${start}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + days);
  return end.toISOString().slice(0, 10);
}

const EDIT_KINDS: Record<string, FieldEdit["kind"]> = {
  SINGLE_SELECT: "single",
  ITERATION: "single",
  TEXT: "text",
  NUMBER: "number",
  DATE: "date",
};

function toField(node: FieldNode): Field[] {
  if (!node.id || !node.name) return [];
  const iterations = node.configuration
    ? [...node.configuration.completedIterations, ...node.configuration.iterations]
    : [];
  const options = node.options ?? iterations.map((iteration) => ({ id: iteration.id, name: iteration.title }));
  const dataType = node.dataType ?? "";
  const kind = EDIT_KINDS[dataType];
  return [
    {
      id: node.id,
      name: node.name,
      dataType,
      options,
      edit: kind && {
        kind,
        iteration: dataType === "ITERATION",
        issueField: node.issueField?.id,
        // Past iterations stay readable, but a new value is one still to come.
        options:
          node.issueField?.options ??
          node.configuration?.iterations.map(({ id, title }) => ({ id, name: title })) ??
          options,
      },
    },
  ];
}

function toView(node: ViewNode): View {
  return {
    id: node.id,
    number: node.number,
    name: node.name,
    layout: LAYOUT_NAMES[node.layout] ?? "table",
    filter: node.filter ?? "",
    fields: names(node.fields),
    group: names(node.groupByFields)[0],
    columns: names(node.verticalGroupByFields)[0],
    sort: (node.sortByFields?.nodes ?? []).flatMap((sort) =>
      sort?.field?.name ? [{ field: sort.field.name, descending: sort.direction === "DESC" }] : [],
    ),
  };
}

/** A project's fields and saved views, or nothing when the caller may not see such a project. */
export async function project(github: GitHub, org: string, number: number): Promise<Project | undefined> {
  const answer = await github.graphql<ProjectAnswer>(PROJECT, { org, number }, true);
  const found = answer.organization?.projectV2;
  if (!found) return undefined;
  return {
    id: found.id,
    number: found.number,
    title: found.title,
    canEdit: found.viewerCanUpdate,
    fields: found.fields.nodes.flatMap((node) => (node ? toField(node) : [])),
    views: found.views.nodes.flatMap((node) => (node ? [toView(node)] : [])),
  };
}

function toValues(nodes: (ValueNode | null)[] | undefined, into: Record<string, Value[]>): void {
  for (const node of nodes ?? []) {
    const field = node?.field?.name;
    // A value of a kind the query does not ask about comes back empty.
    if (!node || !field) continue;
    let values: Value[] = [];
    if (node.options)
      values = node.options.map((option) => ({ text: option.name, color: option.color, id: option.id }));
    else if (node.name !== undefined) values = [{ text: node.name, color: node.color, id: node.optionId ?? undefined }];
    else if (node.iterationId && node.title !== undefined && node.startDate) {
      const end = endOf(node.startDate, node.duration ?? 0);
      values = [{ text: node.title, id: node.iterationId, order: node.startDate, start: node.startDate, end }];
    } else if (typeof node.number === "number") values = [{ text: String(node.number), order: node.number }];
    else if (node.date) values = [{ text: node.date.slice(0, 10), start: node.date.slice(0, 10) }];
    else if (node.text) values = [{ text: node.text }];
    if (values.length > 0) into[field] = values;
  }
}

/** A project's items that pass the filter, which is written as on GitHub's own project views. */
export async function items(
  github: GitHub,
  org: string,
  number: number,
  filter: string,
  archived = false,
): Promise<Item[]> {
  const variables = { org, number, filter, archived: [archived ? "ARCHIVED" : "NOT_ARCHIVED"] };
  const found: Item[] = [];
  let after: string | null = null;
  do {
    const answer: ItemsAnswer = await github.graphql<ItemsAnswer>(PROJECT_ITEMS, { ...variables, after }, true);
    const page = answer.organization?.projectV2?.items;
    if (!page) break;
    for (const node of page.nodes) {
      if (node.isArchived !== archived) continue;
      const values: Record<string, Value[]> = {};
      toValues(node.fieldValues?.nodes, values);
      toValues(node.content?.issueFieldValues?.nodes, values);
      found.push({ ...toCard(node, ""), contentId: node.content?.id, values });
    }
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
  return found;
}

function onDay(instant: string | undefined): Value[] {
  return instant ? [{ text: instant.slice(0, 10), start: instant.slice(0, 10) }] : [];
}

/** What an item holds for a field, whichever part of the item that field reads. */
export function valuesOf(item: Item, field: Field): Value[] {
  switch (field.dataType) {
    case "TITLE":
      return [{ text: item.title }];
    case "ASSIGNEES":
      return item.assignees.map((person) => ({ text: person.login }));
    case "REVIEWERS":
      return item.reviewers.map((person) => ({ text: person.login }));
    case "LABELS":
      return item.labels;
    case "MILESTONE":
      return item.milestone ? [{ text: item.milestone }] : [];
    case "REPOSITORY":
      return item.repository ? [{ text: item.repository }] : [];
    case "ISSUE_TYPE":
      return item.type ? [item.type] : [];
    case "PARENT_ISSUE":
      return item.parent ? [{ text: item.parent.title, order: item.parent.number }] : [];
    case "LINKED_PULL_REQUESTS":
      return item.pullRequests.map((reference) => ({ text: `#${reference.number}`, order: reference.number }));
    case "SUB_ISSUES_PROGRESS":
      return item.subIssues
        ? [{ text: `${item.subIssues.completed} / ${item.subIssues.total}`, order: item.subIssues.percentCompleted }]
        : [];
    case "CREATED":
      return onDay(item.createdAt);
    case "UPDATED":
      return onDay(item.updatedAt);
    case "CLOSED":
      return onDay(item.closedAt);
    default:
      return item.values[field.name] ?? [];
  }
}

/** Where an item comes when sorted by a field: a choice by its place among the choices, otherwise by its value. */
function rank(item: Item, field: Field): number | string | undefined {
  const [first] = valuesOf(item, field);
  if (!first) return undefined;
  if (field.dataType === "SINGLE_SELECT") {
    const place = field.options.findIndex((option) => option.id === first.id || option.name === first.text);
    if (place >= 0) return place;
  }
  return first.order ?? first.text.toLowerCase();
}

function sorted(list: Item[], sorts: Sort[], fields: Map<string, Field>): Item[] {
  const by = sorts.flatMap((sort) => {
    const field = fields.get(sort.field);
    return field ? [{ field, descending: sort.descending }] : [];
  });
  if (by.length === 0) return list;
  return [...list].sort((left, right) => {
    for (const { field, descending } of by) {
      const one = rank(left, field);
      const other = rank(right, field);
      if (one === other) continue;
      // An item with no value comes last, whichever way the rest run.
      if (one === undefined) return 1;
      if (other === undefined) return -1;
      const order =
        typeof one === "number" && typeof other === "number" ? one - other : String(one).localeCompare(String(other));
      if (order !== 0) return descending ? -order : order;
    }
    return 0;
  });
}

/** How a project's items are to be laid out: a saved view's settings, with whatever the address changes. */
export interface Choice {
  layout: Layout;
  filter: string;
  group?: string;
  columns: string;
  sort: Sort[];
  /** For a roadmap: the fields an item's first and last day come from. */
  start?: string;
  end?: string;
  /** The field whose values are listed beside the items, and the one value chosen from them. */
  slice?: string;
  only?: string;
  archived: boolean;
}

export interface Group extends Column {
  cards: Item[];
}

export interface Slice {
  text: string;
  count: number;
}

export interface Arranged {
  groups: Group[];
  /** The field the groups come from, when there is one. */
  by?: Field;
  slices: Slice[];
  total: number;
}

const NONE = "";

function grouped(list: Item[], field: Field, every: boolean): Group[] {
  const groups = new Map<string, Group>();
  const group = (key: string, name: string, option?: Option): Group => {
    let found = groups.get(key);
    if (!found) {
      found = {
        optionId: option?.id ?? "",
        name,
        description: option?.description ?? "",
        color: option?.color ?? "GRAY",
        cards: [],
      };
      groups.set(key, found);
    }
    return found;
  };
  // A field with choices lists them in its own order, a board even those with nothing in them.
  if (every) for (const option of field.options) group(option.name, option.name, option);
  const unset = group(NONE, `No ${field.name}`);
  for (const item of list) {
    const values = valuesOf(item, field);
    if (values.length === 0) unset.cards.push(item);
    for (const value of values) {
      const option = field.options.find((each) => each.id === value.id || each.name === value.text);
      group(
        option?.name ?? value.text,
        option?.name ?? value.text,
        option ?? { id: "", name: value.text, ...value },
      ).cards.push(item);
    }
  }
  const order = new Map(field.options.map((option, index) => [option.name, index]));
  const named = [...groups.entries()].filter(([key]) => key !== NONE);
  if (field.options.length === 0) named.sort(([left], [right]) => left.localeCompare(right));
  else named.sort(([left], [right]) => (order.get(left) ?? Infinity) - (order.get(right) ?? Infinity));
  const rest = named.map(([, each]) => each);
  // A board keeps its cards with no value where they are easy to drag from; a table lists them last.
  return every ? [unset, ...rest] : [...rest, unset];
}

/** The items as the choice lays them out: narrowed to one slice, sorted, and put into groups. */
export function arrange(found: Project, list: Item[], choice: Choice): Arranged {
  const fields = new Map(found.fields.map((field) => [field.name, field]));
  const slicing = choice.slice ? fields.get(choice.slice) : undefined;
  const counts = new Map<string, number>();
  if (slicing) {
    for (const item of list) {
      const values = valuesOf(item, slicing);
      for (const text of values.length > 0 ? values.map((value) => value.text) : [NONE])
        counts.set(text, (counts.get(text) ?? 0) + 1);
    }
  }
  const only = choice.only;
  const kept =
    slicing && only !== undefined
      ? list.filter((item) => {
          const values = valuesOf(item, slicing);
          return only === NONE ? values.length === 0 : values.some((value) => value.text === only);
        })
      : list;
  const ordered = sorted(kept, choice.sort, fields);
  const by = fields.get(choice.layout === "board" ? choice.columns : (choice.group ?? NONE));
  const groups: Group[] = by
    ? grouped(ordered, by, choice.layout === "board")
    : [{ optionId: "", name: "", description: "", color: "GRAY", cards: ordered }];
  const places = new Map((slicing?.options ?? []).map((option, index) => [option.name, index]));
  const slices = [...counts.entries()]
    .map(([text, count]) => ({ text, count }))
    .sort(
      (left, right) =>
        (places.get(left.text) ?? Infinity) - (places.get(right.text) ?? Infinity) ||
        left.text.localeCompare(right.text),
    );
  return { groups, by, slices, total: kept.length };
}

/** Fields whose values can put items into groups, columns or slices. */
export function groupable(found: Project): Field[] {
  const kinds = new Set([
    "SINGLE_SELECT",
    "ITERATION",
    "ASSIGNEES",
    "LABELS",
    "MILESTONE",
    "REPOSITORY",
    "ISSUE_TYPE",
    "PARENT_ISSUE",
    "MULTI_SELECT",
    "TEXT",
    "NUMBER",
    "DATE",
  ]);
  return found.fields.filter((field) => kinds.has(field.dataType));
}

/** Fields that say when: what a roadmap can draw an item's days from. */
export function datable(found: Project): Field[] {
  const kinds = new Set(["DATE", "ITERATION", "CREATED", "CLOSED"]);
  return found.fields.filter((field) => kinds.has(field.dataType));
}

/** Fields a board's columns can come from: the ones a card can be dragged between. */
export function columnable(found: Project): Field[] {
  return found.fields.filter((field) => field.dataType === "SINGLE_SELECT" || field.dataType === "ITERATION");
}
