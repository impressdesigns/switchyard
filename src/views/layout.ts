import { html, raw } from "hono/html";
import type { HtmlEscapedString } from "hono/utils/html";

export type Markup = HtmlEscapedString | Promise<HtmlEscapedString> | string;

export interface Viewer {
  /** Whether this deployment has GitHub sign-in set up. */
  signInOffered: boolean;
  person?: { login: string; avatarUrl: string };
}

/** GitHub's mark, from Octicons. */
export const GITHUB_MARK = html`<svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true">
  <path
    d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"
  />
</svg>`;

export const BASE_STYLE = `
:root { color-scheme: light dark; --bg: #f6f8fa; --panel: #fff; --line: #d1d9e0; --text: #1f2328; --muted: #59636e; --accent: #0969da; }
@media (prefers-color-scheme: dark) { :root { --bg: #010409; --panel: #0d1117; --line: #3d444d; --text: #f0f6fc; --muted: #9198a1; --accent: #4493f8; } }
* { box-sizing: border-box; }
html, body { height: 100%; }
body { margin: 0; font: 14px/1.4 system-ui, sans-serif; background: var(--bg); color: var(--text); display: flex; flex-direction: column; }
[hidden] { display: none !important; }
header { padding: 0 16px; min-height: 48px; border-bottom: 1px solid var(--line); background: var(--panel); display: flex; align-items: center; gap: 20px; }
header a { color: inherit; text-decoration: none; }
.brand { font-weight: 600; font-size: 16px; }
.organization { font-weight: 600; }
.organization::before { content: "/"; color: var(--muted); font-weight: normal; margin-right: 20px; }
.organization:hover { color: var(--accent); }
nav { display: flex; gap: 4px; align-self: stretch; }
nav a { display: flex; align-items: center; padding: 0 10px; color: var(--muted); border-bottom: 2px solid transparent; }
nav a:hover { color: var(--text); }
nav a[aria-current] { color: var(--text); border-bottom-color: #fd8c73; font-weight: 600; }
h1 { margin: 0; font-size: 14px; font-weight: 600; }
h1::before { content: "/"; color: var(--muted); font-weight: normal; margin-right: 20px; }
.tools { margin-left: auto; display: flex; align-items: center; gap: 16px; }
.quiet { color: var(--muted); }
.quiet:hover { color: var(--text); }
.account { display: flex; align-items: center; gap: 8px; color: inherit; }
.account img { width: 20px; height: 20px; border-radius: 50%; }
.account button { font: inherit; color: inherit; background: none; border: 1px solid var(--line); border-radius: 6px; padding: 2px 8px; cursor: pointer; }
`;

/** The sections of the site, in the order the navigation lists them. */
const SECTIONS = [{ name: "Projects", path: "/projects" }] as const;
export type Section = (typeof SECTIONS)[number]["name"];

function account(viewer: Viewer) {
  if (!viewer.signInOffered) return "";
  if (!viewer.person) return html`<a class="account" href="/auth/github/login">Sign in with GitHub</a>`;
  return html`<form class="account" method="post" action="/auth/logout">
    <a class="account" href="/session" title="Your session"><img src="${viewer.person.avatarUrl}" alt="" />${viewer.person.login}</a>
    <button type="submit">Sign out</button>
  </form>`;
}

export interface Page {
  title: string;
  /** The organization the page is about. Without one, the page has no navigation. */
  organization?: string;
  /** The section of the navigation this page belongs to, if any. */
  section?: Section;
  viewer: Viewer;
  /** Shown after the navigation, as the name of what is open. */
  heading?: string;
  style?: string;
  /** Controls for this page, placed before the account. */
  tools?: Markup;
  /** Attributes for the body element, already escaped. */
  body?: Markup;
  content: Markup;
  script?: string;
}

export function layout(page: Page) {
  return html`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${page.title}</title>
    <style>${raw(BASE_STYLE)}${raw(page.style ?? "")}</style>
  </head>
  <body ${page.body ?? ""}>
    <header>
      <a class="brand" href="/">Switchyard</a>
      ${page.organization
        ? html`<a class="organization" href="/orgs" title="Switch organization">${page.organization}</a>
            <nav>
              ${SECTIONS.map(
                (section) =>
                  html`<a href="/orgs/${page.organization}${section.path}" ${section.name === page.section ? raw('aria-current="page"') : ""}>${section.name}</a>`,
              )}
            </nav>`
        : ""}
      ${page.heading ? html`<h1>${page.heading}</h1>` : ""}
      <span class="tools">${page.tools ?? ""}<a class="quiet" href="/status">Status</a>${account(page.viewer)}</span>
    </header>
    ${page.content}
    ${page.script ? html`<script>${raw(page.script)}</script>` : ""}
  </body>
</html>`;
}
