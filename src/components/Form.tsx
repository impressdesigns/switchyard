import type { Child } from "hono/jsx";

/** What every change sends unseen: which change it is, and the values the write needs. */
export function Hidden({ what, values }: { what: string; values: Record<string, string> }) {
  return (
    <>
      <input type="hidden" name="what" value={what} />
      {Object.entries(values).map(([name, value]) => (
        <input type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

interface ActFormProps {
  /** Where the record's edits post. */
  action: string;
  what: string;
  /** The thing acted on, and anything else the write needs. */
  values: Record<string, string>;
  /** The fields to fill in, and the button that sends them. */
  children?: Child;
}

/** A one-line form that makes one change: a field or two and a button. */
export function ActForm({ action, what, values, children }: ActFormProps) {
  return (
    <form class="act" method="post" action={action}>
      <Hidden what={what} values={values} />
      {children}
    </form>
  );
}

interface ActProps extends Omit<ActFormProps, "children"> {
  label: string;
  title?: string;
  pressed?: boolean;
}

/** A button that makes one change with no further input. */
export function Act({ action, what, values, label, title, pressed }: ActProps) {
  return (
    <ActForm action={action} what={what} values={values}>
      <button class="button" type="submit" title={title} aria-pressed={pressed}>
        {label}
      </button>
    </ActForm>
  );
}
