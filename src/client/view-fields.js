// @ts-check
// Which fields a board's cards show. The choice is this browser's own, kept
// per view of a project.

const viewKey = `switchyard.view.${document.body.dataset.project}.${document.body.dataset.view}`;

/** @type {Record<string, boolean>} */
let view = {};
try {
  view = JSON.parse(localStorage.getItem(viewKey) ?? "{}") || {};
} catch {
  // Storage is unavailable or holds something else: start from the defaults.
}

/**
 * @param {string} field
 * @param {boolean} shown
 */
function show(field, shown) {
  for (const each of document.querySelectorAll("[data-f]")) {
    if (each instanceof HTMLElement && each.dataset.f === field) each.hidden = !shown;
  }
}

for (const toggle of document.querySelectorAll("[data-field-toggle]")) {
  if (!(toggle instanceof HTMLInputElement)) continue;
  const field = toggle.dataset.fieldToggle ?? "";
  const saved = view[field];
  if (typeof saved === "boolean") toggle.checked = saved;
  show(field, toggle.checked);
  toggle.addEventListener("change", () => {
    view[field] = toggle.checked;
    show(field, toggle.checked);
    try {
      localStorage.setItem(viewKey, JSON.stringify(view));
    } catch {
      // The choice then lasts only for this page.
    }
  });
}

// A menu closes when something outside it is clicked.
document.addEventListener("click", (event) => {
  for (const menu of document.querySelectorAll("details.menu")) {
    if (menu instanceof HTMLDetailsElement && menu.open && event.target instanceof Node && !menu.contains(event.target))
      menu.open = false;
  }
});
