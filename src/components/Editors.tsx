import type { Child } from "hono/jsx";
import type { Choice, EditableField, EditableProject } from "../github/issue-editing";
import type { Pill as PillValue } from "../github/projects";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";
import { colorOf, Pill, Pills } from "./Pill";
import { SideGroup, SideItem } from "./Side";

interface EditFormProps {
  /** Where the form posts: the record's own edit address. */
  action: string;
  /** Which part of the record it changes. */
  what: string;
  /** Other values the write needs, such as the record's id. */
  hidden: Record<string, string>;
  children?: Child;
}

/**
 * A form in a picker that changes one part of a record. It has no button:
 * src/client/menus.js sends it when the picker closes with something changed,
 * or at once when one of a set is picked.
 */
export function EditForm({ action, what, hidden, children }: EditFormProps) {
  return (
    <form class="menu-form" method="post" action={action} data-submit-on-close>
      <input type="hidden" name="what" value={what} />
      {Object.entries(hidden).map(([name, value]) => (
        <input type="hidden" name={name} value={value} />
      ))}
      {children}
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
  const drawn = colorOf(choice.color);
  return (
    <span class="choice">
      <span class="choice-name">
        {choice.avatarUrl ? <Avatar src={choice.avatarUrl} size="small" /> : null}
        {choice.color ? (
          <span class={["choice-dot", drawn.class].filter(Boolean).join(" ")} style={drawn.style} />
        ) : null}
        {choice.name}
      </span>
      {choice.description ? <span class="choice-about">{choice.description}</span> : null}
    </span>
  );
}

// Past this many choices, a list gets a box to find one by name.
const MANY = 10;

/** The choices of a list as rows, under a box that narrows them when there are many. */
function Choices({ options, children }: { options: Choice[]; children?: Child }) {
  return (
    <>
      {options.length > MANY ? (
        <input class="field" type="search" placeholder="Filter" aria-label="Filter" data-narrows autofocus />
      ) : null}
      <div class="choices">{children}</div>
    </>
  );
}

/** Any number of the choices, as checkboxes. */
export function ChooseMany({ name, options, current }: { name: string; options: Choice[]; current: string[] }) {
  const chosen = new Set(current);
  return (
    <Choices options={options}>
      {options.map((choice) => (
        <label data-name={choice.name.toLowerCase()}>
          <input type="checkbox" name={name} value={choice.id} checked={chosen.has(choice.id)} />
          <ChoiceLabel choice={choice} />
        </label>
      ))}
    </Choices>
  );
}

interface PickOneProps {
  name: string;
  options: Choice[];
  current: string[];
  /** Whether the value can be taken away again. */
  clearable?: boolean;
}

/** One of the choices, or none, each drawn as a pill. Picking one is the whole act: there is no button to mark. */
export function PickOne({ name, options, current, clearable = true }: PickOneProps) {
  const chosen = current[0] ?? "";
  return (
    <Choices options={options}>
      {clearable ? (
        <label class="pick" data-name="none">
          <input type="radio" name={name} value="" checked={!chosen} />
          <span class="choice-none">None</span>
          <Icon name="check" />
        </label>
      ) : null}
      {options.map((choice) => (
        <label class="pick" data-name={choice.name.toLowerCase()}>
          <input type="radio" name={name} value={choice.id} checked={choice.id === chosen} />
          <span class="choice">
            <span class="choice-name">
              <Pill text={choice.name} color={choice.color} />
            </span>
            {choice.description ? <span class="choice-about">{choice.description}</span> : null}
          </span>
          <Icon name="check" />
        </label>
      ))}
    </Choices>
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
    <>
      <input type="hidden" name="field" value={field.id} />
      <input type="hidden" name={`kind:${field.id}`} value={field.iteration ? "iteration" : field.kind} />
      <input type="hidden" name={`was:${field.id}`} value={field.current.join(",")} />
      {field.kind === "multi" ? (
        <ChooseMany name={name} options={field.options} current={field.current} />
      ) : field.kind === "single" ? (
        <PickOne name={name} options={field.options} current={field.current} />
      ) : (
        <input
          class="field"
          name={name}
          type={field.kind === "text" ? "text" : field.kind}
          step={field.kind === "number" ? "any" : undefined}
          value={field.current[0] ?? ""}
          aria-label={field.name}
          autofocus
        />
      )}
    </>
  );
}

/** What a field holds now, or nothing. */
export function fieldValue(field: EditableField) {
  if (field.current.length === 0) return null;
  if (field.kind !== "single" && field.kind !== "multi") return <span>{field.current[0]}</span>;
  const chosen = new Set(field.current);
  return (
    <Pills>
      {field.options
        .filter((choice) => chosen.has(choice.id))
        .map((choice) => (
          <Pill text={choice.name} color={choice.color} />
        ))}
    </Pills>
  );
}

interface AssignSelfProps {
  action: string;
  hidden: Record<string, string>;
  /** Who can be assigned, when the signed-in person may assign. */
  choices?: Choice[];
  login: string;
}

/** What an entry with no one assigned says: no one, and a way to take it yourself. */
export function AssignSelf({ action, hidden, choices, login }: AssignSelfProps) {
  const self = choices?.find((choice) => choice.name === login);
  if (!self) return null;
  return (
    <form class="assign-self" method="post" action={action}>
      <input type="hidden" name="what" value="assignees" />
      {Object.entries(hidden).map(([name, value]) => (
        <input type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="id" value={self.id} />
      No one ·{" "}
      <button class="link" type="submit">
        Assign yourself
      </button>
    </form>
  );
}

interface ProjectFieldsProps {
  /** The projects the record is in, with what their fields hold. */
  projects: { title: string; path?: string; fields: PillValue[] }[];
  /** Those of them whose fields the signed-in person may change. */
  editing: EditableProject[];
  action: string;
}

/** Each project the record is in: its fields one entry each where they can be changed, else as pills. */
export function ProjectFields({ projects, editing, action }: ProjectFieldsProps) {
  if (projects.length === 0) return <SideItem title="Projects" />;
  return (
    <>
      {projects.map((project) => {
        const editable = editing.find((each) => each.title === project.title && each.fields.length > 0);
        if (!editable) {
          return (
            <SideItem title={project.title}>
              {project.fields.length > 0 ? (
                <Pills>
                  {project.fields.map((field) => (
                    <Pill {...field} />
                  ))}
                </Pills>
              ) : null}
            </SideItem>
          );
        }
        return (
          <>
            <SideGroup title={project.title} href={project.path} />
            {editable.fields.map((field) => (
              <SideItem
                title={field.name}
                id={`${editable.itemId}-${field.id}`}
                edit={
                  <EditForm
                    action={action}
                    what="project"
                    hidden={{ project: editable.projectId, item: editable.itemId }}
                  >
                    <FieldEditor field={field} />
                  </EditForm>
                }
              >
                {fieldValue(field)}
              </SideItem>
            ))}
          </>
        );
      })}
    </>
  );
}
