/** What can be changed in an issue's side column: the choices on offer, what is set, and the writes. */

import type { GitHub } from "./app";

export interface Choice {
  id: string;
  name: string;
  color?: string;
  avatarUrl?: string;
}

export type FieldKind = "single" | "multi" | "text" | "number" | "date";

/** One field with a value to set: an organization's issue field, or a project's own. */
export interface EditableField {
  id: string;
  name: string;
  kind: FieldKind;
  /** A project's iteration field, whose one choice is written as an iteration. */
  iteration?: boolean;
  /** The choices of a single or multi select. */
  options: Choice[];
  /** Option ids for a select; otherwise the one value, or nothing. */
  current: string[];
}

export interface EditableProject {
  itemId: string;
  projectId: string;
  title: string;
  fields: EditableField[];
}

export interface Selection {
  options: Choice[];
  current: string[];
}

/** Each part is present only when the signed-in person may change it. */
export interface Editing {
  assignees?: Selection;
  labels?: Selection;
  milestone?: Selection;
  type?: Selection;
  status?: Selection;
  fields?: EditableField[];
  projects: EditableProject[];
}

/** The projects an issue or pull request is in, with each project's fields and what they hold. */
export const EDITABLE_PROJECT_ITEMS = `
projectItems(first: 10) {
          nodes {
            id
            project {
              id title viewerCanUpdate
              fields(first: 50) {
                nodes {
                  ... on ProjectV2Field { id name dataType }
                  ... on ProjectV2SingleSelectField { id name dataType options { id name color } }
                  ... on ProjectV2IterationField { id name dataType configuration { iterations { id title } } }
                }
              }
            }
            fieldValues(first: 50) {
              nodes {
                ... on ProjectV2ItemFieldSingleSelectValue { optionId field { ... on Node { id } } }
                ... on ProjectV2ItemFieldTextValue { text field { ... on Node { id } } }
                ... on ProjectV2ItemFieldNumberValue { number field { ... on Node { id } } }
                ... on ProjectV2ItemFieldDateValue { date field { ... on Node { id } } }
                ... on ProjectV2ItemFieldIterationValue { iterationId field { ... on Node { id } } }
              }
            }
          }
        }
`;

export const EDITING = `
  query($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      assignableUsers(first: 100) { nodes { id login avatarUrl } }
      labels(first: 100, orderBy: { field: NAME, direction: ASC }) { nodes { id name color } }
      milestones(first: 50, states: [OPEN]) { nodes { id title } }
      issueTypes(first: 50) { nodes { id name color } }
      planningStatuses(first: 30) { nodes { id name } }
      issueFields(first: 50) {
        nodes {
          __typename
          ... on IssueFieldCommon { name }
          ... on IssueFieldSingleSelect { id options { id name color } }
          ... on IssueFieldMultiSelect { id options { id name color } }
          ... on IssueFieldText { id }
          ... on IssueFieldNumber { id }
          ... on IssueFieldDate { id }
        }
      }
      issue(number: $number) {
        viewerCanAssign viewerCanLabel viewerCanSetMilestone viewerCanType viewerCanSetFields viewerCanSetStatus
        assignees(first: 20) { nodes { id } }
        labels(first: 50) { nodes { id } }
        milestone { id }
        issueType { id }
        status { id }
        issueFieldValues(first: 50) {
          nodes {
            ... on IssueFieldSingleSelectValue { optionId field { ... on Node { id } } }
            ... on IssueFieldMultiSelectValue { options { id } field { ... on Node { id } } }
            ... on IssueFieldTextValue { text: value field { ... on Node { id } } }
            ... on IssueFieldNumberValue { number: value field { ... on Node { id } } }
            ... on IssueFieldDateValue { date: value field { ... on Node { id } } }
          }
        }
        ${EDITABLE_PROJECT_ITEMS}
      }
    }
  }
`;

export interface List<T> {
  nodes: (T | null)[];
}

interface Identified {
  id: string;
}

interface ValueNode {
  field?: { id?: string } | null;
  optionId?: string | null;
  options?: Identified[];
  text?: string | null;
  number?: number | null;
  date?: string | null;
  iterationId?: string | null;
}

interface FieldNode {
  __typename?: string;
  id?: string;
  name?: string;
  dataType?: string;
  options?: { id: string; name: string; color?: string }[];
  configuration?: { iterations: { id: string; title: string }[] };
}

export interface ProjectItemNode {
  id: string;
  project?: { id: string; title: string; viewerCanUpdate: boolean; fields?: List<FieldNode> | null } | null;
  fieldValues?: List<ValueNode> | null;
}

