import { html } from "hono/html";
import type { ProjectSummary } from "../github/projects";
import { layout, type Viewer } from "./layout";

const STYLE = `
main { width: 100%; max-width: 900px; margin: 0 auto; padding: 24px 16px; overflow-y: auto; }
h2 { font-size: 16px; margin: 0 0 12px; }
h2:not(:first-child) { margin-top: 32px; color: var(--muted); }
.list { list-style: none; margin: 0; padding: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; }
.list li { padding: 12px 16px; display: flex; align-items: baseline; gap: 12px; }
.list li + li { border-top: 1px solid var(--line); }
.list a { color: var(--accent); font-weight: 600; text-decoration: none; }
.list a:hover { text-decoration: underline; }
.about { flex: 1; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.count { color: var(--muted); font-size: 12px; white-space: nowrap; }
.empty { color: var(--muted); }
`;

function list(organization: string, projects: ProjectSummary[]) {
  return html`<ul class="list">
    ${projects.map(
      (project) => html`<li>
        <a href="/orgs/${organization}/projects/${project.number}">${project.title}</a>
        <span class="about">${project.description}</span>
        <span class="count">${project.items} ${project.items === 1 ? "item" : "items"}</span>
      </li>`,
    )}
  </ul>`;
}

export function projectsPage(organization: string, projects: ProjectSummary[], viewer: Viewer) {
  const open = projects.filter((project) => !project.closed);
  const closed = projects.filter((project) => project.closed);
  return layout({
    title: "Projects · Switchyard",
    organization,
    section: "Projects",
    viewer,
    style: STYLE,
    content: html`<main>
      <h2>Projects</h2>
      ${open.length > 0 ? list(organization, open) : html`<p class="empty">There are no open projects you can see.</p>`}
      ${closed.length > 0 ? html`<h2>Closed</h2>${list(organization, closed)}` : ""}
    </main>`,
  });
}
