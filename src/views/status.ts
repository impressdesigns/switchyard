import { html } from "hono/html";
import { layout, type Markup, type Viewer } from "./layout";

const STYLE = `
main { width: 100%; max-width: 720px; margin: 0 auto; padding: 24px 16px; overflow-y: auto; }
h2 { font-size: 14px; margin: 0 0 8px; }
section + section { margin-top: 24px; }
dl { margin: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; }
dl > div { display: flex; gap: 16px; padding: 8px 16px; }
dl > div + div { border-top: 1px solid var(--line); }
dt { flex: 0 0 200px; color: var(--muted); }
dd { margin: 0; min-width: 0; overflow-wrap: anywhere; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; }
`;

export type Fact = [label: string, value: string | number | null | undefined];

export interface FactGroup {
  title: string;
  facts: Fact[];
}

function group(entry: FactGroup): Markup {
  return html`<section>
    <h2>${entry.title}</h2>
    <dl>
      ${entry.facts.map(([label, value]) => html`<div><dt>${label}</dt><dd>${value === null || value === undefined || value === "" ? "—" : value}</dd></div>`)}
    </dl>
  </section>`;
}

/** A page of plain facts, shown as they were read. */
export function factsPage(title: string, groups: FactGroup[], viewer: Viewer) {
  return layout({ title: `${title} · Switchyard`, heading: title, viewer, style: STYLE, content: html`<main>${groups.map(group)}</main>` });
}
