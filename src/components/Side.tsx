import type { Child } from "hono/jsx";

/** A page with a main column and a narrower column of facts beside it. */
export function WithSide({ side, children }: { side: Child; children?: Child }) {
  return (
    <div class="with-side">
      <div class="with-side-main">{children}</div>
      <aside class="side">{side}</aside>
    </div>
  );
}

/** One titled entry of the side column. With nothing in it, it says "None". */
export function SideItem({ title, children }: { title: string; children?: Child }) {
  const empty = children === null || children === undefined || children === false || children === "";
  return (
    <section class="side-item">
      <h3 class="side-title">{title}</h3>
      <div class="side-body">{empty ? <span class="side-none">None</span> : children}</div>
    </section>
  );
}
