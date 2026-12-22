import { html, raw } from "hono/html";
import type { Board, Card, Column, Pill, Reference } from "../github/projects";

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
html, body { height: 100%; }
body { display: flex; flex-direction: column; }
main { flex: 1; min-height: 0; display: flex; gap: 12px; padding: 16px; overflow-x: auto; align-items: flex-start; }
.column { flex: 0 0 320px; max-height: 100%; display: flex; flex-direction: column; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px 0 0; }
.column.over { outline: 2px solid #0969da; }
.column h2 { margin: 4px 12px 0; font-size: 14px; display: flex; gap: 6px; align-items: center; }
.column p { margin: 4px 12px 0; color: var(--muted); font-size: 13px; }
.cards { flex: 1; min-height: 40px; overflow-y: auto; padding: 8px; scrollbar-width: thin; }
.dot { flex: none; width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--dot); }
.count { color: var(--muted); font-weight: normal; }
.card { background: var(--bg); border: 1px solid var(--line); border-radius: 6px; padding: 8px; margin-bottom: 8px; cursor: grab; }
.card.busy { opacity: .5; }
.card a { color: inherit; text-decoration: none; }
.card a:hover { text-decoration: underline; }
.card .title { font-weight: 600; }
.meta { color: var(--muted); font-size: 12px; margin-bottom: 2px; }
.state { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; background: var(--state); }
.pills { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.pill { font-size: 12px; padding: 0 7px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--pill, var(--line)) 60%, transparent); background: color-mix(in srgb, var(--pill, transparent) 15%, transparent); color: color-mix(in srgb, var(--pill, var(--text)) 70%, var(--text)); }
.pills:not(:has(.pill:not([hidden]))) { display: none; }
.tools { display: flex; align-items: center; gap: 16px; }
.view { position: relative; }
.view summary { list-style: none; cursor: pointer; border: 1px solid var(--line); border-radius: 6px; padding: 2px 10px; }
.view summary::-webkit-details-marker { display: none; }
.view .menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 1; min-width: 220px; max-height: 70vh; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; padding: 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; box-shadow: 0 8px 24px rgba(0, 0, 0, .25); }
.view label { display: flex; align-items: center; gap: 8px; white-space: nowrap; cursor: pointer; }
[hidden] { display: none !important; }
.line { color: var(--muted); font-size: 12px; margin-top: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.progress { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 12px; margin-top: 6px; }
.progress .bar { flex: 1; height: 6px; border-radius: 3px; background: var(--line); overflow: hidden; }
.progress .bar span { display: block; height: 100%; background: #8250df; }
.people { float: right; }
.people img { width: 18px; height: 18px; border-radius: 50%; margin-left: 2px; vertical-align: middle; }
.people .reviewer { outline: 1px dashed var(--muted); outline-offset: 1px; }
#error { display: none; margin: 12px 16px 0; padding: 8px 12px; border: 1px solid #cf222e; border-radius: 6px; }
`;

const DOT: Record<string, string> = {
  BLUE: "#0969da", GRAY: "#818b98", GREEN: "#1a7f37", ORANGE: "#bc4c00",
  PINK: "#bf3989", PURPLE: "#8250df", RED: "#cf222e", YELLOW: "#9a6700",
};

const SCRIPT = `
// Which fields show is this browser's own choice, kept per project.
const viewKey = "switchyard.view." + document.body.dataset.project;
let view = {};
try { view = JSON.parse(localStorage.getItem(viewKey)) || {}; } catch {}
function show(field, shown) {
  for (const each of document.querySelectorAll("[data-f]")) if (each.dataset.f === field) each.hidden = !shown;
}
for (const toggle of document.querySelectorAll("[data-field-toggle]")) {
  const field = toggle.dataset.fieldToggle;
  if (typeof view[field] === "boolean") toggle.checked = view[field];
  show(field, toggle.checked);
  toggle.addEventListener("change", () => {
    view[field] = toggle.checked;
    show(field, toggle.checked);
    try { localStorage.setItem(viewKey, JSON.stringify(view)); } catch {}
  });
}
document.addEventListener("click", (event) => {
  const menu = document.querySelector(".view");
  if (menu.open && !menu.contains(event.target)) menu.open = false;
});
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

const STATE: Record<string, string> = { OPEN: "#1a7f37", CLOSED: "#8250df", MERGED: "#8250df", NOT_PLANNED: "#818b98", DRAFT: "#818b98" };

/** A named color of GitHub's, or a label's hex color, as CSS. */
function css(color: string | undefined): string | undefined {
  if (!color) return undefined;
  return /^[0-9a-fA-F]{6}$/.test(color) ? `#${color}` : DOT[color.toUpperCase()];
}

function pill(entry: Pill, field: string) {
  const color = css(entry.color);
  return html`<span class="pill" data-f="${field}" title="${field}" style="${color ? `--pill: ${color}` : ""}">${entry.text}</span>`;
}

function day(instant: string): string {
  return instant.slice(0, 10);
}

function state(of: { state?: string; stateReason?: string; isDraft?: boolean }) {
  if (!of.state) return "";
  const name = of.isDraft && of.state === "OPEN" ? "DRAFT" : of.stateReason === "NOT_PLANNED" ? "NOT_PLANNED" : of.state;
  return html`<span class="state" title="${name.toLowerCase().replace("_", " ")}" style="--state: ${STATE[name] ?? STATE.DRAFT}"></span>`;
}

function reference(to: Reference) {
  return html`<a href="${to.url}" title="${to.title}">${state(to)}${[to.repository, `#${to.number}`].filter(Boolean).join(" ")}</a>`;
}

function card(item: Card, status: Column, statusField: string) {
  const name = item.number === undefined ? "" : `#${item.number}`;
  return html`<article class="card" draggable="true" data-item="${item.itemId}">
    <div class="meta">
      <span class="people"
        >${item.reviewers.map(
          (user) => html`<img class="reviewer" data-f="Reviewers" src="${user.avatarUrl}" alt="${user.login}" title="Review requested: ${user.login}" />`,
        )}${item.assignees.map((user) => html`<img data-f="Assignees" src="${user.avatarUrl}" alt="${user.login}" title="${user.login}" />`)}</span
      >
      ${state(item)}${item.repository ? html`<span data-f="Repository">${item.repository} </span>` : ""}${name || (item.repository ? "" : "Draft")}
    </div>
    ${item.url ? html`<a class="title" href="${item.url}">${item.title}</a>` : html`<span class="title">${item.title}</span>`}
    <div class="pills">
      ${status.optionId ? pill({ text: status.name, color: status.color }, statusField) : ""}${item.type ? pill(item.type, "Type") : ""}${item.fields.map((entry) =>
        pill(entry, entry.field ?? ""),
      )}${item.labels.map((entry) => pill(entry, "Labels"))}
    </div>
    ${item.milestone ? html`<div class="line" data-f="Milestone">Milestone: ${item.milestone}</div>` : ""}
    ${item.parent ? html`<div class="line" data-f="Parent issue">Parent: ${reference(item.parent)} ${item.parent.title}</div>` : ""}
    ${item.pullRequests.length > 0
      ? html`<div class="line" data-f="Linked pull requests">Pull requests: ${item.pullRequests.map((each) => html`${reference(each)} `)}</div>`
      : ""}
    ${item.createdAt ? html`<div class="line" data-f="Created">Created: ${day(item.createdAt)}</div>` : ""}
    ${item.updatedAt ? html`<div class="line" data-f="Updated">Updated: ${day(item.updatedAt)}</div>` : ""}
    ${item.closedAt ? html`<div class="line" data-f="Closed">Closed: ${day(item.closedAt)}</div>` : ""}
    ${item.subIssues
      ? html`<div class="progress" data-f="Sub-issues progress">
          ${item.subIssues.completed} / ${item.subIssues.total}
          <div class="bar"><span style="width: ${item.subIssues.percentCompleted}%"></span></div>
          ${item.subIssues.percentCompleted}%
        </div>`
      : ""}
  </article>`;
}

function column(entry: Column, statusField: string) {
  return html`<section class="column" data-option="${entry.optionId}" style="--dot: ${DOT[entry.color] ?? DOT.GRAY}">
    <h2><span class="dot"></span>${entry.name} <span class="count">${entry.cards.length}</span></h2>
    ${entry.description ? html`<p>${entry.description}</p>` : ""}
    <div class="cards">${entry.cards.map((item) => card(item, entry, statusField))}</div>
  </section>`;
}

// Fields every card can carry, in the order the View menu lists them. Those
// in HIDDEN_AT_FIRST start switched off, as they do on GitHub's own boards.
const BUILT_IN = ["Assignees", "Labels", "Linked pull requests", "Reviewers", "Repository", "Milestone", "Type", "Parent issue", "Sub-issues progress", "Created", "Updated", "Closed"];
const HIDDEN_AT_FIRST = new Set(["Created", "Updated", "Closed"]);

/** Every field the View menu offers: the board's own, the built-in ones, then whatever the cards carry. */
function viewFields(board: Board): { name: string; shown: boolean }[] {
  const names = new Set([board.field.name, ...BUILT_IN]);
  for (const entry of board.columns) for (const item of entry.cards) for (const value of item.fields) if (value.field) names.add(value.field);
  return [...names].map((name) => ({ name, shown: name !== board.field.name && !HIDDEN_AT_FIRST.has(name) }));
}

function viewMenu(board: Board) {
  return html`<details class="view">
    <summary>View</summary>
    <div class="menu">
      <strong>Fields</strong>
      ${viewFields(board).map(
        (field) => html`<label><input type="checkbox" data-field-toggle="${field.name}" ${field.shown ? "checked" : ""} /> ${field.name}</label>`,
      )}
    </div>
  </details>`;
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
    <header><h1>${title}</h1><span class="tools">${viewMenu(board)}${account(viewer)}</span></header>
    <div id="error" role="alert"></div>
    <main>${columns.map((entry) => column(entry, board.field.name))}</main>
    <script>${raw(SCRIPT)}</script>
  </body>
</html>`;
}
