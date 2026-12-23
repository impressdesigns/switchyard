import type { Card, Column, Reference } from "../github/projects";
import { Avatar } from "./Avatar";
import { colorOf, Pill, Pills } from "./Pill";
import { Progress } from "./Progress";
import { State } from "./State";
import { day } from "./words";

/** Where a project item stands: an issue's or a pull request's state, or a draft's mark. */
export function ItemState({ item }: { item: Card }) {
  if (item.kind === "DRAFT_ISSUE") return <State state="OPEN" isDraft />;
  return <State {...item} pull={item.kind === "PULL_REQUEST"} />;
}

function ReferenceLink({ to }: { to: Reference }) {
  return (
    <a href={to.url} title={to.title}>
      <State {...to} pull />
      {[to.repository, `#${to.number}`].filter(Boolean).join(" ")}
    </a>
  );
}

interface BoardCardProps {
  card: Card;
  /** The column the card is in, and the name of the field the columns come from. */
  column: Column;
  columnField: string;
}

/** One card. Every part that belongs to a field carries that field's name, so the View menu can hide it. */
export function BoardCard({ card, column, columnField }: BoardCardProps) {
  return (
    <article class="card" draggable={true} data-item={card.itemId}>
      <div class="card-meta">
        <span class="card-people">
          {card.reviewers.map((person) => (
            <Avatar
              src={person.avatarUrl}
              name={`Review requested: ${person.login}`}
              size="small"
              outlined
              field="Reviewers"
            />
          ))}
          {card.assignees.map((person) => (
            <Avatar src={person.avatarUrl} name={person.login} size="small" field="Assignees" />
          ))}
        </span>
        <ItemState item={card} />
        {card.repository ? <span data-f="Repository">{card.repository} </span> : null}
        {card.number === undefined ? (card.repository ? null : "Draft") : `#${card.number}`}
      </div>
      {(card.path ?? card.url) ? (
        <a class="card-title" href={card.path ?? card.url}>
          {card.title}
        </a>
      ) : (
        <span class="card-title">{card.title}</span>
      )}
      <Pills>
        {column.optionId ? <Pill text={column.name} color={column.color} field={columnField} /> : null}
        {card.type ? <Pill {...card.type} field="Type" /> : null}
        {card.fields
          .filter((value) => value.field !== columnField)
          .map((value) => (
            <Pill {...value} />
          ))}
        {card.labels.map((label) => (
          <Pill {...label} field="Labels" />
        ))}
      </Pills>
      {card.milestone ? (
        <div class="card-line" data-f="Milestone">
          Milestone: {card.milestone}
        </div>
      ) : null}
      {card.parent ? (
        <div class="card-line" data-f="Parent issue">
          Parent: <ReferenceLink to={card.parent} /> {card.parent.title}
        </div>
      ) : null}
      {card.pullRequests.length > 0 ? (
        <div class="card-line" data-f="Linked pull requests">
          Pull requests:{" "}
          {card.pullRequests.map((each) => (
            <>
              <ReferenceLink to={each} />{" "}
            </>
          ))}
        </div>
      ) : null}
      {card.createdAt ? (
        <div class="card-line" data-f="Created">
          Created: {day(card.createdAt)}
        </div>
      ) : null}
      {card.updatedAt ? (
        <div class="card-line" data-f="Updated">
          Updated: {day(card.updatedAt)}
        </div>
      ) : null}
      {card.closedAt ? (
        <div class="card-line" data-f="Closed">
          Closed: {day(card.closedAt)}
        </div>
      ) : null}
      {card.subIssues ? (
        <Progress
          completed={card.subIssues.completed}
          total={card.subIssues.total}
          percent={card.subIssues.percentCompleted}
          field="Sub-issues progress"
        />
      ) : null}
    </article>
  );
}

export function BoardColumn({ column, columnField }: { column: Column; columnField: string }) {
  return (
    <section class={`column ${colorOf(column.color).class ?? "color-GRAY"}`} data-option={column.optionId}>
      <h2 class="column-title">
        <span class="column-dot" />
        {column.name} <span class="column-count">{column.cards.length}</span>
      </h2>
      {column.description ? <p class="column-about">{column.description}</p> : null}
      <div class="column-cards">
        {column.cards.map((card) => (
          <BoardCard card={card} column={column} columnField={columnField} />
        ))}
      </div>
    </section>
  );
}
