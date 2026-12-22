import type { Field, Group, Item } from "../github/project-views";
import { valuesOf } from "../github/project-views";
import { Avatar } from "./Avatar";
import { ItemState } from "./Board";
import { colorOf, Pill } from "./Pill";
import { Progress } from "./Progress";

function Cell({ item, field }: { item: Item; field: Field }) {
  if (field.dataType === "TITLE") {
    const where = [item.repository, item.number === undefined ? undefined : `#${item.number}`].filter(Boolean);
    return (
      <>
        <ItemState item={item} />
        {(item.path ?? item.url) ? <a href={item.path ?? item.url}>{item.title}</a> : item.title}{" "}
        <span class="item-table-where">{where.length > 0 ? where.join(" ") : "Draft"}</span>
      </>
    );
  }
  if (field.dataType === "ASSIGNEES" || field.dataType === "REVIEWERS") {
    const people = field.dataType === "ASSIGNEES" ? item.assignees : item.reviewers;
    return (
      <>
        {people.map((person) => (
          <span class="item-table-person">
            <Avatar src={person.avatarUrl} size="small" /> {person.login}
          </span>
        ))}
      </>
    );
  }
  if (field.dataType === "SUB_ISSUES_PROGRESS") {
    return item.subIssues ? (
      <Progress
        completed={item.subIssues.completed}
        total={item.subIssues.total}
        percent={item.subIssues.percentCompleted}
      />
    ) : null;
  }
  const values = valuesOf(item, field);
  if (values.some((value) => value.color)) {
    return (
      <>
        {values.map((value) => (
          <Pill text={value.text} color={value.color} />
        ))}
      </>
    );
  }
  return <>{values.map((value) => value.text).join(", ")}</>;
}

/** What an edit starts from: the chosen option's id, or the value as text. */
function startingValue(item: Item, field: Field): string {
  const [first] = valuesOf(item, field);
  return (field.edit?.kind === "single" ? first?.id : first?.text) ?? "";
}

interface ItemTableProps {
  groups: Group[];
  fields: Field[];
  /** Whether the person may change the project, which draws what changes it. */
  canEdit?: boolean;
}

/** Whether this field can be changed on this item: an issue field only on an issue. */
function editable(item: Item, field: Field): boolean {
  return Boolean(field.edit && (!field.edit.issueField || (item.kind === "ISSUE" && item.contentId)));
}

/** A project's items as rows, one column per field, under a heading for each group. */
export function ItemTable({ groups, fields, canEdit = false }: ItemTableProps) {
  const width = fields.length + (canEdit ? 1 : 0);
  return (
    <div class="item-table">
      <table>
        <thead>
          <tr>
            {canEdit ? <th /> : null}
            {fields.map((field) => (
              <th
                data-f={field.dataType === "TITLE" ? undefined : field.name}
                data-field={canEdit && field.edit ? field.id : undefined}
                data-edit={canEdit && field.edit ? JSON.stringify(field.edit) : undefined}
              >
                {field.name}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody>
            {group.name ? (
              <tr class={`item-table-group ${colorOf(group.color).class ?? ""}`}>
                <th colspan={width}>
                  <span class="item-table-dot" />
                  {group.name} <span class="item-table-count">{group.cards.length}</span>
                </th>
              </tr>
            ) : null}
            {group.cards.map((item) => (
              <tr data-item={item.itemId} data-content={item.contentId}>
                {canEdit ? (
                  <td>
                    <input type="checkbox" name="item" value={item.itemId} form="items" aria-label={item.title} />
                  </td>
                ) : null}
                {fields.map((field) => (
                  <td
                    class={
                      field.dataType === "TITLE"
                        ? "item-table-title"
                        : canEdit && editable(item, field)
                          ? "item-table-editable"
                          : undefined
                    }
                    data-f={field.dataType === "TITLE" ? undefined : field.name}
                    data-value={canEdit && editable(item, field) ? startingValue(item, field) : undefined}
                  >
                    <Cell item={item} field={field} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
