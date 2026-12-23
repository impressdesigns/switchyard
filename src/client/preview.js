// @ts-check
// Works the Write and Preview tabs over each Markdown box. Preview shows the text as GitHub renders it.

for (const box of document.querySelectorAll(".markdown-box")) {
  const text = box.querySelector("textarea");
  const shown = box.querySelector(".preview");
  const tabs = [...box.querySelectorAll("[data-tab]")];
  if (!text || !(shown instanceof HTMLElement)) continue;

  for (const tab of tabs) {
    if (!(tab instanceof HTMLElement)) continue;
    tab.addEventListener("click", async () => {
      const previewing = tab.dataset.tab === "preview";
      for (const each of tabs) each.setAttribute("aria-selected", String(each === tab));
      if (previewing) {
        const answer = await fetch("/preview", {
          method: "POST",
          body: new URLSearchParams({ text: text.value, repository: document.body.dataset.repository ?? "" }),
        });
        // GitHub sanitizes what it renders, as it does for every comment the page shows.
        if (answer.ok) shown.innerHTML = (await answer.text()) || "Nothing to preview";
        else shown.textContent = "The preview could not be made.";
      }
      shown.hidden = !previewing;
      text.hidden = previewing;
      if (!previewing) text.focus();
    });
  }
}
