import preview from "../client/preview.js?raw";
import { ActionRow, Actions, LockAction, SubscribeAction } from "../components/Actions";
import { Artifacts } from "../components/Artifacts";
import { Avatar } from "../components/Avatar";
import { Menu } from "../components/Controls";
import { AssignSelf, ChooseMany, EditForm, PickOne, ProjectFields } from "../components/Editors";
import { Icon } from "../components/Icon";
import { Layout, type Viewer } from "../components/Layout";
import { LinkedList, People } from "../components/Linked";
import { Panel } from "../components/Panel";
import { Pill, Pills } from "../components/Pill";
import { SideItem, WithSide } from "../components/Side";
import { State } from "../components/State";
import { Opening, Timeline, Write } from "../components/Timeline";
import { Who } from "../components/Who";
import { day, words } from "../components/words";
import { type PullEditing, REVIEW_EVENTS, UPDATE_METHODS } from "../github/pull-request-editing";
import type { Check, PullRequest } from "../github/pull-requests";

const PASSED = new Set(["SUCCESS"]);
const FAILED = new Set(["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE"]);
const SET_ASIDE = new Set(["NEUTRAL", "SKIPPED", "STALE"]);

/** How a check came out, as one of the four dots. */
function outcome(state: string): string {
  if (PASSED.has(state)) return "success";
  if (FAILED.has(state)) return "failure";
  return SET_ASIDE.has(state) ? "neutral" : "pending";
}

function CheckEntry({ check }: { check: Check }) {
  return (
    <li class="check">
      <State state={outcome(check.state)} />
      {check.url ? (
        <a href={check.url} target="_blank" rel="noopener noreferrer">
          {check.name}
        </a>
      ) : (
        check.name
      )}
      <span class="check-state">{words(check.state)}</span>
    </li>
  );
}

const TALLIED = [
  ["failure", "failed"],
  ["pending", "running"],
  ["success", "passed"],
  ["neutral", "skipped"],
] as const;

/** How many checks came out each way, the ones that need a look first. */
function tally(checks: Check[]): string {
  return TALLIED.flatMap(([kind, word]) => {
    const count = checks.filter((check) => outcome(check.state) === kind).length;
    return count > 0 ? [`${count} ${word}`] : [];
  }).join(", ");
}

const DECISIONS: Record<string, string> = {
  APPROVED: "Approved",
  CHANGES_REQUESTED: "Changes requested",
  REVIEW_REQUIRED: "Review required",
};
const MERGE_STATES: Record<string, string> = {
  CLEAN: "Ready to merge",
  HAS_HOOKS: "Ready to merge",
  UNSTABLE: "Can merge, with checks not passing",
  BLOCKED: "Merging is blocked",
  BEHIND: "Behind the base branch",
  DIRTY: "Has conflicts with the base branch",
  DRAFT: "Draft",
  UNKNOWN: "GitHub is still working out whether it can merge",
};

const HOW: Record<string, string> = { MERGE: "Merge commit", SQUASH: "Squash", REBASE: "Rebase" };
const VERDICTS: Record<string, string> = { COMMENT: "Comment", APPROVE: "Approve", REQUEST_CHANGES: "Request changes" };
const VERDICT_MEANS: Record<string, string> = {
  COMMENT: "Feedback without a verdict",
  APPROVE: "The changes can merge",
  REQUEST_CHANGES: "Something must change before it merges",
};

const AND_MERGE: Record<string, string> = {
  MERGE: "Create a merge commit",
  SQUASH: "Squash and merge",
  REBASE: "Rebase and merge",
};

