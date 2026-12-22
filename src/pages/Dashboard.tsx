import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel, PanelGrid } from "../components/Panel";
import { Pill } from "../components/Pill";
import { Row, Rows } from "../components/Rows";
import type { ProjectSummary } from "../github/projects";
import type { Work, WorkList } from "../github/work";

function WorkPanel({ title, list, empty }: { title: string; list?: WorkList; empty: string }) {
  if (!list) return null;
  return (
    <Panel
      title={title}
      count={list.total}
      action={list.total > list.items.length ? { label: "See all on GitHub", href: list.url } : undefined}
    >
      {list.items.length === 0 ? (
        <Empty>{empty}</Empty>
      ) : (
        <Rows>
          {list.items.map((item) => (
            <Row
              title={item.title}
              href={item.url}
              badge={item.isDraft ? <Pill text="Draft" quiet /> : null}
              about={
                <>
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
  organization: string;
  projects: ProjectSummary[];
  work: Work;
  viewer: Viewer;
}

export function DashboardPage({ organization, projects, work, viewer }: DashboardProps) {
  const open = projects.filter((project) => !project.closed);
  return (
    <Layout title={organization} organization={organization} viewer={viewer} width="wide">
      <PanelGrid>
        <Panel
          title="Projects"
          count={open.length}
          action={{ label: "All projects", href: `/orgs/${organization}/projects` }}
        >
          {open.length === 0 ? (
            <Empty>There are no open projects you can see in {organization}.</Empty>
          ) : (
            <Rows>
              {open.map((project) => (
                <Row
                  title={project.title}
                  href={`/orgs/${organization}/projects/${project.number}`}
                  about={`${project.items} ${project.items === 1 ? "item" : "items"}${project.description ? ` · ${project.description}` : ""}`}
                />
              ))}
            </Rows>
          )}
        </Panel>
        <WorkPanel
          title="Waiting on your review"
          list={work.reviewRequested}
          empty="Nobody is waiting on your review."
        />
        <WorkPanel title="Assigned to you" list={work.assigned} empty="Nothing open is assigned to you." />
        <WorkPanel title="Open pull requests" list={work.pullRequests} empty="There are no open pull requests." />
      </PanelGrid>
    </Layout>
  );
}
