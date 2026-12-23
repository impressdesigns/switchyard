// @ts-check
// What the header's menus need past what the browser's popover does on its own.

// A form in a menu marked this way is sent when the menu closes, if a choice in it changed.
for (const form of document.querySelectorAll("form[data-submit-on-close]")) {
  const menu = form.closest("[popover]");
  if (!(form instanceof HTMLFormElement) || !menu) continue;
  menu.addEventListener("toggle", (event) => {
    if (!(event instanceof ToggleEvent) || event.newState !== "closed") return;
    const boxes = [...form.querySelectorAll("input[type=checkbox]")].filter((box) => box instanceof HTMLInputElement);
    if (boxes.some((box) => box.checked !== box.defaultChecked)) form.requestSubmit();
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
