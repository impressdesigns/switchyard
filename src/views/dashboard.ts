import { html } from "hono/html";
import type { ProjectSummary } from "../github/projects";
import type { Work, WorkList } from "../github/work";
import { layout, type Viewer } from "./layout";

const STYLE = `
main { width: 100%; padding: 24px 16px; overflow-y: auto; }
.grid { max-width: 1200px; margin: 0 auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; align-items: start; }
.panel { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; min-width: 0; }
.panel h2 { margin: 0; padding: 12px 16px; font-size: 14px; display: flex; align-items: baseline; gap: 8px; border-bottom: 1px solid var(--line); }
.panel h2 .total { color: var(--muted); font-weight: normal; }
.panel h2 a { margin-left: auto; font-weight: normal; font-size: 12px; color: var(--accent); text-decoration: none; }
.panel ul { list-style: none; margin: 0; padding: 0; }
.panel li { padding: 8px 16px; }
.panel li + li { border-top: 1px solid var(--line); }
.panel li > a { color: inherit; font-weight: 600; text-decoration: none; }
.panel li > a:hover { color: var(--accent); }
.about { color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.empty { padding: 16px; color: var(--muted); }
.draft { font-size: 11px; padding: 0 6px; border: 1px solid var(--line); border-radius: 10px; color: var(--muted); margin-left: 4px; }
`;

function workPanel(title: string, list: WorkList | undefined, empty: string) {
  if (!list) return "";
  return html`<section class="panel">
    <h2>${title} <span class="total">${list.total}</span>${list.total > list.items.length ? html`<a href="${list.url}">See all on GitHub</a>` : ""}</h2>
    ${list.items.length === 0
      ? html`<div class="empty">${empty}</div>`
      : html`<ul>
          ${list.items.map(
            (item) => html`<li>
              <a href="${item.url}">${item.title}</a>${item.isDraft ? html`<span class="draft">Draft</span>` : ""}
              <div class="about">${item.repository} #${item.number}${item.author ? ` by ${item.author}` : ""} · updated <time datetime="${item.updatedAt}">${item.updatedAt.slice(0, 10)}</time></div>
            </li>`,
          )}
        </ul>`}
  </section>`;
}

export function dashboardPage(organization: string, projects: ProjectSummary[], work: Work, viewer: Viewer) {
  const open = projects.filter((project) => !project.closed);
  return layout({
    title: `${organization} · Switchyard`,
    organization,
    viewer,
    style: STYLE,
    content: html`<main>
      <div class="grid">
        <section class="panel">
          <h2>Projects <span class="total">${open.length}</span><a href="/orgs/${organization}/projects">All projects</a></h2>
          ${open.length === 0
            ? html`<div class="empty">There are no open projects you can see in ${organization}.</div>`
            : html`<ul>
                ${open.map(
                  (project) => html`<li>
                    <a href="/orgs/${organization}/projects/${project.number}">${project.title}</a>
                    <div class="about">${project.items} ${project.items === 1 ? "item" : "items"}${project.description ? ` · ${project.description}` : ""}</div>
                  </li>`,
                )}
              </ul>`}
        </section>
        ${workPanel("Waiting on your review", work.reviewRequested, "Nobody is waiting on your review.")}
        ${workPanel("Assigned to you", work.assigned, "Nothing open is assigned to you.")}
        ${workPanel("Open pull requests", work.pullRequests, "There are no open pull requests.")}
      </div>
    </main>`,
  });
}