interface EditingAnswer {
  repository: {
    assignableUsers?: List<{ id: string; login: string; avatarUrl: string }> | null;
    labels?: List<{ id: string; name: string; color: string }> | null;
    milestones?: List<{ id: string; title: string }> | null;
    issueTypes?: List<{ id: string; name: string; color: string }> | null;
    planningStatuses?: List<{ id: string; name: string }> | null;
    issueFields?: List<FieldNode> | null;
    issue: {
      viewerCanAssign?: boolean;
      viewerCanLabel?: boolean;
      viewerCanSetMilestone?: boolean;
      viewerCanType?: boolean;
      viewerCanSetFields?: boolean;
      viewerCanSetStatus?: boolean;
      assignees?: List<Identified> | null;
      labels?: List<Identified> | null;
      milestone?: Identified | null;
      issueType?: Identified | null;
      status?: Identified | null;
      issueFieldValues?: List<ValueNode> | null;
      projectItems?: List<ProjectItemNode> | null;
    } | null;
  } | null;
}

function present<T>(list: List<T> | null | undefined): T[] {
  return (list?.nodes ?? []).filter((node): node is T => node !== null);
}

const ISSUE_FIELD_KINDS: Record<string, FieldKind> = {
  IssueFieldSingleSelect: "single",
  IssueFieldMultiSelect: "multi",
  IssueFieldText: "text",
  IssueFieldNumber: "number",
  IssueFieldDate: "date",
};

// A project's other field types mirror the issue itself and are changed there.
const PROJECT_FIELD_KINDS: Record<string, FieldKind> = {
  SINGLE_SELECT: "single",
  ITERATION: "single",
  TEXT: "text",
  NUMBER: "number",
  DATE: "date",
};

/** What each field holds now, by the field's id. */
function currentValues(values: ValueNode[]): Map<string, string[]> {
  const current = new Map<string, string[]>();
  for (const value of values) {
    const field = value.field?.id;
    if (!field) continue;
    if (value.options)
      current.set(
        field,
        value.options.map((option) => option.id),
      );
    else {
      const one = value.optionId ?? value.iterationId ?? value.text ?? value.number ?? value.date;
      if (one !== undefined && one !== null && one !== "") current.set(field, [String(one)]);
    }
  }
  return current;
}

function toFields(fields: FieldNode[], kinds: Record<string, FieldKind>, values: ValueNode[]): EditableField[] {
  const current = currentValues(values);
  return fields.flatMap((field) => {
    const kind = kinds[field.dataType ?? field.__typename ?? ""];
    if (!kind || !field.id || !field.name) return [];
    const options = field.options ?? field.configuration?.iterations.map((each) => ({ id: each.id, name: each.title }));
    const held = current.get(field.id) ?? [];
    return [
      {
        id: field.id,
        name: field.name,
        kind,
        iteration: field.configuration ? true : undefined,
        options: options ?? [],
        // A date comes back with a time, and only its day is set.
        current: kind === "date" ? held.map((value) => value.slice(0, 10)) : held,
      },
    ];
  });
}

/** The projects whose fields the person may change, each with those fields. */
export function toEditableProjects(items: List<ProjectItemNode> | null | undefined): EditableProject[] {
  return present(items).flatMap((item) =>
    item.project?.viewerCanUpdate
      ? [
          {
            itemId: item.id,
            projectId: item.project.id,
            title: item.project.title,
            fields: toFields(present(item.project.fields), PROJECT_FIELD_KINDS, present(item.fieldValues)),
          },
        ]
      : [],
  );
}

/**
 * The choices for an issue's side column. Anything GitHub withholds, or that
 * the person may not change, is left out, and the page shows that part as read.
 */
export async function editing(github: GitHub, owner: string, name: string, number: number): Promise<Editing> {
  let answer: EditingAnswer;
  try {
    answer = await github.graphql<EditingAnswer>(EDITING, { owner, name, number }, true);
  } catch (error) {
    console.warn("The choices for editing could not be read:", error instanceof Error ? error.message : error);
    return { projects: [] };
  }
  const repository = answer.repository;
  const issue = repository?.issue;
  if (!repository || !issue) return { projects: [] };
  const selection = (options: Choice[], current: (Identified | null | undefined)[]): Selection => ({
    options,
    current: current.flatMap((each) => (each ? [each.id] : [])),
  });
  const statuses = present(repository.planningStatuses);
  return {
    assignees: issue.viewerCanAssign
      ? selection(
          present(repository.assignableUsers).map((user) => ({
            id: user.id,
            name: user.login,
            avatarUrl: user.avatarUrl,
          })),
          present(issue.assignees),
        )
      : undefined,
    labels: issue.viewerCanLabel ? selection(present(repository.labels), present(issue.labels)) : undefined,
    milestone: issue.viewerCanSetMilestone
      ? selection(
          present(repository.milestones).map((each) => ({ id: each.id, name: each.title })),
          [issue.milestone],
        )
      : undefined,
    type: issue.viewerCanType ? selection(present(repository.issueTypes), [issue.issueType]) : undefined,
    // Where a repository has no statuses there is nothing to choose.
    status: issue.viewerCanSetStatus && statuses.length > 0 ? selection(statuses, [issue.status]) : undefined,
    fields: issue.viewerCanSetFields
      ? toFields(present(repository.issueFields), ISSUE_FIELD_KINDS, present(issue.issueFieldValues))
      : undefined,
    projects: toEditableProjects(issue.projectItems),
  };
}

