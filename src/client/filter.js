// @ts-check
// Narrows a list of rows to those whose name holds what was typed.

const filter = document.getElementById("filter");
if (filter instanceof HTMLInputElement) {
  filter.addEventListener("input", () => {
    const wanted = filter.value.trim().toLowerCase();
    for (const row of document.querySelectorAll("[data-name]")) {
      if (row instanceof HTMLElement) row.hidden = !(row.dataset.name ?? "").includes(wanted);
    }
  });
}
