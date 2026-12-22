import { Artifacts } from "../components/Artifacts";
import { Avatar } from "../components/Avatar";
import { Layout, type Viewer } from "../components/Layout";
import { LinkedList, People } from "../components/Linked";
import { Panel } from "../components/Panel";
import { Pill, Pills } from "../components/Pill";
import { Prose } from "../components/Prose";
import { SideItem, WithSide } from "../components/Side";
import { State } from "../components/State";
import { Act, Reactions, Timeline, Write } from "../components/Timeline";
import { day, words } from "../components/words";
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

/** Where an open pull request stands on merging: reviews, conflicts and checks. */
function Merging({ pull }: { pull: PullRequest }) {
  const failed = pull.checks.filter((check) => outcome(check.state) === "failure").length;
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
        {pull.checks.length > 0 ? (
          <li class="check">
            <State state={outcome(pull.checkState ?? "PENDING")} />
            {failed > 0
              ? `${failed} of ${pull.checks.length} checks failed`
              : `${pull.checks.length} ${pull.checks.length === 1 ? "check" : "checks"}`}
          </li>
        ) : null}
      </ul>
      {pull.checks.length > 0 ? (
        <ul class="checks checks-each">
          {pull.checks.map((check) => (
            <CheckEntry check={check} />
          ))}
        </ul>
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

function Side({ pull, action }: { pull: PullRequest; action: string }) {
  const hidden = { issue: pull.id };
  return (
    <>
      <SideItem title="Reviewers">
        {pull.reviewers.length > 0
          ? pull.reviewers.map((reviewer) => (
              <span class="side-person">
                {reviewer.avatarUrl ? <Avatar src={reviewer.avatarUrl} size="small" /> : null} {reviewer.name}
                <span class="check-state">{REVIEWS[reviewer.state] ?? words(reviewer.state)}</span>
              </span>
            ))
          : null}
      </SideItem>
      <SideItem title="Assignees">{pull.assignees.length > 0 ? <People people={pull.assignees} /> : null}</SideItem>
      <SideItem title="Labels">
        {pull.labels.length > 0 ? (
          <Pills>
            {pull.labels.map((label) => (
              <Pill {...label} />
            ))}
          </Pills>
        ) : null}
      </SideItem>
      <SideItem title="Status">{pull.status}</SideItem>
      <SideItem title="Projects">
        {pull.projects.length > 0
          ? pull.projects.map((project) => (
              <div>
                {project.path ? <a href={project.path}>{project.title}</a> : project.title}
                <Pills>
                  {project.fields.map((field) => (
                    <Pill {...field} />
                  ))}
                </Pills>
              </div>
            ))
          : null}
      </SideItem>
      <SideItem title="Milestone">{pull.milestone}</SideItem>
      <SideItem title="Development">{pull.issues.length > 0 ? <LinkedList items={pull.issues} /> : null}</SideItem>
      <SideItem title="Notifications">
        {pull.subscription ? words(pull.subscription) : null}
        {pull.can.subscribe ? (
          <Act
            action={action}
            what="subscribe"
            values={{ ...hidden, state: pull.subscription === "SUBSCRIBED" ? "UNSUBSCRIBED" : "SUBSCRIBED" }}
            label={pull.subscription === "SUBSCRIBED" ? "Unsubscribe" : "Subscribe"}
          />
        ) : null}
      </SideItem>
      {pull.can.close || pull.can.reopen ? (
        <SideItem title="Conversation">
          {pull.locked ? "Locked" : "Open to comments"}
          <Act
            action={action}
            what={pull.locked ? "unlock" : "lock"}
            values={hidden}
            label={pull.locked ? "Unlock" : "Lock"}
          />
        </SideItem>
      ) : null}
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
    </>
  );
}

interface PullRequestPageProps {
  pull: PullRequest;
  viewer: Viewer;
  path: string;
}

export function PullRequestPage({ pull, viewer, path }: PullRequestPageProps) {
  const action = `${path}/edit`;
  const state = pull.isDraft && pull.state === "OPEN" ? "Draft" : words(pull.state);
  return (
    <Layout title={`${pull.title} · ${pull.repository} #${pull.number}`} viewer={viewer} path={path} width="wide">
      <header class="issue-head">
        <h1 class="issue-title">
          {pull.title} <span class="issue-number">#{pull.number}</span>
        </h1>
        <div class="issue-about">
          <span class="issue-state issue-state-named">
            <State {...pull} />
            {state}
          </span>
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
      <WithSide side={<Side pull={pull} action={action} />}>
        <section class="panel">
          <div class="comment-head">
            {pull.author ? <Avatar src={pull.author.avatarUrl} size="small" /> : null}
            <strong>{pull.author?.login ?? "ghost"}</strong>
            <time datetime={pull.createdAt}>{day(pull.createdAt)}</time>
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
        <Artifacts artifacts={pull.artifacts} action={pull.can.update ? action : undefined} />
        <Timeline items={pull.timeline} action={action} />
        {pull.state === "OPEN" ? <Merging pull={pull} /> : null}
        <section class="panel">
          <Write action={action} what="comment" values={{ issue: pull.id }} label="Comment" />
        </section>
      </WithSide>
    </Layout>
  );
}
