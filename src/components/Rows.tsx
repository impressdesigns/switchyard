import type { Child } from "hono/jsx";

/** A list of rows, inside a panel. */
export function Rows({ children }: { children?: Child }) {
  return <ul class="rows">{children}</ul>;
}

interface RowProps {
  title: string;
  href: string;
  /** Drawn before the title, such as an avatar. */
  leading?: Child;
  /** Drawn right after the title, such as a pill. */
  badge?: Child;
  /** A quieter second line. */
  about?: Child;
  /** Drawn at the far end, such as a count. */
  trailing?: Child;
  /** What a filter box matches the row by. */
  name?: string;
}

export function Row({ title, href, leading, badge, about, trailing, name }: RowProps) {
  return (
    <li class="row" data-name={name}>
      {leading}
      <div class="row-main">
        <a class="row-title" href={href}>
          {title}
        </a>{" "}
        {badge}
        {about ? <div class="row-about">{about}</div> : null}
      </div>
      {trailing ? <span class="row-trailing">{trailing}</span> : null}
    </li>
  );
}
