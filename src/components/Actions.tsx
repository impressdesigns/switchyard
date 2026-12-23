import type { Child } from "hono/jsx";
import { Icon, type IconName } from "./Icon";

interface ActionRowProps {
  /** Where the record's edits post. */
  action: string;
  what: string;
  /** The thing acted on, and anything else the write needs. */
  values: Record<string, string>;
  icon: IconName;
  label: string;
  /** Whether it takes something away, and is drawn as a warning. */
  danger?: boolean;
}

function Hidden({ what, values }: { what: string; values: Record<string, string> }) {
  return (
    <>
      <input type="hidden" name="what" value={what} />
      {Object.entries(values).map(([name, value]) => (
        <input type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

/** A row, in a menu or a list of actions, that makes one change when clicked. */
export function ActionRow({ action, what, values, icon, label, danger }: ActionRowProps) {
  return (
    <form class="action" method="post" action={action}>
      <Hidden what={what} values={values} />
      <button class={danger ? "menu-item menu-item-danger" : "menu-item"} type="submit">
        <Icon name={icon} />
        {label}
      </button>
    </form>
  );
}

interface ActionMenuProps {
  /** A name for its menu that no other on the page has. */
  id: string;
  icon: IconName;
  label: string;
  children?: Child;
}

/** A row that needs a choice first, made in a menu it opens. */
export function ActionMenu({ id, icon, label, children }: ActionMenuProps) {
  return (
    <>
      <button class="menu-item" type="button" popovertarget={id} style={`anchor-name: --${id}`}>
        <Icon name={icon} />
        {label}
      </button>
      <div id={id} popover="auto" class="menu-items menu-items-right picker" style={`position-anchor: --${id}`}>
        {children}
      </div>
    </>
  );
}

interface ActionConfirmProps extends ActionRowProps {
  /** A name for its dialog that no other on the page has. */
  id: string;
  /** What the dialog asks. */
  question: string;
}

/** A row that takes something away for good, and asks first. src/client/menus.js opens the dialog. */
export function ActionConfirm({ id, question, action, what, values, icon, label }: ActionConfirmProps) {
  return (
    <>
      <button class="menu-item menu-item-danger" type="button" data-opens={id}>
        <Icon name={icon} />
        {label}
      </button>
      <dialog id={id} class="confirm">
        <p>{question}</p>
        <div class="confirm-row">
          <form method="dialog">
            <button class="button" type="submit">
              Cancel
            </button>
          </form>
          <form method="post" action={action}>
            <Hidden what={what} values={values} />
            <button class="button button-danger" type="submit">
              {label}
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}

/** The actions on a record, one to a row, at the foot of the side column. */
export function Actions({ children }: { children?: Child }) {
  return <div class="actions">{children}</div>;
}

const LOCK_REASONS = ["OFF_TOPIC", "TOO_HEATED", "RESOLVED", "SPAM"];

/** Locks a conversation, for a reason or none, or unlocks it. */
export function LockAction({ action, subject, locked }: { action: string; subject: string; locked: boolean }) {
  if (locked) {
    return (
      <ActionRow action={action} what="unlock" values={{ issue: subject }} icon="unlock" label="Unlock conversation" />
    );
  }
  return (
    <ActionMenu id="lock" icon="lock" label="Lock conversation">
      <form class="menu-form" method="post" action={action}>
        <Hidden what="lock" values={{ issue: subject }} />
        <button class="menu-item" type="submit" name="reason" value="">
          No reason
        </button>
        {LOCK_REASONS.map((reason) => (
          <button class="menu-item" type="submit" name="reason" value={reason}>
            {reason === "OFF_TOPIC"
              ? "Off-topic"
              : reason === "TOO_HEATED"
                ? "Too heated"
                : reason === "SPAM"
                  ? "Spam"
                  : "Resolved"}
          </button>
        ))}
      </form>
    </ActionMenu>
  );
}

interface SubscribeActionProps {
  action: string;
  subject: string;
  subscription?: string;
}

/** Follows the record's notifications, or stops. */
export function SubscribeAction({ action, subject, subscription }: SubscribeActionProps) {
  const on = subscription === "SUBSCRIBED";
  return (
    <ActionRow
      action={action}
      what="subscribe"
      values={{ issue: subject, state: on ? "UNSUBSCRIBED" : "SUBSCRIBED" }}
      icon={on ? "bell-slash" : "bell"}
      label={on ? "Unsubscribe" : "Subscribe"}
    />
  );
}
