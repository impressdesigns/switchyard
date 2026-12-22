import type { Child } from "hono/jsx";

const NAMED = new Set(["BLUE", "GRAY", "GREEN", "ORANGE", "PINK", "PURPLE", "RED", "YELLOW"]);

/**
 * How one of GitHub's colors is drawn: a named color as a class from the
 * tokens, a label's six digit hex color as itself.
 */
export function colorOf(color: string | undefined): { class?: string; style?: string } {
  if (!color) return {};
  if (/^[0-9a-fA-F]{6}$/.test(color)) return { style: `--color: #${color}` };
  const name = color.toUpperCase();
  return NAMED.has(name) ? { class: `color-${name}` } : {};
}

interface PillProps {
  text: string;
  color?: string;
  /** The field the value belongs to, which the View menu shows and hides it by. */
  field?: string;
  quiet?: boolean;
}

export function Pill({ text, color, field, quiet }: PillProps) {
  const drawn = colorOf(color);
  return (
    <span
      class={["pill", quiet && "pill-quiet", drawn.class].filter(Boolean).join(" ")}
      style={drawn.style}
      title={field}
      data-f={field}
    >
      {text}
    </span>
  );
}

export function Pills({ children }: { children?: Child }) {
  return <div class="pills">{children}</div>;
}
