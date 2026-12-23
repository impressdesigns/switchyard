// @ts-check
// Offers people by name while an @mention is typed in a Markdown box. The people are the page's own list.

const people = [...document.querySelectorAll("#mentionable option")].flatMap((option) =>
  option instanceof HTMLOptionElement ? [{ login: option.value, name: option.label }] : [],
);
const MOST = 8;

if (people.length > 0) {
  const menu = document.createElement("div");
  menu.className = "menu-items mentions";
  menu.popover = "manual";
  document.body.append(menu);
  /** @type {HTMLTextAreaElement | undefined} */
  let box;
  let chosen = 0;

  /** The @word being typed just before the caret, if there is one. */
  const typed = () => (box ? /(^|\s)@([A-Za-z0-9-]*)$/.exec(box.value.slice(0, box.selectionStart)) : null);

  const close = () => {
    if (menu.matches(":popover-open")) menu.hidePopover();
  };

  /** @param {string} login */
  const take = (login) => {
    const found = typed();
    if (!box || !found) return;
    const start = box.selectionStart - (found[2] ?? "").length;
    box.setRangeText(`${login} `, start, box.selectionStart, "end");
    close();
    box.focus();
  };

  const draw = () => {
    const found = typed();
    const word = found?.[2]?.toLowerCase();
    const matches =
      word === undefined
        ? []
        : people
            .filter((each) => each.login.toLowerCase().startsWith(word) || each.name.toLowerCase().includes(word))
            .slice(0, MOST);
    if (!box || matches.length === 0) return close();
    chosen = Math.min(chosen, matches.length - 1);
    menu.replaceChildren(
      ...matches.map((each, index) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "menu-item";
        row.dataset.login = each.login;
        row.setAttribute("aria-selected", String(index === chosen));
        const login = document.createElement("strong");
        login.textContent = each.login;
        row.append(login);
        if (each.name && each.name !== each.login) row.append(` ${each.name}`);
        // Keeps the caret in the box while a name is clicked.
        row.addEventListener("mousedown", (event) => event.preventDefault());
        row.addEventListener("click", () => take(each.login));
        return row;
      }),
    );
    const place = box.getBoundingClientRect();
    menu.style.left = `${place.left}px`;
    menu.style.top = `${Math.min(place.bottom, window.innerHeight - 8)}px`;
    if (!menu.matches(":popover-open")) menu.showPopover();
  };

  for (const each of document.querySelectorAll(".markdown-box textarea")) {
    if (!(each instanceof HTMLTextAreaElement)) continue;
    each.addEventListener("input", () => {
      box = each;
      chosen = 0;
      draw();
    });
    each.addEventListener("blur", close);
    each.addEventListener("keydown", (event) => {
      if (!menu.matches(":popover-open")) return;
      const rows = [...menu.querySelectorAll("button")];
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        chosen = (chosen + (event.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length;
        draw();
      } else if (event.key === "Enter" || event.key === "Tab") {
        take(rows[chosen]?.dataset.login ?? "");
      } else if (event.key === "Escape") {
        close();
      } else {
        return;
      }
      event.preventDefault();
    });
  }
}
