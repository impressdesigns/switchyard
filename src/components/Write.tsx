import type { Child } from "hono/jsx";
import { Hidden } from "./Form";

interface MarkdownBoxProps {
  body?: string;
  rows?: number;
  required?: boolean;
}

/** A box for Markdown under Write and Preview tabs; src/client/preview.js fills the preview. */
export function MarkdownBox({ body = "", rows = 6, required }: MarkdownBoxProps) {
  return (
    <div class="markdown-box">
      <div class="tabs" role="tablist">
        <button class="tab" type="button" role="tab" aria-selected="true" data-tab="write">
          Write
        </button>
        <button class="tab" type="button" role="tab" aria-selected="false" data-tab="preview">
          Preview
        </button>
      </div>
      <textarea class="field" name="body" rows={rows} aria-label="Markdown" required={required}>
        {body}
      </textarea>
      <div class="prose preview" hidden />
    </div>
  );
}

interface WriteProps {
  action: string;
  what: string;
  values: Record<string, string>;
  body?: string;
  label: string;
  /** Whether it may be sent empty, as a description may. */
  optional?: boolean;
  /** When it stands in for something on the page: the ids Cancel brings back and puts away. */
  cancel?: { shows: string; hides: string };
  /** What goes between the box and its buttons. */
  children?: Child;
}

/** A box for Markdown, with the button that sends it. */
export function Write({ action, what, values, body, label, optional = false, cancel, children }: WriteProps) {
  return (
    <form class="write" method="post" action={action}>
      <Hidden what={what} values={values} />
      <MarkdownBox body={body} required={!optional} />
      {children}
      <div class="write-foot">
        {cancel ? (
          <button class="button" type="button" data-shows={cancel.shows} data-hides={cancel.hides}>
            Cancel
          </button>
        ) : null}
        <button class="button button-go" type="submit">
          {label}
        </button>
      </div>
    </form>
  );
}

interface MentionableProps {
  /** People by login, with the name on their profile where they gave one. */
  people: { login: string; name?: string | null }[];
}

/** The people an @mention can name on this page, for src/client/mentions.js to offer as one is typed. */
export function Mentionable({ people }: MentionableProps) {
  const known = new Map(people.map((person) => [person.login, person]));
  return (
    <datalist id="mentionable">
      {[...known.values()].map((person) => (
        <option value={person.login} label={person.name ?? person.login} />
      ))}
    </datalist>
  );
}
