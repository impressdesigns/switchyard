/** A repository's labels and milestones, read and written over REST. */

import type { GitHub } from "./app";

export interface Label {
  name: string;
  /** Six hex digits. */
  color: string;
  description: string;
}

export interface Milestone {
  number: number;
  title: string;
  description: string;
  closed: boolean;
  /** The day it is due, when it has one. */
  due?: string;
  open: number;
  done: number;
}

function at(owner: string, name: string): string {
  return `/repos/${owner}/${name}`;
}

/** Whether the person may change the repository's labels and milestones. */
export async function canManage(github: GitHub, owner: string, name: string): Promise<boolean> {
  const repository = await github.json<{ permissions?: { push?: boolean } }>("GET", at(owner, name));
  return repository.permissions?.push === true;
}

export async function labels(github: GitHub, owner: string, name: string): Promise<Label[]> {
  const found: Label[] = [];
  for (let page = 1; ; page++) {
    const batch = await github.json<{ name: string; color: string; description: string | null }[]>(
      "GET",
      `${at(owner, name)}/labels?per_page=100&page=${page}`,
    );
    found.push(...batch.map((label) => ({ ...label, description: label.description ?? "" })));
    if (batch.length < 100) return found;
  }
}

export type LabelChange = { name: string; color: string; description: string };

export async function createLabel(github: GitHub, owner: string, name: string, label: LabelChange): Promise<void> {
  await github.request("POST", `${at(owner, name)}/labels`, label);
}

export async function updateLabel(
  github: GitHub,
  owner: string,
  name: string,
  was: string,
  label: LabelChange,
): Promise<void> {
  const { name: renamed, ...rest } = label;
  await github.request("PATCH", `${at(owner, name)}/labels/${encodeURIComponent(was)}`, { new_name: renamed, ...rest });
}

export async function deleteLabel(github: GitHub, owner: string, name: string, label: string): Promise<void> {
  await github.request("DELETE", `${at(owner, name)}/labels/${encodeURIComponent(label)}`);
}

interface MilestoneNode {
  number: number;
  title: string;
  description: string | null;
  state: string;
  due_on: string | null;
  open_issues: number;
  closed_issues: number;
}

/** Every milestone, open ones first, then by when they are due. */
export async function milestones(github: GitHub, owner: string, name: string): Promise<Milestone[]> {
  const found: Milestone[] = [];
  for (let page = 1; ; page++) {
    const batch = await github.json<MilestoneNode[]>(
      "GET",
      `${at(owner, name)}/milestones?state=all&per_page=100&page=${page}`,
    );
    found.push(
      ...batch.map((milestone) => ({
        number: milestone.number,
        title: milestone.title,
        description: milestone.description ?? "",
        closed: milestone.state === "closed",
        due: milestone.due_on?.slice(0, 10),
        open: milestone.open_issues,
        done: milestone.closed_issues,
      })),
    );
    if (batch.length < 100) break;
  }
  return found.sort(
    (left, right) =>
      Number(left.closed) - Number(right.closed) || (left.due ?? "9999").localeCompare(right.due ?? "9999"),
  );
}

export interface MilestoneChange {
  title?: string;
  description?: string;
  /** A day, or nothing to take the due date away. */
  due?: string | null;
  closed?: boolean;
}

function toBody(change: MilestoneChange): Record<string, unknown> {
  return {
    title: change.title,
    description: change.description,
    due_on: change.due ? `${change.due}T08:00:00Z` : change.due,
    state: change.closed === undefined ? undefined : change.closed ? "closed" : "open",
  };
}

export async function createMilestone(
  github: GitHub,
  owner: string,
  name: string,
  change: MilestoneChange,
): Promise<void> {
  await github.request("POST", `${at(owner, name)}/milestones`, toBody(change));
}

export async function updateMilestone(
  github: GitHub,
  owner: string,
  name: string,
  number: number,
  change: MilestoneChange,
): Promise<void> {
  await github.request("PATCH", `${at(owner, name)}/milestones/${number}`, toBody(change));
}

export async function deleteMilestone(github: GitHub, owner: string, name: string, number: number): Promise<void> {
  await github.request("DELETE", `${at(owner, name)}/milestones/${number}`);
}
