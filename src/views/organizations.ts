import { html } from "hono/html";
import type { Organization } from "../github/organizations";
import { layout, type Viewer } from "./layout";

const STYLE = `
main { width: 100%; max-width: 720px; margin: 0 auto; padding: 24px 16px; overflow-y: auto; }
h2 { font-size: 16px; margin: 0 0 12px; }
input { width: 100%; margin-bottom: 12px; padding: 6px 10px; font: inherit; color: inherit; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
.list { list-style: none; margin: 0; padding: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; }
.list li + li { border-top: 1px solid var(--line); }
.list a { display: flex; align-items: center; gap: 12px; padding: 10px 16px; color: inherit; font-weight: 600; text-decoration: none; }
.list a:hover { color: var(--accent); }
.list img { width: 24px; height: 24px; border-radius: 6px; }
.empty { color: var(--muted); }
`;

const SCRIPT = `
const filter = document.getElementById("filter");
if (filter) filter.addEventListener("input", () => {
  const wanted = filter.value.trim().toLowerCase();
  for (const row of document.querySelectorAll(".list li")) row.hidden = !row.dataset.name.includes(wanted);
});
`;

export function organizationsPage(organizations: Organization[], viewer: Viewer) {
  return layout({
    title: "Organizations · Switchyard",
    viewer,
    style: STYLE,
    script: SCRIPT,
    content: html`<main>
      <h2>Organizations</h2>
      ${organizations.length > 8 ? html`<input id="filter" type="search" placeholder="Find an organization" aria-label="Find an organization" autofocus />` : ""}
      ${organizations.length === 0
        ? html`<p class="empty">The app is not installed on any organization you belong to.</p>`
        : html`<ul class="list">
            ${organizations.map(
              (organization) => html`<li data-name="${organization.login.toLowerCase()}">
                <a href="/orgs/${organization.login}"><img src="${organization.avatarUrl}" alt="" />${organization.login}</a>
              </li>`,
            )}
          </ul>`}
    </main>`,
  });
}
