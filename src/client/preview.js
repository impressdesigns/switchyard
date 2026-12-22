// @ts-check
// Gives each Markdown box a Preview button, which shows the text as GitHub renders it.

for (const box of document.querySelectorAll('textarea[aria-label="Markdown"]')) {
  if (!(box instanceof HTMLTextAreaElement)) continue;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button";
  button.textContent = "Preview";
  const shown = document.createElement("div");
  shown.className = "prose preview";
  shown.hidden = true;
  box.after(shown);
  shown.after(button);

  button.addEventListener("click", async () => {
    if (!shown.hidden) {
      shown.hidden = true;
      box.hidden = false;
      button.textContent = "Preview";
      return;
    }
    const answer = await fetch("/preview", {
      method: "POST",
      body: new URLSearchParams({ text: box.value, repository: document.body.dataset.repository ?? "" }),
    });
    // GitHub sanitizes what it renders, as it does for every comment the page shows.
    if (answer.ok) shown.innerHTML = await answer.text();
    else shown.textContent = "The preview could not be made.";
    shown.hidden = false;
    box.hidden = true;
    button.textContent = "Write";
  });
}