export const UPDATE = `
  mutation($input: UpdateIssueInput!) { updateIssue(input: $input) { clientMutationId } }
`;
export const SET_TYPE = `
  mutation($issue: ID!, $type: ID) {
    updateIssueIssueType(input: { issueId: $issue, issueTypeId: $type }) { clientMutationId }
  }
`;
export const SET_STATUS = `
  mutation($issue: ID!, $status: ID!) {
    setIssueStatus(input: { issueId: $issue, statusId: $status }) { clientMutationId }
  }
`;
export const SET_FIELDS = `
  mutation($issue: ID!, $fields: [IssueFieldCreateOrUpdateInput!]!) {
    setIssueFieldValue(input: { issueId: $issue, issueFields: $fields }) { clientMutationId }
  }
`;
export const SET_PROJECT_FIELD = `
  mutation($project: ID!, $item: ID!, $field: ID!, $value: ProjectV2FieldValue!) {
    updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field, value: $value }) {
      clientMutationId
    }
  }
`;
export const CLEAR_PROJECT_FIELD = `
  mutation($project: ID!, $item: ID!, $field: ID!) {
    clearProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field }) { clientMutationId }
  }
`;

/** A new value for one field: option ids for a select, otherwise the one value, and nothing to clear it. */
export interface FieldChange {
  id: string;
  kind: FieldKind;
  /** For a project's field: whether its single choice is an iteration. */
  iteration?: boolean;
  value: string[];
}

export function setAssignees(github: GitHub, issue: string, ids: string[]): Promise<unknown> {
  return github.graphql(UPDATE, { input: { id: issue, assigneeIds: ids } });
}

export function setLabels(github: GitHub, issue: string, ids: string[]): Promise<unknown> {
  return github.graphql(UPDATE, { input: { id: issue, labelIds: ids } });
}

export function setMilestone(github: GitHub, issue: string, id: string | undefined): Promise<unknown> {
  return github.graphql(UPDATE, { input: { id: issue, milestoneId: id ?? null } });
}

export function setType(github: GitHub, issue: string, id: string | undefined): Promise<unknown> {
  return github.graphql(SET_TYPE, { issue, type: id ?? null });
}

export function setStatus(github: GitHub, issue: string, id: string): Promise<unknown> {
  return github.graphql(SET_STATUS, { issue, status: id });
}

export function setFields(github: GitHub, issue: string, changes: FieldChange[]): Promise<unknown> {
  const fields = changes.map((change) => {
    const [first] = change.value;
    if (first === undefined) return { fieldId: change.id, delete: true };
    if (change.kind === "single") return { fieldId: change.id, singleSelectOptionId: first };
    if (change.kind === "multi") return { fieldId: change.id, multiSelectOptionIds: change.value };
    if (change.kind === "number") return { fieldId: change.id, numberValue: Number(first) };
    if (change.kind === "date") return { fieldId: change.id, dateValue: first };
    return { fieldId: change.id, textValue: first };
  });
  return github.graphql(SET_FIELDS, { issue, fields });
}

export async function setProjectFields(
  github: GitHub,
  project: string,
  item: string,
  changes: FieldChange[],
): Promise<void> {
  for (const change of changes) {
    const [first] = change.value;
    const target = { project, item, field: change.id };
    if (first === undefined) {
      await github.graphql(CLEAR_PROJECT_FIELD, target);
      continue;
    }
    const value =
      change.kind === "single"
        ? change.iteration
          ? { iterationId: first }
          : { singleSelectOptionId: first }
        : change.kind === "number"
          ? { number: Number(first) }
          : change.kind === "date"
            ? { date: first }
            : { text: first };
    await github.graphql(SET_PROJECT_FIELD, { ...target, value });
  }
}
