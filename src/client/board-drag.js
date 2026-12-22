// @ts-check
// Dragging a card to another column, which changes the project's field on
// GitHub. The card goes back where it was when GitHub refuses.

/** @type {HTMLElement | null} */
let dragged = null;
const notice = document.getElementById("notice");

/** @param {string} [message] */
function tell(message) {
  if (!notice) return;
  notice.textContent = message ?? "";
  notice.style.display = message ? "block" : "none";
}

document.addEventListener("dragstart", (event) => {
  dragged = event.target instanceof Element ? event.target.closest(".card") : null;
});

for (const column of document.querySelectorAll(".column")) {
  if (!(column instanceof HTMLElement)) continue;
  column.addEventListener("dragover", (event) => {
    event.preventDefault();
    column.classList.add("over");
  });
  column.addEventListener("dragleave", () => column.classList.remove("over"));
  column.addEventListener("drop", async (event) => {
    event.preventDefault();
    column.classList.remove("over");
    const card = dragged;
    const from = card?.parentElement;
    const to = column.querySelector(".column-cards");
    if (!card || !from || !to || from === to) return;

    to.prepend(card);
    card.classList.add("busy");
    tell();
    const response = await fetch(`/items/${card.dataset.item}/field`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: document.body.dataset.project,
        fieldId: document.body.dataset.field,
        kind: "single",
        value: column.dataset.option,
        iteration: document.body.dataset.iteration === "true",
      }),
    }).catch(() => undefined);
    card.classList.remove("busy");

    if (!response?.ok) {
      from.prepend(card);
      tell(
        response?.status === 401
          ? "Sign in with GitHub to move cards. The card is back where it was."
          : "GitHub did not accept the move. The card is back where it was.",
      );
    }
    for (const each of document.querySelectorAll(".column")) {
      const count = each.querySelector(".column-count");
      if (count) count.textContent = String(each.querySelectorAll(".card").length);
    }
  });
}
