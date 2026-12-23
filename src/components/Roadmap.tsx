import type { Field, Group, Item } from "../github/project-views";
import { valuesOf } from "../github/project-views";
import { ItemState } from "./Board";
import { colorOf } from "./Pill";

const DAY = 86_400_000;
/** How wide one day is drawn. */
const DAY_WIDTH = 6;

function toTime(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

/** The days an item covers: from its start field to its end field, or the one value's own days. */
function span(item: Item, start: Field, end: Field | undefined): { from: number; to: number } | undefined {
  const [first] = valuesOf(item, start);
  const [last] = end ? valuesOf(item, end) : [];
  const from = first?.start ?? last?.start;
  if (!from) return undefined;
  const until = last?.end ?? last?.start ?? first?.end ?? from;
  return { from: toTime(from), to: Math.max(toTime(until), toTime(from) + DAY) };
}

interface RoadmapProps {
  groups: Group[];
  start: Field;
  end?: Field;
  /** Today, as a day, to mark on the scale. */
  today: string;
}

/** A project's items along a scale of months, each as a bar over the days it covers. */
export function Roadmap({ groups, start, end, today }: RoadmapProps) {
  const spans = new Map<Item, { from: number; to: number }>();
  for (const group of groups)
    for (const item of group.cards) {
      const found = span(item, start, end);
      if (found) spans.set(item, found);
    }
  const all = [...spans.values()];
  const now = toTime(today);
  // The scale runs from two weeks before the first day to two weeks after the last.
  const from = Math.min(now, ...all.map((each) => each.from)) - 14 * DAY;
  const to = Math.max(now, ...all.map((each) => each.to)) + 14 * DAY;
  const width = ((to - from) / DAY) * DAY_WIDTH;
  const place = (time: number) => ((time - from) / DAY) * DAY_WIDTH;

  const months: { name: string; left: number }[] = [];
  const cursor = new Date(from);
  cursor.setUTCDate(1);
  cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  for (; cursor.getTime() < to; cursor.setUTCMonth(cursor.getUTCMonth() + 1)) {
    months.push({ name: cursor.toISOString().slice(0, 7), left: place(cursor.getTime()) });
  }

  return (
    <div class="roadmap">
      <div class="roadmap-row roadmap-scale">
        <div class="roadmap-name" />
        <div class="roadmap-track" style={`width: ${width}px`}>
          {months.map((month) => (
            <span class="roadmap-month" style={`left: ${month.left}px`}>
              {month.name}
            </span>
          ))}
          <span class="roadmap-today" style={`left: ${place(now)}px`} title={today} />
        </div>
      </div>
      {groups.map((group) => (
        <>
          {group.name ? (
            <div class={`roadmap-row roadmap-group ${colorOf(group.color).class ?? ""}`}>
              <div class="roadmap-name">
                {group.name} <span class="roadmap-count">{group.cards.length}</span>
              </div>
              <div class="roadmap-track" style={`width: ${width}px`} />
            </div>
          ) : null}
          {group.cards.map((item) => {
            const found = spans.get(item);
            return (
              <div class="roadmap-row" data-item={item.itemId}>
                <div class="roadmap-name" title={item.title}>
                  <ItemState item={item} />
                  {(item.path ?? item.url) ? <a href={item.path ?? item.url}>{item.title}</a> : item.title}
                </div>
                <div class="roadmap-track" style={`width: ${width}px`}>
                  {found ? (
                    <span
                      class="roadmap-bar"
                      style={`left: ${place(found.from)}px; width: ${place(found.to) - place(found.from)}px`}
                      title={`${new Date(found.from).toISOString().slice(0, 10)} to ${new Date(found.to - DAY).toISOString().slice(0, 10)}`}
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </>
      ))}
    </div>
  );
}
