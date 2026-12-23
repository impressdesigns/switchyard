import type { Child } from "hono/jsx";
import { Icon } from "./Icon";

/** A page with a main column and a narrower column of facts beside it. */
export function WithSide({ side, children }: { side: Child; children?: Child }) {
  return (
    <div class="with-side">
      <div class="with-side-main">{children}</div>
      <aside class="side">{side}</aside>
    </div>
  );
}

interface SideItemProps {
  title: string;
  /** What changes the entry, shown in a picker its heading opens. Left out when the person may not change it. */
  edit?: Child;
  /** A name for the picker that no other on the page has, where two entries share a title. */
  id?: string;
  children?: Child;
}

/** One titled entry of the side column. With nothing in it, it says "None". */
export function SideItem({ title, edit, id, children }: SideItemProps) {
  const empty = children === null || children === undefined || children === false || children === "";
  const picker = `pick-${(id ?? title).replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}`;
  return (
    <section class="side-item">
      {edit ? (
        <h3 class="side-title">
          <button class="side-open" type="button" popovertarget={picker} style={`anchor-name: --${picker}`}>
            {title}
            <Icon name="gear" />
          </button>
        </h3>
      ) : (
        <h3 class="side-title">{title}</h3>
      )}
      <div class="side-body">{empty ? <span class="side-none">None</span> : children}</div>
      {edit ? (
        <div
          id={picker}
          popover="auto"
          class="menu-items menu-items-right picker"
          style={`position-anchor: --${picker}`}
        >
          {edit}
        </div>
      ) : null}
    </section>
  );
}

/** A heading over the entries that belong to one thing, such as a project's fields. */
export function SideGroup({ title, href }: { title: string; href?: string }) {
  return <h3 class="side-group">{href ? <a href={href}>{title}</a> : title}</h3>;
}
