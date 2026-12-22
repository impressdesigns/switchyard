/** Changing a project: its items, and its saved views. */

import type { GitHub } from "./app";
import type { Layout } from "./project-views";

export const FIND_CONTENT = `
  query($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      issueOrPullRequest(number: $number) { ... on Node { id } }
    }
  }
`;
export const ADD_ITEM = `
  mutation($project: ID!, $content: ID!) {
    addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { clientMutationId }
  }
`;
export const ADD_DRAFT = `
  mutation($project: ID!, $title: String!) {
    addProjectV2DraftIssue(input: { projectId: $project, title: $title }) { clientMutationId }
  }
`;
export const ARCHIVE_ITEM = `
  mutation($project: ID!, $item: ID!) {
    archiveProjectV2Item(input: { projectId: $project, itemId: $item }) { clientMutationId }
  }
`;
export const RESTORE_ITEM = `
  mutation($project: ID!, $item: ID!) {
    unarchiveProjectV2Item(input: { projectId: $project, itemId: $item }) { clientMutationId }
  }
`;
export const REMOVE_ITEM = `
  mutation($project: ID!, $item: ID!) {
    deleteProjectV2Item(input: { projectId: $project, itemId: $item }) { clientMutationId }
  }
`;
export const CREATE_VIEW = `
  mutation($project: ID!, $name: String!, $layout: ProjectV2ViewLayout!) {
    createProjectV2View(input: { projectId: $project, name: $name, layout: $layout }) {
      projectV2View { id number }
    }
  }
`;
export const UPDATE_VIEW = `
  mutation($input: UpdateProjectV2ViewInput!) {
    updateProjectV2View(input: $input) { clientMutationId }
  }
`;
export const DELETE_VIEW = `
  mutation($view: ID!) {
    deleteProjectV2View(input: { viewId: $view }) { clientMutationId }
  }
`;

const URL_FORM = /^https:\/\/github\.com\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)\/(?:issues|pull)\/(\d+)\b/;
const SHORT_FORM = /^(?:([A-Za-z0-9._-]+)\/)?([A-Za-z0-9._-]+)#(\d+)$/;

/**
 * Adds to a project what someone named: an issue or pull request by its
 * address on GitHub, `owner/repo#12` or `repo#12`, and anything else as the
 * title of a new draft.
 */
export async function addItem(github: GitHub, project: string, org: string, named: string): Promise<void> {
  const match = URL_FORM.exec(named) ?? SHORT_FORM.exec(named);
  if (!match) {
    await github.graphql(ADD_DRAFT, { project, title: named });
    return;
  }
  const answer = await github.graphql<{ repository?: { issueOrPullRequest?: { id?: string } | null } | null }>(
    FIND_CONTENT,
    { owner: match[1] ?? org, name: match[2], number: Number(match[3]) },
  );
  const content = answer.repository?.issueOrPullRequest?.id;
  if (!content) throw new Error(`There is no issue or pull request at ${named}.`);
  await github.graphql(ADD_ITEM, { project, content });
}

export const ITEM_CHANGES = { archive: ARCHIVE_ITEM, restore: RESTORE_ITEM, remove: REMOVE_ITEM } as const;

/** Archives, restores or removes each of the items. */
export async function changeItems(
  github: GitHub,
  project: string,
  items: string[],
  change: keyof typeof ITEM_CHANGES,
): Promise<void> {
  for (const item of items) await github.graphql(ITEM_CHANGES[change], { project, item });
}

const LAYOUT_NAMES: Record<Layout, string> = {
  table: "TABLE_LAYOUT",
  board: "BOARD_LAYOUT",
  roadmap: "ROADMAP_LAYOUT",
};

export interface ViewSettings {
  name?: string;
  layout?: Layout;
  filter?: string;
}

/** A new saved view, which GitHub numbers. A view's filter can only be set once it exists. */
export async function createView(
  github: GitHub,
  project: string,
  settings: ViewSettings & { name: string; layout: Layout },
): Promise<number | undefined> {
  const answer = await github.graphql<{
    createProjectV2View?: { projectV2View?: { id: string; number: number } | null } | null;
  }>(CREATE_VIEW, { project, name: settings.name, layout: LAYOUT_NAMES[settings.layout] });
  const made = answer.createProjectV2View?.projectV2View;
  if (made && settings.filter) await updateView(github, made.id, { filter: settings.filter });
  return made?.number;
}

export function updateView(github: GitHub, view: string, settings: ViewSettings): Promise<unknown> {
  const input = {
    viewId: view,
    name: settings.name,
    filter: settings.filter,
    layout: settings.layout && LAYOUT_NAMES[settings.layout],
  };
  return github.graphql(UPDATE_VIEW, { input });
}

export function deleteView(github: GitHub, view: string): Promise<unknown> {
  return github.graphql(DELETE_VIEW, { view });
}
