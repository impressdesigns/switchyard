// @ts-check
// Changing a field's value from its cell in a project's table. The page is
// read again once GitHub has the change, so it shows what GitHub holds.

const editNotice = document.getElementById("notice");

/** @param {string} [message] */
function say(message) {
  if (!editNotice) return;
  editNotice.textContent = message ?? "";
  editNotice.style.display = message ? "block" : "none";
}

/**
 * @typedef {{ kind: string, iteration?: boolean, issueField?: string, options: { id: string, name: string }[] }} Edit
 */

/**
 * @param {HTMLTableCellElement} cell
 * @param {HTMLElement} heading
 */
function open(cell, heading) {
  /** @type {Edit} */
  const edit = JSON.parse(heading.dataset.edit ?? "{}");
  const row = cell.closest("tr");
  const was = cell.innerHTML;
  const before = cell.dataset.value ?? "";
  /** @type {HTMLSelectElement | HTMLInputElement} */
  let control;
  if (edit.kind === "single") {
    control = document.createElement("select");
    for (const option of [{ id: "", name: "None" }, ...edit.options]) {
      const choice = document.createElement("option");
      choice.value = option.id;
      choice.textContent = option.name;
      choice.selected = option.id === before;
      control.append(choice);
    }
  } else {
    control = document.createElement("input");
    control.type = edit.kind;
    if (edit.kind === "number") control.step = "any";
    control.value = before;
  }
  control.className = "field";
  cell.classList.add("editing");
  cell.replaceChildren(control);
  control.focus();

  let done = false;
  const close = () => {
    done = true;
    cell.classList.remove("editing", "busy");
    cell.innerHTML = was;
  };
  const save = async () => {
    if (done) return;
    if (control.value === before) return close();
    done = true;
    cell.classList.add("busy");
    say();
    const response = await fetch(`/items/${row?.dataset.item}/field`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: document.body.dataset.project,
        fieldId: edit.issueField ?? heading.dataset.field,
        issue: edit.issueField ? row?.dataset.content : undefined,
        kind: edit.kind,
        iteration: edit.iteration === true,
        value: control.value,
      }),
    }).catch(() => undefined);
    if (response?.ok) return location.reload();
    close();
    say("GitHub did not accept the change.");
  };
  control.addEventListener("change", save);
  control.addEventListener("blur", save);
  control.addEventListener("keydown", (event) => {
    if (!(event instanceof KeyboardEvent)) return;
    if (event.key === "Escape") close();
    if (event.key === "Enter") save();
  });
}

document.addEventListener("click", (event) => {
  const cell = event.target instanceof Element ? event.target.closest("td.item-table-editable") : null;
  if (!(cell instanceof HTMLTableCellElement) || cell.classList.contains("editing")) return;
  const heading = cell.closest("table")?.querySelectorAll("thead th")[cell.cellIndex];
  if (heading instanceof HTMLElement && heading.dataset.edit) open(cell, heading);
});
