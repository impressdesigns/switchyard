import type { Child } from "hono/jsx";

interface PanelProps {
  title: string;
  count?: number;
  /** A link at the end of the title, to the rest of what the panel shows. */
  action?: { label: string; href: string };
  children?: Child;
}

/** A titled box. Most of a page's content sits in panels. */
export function Panel({ title, count, action, children }: PanelProps) {
  return (
    <section class="panel">
      <h2 class="panel-title">
        {title}
        {count === undefined ? null : <span class="panel-count">{count}</span>}
        {action ? (
          <a class="panel-action" href={action.href}>
            {action.label}
          </a>
        ) : null}
      </h2>
      {children}
    </section>
  );
}

/** Panels side by side, as many as fit. */
export function PanelGrid({ children }: { children?: Child }) {
  return <div class="panel-grid">{children}</div>;
}

/** What a panel says when it has nothing to list. */
export function Empty({ children }: { children?: Child }) {
  return <div class="empty">{children}</div>;
}
