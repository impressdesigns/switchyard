import type { Child } from "hono/jsx";
import type { Choice, EditableField } from "../github/issue-editing";
import { Avatar } from "./Avatar";
import { Pill } from "./Pill";

interface EditFormProps {
  /** Where the form posts: the record's own edit address. */
  action: string;
  /** Which part of the record it changes. */
  what: string;
  /** Other values the write needs, such as the record's id. */
  hidden: Record<string, string>;
  children?: Child;
}

/** A small form that changes one part of a record and comes back to its page. */
export function EditForm({ action, what, hidden, children }: EditFormProps) {
  return (
    <form class="edit-form" method="post" action={action}>
      <input type="hidden" name="what" value={what} />
      {Object.entries(hidden).map(([name, value]) => (
        <input type="hidden" name={name} value={value} />
      ))}
      {children}
      <button class="button" type="submit">
        Save
      </button>
    </form>
  );
}

interface ActProps {
  /** Where the record's edits post. */
  action: string;
  what: string;
  /** The thing acted on, and anything else the write needs. */
  values: Record<string, string>;
  label: string;
  title?: string;
  pressed?: boolean;
}

/** A button that makes one change with no further input. */
export function Act({ action, what, values, label, title, pressed }: ActProps) {
  return (
    <form class="act" method="post" action={action}>
      <input type="hidden" name="what" value={what} />
      {Object.entries(values).map(([name, value]) => (
        <input type="hidden" name={name} value={value} />
      ))}
      <button class="button" type="submit" title={title} aria-pressed={pressed}>
        {label}
      </button>
    </form>
  );
}

function ChoiceLabel({ choice }: { choice: Choice }) {
  if (choice.avatarUrl) {
    return (
      <>
        <Avatar src={choice.avatarUrl} size="small" /> {choice.name}
      </>
    );
  }
  return choice.color ? <Pill text={choice.name} color={choice.color} /> : <span>{choice.name}</span>;
}

/** Any number of the choices, as checkboxes. */
export function ChooseMany({ name, options, current }: { name: string; options: Choice[]; current: string[] }) {
  const chosen = new Set(current);
  return (
    <div class="edit-choices">
      {options.map((choice) => (
        <label>
          <input type="checkbox" name={name} value={choice.id} checked={chosen.has(choice.id)} />
          <ChoiceLabel choice={choice} />
        </label>
      ))}
    </div>
  );
}

interface ChooseOneProps {
  name: string;
  options: Choice[];
  current: string[];
  label?: string;
  /** Whether the value can be taken away again. */
  clearable?: boolean;
}

/** One of the choices, or none. */
export function ChooseOne({ name, options, current, label, clearable = true }: ChooseOneProps) {
  const chosen = current[0] ?? "";
  return (
    <select class="field" name={name} aria-label={label}>
      {clearable || !chosen ? (
        <option value="" selected={!chosen} disabled={!clearable}>
          None
        </option>
      ) : null}
      {options.map((choice) => (
        <option value={choice.id} selected={choice.id === chosen}>
          {choice.name}
        </option>
      ))}
    </select>
  );
}

/** The control for one field, with what the write needs to know about it. */
export function FieldEditor({ field }: { field: EditableField }) {
  const name = `value:${field.id}`;
  return (
    <label class="field-label">
      {field.name}
      <input type="hidden" name="field" value={field.id} />
      <input type="hidden" name={`kind:${field.id}`} value={field.iteration ? "iteration" : field.kind} />
      <input type="hidden" name={`was:${field.id}`} value={field.current.join(",")} />
      {field.kind === "multi" ? (
        <ChooseMany name={name} options={field.options} current={field.current} />
      ) : field.kind === "single" ? (
        <ChooseOne name={name} options={field.options} current={field.current} />
      ) : (
        <input
          class="field"
          name={name}
          type={field.kind === "text" ? "text" : field.kind}
          step={field.kind === "number" ? "any" : undefined}
          value={field.current[0] ?? ""}
        />
      )}
    </label>
  );
}