/** The one thing to know about merging, as the box's heading: what stands in the way, or that nothing does. */
function standing(pull: PullRequest, failed: number): { state: string; title: string; about?: string } {
  if (pull.isDraft) return { state: "neutral", title: "Draft", about: "Mark it ready for review to merge it." };
  if (pull.mergeable === "CONFLICTING") {
    return { state: "failure", title: "Conflicts with the base branch", about: "Resolve them before merging." };
  }
  if (pull.reviewDecision === "CHANGES_REQUESTED") {
    return { state: "failure", title: "Changes requested", about: "Address the requested changes before merging." };
  }
  if (failed > 0) return { state: "failure", title: "Some checks failed" };
  if (pull.reviewDecision === "REVIEW_REQUIRED") return { state: "pending", title: "Review required" };
  if (pull.mergeState === "CLEAN" || pull.mergeState === "HAS_HOOKS") {
    return { state: "success", title: "Ready to merge" };
  }
  return { state: "pending", title: MERGE_STATES[pull.mergeState] ?? words(pull.mergeState) };
}

/** Where an open pull request stands on merging: what blocks it, its checks, and the ways to merge. */
function Merging({ pull, editing, action }: { pull: PullRequest; editing: PullEditing; action: string }) {
  const hidden = { issue: pull.id, head: editing.head ?? "" };
  const failing = pull.checks.filter((check) => outcome(check.state) === "failure");
  // The workflow runs behind the failed checks. A check from outside Actions has none.
  const failedRuns = [...new Set(failing.flatMap((check) => (check.run ? [check.run] : [])))];
  const stands = standing(pull, failing.length);
  const methods = editing.merge?.methods ?? [];
  const usual = methods[0];
  return (
    <section class="panel merging">
      <div class="merging-head">
        <span class="merging-mark">
          <State state={stands.state} />
        </span>
        <div class="merging-stands">
          <strong>{stands.title}</strong>
          {stands.about ? <span>{stands.about}</span> : null}
        </div>
        {pull.autoMerge ? <Pill text={`Auto-merge: ${words(pull.autoMerge)}`} quiet /> : null}
      </div>
      <ul class="checks">
        {pull.reviewDecision ? (
          <li class="check">
            <State
              state={
                pull.reviewDecision === "APPROVED"
                  ? "success"
                  : pull.reviewDecision === "CHANGES_REQUESTED"
                    ? "failure"
                    : "pending"
              }
            />
            {DECISIONS[pull.reviewDecision] ?? words(pull.reviewDecision)}
          </li>
        ) : null}
        <li class="check">
          <State
            state={pull.mergeable === "CONFLICTING" ? "failure" : pull.mergeState === "CLEAN" ? "success" : "pending"}
          />
          {MERGE_STATES[pull.mergeState] ?? words(pull.mergeState)}
          {editing.updateBranch ? (
            <span class="check-state">
              <Menu id="update-branch" label="Update branch" small>
                <form class="menu-form" method="post" action={action}>
                  <input type="hidden" name="what" value="update-branch" />
                  <input type="hidden" name="issue" value={pull.id} />
                  <input type="hidden" name="head" value={editing.head ?? ""} />
                  {UPDATE_METHODS.map((method) => (
                    <button class="menu-item" type="submit" name="method" value={method}>
                      {method === "REBASE" ? "Rebase onto the base branch" : "Merge the base branch in"}
                    </button>
                  ))}
                </form>
              </Menu>
            </span>
          ) : null}
        </li>
      </ul>
      {pull.checks.length > 0 ? (
        <details class="checks-fold">
          <summary class="check">
            <State state={outcome(pull.checkState ?? "PENDING")} />
            {pull.checks.length} {pull.checks.length === 1 ? "check" : "checks"}
            <span class="check-state">{tally(pull.checks)}</span>
            <span class="checks-fold-mark">
              <Icon name="chevron-right" />
            </span>
          </summary>
          <ul class="checks checks-each">
            {pull.checks.map((check) => (
              <CheckEntry check={check} />
            ))}
          </ul>
          {editing.push && failedRuns.length > 0 ? (
            <div class="checks-rerun">
              <form method="post" action={action}>
                <input type="hidden" name="what" value="rerun" />
                <input type="hidden" name="issue" value={pull.id} />
                <input type="hidden" name="runs" value={failedRuns.join(",")} />
                <button class="link" type="submit">
                  Re-run failed checks
                </button>
              </form>
            </div>
          ) : null}
        </details>
      ) : null}
      {editing.merge && usual ? (
        <div class="merge-row">
          <form class="split" method="post" action={action}>
            <input type="hidden" name="issue" value={pull.id} />
            <input type="hidden" name="head" value={editing.head ?? ""} />
            <input type="hidden" name="what" value="merge" />
            <button class="button button-go" type="submit" name="method" value={usual}>
              {AND_MERGE[usual] ?? words(usual)}
            </button>
            <button
              class="button button-go split-more"
              type="button"
              title="Other ways to merge"
              popovertarget="merge-ways"
              style="anchor-name: --merge-ways"
            >
              <Icon name="triangle-down" label="Other ways to merge" />
            </button>
          </form>
          <div id="merge-ways" popover="auto" class="menu-items menu-items-left" style="position-anchor: --merge-ways">
            {methods.map((method) => (
              <form class="menu-form" method="post" action={action}>
                <input type="hidden" name="issue" value={pull.id} />
                <input type="hidden" name="head" value={editing.head ?? ""} />
                <input type="hidden" name="method" value={method} />
                <button class="menu-item" type="submit" name="what" value="merge">
                  {AND_MERGE[method] ?? words(method)}
                </button>
                {editing.merge?.auto && !pull.autoMerge ? (
                  <button class="menu-item menu-item-quiet" type="submit" name="what" value="auto-merge">
                    {HOW[method] ?? words(method)} when ready
                  </button>
                ) : null}
              </form>
            ))}
          </div>
          {pull.autoMerge && editing.merge.stopAuto ? (
            <form method="post" action={action}>
              <input type="hidden" name="what" value="auto-merge-stop" />
              <input type="hidden" name="issue" value={hidden.issue} />
              <input type="hidden" name="head" value={hidden.head} />
              <button class="link" type="submit">
                Turn off auto-merge
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

const REVIEWS: Record<string, string> = {
  REQUESTED: "asked",
  APPROVED: "approved",
  CHANGES_REQUESTED: "requested changes",
  COMMENTED: "commented",
  DISMISSED: "dismissed",
};

interface SideProps {
  pull: PullRequest;
  editing: PullEditing;
  action: string;
  login: string;
}

function Side({ pull, editing, action, login }: SideProps) {
  const hidden = { issue: pull.id };
  return (
    <>
      <SideItem
        title="Reviewers"
        edit={
          editing.reviewers ? (
            <EditForm action={action} what="reviewers" hidden={hidden}>
              <ChooseMany name="person" {...editing.reviewers.people} />
              {editing.reviewers.teams.options.length > 0 ? (
                <>
                  <div class="menu-heading">Teams</div>
                  <ChooseMany name="team" {...editing.reviewers.teams} />
                </>
              ) : null}
            </EditForm>
          ) : null
        }
      >
        {pull.reviewers.length > 0
          ? pull.reviewers.map((reviewer) => (
              <span class="side-person">
                {reviewer.avatarUrl ? <Avatar src={reviewer.avatarUrl} size="small" /> : null}{" "}
                {reviewer.person ? <Who who={reviewer.person} /> : reviewer.name}
                <span class="check-state">{REVIEWS[reviewer.state] ?? words(reviewer.state)}</span>
              </span>
            ))
          : null}
      </SideItem>
      <SideItem
        title="Assignees"
        edit={
          editing.assignees ? (
            <EditForm action={action} what="assignees" hidden={hidden}>
              <ChooseMany name="id" {...editing.assignees} />
            </EditForm>
          ) : null
        }
      >
        {pull.assignees.length > 0 ? (
          <People people={pull.assignees} />
        ) : (
          <AssignSelf action={action} hidden={hidden} choices={editing.assignees?.options} login={login} />
        )}
      </SideItem>
      <SideItem
        title="Labels"
        edit={
          editing.labels ? (
            <EditForm action={action} what="labels" hidden={hidden}>
              <ChooseMany name="id" {...editing.labels} />
            </EditForm>
          ) : null
        }
      >
        {pull.labels.length > 0 ? (
          <Pills>
            {pull.labels.map((label) => (
              <Pill {...label} />
            ))}
          </Pills>
        ) : null}
      </SideItem>
      <SideItem
        title="Status"
        edit={
          editing.status ? (
            <EditForm action={action} what="status" hidden={hidden}>
              <PickOne name="id" clearable={false} {...editing.status} />
            </EditForm>
          ) : null
        }
      >
        {pull.status ? <Pill text={pull.status} color={pull.statusColor} /> : null}
      </SideItem>
      <ProjectFields projects={pull.projects} editing={editing.projects} action={action} />
      <SideItem
        title="Milestone"
        edit={
          editing.milestone ? (
            <EditForm action={action} what="milestone" hidden={hidden}>
              <PickOne name="id" {...editing.milestone} />
            </EditForm>
          ) : null
        }
      >
        {pull.milestone}
      </SideItem>
      <SideItem title="Development">{pull.issues.length > 0 ? <LinkedList items={pull.issues} /> : null}</SideItem>
      <SideItem title="Participants">
        {pull.participants.length > 0 ? (
          <span class="side-people">
            {pull.participants.map((person) => (
              <a href={`/${person.login}`} title={person.name ?? person.login}>
                <Avatar src={person.avatarUrl} size="small" />
              </a>
            ))}
          </span>
        ) : null}
      </SideItem>
      <Actions>
        {pull.can.subscribe ? (
          <SubscribeAction action={action} subject={pull.id} subscription={pull.subscription} />
        ) : null}
        {pull.can.close || pull.can.reopen ? (
          <LockAction action={action} subject={pull.id} locked={pull.locked} />
        ) : null}
        {editing.branch ? (
          <ActionRow
            action={action}
            what="branch-delete"
            values={{ ...hidden, branch: editing.branch }}
            icon="trash"
            label="Delete branch"
            danger
          />
        ) : null}
      </Actions>
    </>
  );
}

/** Where the pull request stands, as a menu of the states it can move to for those who may move it. */
function StateMenu({ pull, action, label }: { pull: PullRequest; action: string; label: string }) {
  const hidden = { issue: pull.id };
  const shown = (
    <span class="issue-state-named">
      <State {...pull} pull />
      {label}
    </span>
  );
  const open = pull.state === "OPEN";
  const rows = [
    open && pull.can.update ? (
      <ActionRow
        action={action}
        what={pull.isDraft ? "ready" : "draft"}
        values={hidden}
        icon={pull.isDraft ? "git-pull-request" : "git-pull-request-draft"}
        label={pull.isDraft ? "Ready for review" : "Convert to draft"}
      />
    ) : null,
    open && pull.can.close ? (
      <ActionRow
        action={action}
        what="close"
        values={hidden}
        icon="git-pull-request-closed"
        label="Close pull request"
        danger
      />
    ) : null,
    pull.state === "CLOSED" && pull.can.reopen ? (
      <ActionRow action={action} what="reopen" values={hidden} icon="git-pull-request" label="Reopen pull request" />
    ) : null,
  ].filter(Boolean);
  if (rows.length === 0) return <span class="issue-state">{shown}</span>;
  return (
    <Menu id="state" label={shown} align="left" round>
      {rows}
    </Menu>
  );
}

interface PullRequestPageProps {
  pull: PullRequest;
  editing: PullEditing;
  viewer: Viewer;
  path: string;
}

export function PullRequestPage({ pull, editing, viewer, path }: PullRequestPageProps) {
  const action = `${path}/edit`;
  const hidden = { issue: pull.id };
  const state = pull.isDraft && pull.state === "OPEN" ? "Draft" : words(pull.state);
  return (
    <Layout
      title={`${pull.title} · ${pull.repository} #${pull.number}`}
      viewer={viewer}
      path={path}
      width="wide"
      data={{ repository: `${pull.organization}/${pull.repository}` }}
      scripts={[preview]}
    >
      <header class="issue-head">
        <h1 class="issue-title" id="title-shown">
          {pull.title} <span class="issue-number">#{pull.number}</span>
          {pull.can.update ? (
            <button
              class="icon-button"
              type="button"
              title="Edit the title"
              data-shows="title-edit"
              data-hides="title-shown"
            >
              <Icon name="pencil" label="Edit the title" />
            </button>
          ) : null}
        </h1>
        {pull.can.update ? (
          <div class="title-edit" id="title-edit" hidden>
            <form class="act" method="post" action={action}>
              <input type="hidden" name="what" value="title" />
              <input type="hidden" name="issue" value={pull.id} />
              <input class="field" name="title" value={pull.title} aria-label="Title" required />
              <button class="button button-go" type="submit">
                Save
              </button>
              <button class="button" type="button" data-shows="title-shown" data-hides="title-edit">
                Cancel
              </button>
            </form>
            {pull.state === "OPEN" ? (
              <form class="act" method="post" action={action}>
                <input type="hidden" name="what" value="base" />
                <input type="hidden" name="issue" value={pull.id} />
                <input class="field" name="base" value={pull.base} aria-label="Base branch" required />
                <button class="button" type="submit">
                  Change base
                </button>
              </form>
            ) : null}
          </div>
        ) : null}
        <div class="issue-about">
          <StateMenu pull={pull} action={action} label={state} />
          {pull.status ? <Pill text={pull.status} color={pull.statusColor} field="Status" /> : null}
          {pull.locked ? <Pill text="Locked" quiet /> : null}
          <span>
            {pull.organization}/{pull.repository} · <Who who={pull.author} /> wants to merge {pull.commitCount}{" "}
            {pull.commitCount === 1 ? "commit" : "commits"} into <code>{pull.base}</code> from <code>{pull.head}</code>{" "}
            · opened <time datetime={pull.createdAt}>{day(pull.createdAt)}</time>
            {pull.mergedAt ? (
              <>
                {" "}
                · merged{pull.mergedBy ? ` by ${pull.mergedBy}` : ""}{" "}
                <time datetime={pull.mergedAt}>{day(pull.mergedAt)}</time>
              </>
            ) : null}
          </span>
          <a href={pull.url} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          {pull.state === "OPEN" && !pull.mine ? (
            <span class="issue-about-end">
              <button class="button button-go" type="button" popovertarget="review" style="anchor-name: --review">
                Submit review
              </button>
              <div
                id="review"
                popover="auto"
                class="menu-items menu-items-right review"
                style="position-anchor: --review"
              >
                <Write action={action} what="review" values={hidden} label="Submit review" optional>
                  <div class="choices">
                    {REVIEW_EVENTS.map((event, index) => (
                      <label>
                        <input type="radio" name="event" value={event} checked={index === 0} />
                        <span class="choice">
                          <span class="choice-name">{VERDICTS[event]}</span>
                          <span class="choice-about">{VERDICT_MEANS[event]}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </Write>
              </div>
            </span>
          ) : null}
        </div>
      </header>
      <WithSide side={<Side pull={pull} editing={editing} action={action} login={viewer.person.login} />}>
        <Opening {...pull} subject={pull.id} action={action} login={viewer.person.login} />
        <Panel
          title="Files changed"
          count={pull.fileCount}
          action={{ label: "Changes on GitHub", href: `${pull.url}/files` }}
        >
          <ul class="checks">
            <li class="check">
              <span class="lines-added">+{pull.additions}</span>
              <span class="lines-removed">−{pull.deletions}</span>
            </li>
            {pull.files.map((file) => (
              <li class="check">
                <code>{file.path}</code>
                {file.change === "MODIFIED" ? null : <Pill text={words(file.change)} quiet />}
                <span class="check-state">
                  <span class="lines-added">+{file.additions}</span>{" "}
                  <span class="lines-removed">−{file.deletions}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Artifacts artifacts={pull.artifacts} path={path} action={pull.can.update ? action : undefined} pull />
        <Timeline
          items={pull.timeline}
          action={action}
          login={viewer.person.login}
          dismiss={editing.push ? pull.id : undefined}
        />
        {pull.state === "OPEN" ? <Merging pull={pull} editing={editing} action={action} /> : null}
        <section class="panel">
          <Write action={action} what="comment" values={hidden} label="Comment" />
        </section>
      </WithSide>
    </Layout>
  );
}
