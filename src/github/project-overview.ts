/** A project read as a summary: what is under way and what was lately finished, by one field such as a priority. */

import { columnable, type Field, type Group, grouped, type Item, type Option, type Project } from "./project-views";

export interface Overview {
  /** The field the items are grouped by, and the fields that could be. */
  by?: Field;
  groupable: Field[];
  /** The field that says how far along an item is, and its value that means work has begun. */
  status?: Field;
  started?: Option;
  underway: Group[];
  done: Group[];
  /** How many days back the finished items go. */
  days: number;
}

export const DAYS = 7;
// What a status for work that has begun is usually called.
const BEGUN = /progress|doing|active|started|underway/i;
const RANKED = /priority|urgency|importance/i;

function open(item: Item): boolean {
  return item.state !== "CLOSED" && item.state !== "MERGED";
}

/** Whether an item was finished, not set aside, on or after a moment. */
function finishedSince(item: Item, since: string): boolean {
  if (!item.closedAt || item.closedAt < since) return false;
  return (
    item.state === "MERGED" ||
    (item.state === "CLOSED" && !["NOT_PLANNED", "DUPLICATE"].includes(item.stateReason ?? ""))
  );
}

function groups(list: Item[], by: Field | undefined): Group[] {
  if (!by) return list.length > 0 ? [{ optionId: "", name: "", description: "", color: "GRAY", cards: list }] : [];
  // A field that stands for an issue field keeps its choices with how it is changed.
  const ordered = by.options.length === 0 && by.edit ? { ...by, options: by.edit.options } : by;
  return grouped(list, ordered, false).filter((group) => group.cards.length > 0);
}

/**
 * The summary of a project's items. `asked` names the grouping field and the status that means
 * begun, where the address says; otherwise both are found by what such things are usually called.
 */
export function overview(
  found: Project,
  list: Item[],
  asked: { by?: string; started?: string; status?: string },
  now: Date,
): Overview {
  const singles = columnable(found).filter((field) => field.dataType === "SINGLE_SELECT");
  const status = singles.find((field) => field.name === asked.status) ?? singles[0];
  const groupable = singles.filter((field) => field !== status);
  const by =
    groupable.find((field) => field.name === asked.by) ??
    (asked.by === undefined ? (groupable.find((field) => RANKED.test(field.name)) ?? groupable[0]) : undefined);
  const started =
    status?.options.find((option) => option.name === asked.started) ??
    status?.options.find((option) => BEGUN.test(option.name));
  const since = new Date(now.getTime() - DAYS * 24 * 60 * 60 * 1000).toISOString();
  const underway = list.filter(
    (item) =>
      open(item) &&
      (!status ||
        !started ||
        (item.values[status.name] ?? []).some((value) => value.id === started.id || value.text === started.name)),
  );
  const done = list
    .filter((item) => finishedSince(item, since))
    .sort((left, right) => (right.closedAt ?? "").localeCompare(left.closedAt ?? ""));
  return { by, groupable, status, started, underway: groups(underway, by), done: groups(done, by), days: DAYS };
}
