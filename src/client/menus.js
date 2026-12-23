// @ts-check
// What the menus and pickers need past what the browser's popover does on its own.

/** Whether anything in the form differs from how the page drew it. */
function changed(/** @type {HTMLFormElement} */ form) {
  return [...form.elements].some((control) => {
    if (!(control instanceof HTMLInputElement) || !control.name) return false;
    if (control.type === "checkbox" || control.type === "radio") return control.checked !== control.defaultChecked;
    return control.type !== "hidden" && control.value !== control.defaultValue;
  });
}

// A form marked this way has no button. It is sent when its menu closes with a
// choice changed, and at once when one of a set is picked.
for (const form of document.querySelectorAll("form[data-submit-on-close]")) {
  const menu = form.closest("[popover]");
  if (!(form instanceof HTMLFormElement) || !menu) continue;
  let sent = false;
  form.addEventListener("submit", () => {
    sent = true;
  });
  form.addEventListener("change", (event) => {
    if (event.target instanceof HTMLInputElement && event.target.type === "radio") form.requestSubmit();
  });
  menu.addEventListener("toggle", (event) => {
    if (event instanceof ToggleEvent && event.newState === "closed" && !sent && changed(form)) form.requestSubmit();
  });
}

// A box marked this way narrows the choices of its menu to those whose name holds what was typed.
for (const box of document.querySelectorAll("input[data-narrows]")) {
  if (!(box instanceof HTMLInputElement)) continue;
  box.addEventListener("input", () => {
    const wanted = box.value.trim().toLowerCase();
    for (const row of box.closest("[popover]")?.querySelectorAll("[data-name]") ?? []) {
      if (row instanceof HTMLElement) row.hidden = !(row.dataset.name ?? "").includes(wanted);
    }
  });
}

// A button marked this way opens the dialog it names, which asks before something is taken away.
for (const button of document.querySelectorAll("button[data-opens]")) {
  if (!(button instanceof HTMLButtonElement)) continue;
  button.addEventListener("click", () => {
    const dialog = document.getElementById(button.dataset.opens ?? "");
    if (dialog instanceof HTMLDialogElement) dialog.showModal();
  });
}

// A button marked this way swaps one part of the page for another, as Edit swaps a comment for its box.
for (const button of document.querySelectorAll("button[data-shows]")) {
  if (!(button instanceof HTMLButtonElement)) continue;
  button.addEventListener("click", () => {
    const shown = document.getElementById(button.dataset.shows ?? "");
    const hidden = document.getElementById(button.dataset.hides ?? "");
    if (!shown || !hidden) return;
    hidden.hidden = true;
    shown.hidden = false;
    const menu = button.closest("[popover]");
    if (menu instanceof HTMLElement) menu.hidePopover();
    const first = shown.querySelector("textarea, input:not([type=hidden])");
    if (first instanceof HTMLElement) first.focus();
  });
}

// A browser without anchor positioning is told where each menu hangs.
if (!CSS.supports("anchor-name: --menu")) {
  for (const menu of document.querySelectorAll(".menu-items[popover]")) {
    if (!(menu instanceof HTMLElement)) continue;
    menu.addEventListener("beforetoggle", () => {
      const button = document.querySelector(`[popovertarget="${menu.id}"]`);
      if (!button) return;
      const box = button.getBoundingClientRect();
      menu.style.top = `${box.bottom + 4}px`;
      if (menu.classList.contains("menu-items-left")) menu.style.left = `${box.left}px`;
      else menu.style.right = `${document.documentElement.clientWidth - box.right}px`;
    });
  }
}
