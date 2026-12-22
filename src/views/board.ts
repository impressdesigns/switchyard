import { html, raw } from "hono/html";
import type { Board, Card, Column } from "../github/projects";

const STYLE = `
:root { color-scheme: light dark; --bg: #f6f8fa; --panel: #fff; --line: #d1d9e0; --text: #1f2328; --muted: #59636e; }
@media (prefers-color-scheme: dark) { :root { --bg: #010409; --panel: #0d1117; --line: #3d444d; --text: #f0f6fc; --muted: #9198a1; } }
* { box-sizing: border-box; }
body { margin: 0; font: 14px/1.4 system-ui, sans-serif; background: var(--bg); color: var(--text); }
header { padding: 12px 16px; border-bottom: 1px solid var(--line); background: var(--panel); display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.account { display: flex; align-items: center; gap: 8px; color: inherit; }
.account img { width: 20px; height: 20px; border-radius: 50%; }
.account button { font: inherit; color: inherit; background: none; border: 1px solid var(--line); border-radius: 6px; padding: 2px 8px; cursor: pointer; }
h1 { margin: 0; font-size: 16px; }
main { display: flex; gap: 12px; padding: 16px; overflow-x: auto; align-items: flex-start; min-height: calc(100vh - 50px); }
.column { flex: 0 0 300px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px; }
.column.over { outline: 2px solid #0969da; }
.column h2 { margin: 4px 4px 8px; font-size: 14px; display: flex; gap: 6px; align-items: center; }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--dot); }
.count { color: var(--muted); font-weight: normal; }
.card { background: var(--bg); border: 1px solid var(--line); border-radius: 6px; padding: 8px; margin-bottom: 8px; cursor: grab; }
.card.busy { opacity: .5; }
.card a { color: inherit; text-decoration: none; font-weight: 600; }
.card a:hover { text-decoration: underline; }
.meta { color: var(--muted); font-size: 12px; margin-bottom: 2px; }
.labels { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.label { font-size: 11px; padding: 0 6px; border-radius: 10px; border: 1px solid var(--line); }
.people { float: right; }
.people img { width: 18px; height: 18px; border-radius: 50%; margin-left: 2px; vertical-align: middle; }
#error { display: none; margin: 12px 16px 0; padding: 8px 12px; border: 1px solid #cf222e; border-radius: 6px; }
`;

const DOT: Record<string, string> = {
  BLUE: "#0969da", GRAY: "#818b98", GREEN: "#1a7f37", ORANGE: "#bc4c00",
  PINK: "#bf3989", PURPLE: "#8250df", RED: "#cf222e", YELLOW: "#9a6700",
};

const SCRIPT = `
let dragged;
const error = document.getElementById("error");
document.addEventListener("dragstart", (event) => { dragged = event.target.closest(".card"); });
for (const column of document.querySelectorAll(".column")) {
  column.addEventListener("dragover", (event) => { event.preventDefault(); column.classList.add("over"); });
  column.addEventListener("dragleave", () => column.classList.remove("over"));
  column.addEventListener("drop", async (event) => {
    event.preventDefault();
    column.classList.remove("over");
    const card = dragged;
    const from = card && card.parentElement;
    const to = column.querySelector(".cards");
    if (!card || from === to) return;
    to.prepend(card);
    card.classList.add("busy");
    error.style.display = "none";
    const response = await fetch("/items/" + card.dataset.item + "/move", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: document.body.dataset.project, fieldId: document.body.dataset.field, optionId: column.dataset.option }),
    }).catch(() => undefined);
    card.classList.remove("busy");
    if (!response || !response.ok) {
      from.prepend(card);
      error.textContent = response && response.status === 401
        ? "Sign in with GitHub to move cards. The card is back where it was."
        : "GitHub did not accept the move. The card is back where it was.";
      error.style.display = "block";
    }
    for (const each of document.querySelectorAll(".column")) {
      each.querySelector(".count").textContent = each.querySelectorAll(".card").length;
    }
  });
}
`;

function card(item: Card) {
  const reference = [item.repository, item.number === undefined ? undefined : `#${item.number}`].filter(Boolean).join(" ");
  return html`<article class="card" draggable="true" data-item="${item.itemId}">
    <div class="meta">
      <span class="people">${item.assignees.map((user) => html`<img src="${user.avatarUrl}" alt="${user.login}" title="${user.login}" />`)}</span>
      ${reference || "Draft"}
    </div>
    ${item.url ? html`<a href="${item.url}">${item.title}</a>` : html`<strong>${item.title}</strong>`}
    ${item.labels.length > 0
      ? html`<div class="labels">${item.labels.map((label) => html`<span class="label">${label.name}</span>`)}</div>`
      : ""}
  </article>`;
}

function column(entry: Column) {
  return html`<section class="column" data-option="${entry.optionId}" style="--dot: ${DOT[entry.color] ?? DOT.GRAY}">
    <h2><span class="dot"></span>${entry.name} <span class="count">${entry.cards.length}</span></h2>
    <div class="cards">${entry.cards.map(card)}</div>
  </section>`;
}

export interface Viewer {
  /** Whether this deployment has GitHub sign-in set up. */
  signInOffered: boolean;
  person?: { login: string; avatarUrl: string };
}

function account(viewer: Viewer) {
  if (!viewer.signInOffered) return "";
  if (!viewer.person) return html`<a class="account" href="/auth/github/login">Sign in with GitHub</a>`;
  return html`<form class="account" method="post" action="/auth/logout">
    <img src="${viewer.person.avatarUrl}" alt="" />${viewer.person.login}
    <button type="submit">Sign out</button>
  </form>`;
}

export function boardPage(board: Board, viewer: Viewer) {
  const title = board.title;
  // A column for cards with no value only earns its place when it has cards.
  const columns = board.columns.filter((entry) => entry.optionId !== "" || entry.cards.length > 0);
  return html`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <style>${raw(STYLE)}</style>
  </head>
  <body data-project="${board.projectId}" data-field="${board.field.id}">
    <header><h1>${title}</h1>${account(viewer)}</header>
    <div id="error" role="alert"></div>
    <main>${columns.map(column)}</main>
    <script>${raw(SCRIPT)}</script>
  </body>
</html>`;
}
