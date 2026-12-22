import type { Field, Group, Item } from "../github/project-views";
import { valuesOf } from "../github/project-views";
import { Avatar } from "./Avatar";
import { colorOf, Pill } from "./Pill";
import { Progress } from "./Progress";
import { State } from "./State";

function Cell({ item, field }: { item: Item; field: Field }) {
  if (field.dataType === "TITLE") {
    const where = [item.repository, item.number === undefined ? undefined : `#${item.number}`].filter(Boolean);
    return (
      <>
        <State {...item} />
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

interface ItemTableProps {
  groups: Group[];
  fields: Field[];
}

/** A project's items as rows, one column per field, under a heading for each group. */
export function ItemTable({ groups, fields }: ItemTableProps) {
  return (
    <div class="item-table">
      <table>
        <thead>
          <tr>
            {fields.map((field) => (
              <th data-f={field.dataType === "TITLE" ? undefined : field.name}>{field.name}</th>
            ))}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody>
            {group.name ? (
              <tr class={`item-table-group ${colorOf(group.color).class ?? ""}`}>
                <th colspan={fields.length}>
                  <span class="item-table-dot" />
                  {group.name} <span class="item-table-count">{group.cards.length}</span>
                </th>
              </tr>
            ) : null}
            {group.cards.map((item) => (
              <tr data-item={item.itemId}>
                {fields.map((field) => (
                  <td
                    class={field.dataType === "TITLE" ? "item-table-title" : undefined}
                    data-f={field.dataType === "TITLE" ? undefined : field.name}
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
