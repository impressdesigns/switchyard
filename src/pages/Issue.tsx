import { Avatar } from "../components/Avatar";
import { Layout, type Viewer } from "../components/Layout";
import { Panel } from "../components/Panel";
import { Pill, Pills } from "../components/Pill";
import { Progress } from "../components/Progress";
import { Prose } from "../components/Prose";
import { SideItem, WithSide } from "../components/Side";
import { State } from "../components/State";
import type { Artifact, Comment, Issue, Linked } from "../github/issues";
import type { Person } from "../github/projects";

const REACTIONS: Record<string, string> = {
  THUMBS_UP: "👍",
  THUMBS_DOWN: "👎",
  LAUGH: "😄",
  HOORAY: "🎉",
  CONFUSED: "😕",
  HEART: "❤️",
  ROCKET: "🚀",
  EYES: "👀",
};

function day(instant: string): string {
  return instant.slice(0, 10);
}

function words(value: string): string {
  return value.toLowerCase().replaceAll("_", " ");
}

function People({ people }: { people: Person[] }) {
  return (
    <>
      {people.map((person) => (
        <span class="side-person">
          <Avatar src={person.avatarUrl} size="small" /> {person.login}
        </span>
      ))}
    </>
  );
}

function LinkedList({ items }: { items: Linked[] }) {
  return (
    <>
      {items.map((item) => (
        <span class="linked">
          <State {...item} />
          <a href={item.path ?? item.url} title={`${item.repository ?? ""} #${item.number}`}>
            {item.title}
          </a>
        </span>
      ))}
    </>
  );
}

function CommentPanel({ comment }: { comment: Comment }) {
  return (
    <section class="panel" id={comment.id}>
      <div class="comment-head">
        {comment.author ? <Avatar src={comment.author.avatarUrl} size="small" /> : null}
        <strong>{comment.author?.login ?? "ghost"}</strong>
        <time datetime={comment.createdAt}>{day(comment.createdAt)}</time>
      </div>
      {comment.hidden ? (
        <div class="comment-hidden">Hidden as {words(comment.hidden)}</div>
      ) : (
        <Prose html={comment.bodyHTML} />
      )}
    </section>
  );
}

function ArtifactEntry({ artifact }: { artifact: Artifact }) {
  return (
    <div class="artifact">
      <div class="artifact-head">
        {artifact.name} <Pill text={words(artifact.type)} quiet />
      </div>
      {artifact.type === "embedded_html" ? (
        // An empty sandbox runs no script and reaches nothing of this site.
        <iframe class="artifact-frame" sandbox="" srcdoc={artifact.body} title={artifact.name} />
      ) : artifact.type === "link" && /^https:\/\//.test(artifact.body.trim()) ? (
        <p class="artifact-body">
          <a href={artifact.body.trim()} target="_blank" rel="noopener noreferrer">
            {artifact.body.trim()}
          </a>
        </p>
      ) : (
        <pre class="artifact-body">{artifact.body}</pre>
      )}
    </div>
  );
}

