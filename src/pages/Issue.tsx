import { Avatar } from "../components/Avatar";
import { ChooseMany, ChooseOne, EditForm, FieldEditor } from "../components/Editors";
import { Layout, type Viewer } from "../components/Layout";
import { Panel } from "../components/Panel";
import { Pill, Pills } from "../components/Pill";
import { Progress } from "../components/Progress";
import { Prose } from "../components/Prose";
import { SideItem, WithSide } from "../components/Side";
import { State } from "../components/State";
import { Act, Reactions, Timeline, Write } from "../components/Timeline";
import type { Editing } from "../github/issue-editing";
import type { Artifact, Issue, Linked } from "../github/issues";
import type { Person } from "../github/projects";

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

function Side({ issue, editing, path }: { issue: Issue; editing: Editing; path: string }) {
  const action = `${path}/edit`;
  const hidden = { issue: issue.id };
  return (
    <>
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
        {issue.assignees.length > 0 ? <People people={issue.assignees} /> : null}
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
        {issue.labels.length > 0 ? (
          <Pills>
            {issue.labels.map((label) => (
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
              <ChooseOne name="id" label="Status" clearable={false} {...editing.status} />
            </EditForm>
          ) : null
        }
      >
        {issue.status}
      </SideItem>
      <SideItem
        title="Type"
        edit={
          editing.type ? (
            <EditForm action={action} what="type" hidden={hidden}>
              <ChooseOne name="id" label="Type" {...editing.type} />
            </EditForm>
          ) : null
        }
      >
        {issue.type ? <Pill {...issue.type} /> : null}
      </SideItem>
      <SideItem
        title="Fields"
        edit={
          editing.fields && editing.fields.length > 0 ? (
            <EditForm action={action} what="fields" hidden={hidden}>
              {editing.fields.map((field) => (
                <FieldEditor field={field} />
              ))}
            </EditForm>
          ) : null
        }
      >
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
      {editing.projects
        .filter((project) => project.fields.length > 0)
        .map((project) => (
          <SideItem
            title={`${project.title} fields`}
            edit={
              <EditForm action={action} what="project" hidden={{ project: project.projectId, item: project.itemId }}>
                {project.fields.map((field) => (
                  <FieldEditor field={field} />
                ))}
              </EditForm>
            }
          >
            {project.fields.filter((field) => field.current.length > 0).length} of {project.fields.length} set
          </SideItem>
        ))}
      <SideItem
        title="Milestone"
        edit={
          editing.milestone ? (
            <EditForm action={action} what="milestone" hidden={hidden}>
              <ChooseOne name="id" label="Milestone" {...editing.milestone} />
            </EditForm>
          ) : null
        }
      >
        {issue.milestone}
      </SideItem>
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
      <SideItem title="Notifications">
        {issue.subscription ? words(issue.subscription) : null}
        {issue.can.subscribe ? (
          <Act
            action={action}
            what="subscribe"
            values={{ ...hidden, state: issue.subscription === "SUBSCRIBED" ? "UNSUBSCRIBED" : "SUBSCRIBED" }}
            label={issue.subscription === "SUBSCRIBED" ? "Unsubscribe" : "Subscribe"}
          />
        ) : null}
      </SideItem>
      {issue.can.close || issue.can.reopen ? (
        <SideItem title="Conversation">
          {issue.locked ? "Locked" : "Open to comments"}
          <Act
            action={action}
            what={issue.locked ? "unlock" : "lock"}
            values={hidden}
            label={issue.locked ? "Unlock" : "Lock"}
          />
        </SideItem>
      ) : null}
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

interface IssuePageProps {
  issue: Issue;
  editing: Editing;
  viewer: Viewer;
  path: string;
}

export function IssuePage({ issue, editing, viewer, path }: IssuePageProps) {
  const state = issue.stateReason && issue.state === "CLOSED" ? words(issue.stateReason) : words(issue.state);
  const action = `${path}/edit`;
  const hidden = { issue: issue.id };
  return (
    <Layout title={`${issue.title} · ${issue.repository} #${issue.number}`} viewer={viewer} path={path} width="wide">
      <header class="issue-head">
        <h1 class="issue-title">
          {issue.title} <span class="issue-number">#{issue.number}</span>
        </h1>
        {issue.can.update ? (
          <details class="issue-edit">
            <summary>Edit title</summary>
            <form class="write" method="post" action={action}>
              <input type="hidden" name="what" value="title" />
              <input type="hidden" name="issue" value={issue.id} />
              <input class="field" name="title" value={issue.title} aria-label="Title" required />
              <button class="button" type="submit">
                Save
              </button>
            </form>
          </details>
        ) : null}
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
      <WithSide side={<Side issue={issue} editing={editing} path={path} />}>
        <section class="panel">
          <div class="comment-head">
            {issue.author ? <Avatar src={issue.author.avatarUrl} size="small" /> : null}
            <strong>{issue.author?.login ?? "ghost"}</strong>
            <time datetime={issue.createdAt}>{day(issue.createdAt)}</time>
            {issue.can.update ? (
              <details class="more more-end">
                <summary class="button" title="Change the description">
                  …
                </summary>
                <div class="more-items">
                  <Write action={action} what="body" values={hidden} body={issue.body} label="Save" optional />
                </div>
              </details>
            ) : null}
          </div>
          <Prose html={issue.bodyHTML} />
          <Reactions action={action} subject={issue.id} reactions={issue.reactions} can={issue.can.react} />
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
        <Timeline items={issue.timeline} action={action} />
        <section class="panel">
          <Write action={action} what="comment" values={hidden} label="Comment" />
          <div class="write-row">
            {issue.state === "OPEN" && issue.can.close ? (
              <>
                <Act
                  action={action}
                  what="close"
                  values={{ ...hidden, reason: "COMPLETED" }}
                  label="Close as completed"
                />
                <Act
                  action={action}
                  what="close"
                  values={{ ...hidden, reason: "NOT_PLANNED" }}
                  label="Close as not planned"
                />
              </>
            ) : null}
            {issue.state === "CLOSED" && issue.can.reopen ? (
              <Act action={action} what="reopen" values={hidden} label="Reopen" />
            ) : null}
          </div>
        </section>
      </WithSide>
    </Layout>
  );
}
