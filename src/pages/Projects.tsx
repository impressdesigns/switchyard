import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel } from "../components/Panel";
import { Pill } from "../components/Pill";
import { Row, Rows } from "../components/Rows";
import type { OrganizationProjects } from "../github/projects";

/** Every project of the chosen organizations, a panel for each, open ones first. */
export function ProjectsPage({ projects, viewer }: { projects: OrganizationProjects[]; viewer: Viewer }) {
  return (
    <Layout title="Projects" section="Projects" viewer={viewer} path="/projects">
      {projects.map(({ organization, projects: list }) => {
        const sorted = [...list].sort((a, b) => Number(a.closed) - Number(b.closed));
        return (
          <Panel title={organization} count={list.length}>
            {sorted.length === 0 ? (
              <Empty>There are no projects you can see.</Empty>
            ) : (
              <Rows>
                {sorted.map((project) => (
                  <Row
                    title={project.title}
                    href={`/orgs/${organization}/projects/${project.number}`}
                    badge={project.closed ? <Pill text="Closed" quiet /> : null}
                    about={project.description || undefined}
                    trailing={`${project.items} ${project.items === 1 ? "item" : "items"}`}
                  />
                ))}
              </Rows>
            )}
          </Panel>
        );
      })}
    </Layout>
  );
}
