import type { Comment, Event, Part, Reaction, Review, TimelineItem } from "../github/timeline";
import { Avatar } from "./Avatar";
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
const LOCK_REASONS = ["OFF_TOPIC", "TOO_HEATED", "RESOLVED", "SPAM"];
const HIDE_REASONS = ["OUTDATED", "RESOLVED", "DUPLICATE", "OFF_TOPIC", "LOW_QUALITY", "SPAM", "ABUSE"];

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

/** Locks a conversation, with a reason if one is given, or unlocks it. */
export function LockControl({ action, subject, locked }: { action: string; subject: string; locked: boolean }) {
  if (locked) return <Act action={action} what="unlock" values={{ issue: subject }} label="Unlock" />;
  return (
    <form class="act" method="post" action={action}>
      <input type="hidden" name="what" value="lock" />
      <input type="hidden" name="issue" value={subject} />
      <select class="field" name="reason" aria-label="Why it is locked">
        <option value="">No reason</option>
        {LOCK_REASONS.map((reason) => (
          <option value={reason}>{words(reason)}</option>
        ))}
      </select>
      <button class="button" type="submit">
        Lock
      </button>
    </form>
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
      <details class="more">
        <summary class="button" title="React">
          +
        </summary>
        <div class="more-items more-row">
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
      </details>
    </div>
  );
}

/** A box for Markdown, with the button that sends it. */
export function Write({
  action,
  what,
  values,
  body = "",
  label,
  optional = false,
}: {
  action: string;
  what: string;
  values: Record<string, string>;
  body?: string;
  label: string;
  /** Whether it may be sent empty, as a description may. */
  optional?: boolean;
}) {
  return (
    <form class="write" method="post" action={action}>
      <input type="hidden" name="what" value={what} />
      {Object.entries(values).map(([name, value]) => (
        <input type="hidden" name={name} value={value} />
      ))}
      <textarea class="field" name="body" rows={6} aria-label="Markdown" required={!optional}>
        {body}
      </textarea>
      <button class="button" type="submit">
        {label}
      </button>
    </form>
  );
}

function CommentEntry({ comment, action }: { comment: Comment; action: string }) {
  const values = { id: comment.id };
  const can = comment.can;
  const any = can.update || can.delete || can.hide || can.unhide || can.pin;
  return (
    <section class="panel" id={comment.id}>
      <div class="comment-head">
        {comment.author ? <Avatar src={comment.author.avatarUrl} size="small" /> : null}
        <strong>{comment.author?.login ?? "ghost"}</strong>
        <time datetime={comment.createdAt}>{day(comment.createdAt)}</time>
        {comment.edited ? <span>edited</span> : null}
        {comment.pinned ? <Pill text="Pinned" quiet /> : null}
        {any ? (
          <details class="more more-end">
            <summary class="button" title="Change this comment">
              …
            </summary>
            <div class="more-items">
              {can.update ? (
                <details>
                  <summary>Edit</summary>
                  <Write action={action} what="comment-edit" values={values} body={comment.body} label="Save" />
                </details>
              ) : null}
              {can.pin ? (
                <Act
                  action={action}
                  what={comment.pinned ? "comment-unpin" : "comment-pin"}
                  values={values}
                  label={comment.pinned ? "Unpin" : "Pin"}
                />
              ) : null}
              {comment.hidden && can.unhide ? (
                <Act action={action} what="comment-unhide" values={values} label="Unhide" />
              ) : null}
              {!comment.hidden && can.hide ? (
                <form class="act" method="post" action={action}>
                  <input type="hidden" name="what" value="comment-hide" />
                  <input type="hidden" name="id" value={comment.id} />
                  <select class="field" name="reason" aria-label="Why it is hidden">
                    {HIDE_REASONS.map((reason) => (
                      <option value={reason}>{words(reason)}</option>
                    ))}
                  </select>
                  <button class="button" type="submit">
                    Hide
                  </button>
                </form>
              ) : null}
              {can.delete ? (
                <details>
                  <summary>Delete</summary>
                  <Act action={action} what="comment-delete" values={values} label="Delete this comment" />
                </details>
              ) : null}
            </div>
          </details>
        ) : null}
      </div>
      {comment.hidden ? (
        <div class="comment-hidden">Hidden as {words(comment.hidden)}</div>
      ) : (
        <>
          <Prose html={comment.bodyHTML} />
          <Reactions action={action} subject={comment.id} reactions={comment.reactions} can={can.react} />
        </>
      )}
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
      <State state={part.state} isDraft={part.isDraft} />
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

interface ReviewEntryProps {
  review: Review;
  action: string;
  /** The pull request's id, when the viewer may dismiss its reviews. */
  dismiss?: string;
}

function ReviewEntry({ review, action, dismiss }: ReviewEntryProps) {
  const standing = review.state === "APPROVED" || review.state === "CHANGES_REQUESTED";
  return (
    <>
      <div class="event" id={review.id}>
        {review.author ? <Avatar src={review.author.avatarUrl} size="small" /> : null}
        <span>
          <strong>{review.author?.login ?? "ghost"}</strong> {VERDICTS[review.state] ?? "reviewed"}{" "}
          {review.comments > 0 ? (
            <a href={review.url} target="_blank" rel="noopener noreferrer">
              {review.comments === 1 ? "1 comment" : `${review.comments} comments`} on the code
            </a>
          ) : null}{" "}
          <time datetime={review.createdAt}>{day(review.createdAt)}</time>
        </span>
        {dismiss && standing ? (
          <details class="more more-end">
            <summary class="button" title="Change this review">
              …
            </summary>
            <div class="more-items">
              <form class="act" method="post" action={action}>
                <input type="hidden" name="what" value="review-dismiss" />
                <input type="hidden" name="issue" value={dismiss} />
                <input type="hidden" name="review" value={review.id} />
                <input class="field" name="message" placeholder="Why" aria-label="Why it is dismissed" required />
                <button class="button" type="submit">
                  Dismiss
                </button>
              </form>
            </div>
          </details>
        ) : null}
      </div>
      {review.bodyHTML ? (
        <section class="panel">
          <Prose html={review.bodyHTML} />
        </section>
      ) : null}
    </>
  );
}

/** Comments, reviews and the events between them, oldest first. */
export function Timeline({ items, action, dismiss }: { items: TimelineItem[]; action: string; dismiss?: string }) {
  return (
    <>
      {items.map((item) =>
        item.kind === "comment" ? (
          <CommentEntry comment={item} action={action} />
        ) : item.kind === "review" ? (
          <ReviewEntry review={item} action={action} dismiss={dismiss} />
        ) : (
          <EventEntry event={item} />
        ),
      )}
    </>
  );
}
