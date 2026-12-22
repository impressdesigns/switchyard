import { Icon, type IconName } from "./Icon";

interface StateProps {
  state?: string;
  stateReason?: string;
  isDraft?: boolean;
  /** Whether it is a pull request. An issue otherwise. */
  pull?: boolean;
}

type Shown = [icon: IconName, name: string];

// How a check or a review came out.
const OUTCOMES: Record<string, Shown> = {
  success: ["check-circle-fill", "success"],
  failure: ["x-circle-fill", "failure"],
  pending: ["dot-fill", "pending"],
  neutral: ["skip", "neutral"],
};

function ofPull(state: string, isDraft?: boolean): Shown {
  if (state === "MERGED") return ["git-merge", "merged"];
  if (state === "CLOSED") return ["git-pull-request-closed", "closed"];
  return isDraft ? ["git-pull-request-draft", "draft"] : ["git-pull-request", "open"];
}

function ofIssue(state: string, stateReason?: string, isDraft?: boolean): Shown {
  if (state !== "CLOSED") return isDraft ? ["issue-draft", "draft"] : ["issue-opened", "open"];
  if (stateReason === "DUPLICATE") return ["skip", "duplicate"];
  return stateReason === "NOT_PLANNED" ? ["skip", "not planned"] : ["issue-closed", "done"];
}

/** GitHub's icon for where an issue, a pull request or a check stands, in GitHub's color for it. */
export function State({ state, stateReason, isDraft, pull }: StateProps) {
  if (!state) return null;
  const [icon, name] =
    OUTCOMES[state] ?? (pull || state === "MERGED" ? ofPull(state, isDraft) : ofIssue(state, stateReason, isDraft));
  return (
    <span class={`state state-${name.replace(" ", "-")}`}>
      <Icon name={icon} label={name} />
    </span>
  );
}
