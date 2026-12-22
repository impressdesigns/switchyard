import type { Child } from "hono/jsx";
import { Icon } from "./Icon";

interface PanelProps {
  title: string;
  count?: number;
  /** A link at the end of the title, to the rest of what the panel shows. */
  action?: { label: string; href: string };
  children?: Child;
}

/** A panel's link. One that leaves the site says so with a mark, and opens in a new tab. */
function PanelAction({ label, href }: { label: string; href: string }) {
  if (!/^https?:/.test(href)) {
    return (
      <a class="panel-action" href={href}>
        {label}
      </a>
    );
  }
  return (
    <a class="panel-action" href={href} target="_blank" rel="noopener noreferrer">
      {label}
      <span class="panel-action-leaves">
        <Icon name="link-external" size={12} label="Opens on another site" />
      </span>
    </a>
  );
}

/** A titled box. Most of a page's content sits in panels. */
export function Panel({ title, count, action, children }: PanelProps) {
  return (
    <section class="panel">
      <h2 class="panel-title">
        {title}
        {count === undefined ? null : <span class="panel-count">{count}</span>}
        {action ? <PanelAction {...action} /> : null}
      </h2>
      {children}
    </section>
  );
}

/** Panels side by side, as many as fit. */
export function PanelGrid({ children }: { children?: Child }) {
  return <div class="panel-grid">{children}</div>;
}

/** Panels in one row of equal columns, each scrolling on its own. */
export function PanelRow({ children }: { children?: Child }) {
  return <div class="panel-row">{children}</div>;
}

/** What a panel says when it has nothing to list. */
export function Empty({ children }: { children?: Child }) {
  return <div class="empty">{children}</div>;
}
