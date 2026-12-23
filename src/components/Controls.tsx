import type { Child } from "hono/jsx";
import { Icon, type IconName } from "./Icon";

/**
 * A button that opens a small panel of choices, hung from its right edge
 * unless told otherwise. The panel is a popover: the browser closes it on a
 * click elsewhere or on Escape. src/client/menus.js does the rest.
 */
export function Menu({
  id,
  label,
  align = "right",
  round = false,
  small = false,
  children,
}: {
  /** A name for it that no other menu on the page has. */
  id: string;
  label: Child;
  align?: "left" | "right";
  /** Whether the button is drawn as a rounded badge, as a state is. */
  round?: boolean;
  /** Whether the button is a quiet one that sits inside a row. */
  small?: boolean;
  children?: Child;
}) {
  return (
    <span class="menu">
      <button
        class={["button menu-button", round && "menu-button-round", small && "menu-button-small"]
          .filter(Boolean)
          .join(" ")}
        type="button"
        popovertarget={id}
        style={`anchor-name: --${id}`}
      >
        {label}
        <span class="menu-caret">
          <Icon name="triangle-down" />
        </span>
      </button>
      <div id={id} popover="auto" class={`menu-items menu-items-${align}`} style={`position-anchor: --${id}`}>
        {children}
      </div>
    </span>
  );
}

/** One choice in a menu that goes somewhere. */
export function MenuLink({ href, icon, children }: { href: string; icon?: IconName; children?: Child }) {
  return (
    <a class="menu-item" href={href}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </a>
  );
}

/** One choice in a menu that does something, as the button of a form around it. */
export function MenuButton({ icon, children }: { icon?: IconName; children?: Child }) {
  return (
    <button class="menu-item" type="submit">
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}

/** A box that narrows the rows below it; src/client/filter.js does the work. */
export function Filter({ label }: { label: string }) {
  return <input id="filter" class="field" type="search" placeholder={label} aria-label={label} autofocus />;
}

/** GitHub's mark, from Octicons. */
export function GitHubMark() {
  return <Icon name="mark-github" size={20} />;
}

/** The "..." at the end of a comment's bar, and the menu of rows it opens. */
export function More({ id, title, children }: { id: string; title: string; children?: Child }) {
  return (
    <span class="more-end">
      <button class="icon-button" type="button" title={title} popovertarget={id} style={`anchor-name: --${id}`}>
        <Icon name="kebab-horizontal" label={title} />
      </button>
      <div id={id} popover="auto" class="menu-items menu-items-right" style={`position-anchor: --${id}`}>
        {children}
      </div>
    </span>
  );
}
