import preview from "../client/preview.js?raw";
import { ActionRow, Actions, LockAction, SubscribeAction } from "../components/Actions";
import { Artifacts } from "../components/Artifacts";
import { Avatar } from "../components/Avatar";
import { Menu } from "../components/Controls";
import { Act, AssignSelf, ChooseMany, EditForm, PickOne, ProjectFields } from "../components/Editors";
import { Icon } from "../components/Icon";
import { Layout, type Viewer } from "../components/Layout";
import { LinkedList, People } from "../components/Linked";
import { Panel } from "../components/Panel";
import { Pill, Pills } from "../components/Pill";
import { Prose } from "../components/Prose";
import { SideItem, WithSide } from "../components/Side";
import { State } from "../components/State";
import { Reactions, Timeline, Write } from "../components/Timeline";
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

/** Where an open pull request stands on merging: reviews, conflicts and checks. */
function Merging({ pull, editing, action }: { pull: PullRequest; editing: PullEditing; action: string }) {
  const hidden = { issue: pull.id, head: editing.head ?? "" };
  const failing = pull.checks.filter((check) => outcome(check.state) === "failure");
  // The workflow runs behind the failed checks. A check from outside Actions has none.
  const failedRuns = [...new Set(failing.flatMap((check) => (check.run ? [check.run] : [])))];
  return (
    <Panel title="Merging">
      <ul class="checks">
        {pull.reviewDecision ? (
          <li class="check">
            <State state={pull.reviewDecision === "APPROVED" ? "success" : "pending"} />
            {DECISIONS[pull.reviewDecision] ?? words(pull.reviewDecision)}
          </li>
        ) : null}
        <li class="check">
          <State
            state={pull.mergeable === "CONFLICTING" ? "failure" : pull.mergeState === "CLEAN" ? "success" : "pending"}
          />
          {MERGE_STATES[pull.mergeState] ?? words(pull.mergeState)}
          {pull.autoMerge ? <Pill text={`Auto-merge: ${words(pull.autoMerge)}`} quiet /> : null}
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
        </details>
      ) : null}
      {editing.merge || editing.updateBranch || (editing.push && failedRuns.length > 0) ? (
        <div class="write-row merge-row">
          {editing.merge ? (
            <form class="act" method="post" action={action}>
              <input type="hidden" name="issue" value={pull.id} />
              <input type="hidden" name="head" value={editing.head ?? ""} />
              <select class="field" name="method" aria-label="How to merge">
                {editing.merge.methods.map((method) => (
                  <option value={method}>{HOW[method] ?? words(method)}</option>
                ))}
              </select>
              <button class="button" type="submit" name="what" value="merge">
                Merge
              </button>
              {editing.merge.auto && !pull.autoMerge ? (
                <button class="button" type="submit" name="what" value="auto-merge">
                  Merge when ready
                </button>
              ) : null}
            </form>
          ) : null}
          {pull.autoMerge && editing.merge?.stopAuto ? (
            <Act action={action} what="auto-merge-stop" values={hidden} label="Turn off auto-merge" />
          ) : null}
          {editing.push && failedRuns.length > 0 ? (
            <Act
              action={action}
              what="rerun"
              values={{ issue: pull.id, runs: failedRuns.join(",") }}
              label="Re-run failed checks"
            />
          ) : null}
          {editing.updateBranch ? (
            <form class="act" method="post" action={action}>
              <input type="hidden" name="what" value="update-branch" />
              <input type="hidden" name="issue" value={pull.id} />
              <input type="hidden" name="head" value={editing.head ?? ""} />
              <select class="field" name="method" aria-label="How to update the branch">
                {UPDATE_METHODS.map((method) => (
                  <option value={method}>{words(method)}</option>
                ))}
              </select>
              <button class="button" type="submit">
                Update branch
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </Panel>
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
                {reviewer.avatarUrl ? <Avatar src={reviewer.avatarUrl} size="small" /> : null} {reviewer.name}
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
        {pull.status}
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
              <span title={person.login}>
                <Avatar src={person.avatarUrl} size="small" />
              </span>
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
        <h1 class="issue-title">
          {pull.title} <span class="issue-number">#{pull.number}</span>
        </h1>
        {pull.can.update ? (
          <details class="issue-edit">
            <summary>Edit title</summary>
            <form class="write" method="post" action={action}>
              <input type="hidden" name="what" value="title" />
              <input type="hidden" name="issue" value={pull.id} />
              <input class="field" name="title" value={pull.title} aria-label="Title" required />
              <button class="button" type="submit">
                Save
              </button>
            </form>
          </details>
        ) : null}
        {pull.can.update && pull.state === "OPEN" ? (
          <details class="issue-edit">
            <summary>Change base</summary>
            <form class="write" method="post" action={action}>
              <input type="hidden" name="what" value="base" />
              <input type="hidden" name="issue" value={pull.id} />
              <input class="field" name="base" value={pull.base} aria-label="Base branch" required />
              <button class="button" type="submit">
                Save
              </button>
            </form>
          </details>
        ) : null}
        <div class="issue-about">
          <StateMenu pull={pull} action={action} label={state} />
          {pull.status ? <Pill text={pull.status} field="Status" /> : null}
          {pull.locked ? <Pill text="Locked" quiet /> : null}
          <span>
            {pull.organization}/{pull.repository} · {pull.author?.login ?? "ghost"} wants to merge {pull.commitCount}{" "}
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
        </div>
      </header>
      <WithSide side={<Side pull={pull} editing={editing} action={action} login={viewer.person.login} />}>
        <section class="panel">
          <div class="comment-head">
            {pull.author ? <Avatar src={pull.author.avatarUrl} size="small" /> : null}
            <strong>{pull.author?.login ?? "ghost"}</strong>
            <time datetime={pull.createdAt}>{day(pull.createdAt)}</time>
            {pull.can.update ? (
              <details class="more more-end">
                <summary class="button" title="Change the description">
                  …
                </summary>
                <div class="more-items">
                  <Write action={action} what="body" values={hidden} body={pull.body} label="Save" optional />
                </div>
              </details>
            ) : null}
          </div>
          <Prose html={pull.bodyHTML} />
          <Reactions action={action} subject={pull.id} reactions={pull.reactions} can={pull.can.react} />
        </section>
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
        <Artifacts artifacts={pull.artifacts} action={pull.can.update ? action : undefined} pull />
        <Timeline items={pull.timeline} action={action} dismiss={editing.push ? pull.id : undefined} />
        {pull.state === "OPEN" ? <Merging pull={pull} editing={editing} action={action} /> : null}
        {pull.state === "OPEN" && !pull.mine ? (
          <Panel title="Review">
            <form class="write" method="post" action={action}>
              <input type="hidden" name="what" value="review" />
              <input type="hidden" name="issue" value={pull.id} />
              <textarea class="field" name="body" rows={4} aria-label="Markdown" />
              <span class="act">
                <select class="field" name="event" aria-label="Verdict">
                  {REVIEW_EVENTS.map((event) => (
                    <option value={event}>{VERDICTS[event]}</option>
                  ))}
                </select>
                <button class="button" type="submit">
                  Send review
                </button>
              </span>
            </form>
          </Panel>
        ) : null}
        <section class="panel">
          <Write action={action} what="comment" values={hidden} label="Comment" />
        </section>
      </WithSide>
    </Layout>
  );
}