function Side({ issue }: { issue: Issue }) {
  return (
    <>
      <SideItem title="Assignees">{issue.assignees.length > 0 ? <People people={issue.assignees} /> : null}</SideItem>
      <SideItem title="Labels">
        {issue.labels.length > 0 ? (
          <Pills>
            {issue.labels.map((label) => (
              <Pill {...label} />
            ))}
          </Pills>
        ) : null}
      </SideItem>
      <SideItem title="Type">{issue.type ? <Pill {...issue.type} /> : null}</SideItem>
      <SideItem title="Fields">
        {issue.fields.length > 0 ? (
          <Pills>
            {issue.fields.map((field) => (
              <Pill {...field} />
            ))}
          </Pills>
        ) : null}
      </SideItem>
      <SideItem title="Projects">
        {issue.projects.length > 0
          ? issue.projects.map((project) => (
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
      <SideItem title="Milestone">{issue.milestone}</SideItem>
      <SideItem title="Parent">{issue.parent ? <LinkedList items={[issue.parent]} /> : null}</SideItem>
      <SideItem title="Blocked by">
        {issue.blockedBy.length > 0 ? <LinkedList items={issue.blockedBy} /> : null}
      </SideItem>
      <SideItem title="Blocking">{issue.blocking.length > 0 ? <LinkedList items={issue.blocking} /> : null}</SideItem>
      <SideItem title="Related">{issue.related.length > 0 ? <LinkedList items={issue.related} /> : null}</SideItem>
      <SideItem title="Development">
        {issue.pullRequests.length + issue.branches.length > 0 ? (
          <>
            <LinkedList items={issue.pullRequests} />
            {issue.branches.map((branch) => (
              <code>{branch}</code>
            ))}
          </>
        ) : null}
      </SideItem>
      <SideItem title="Notifications">{issue.subscription ? words(issue.subscription) : null}</SideItem>
      <SideItem title="Participants">
        {issue.participants.length > 0 ? (
          <span>
            {issue.participants.map((person) => (
              <Avatar src={person.avatarUrl} name={person.login} size="small" />
            ))}
          </span>
        ) : null}
      </SideItem>
    </>
  );
}

export function IssuePage({ issue, viewer, path }: { issue: Issue; viewer: Viewer; path: string }) {
  const state = issue.stateReason && issue.state === "CLOSED" ? words(issue.stateReason) : words(issue.state);
  return (
    <Layout title={`${issue.title} · ${issue.repository} #${issue.number}`} viewer={viewer} path={path} width="wide">
      <header class="issue-head">
        <h1 class="issue-title">
          {issue.title} <span class="issue-number">#{issue.number}</span>
        </h1>
        <div class="issue-about">
          <span class="issue-state">
            <State {...issue} />
            {issue.state === "CLOSED" ? `Closed: ${state}` : "Open"}
          </span>
          {issue.status ? <Pill text={issue.status} field="Status" /> : null}
          {issue.locked ? <Pill text="Locked" quiet /> : null}
          {issue.pinned ? <Pill text="Pinned" quiet /> : null}
          <span>
            {issue.organization}/{issue.repository} · opened by {issue.author?.login ?? "ghost"} on{" "}
            <time datetime={issue.createdAt}>{day(issue.createdAt)}</time> · {issue.commentCount}{" "}
            {issue.commentCount === 1 ? "comment" : "comments"}
          </span>
          <a href={issue.url} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
        </div>
      </header>
      <WithSide side={<Side issue={issue} />}>
        <section class="panel">
          <div class="comment-head">
            {issue.author ? <Avatar src={issue.author.avatarUrl} size="small" /> : null}
            <strong>{issue.author?.login ?? "ghost"}</strong>
            <time datetime={issue.createdAt}>{day(issue.createdAt)}</time>
          </div>
          <Prose html={issue.bodyHTML} />
          {issue.reactions.length > 0 ? (
            <div class="reactions">
              {issue.reactions.map((reaction) => (
                <Pill text={`${REACTIONS[reaction.content] ?? reaction.content} ${reaction.count}`} quiet />
              ))}
            </div>
          ) : null}
        </section>
        {issue.subIssues.length > 0 ? (
          <Panel title="Sub-issues" count={issue.subIssues.length}>
            {issue.subIssuesSummary ? (
              <div class="prose">
                <Progress
                  completed={issue.subIssuesSummary.completed}
                  total={issue.subIssuesSummary.total}
                  percent={issue.subIssuesSummary.percentCompleted}
                />
              </div>
            ) : null}
            <div class="prose">
              <LinkedList items={issue.subIssues} />
            </div>
          </Panel>
        ) : null}
        {issue.artifacts.length > 0 ? (
          <Panel title="Artifacts" count={issue.artifacts.length}>
            {issue.artifacts.map((artifact) => (
              <ArtifactEntry artifact={artifact} />
            ))}
          </Panel>
        ) : null}
        {issue.comments.map((comment) => (
          <CommentPanel comment={comment} />
        ))}
      </WithSide>
    </Layout>
  );
}
