/** Changing a project: its items, and its saved views. */

import type { GitHub } from "./app";
import { graphql } from "./generated";
import type { ProjectV2ViewLayout } from "./generated/graphql";
import type { Layout } from "./project-views";
import { reference } from "./references";

export const FIND_CONTENT = graphql(`
  query FindContent($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      issueOrPullRequest(number: $number) { ... on Node { id } }
    }
  }
`);
export const ADD_ITEM = graphql(`
  mutation AddItem($project: ID!, $content: ID!) {
    addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { clientMutationId }
  }
`);
export const ADD_DRAFT = graphql(`
  mutation AddDraft($project: ID!, $title: String!) {
    addProjectV2DraftIssue(input: { projectId: $project, title: $title }) { clientMutationId }
  }
`);
export const ARCHIVE_ITEM = graphql(`
  mutation ArchiveItem($project: ID!, $item: ID!) {
    archiveProjectV2Item(input: { projectId: $project, itemId: $item }) { clientMutationId }
  }
`);
export const RESTORE_ITEM = graphql(`
  mutation RestoreItem($project: ID!, $item: ID!) {
    unarchiveProjectV2Item(input: { projectId: $project, itemId: $item }) { clientMutationId }
  }
`);
export const REMOVE_ITEM = graphql(`
  mutation RemoveItem($project: ID!, $item: ID!) {
    deleteProjectV2Item(input: { projectId: $project, itemId: $item }) { clientMutationId }
  }
`);
export const CREATE_VIEW = graphql(`
  mutation CreateView($project: ID!, $name: String!, $layout: ProjectV2ViewLayout!) {
    createProjectV2View(input: { projectId: $project, name: $name, layout: $layout }) {
      projectV2View { id number }
    }
  }
`);
export const UPDATE_VIEW = graphql(`
  mutation UpdateView($input: UpdateProjectV2ViewInput!) {
    updateProjectV2View(input: $input) { clientMutationId }
  }
`);
export const DELETE_VIEW = graphql(`
  mutation DeleteView($view: ID!) {
    deleteProjectV2View(input: { viewId: $view }) { clientMutationId }
  }
`);

/**
 * Adds to a project what someone named: an issue or pull request by its
 * address on GitHub, `owner/repo#12` or `repo#12`, and anything else as the
 * title of a new draft.
 */
export async function addItem(github: GitHub, project: string, org: string, named: string): Promise<void> {
  const at = reference(named);
  if (!at?.name) {
    await github.graphql(ADD_DRAFT, { project, title: named });
    return;
  }
  const answer = await github.graphql(FIND_CONTENT, { owner: at.owner ?? org, name: at.name, number: at.number });
  const content = answer.repository?.issueOrPullRequest?.id;
  if (!content) throw new Error(`There is no issue or pull request at ${named}.`);
  await github.graphql(ADD_ITEM, { project, content });
}

const ITEM_CHANGES = { archive: ARCHIVE_ITEM, restore: RESTORE_ITEM, remove: REMOVE_ITEM } as const;
export const ITEM_KINDS = ["archive", "restore", "remove"] as const;

/** Archives, restores or removes each of the items. */
export async function changeItems(
  github: GitHub,
  project: string,
  items: string[],
  change: keyof typeof ITEM_CHANGES,
): Promise<void> {
  for (const item of items) await github.graphql(ITEM_CHANGES[change], { project, item });
}

const LAYOUT_NAMES: Record<Layout, ProjectV2ViewLayout> = {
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
  const answer = await github.graphql(CREATE_VIEW, {
    project,
    name: settings.name,
    layout: LAYOUT_NAMES[settings.layout],
  });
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
