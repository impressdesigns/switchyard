import type { Child } from "hono/jsx";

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
      <svg
        class="panel-action-leaves"
        viewBox="0 0 16 16"
        width="12"
        height="12"
        aria-label="Opens on another site"
        role="img"
      >
        <path
          d="M6 3H3v10h10v-3M9 3h4v4M13 3 7 9"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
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
