interface StateProps {
  state?: string;
  stateReason?: string;
  isDraft?: boolean;
}

/** A dot for where an issue or pull request stands. */
export function State({ state, stateReason, isDraft }: StateProps) {
  if (!state) return null;
  const name =
    isDraft && state === "OPEN" ? "draft" : stateReason === "NOT_PLANNED" ? "not planned" : state.toLowerCase();
  return <span class={`state state-${name.replace(" ", "-")}`} title={name} />;
}
