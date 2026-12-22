import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel } from "../components/Panel";
import { Row, Rows } from "../components/Rows";
import type { ProjectSummary } from "../github/projects";

function ProjectRows({ organization, projects }: { organization: string; projects: ProjectSummary[] }) {
  return (
    <Rows>
      {projects.map((project) => (
        <Row
          title={project.title}
          href={`/orgs/${organization}/projects/${project.number}`}
          about={project.description || undefined}
          trailing={`${project.items} ${project.items === 1 ? "item" : "items"}`}
        />
      ))}
    </Rows>
  );
}

export function ProjectsPage({
  organization,
  projects,
  viewer,
}: {
  organization: string;
  projects: ProjectSummary[];
  viewer: Viewer;
}) {
  const open = projects.filter((project) => !project.closed);
  const closed = projects.filter((project) => project.closed);
  return (
    <Layout title="Projects" organization={organization} section="Projects" viewer={viewer}>
      <Panel title="Projects" count={open.length}>
        {open.length > 0 ? (
          <ProjectRows organization={organization} projects={open} />
        ) : (
          <Empty>There are no open projects you can see.</Empty>
        )}
      </Panel>
      {closed.length > 0 ? (
        <Panel title="Closed" count={closed.length}>
          <ProjectRows organization={organization} projects={closed} />
        </Panel>
      ) : null}
    </Layout>
  );
}
