import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel, PanelRow } from "../components/Panel";
import { Pill } from "../components/Pill";
import { Row, Rows } from "../components/Rows";
import { State } from "../components/State";
import { issuePath, type OrganizationProjects, pullPath } from "../github/projects";
import type { Work, WorkList } from "../github/work";
import { listPath } from "./List";

interface WorkPanelProps {
  title: string;
  list?: WorkList;
  empty: string;
  /** The whole list, on its own page. */
  all: string;
  /** Whether rows name their organization, which they need when there are several. */
  several: boolean;
}

function WorkPanel({ title, list, empty, all, several }: WorkPanelProps) {
  if (!list) return null;
  return (
    <Panel title={title} count={list.total} action={{ label: "All", href: all }}>
      {list.items.length === 0 ? (
        <Empty>{empty}</Empty>
      ) : (
        <Rows>
          {list.items.map((item) => (
            <Row
              title={item.title}
              href={
                item.organization
                  ? (item.kind === "issue" ? issuePath : pullPath)(item.organization, item.repository, item.number)
                  : item.url
              }
              leading={<State state="OPEN" isDraft={item.isDraft} pull={item.kind !== "issue"} />}
              badge={item.isDraft ? <Pill text="Draft" quiet /> : null}
              about={
                <>
                  {several && item.organization ? `${item.organization}/` : ""}
                  {item.repository} #{item.number}
                  {item.author ? ` by ${item.author}` : ""} · updated{" "}
                  <time datetime={item.updatedAt}>{item.updatedAt.slice(0, 10)}</time>
                </>
              }
            />
          ))}
        </Rows>
      )}
    </Panel>
  );
}

interface DashboardProps {
  projects: OrganizationProjects[];
  work: Work;
  viewer: Viewer;
}

export function DashboardPage({ projects, work, viewer }: DashboardProps) {
  const several = projects.length > 1;
  const open = projects.flatMap((each) =>
    each.projects
      .filter((project) => !project.closed)
      .map((project) => ({ ...project, organization: each.organization })),
  );
  return (
    <Layout viewer={viewer} path="/" width="full">
      <PanelRow>
        <WorkPanel
          title="Waiting on your review"
          list={work.reviewRequested}
          empty="Nobody is waiting on your review."
          all={listPath("pull request", "is:open review-requested:@me")}
          several={several}
        />
        <WorkPanel
          title="Assigned to you"
          list={work.assigned}
          empty="Nothing open is assigned to you."
          all={listPath("issue", "is:open assignee:@me")}
          several={several}
        />
        <WorkPanel
          title="Open issues"
          list={work.issues}
          empty="There are no open issues."
          all={listPath("issue")}
          several={several}
        />
        <WorkPanel
          title="Open pull requests"
          list={work.pullRequests}
          empty="There are no open pull requests."
          all={listPath("pull request")}
          several={several}
        />
        <Panel title="Projects" count={open.length} action={{ label: "All projects", href: "/projects" }}>
          {open.length === 0 ? (
            <Empty>There are no open projects you can see.</Empty>
          ) : (
            <Rows>
              {open.map((project) => (
                <Row
                  title={project.title}
                  href={`/orgs/${project.organization}/projects/${project.number}`}
                  about={`${several ? `${project.organization} · ` : ""}${project.items} ${project.items === 1 ? "item" : "items"}${project.description ? ` · ${project.description}` : ""}`}
                />
              ))}
            </Rows>
          )}
        </Panel>
      </PanelRow>
    </Layout>
  );
}
