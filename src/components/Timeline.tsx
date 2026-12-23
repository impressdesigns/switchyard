import type { Child } from "hono/jsx";
import type { Comment, Edit, Event, Part, Reaction, Review, TimelineItem } from "../github/timeline";
import { ActionMenu, ActionRow, ConfirmDialog, ConfirmRow, SwapRow } from "./Actions";
import { Avatar } from "./Avatar";
import { Act } from "./Editors";
import { Icon } from "./Icon";
import { Pill } from "./Pill";
import { Prose } from "./Prose";
import { State } from "./State";
import { day, words } from "./words";

const FACES: Record<string, string> = {
  THUMBS_UP: "👍",
  THUMBS_DOWN: "👎",
  LAUGH: "😄",
  HOORAY: "🎉",
  CONFUSED: "😕",
  HEART: "❤️",
  ROCKET: "🚀",
  EYES: "👀",
};
const HIDE_REASONS = ["OUTDATED", "RESOLVED", "DUPLICATE", "OFF_TOPIC", "LOW_QUALITY", "SPAM", "ABUSE"];

/** An id from GitHub as a name a menu on the page can go by. */
function named(start: string, id: string): string {
  return `${start}-${id.replace(/[^A-Za-z0-9]+/g, "-")}`;
}

/** "edited" in a comment's bar: a menu of each change, which opens the text that change left. */
function Edits({ id, edits }: { id: string; edits: Edit[] }) {
  if (edits.length === 0) return null;
  return (
    <>
      <button class="link edits-open" type="button" popovertarget={id} style={`anchor-name: --${id}`}>
        edited
        <Icon name="triangle-down" />
      </button>
      <div id={id} popover="auto" class="menu-items menu-items-left" style={`position-anchor: --${id}`}>
        {edits.map((edit, index) => (
          <button class="menu-item" type="button" data-opens={`${id}-${index}`}>
            <span class="choice">
              <span class="choice-name">{edit.by ?? "ghost"}</span>
              <span class="choice-about">
                {index === edits.length - 1 ? "wrote it" : "edited"} {day(edit.at)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

/** The dialogs an Edits menu opens. They go outside the comment's bar, and outside any menu. */
function EditTexts({ id, edits }: { id: string; edits: Edit[] }) {
  return (
    <>
      {edits.map((edit, index) => (
        <dialog id={`${id}-${index}`} class="confirm edit-text">
          <p>
            <strong>{edit.by ?? "ghost"}</strong> {index === edits.length - 1 ? "wrote it" : "edited"}{" "}
            <time datetime={edit.at}>{day(edit.at)}</time>
          </p>
          <pre>{edit.text}</pre>
          <form class="confirm-row" method="dialog">
            <button class="button" type="submit">
              Close
            </button>
          </form>
        </dialog>
      ))}
    </>
  );
}

/** The "..." at the end of a comment's bar, and the menu of rows it opens. */
export function More({ id, title, children }: { id: string; title: string; children?: Child }) {
  return (
    <span class="more-end">
      <button class="icon-button" type="button" title={title} popovertarget={id} style={`anchor-name: --${id}`}>
        <Icon name="kebab-horizontal" label={title} />
      </button>
      <div id={id} popover="auto" class="menu-items menu-items-right" style={`position-anchor: --${id}`}>
        {children}
      </div>
    </span>
  );
}

interface ReactionsProps {
  action: string;
  subject: string;
  reactions: Reaction[];
  can: boolean;
}

/** The reactions given, each a toggle for the signed-in person, and the rest to give. */
export function Reactions({ action, subject, reactions, can }: ReactionsProps) {
  if (!can) {
    if (reactions.length === 0) return null;
    return (
      <div class="reactions">
        {reactions.map((reaction) => (
          <Pill text={`${FACES[reaction.content] ?? reaction.content} ${reaction.count}`} quiet />
        ))}
      </div>
    );
  }
  const given = new Set(reactions.map((reaction) => reaction.content));
  return (
    <div class="reactions">
      {reactions.map((reaction) => (
        <Act
          action={action}
          what="react"
          values={{ subject, content: reaction.content, on: reaction.mine ? "" : "1" }}
          label={`${FACES[reaction.content] ?? reaction.content} ${reaction.count}`}
          title={words(reaction.content)}
          pressed={reaction.mine}
        />
      ))}
      <button
        class="icon-button"
        type="button"
        title="React"
        popovertarget={named("react", subject)}
        style={`anchor-name: --${named("react", subject)}`}
      >
        <Icon name="smiley" label="React" />
      </button>
      <div
        id={named("react", subject)}
        popover="auto"
        class="menu-items menu-items-left menu-items-row"
        style={`position-anchor: --${named("react", subject)}`}
      >
        {Object.entries(FACES)
          .filter(([content]) => !given.has(content))
          .map(([content, face]) => (
            <Act
              action={action}
              what="react"
              values={{ subject, content, on: "1" }}
              label={face}
              title={words(content)}
            />
          ))}
      </div>
    </div>
  );
}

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
      <input type="hidden" name="what" value={what} />
      {Object.entries(values).map(([name, value]) => (
        <input type="hidden" name={name} value={value} />
      ))}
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

interface OpeningProps {
  /** The issue's or pull request's id. */
  subject: string;
  author?: { login: string; avatarUrl: string };
  createdAt: string;
  body: string;
  bodyHTML: string;
  reactions: Reaction[];
  edits: Edit[];
  can: { update: boolean; react: boolean };
  action: string;
  /** The signed-in person's login. */
  login: string;
}

/** The description an issue or pull request opens with, drawn as its first comment. */
export function Opening(props: OpeningProps) {
  const { subject, author, createdAt, body, bodyHTML, reactions, edits, can, action, login } = props;
  return (
    <section class="panel comment">
      <div class="comment-head">
        {author ? <Avatar src={author.avatarUrl} size="small" /> : null}
        <strong>{author?.login ?? "ghost"}</strong>
        <span>opened this</span>
        <time datetime={createdAt}>{day(createdAt)}</time>
        <Edits id="edits-opening" edits={edits} />
        {author?.login === login ? <Pill text="You" quiet /> : null}
        {can.update ? (
          <More id="more-opening" title="Change the description">
            <SwapRow icon="pencil" label="Edit" shows="opening-edit" hides="opening-shown" />
          </More>
        ) : null}
      </div>
      <EditTexts id="edits-opening" edits={edits} />
      <div id="opening-shown">
        <Prose html={bodyHTML} />
        <Reactions action={action} subject={subject} reactions={reactions} can={can.react} />
      </div>
      {can.update ? (
        <div id="opening-edit" hidden>
          <Write
            action={action}
            what="body"
            values={{ issue: subject }}
            body={body}
            label="Save"
            optional
            cancel={{ shows: "opening-shown", hides: "opening-edit" }}
          />
        </div>
      ) : null}
    </section>
  );
}

function CommentEntry({ comment, action, login }: { comment: Comment; action: string; login: string }) {
  const values = { id: comment.id };
  const can = comment.can;
  const any = can.update || can.delete || can.hide || can.unhide || can.pin;
  const shown = named("shown", comment.id);
  const edit = named("edit", comment.id);
  const remove = named("delete", comment.id);
  return (
    <section class="panel comment" id={comment.id}>
      <div class="comment-head">
        {comment.author ? <Avatar src={comment.author.avatarUrl} size="small" /> : null}
        <strong>{comment.author?.login ?? "ghost"}</strong>
        <span>commented</span>
        <time datetime={comment.createdAt}>{day(comment.createdAt)}</time>
        <Edits id={named("edits", comment.id)} edits={comment.edits} />
        {comment.author?.login === login ? <Pill text="You" quiet /> : null}
        {comment.pinned ? <Pill text="Pinned" quiet /> : null}
        {any ? (
          <More id={named("more", comment.id)} title="Change this comment">
            {can.update ? <SwapRow icon="pencil" label="Edit" shows={edit} hides={shown} /> : null}
            {can.pin ? (
              <ActionRow
                action={action}
                what={comment.pinned ? "comment-unpin" : "comment-pin"}
                values={values}
                icon="pin"
                label={comment.pinned ? "Unpin" : "Pin"}
              />
            ) : null}
            {comment.hidden && can.unhide ? (
              <ActionRow action={action} what="comment-unhide" values={values} icon="eye-closed" label="Unhide" />
            ) : null}
            {!comment.hidden && can.hide ? (
              <ActionMenu id={named("hide", comment.id)} icon="eye-closed" label="Hide">
                <form class="menu-form" method="post" action={action}>
                  <input type="hidden" name="what" value="comment-hide" />
                  <input type="hidden" name="id" value={comment.id} />
                  {HIDE_REASONS.map((reason) => (
                    <button class="menu-item menu-item-named" type="submit" name="reason" value={reason}>
                      {words(reason)}
                    </button>
                  ))}
                </form>
              </ActionMenu>
            ) : null}
            {can.delete ? <ConfirmRow id={remove} icon="trash" label="Delete" /> : null}
          </More>
        ) : null}
      </div>
      <EditTexts id={named("edits", comment.id)} edits={comment.edits} />
      {can.delete ? (
        <ConfirmDialog
          id={remove}
          question="Delete this comment? It cannot be brought back."
          action={action}
          what="comment-delete"
          values={values}
          label="Delete"
        />
      ) : null}
      {comment.hidden ? (
        <div class="comment-hidden">Hidden as {words(comment.hidden)}</div>
      ) : (
        <div id={shown}>
          <Prose html={comment.bodyHTML} />
          <Reactions action={action} subject={comment.id} reactions={comment.reactions} can={can.react} />
        </div>
      )}
      {can.update ? (
        <div id={edit} hidden>
          <Write
            action={action}
            what="comment-edit"
            values={values}
            body={comment.body}
            label="Save"
            cancel={{ shows: shown, hides: edit }}
          />
        </div>
      ) : null}
    </section>
  );
}
function PartEntry({ part }: { part: Part }) {
  if (typeof part === "string") return <>{part} </>;
  if ("pill" in part) {
    return (
      <>
        <Pill {...part.pill} />{" "}
      </>
    );
  }
  return (
    <>
      <State state={part.state} isDraft={part.isDraft} pull={part.pull} />
      <a href={part.href}>{part.text}</a>{" "}
    </>
  );
}

function EventEntry({ event }: { event: Event }) {
  return (
    <div class="event">
      {event.actor?.avatarUrl ? <Avatar src={event.actor.avatarUrl} size="small" /> : null}
      <span>
        <strong>{event.actor?.login ?? "ghost"}</strong>{" "}
        {event.parts.map((part) => (
          <PartEntry part={part} />
        ))}
        <time datetime={event.createdAt}>{day(event.createdAt)}</time>
      </span>
    </div>
  );
}

const VERDICTS: Record<string, string> = {
  APPROVED: "approved these changes",
  CHANGES_REQUESTED: "requested changes",
  DISMISSED: "left a review that was dismissed",
};

const OUTCOMES: Record<string, string> = { APPROVED: "success", CHANGES_REQUESTED: "failure" };

interface ReviewEntryProps {
  review: Review;
  action: string;
  login: string;
  /** The pull request's id, when the viewer may dismiss its reviews. */
  dismiss?: string;
}

/** A review: one line where it says nothing, else a box with the line as its bar. */
function ReviewEntry({ review, action, login, dismiss }: ReviewEntryProps) {
  const standing = review.state === "APPROVED" || review.state === "CHANGES_REQUESTED";
  const line = (
    <>
      {review.author ? <Avatar src={review.author.avatarUrl} size="small" /> : null}
      <State state={OUTCOMES[review.state]} />
      <span>
        <strong>{review.author?.login ?? "ghost"}</strong> {VERDICTS[review.state] ?? "reviewed"}{" "}
        {review.comments > 0 ? (
          <a href={review.url} target="_blank" rel="noopener noreferrer">
            {review.comments === 1 ? "1 comment" : `${review.comments} comments`} on the code
          </a>
        ) : null}{" "}
        <time datetime={review.createdAt}>{day(review.createdAt)}</time>
      </span>
      {review.author?.login === login ? <Pill text="You" quiet /> : null}
      {dismiss && standing ? (
        <More id={named("more", review.id)} title="Change this review">
          <form class="act" method="post" action={action}>
            <input type="hidden" name="what" value="review-dismiss" />
            <input type="hidden" name="issue" value={dismiss} />
            <input type="hidden" name="review" value={review.id} />
            <input class="field" name="message" placeholder="Why" aria-label="Why it is dismissed" required />
            <button class="button" type="submit">
              Dismiss
            </button>
          </form>
        </More>
      ) : null}
    </>
  );
  if (!review.bodyHTML) {
    return (
      <div class="event" id={review.id}>
        {line}
      </div>
    );
  }
  return (
    <section class={`panel comment review-${OUTCOMES[review.state] ?? "said"}`} id={review.id}>
      <div class="comment-head">{line}</div>
      <Prose html={review.bodyHTML} />
    </section>
  );
}

interface TimelineProps {
  items: TimelineItem[];
  action: string;
  /** The signed-in person's login, whose own entries are marked. */
  login: string;
  dismiss?: string;
}

/** Comments, reviews and the events between them, oldest first. */
export function Timeline({ items, action, login, dismiss }: TimelineProps) {
  return (
    <>
      {items.map((item) =>
        item.kind === "comment" ? (
          <CommentEntry comment={item} action={action} login={login} />
        ) : item.kind === "review" ? (
          <ReviewEntry review={item} action={action} login={login} dismiss={dismiss} />
        ) : (
          <EventEntry event={item} />
        ),
      )}
    </>
  );
}
