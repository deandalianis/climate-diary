// The commands of the "Use with AI" page (docs/design/use-with-ai.md): selected whole from
// the keyboard, as by a click, and copied with their button.

/** How long a button says that it copied. */
const SHOWN_MS = 2000;

export function initCommands(): void {
  for (const block of document.querySelectorAll<HTMLElement>("[data-command]")) {
    const command = block.querySelector("pre")!;
    const button = block.querySelector("button")!;
    const status = block.querySelector("[role=status]")!;
    const label = button.textContent;
    const select = () => getSelection()?.selectAllChildren(command);
    let timer: ReturnType<typeof setTimeout> | undefined;
    command.addEventListener("focus", select);
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(command.textContent.trim());
      } catch {
        // Not allowed: leave it selected, ready for the keys that copy.
        select();
        return;
      }
      const copied = button.dataset["copied"] ?? "";
      button.textContent = copied;
      status.textContent = copied;
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.textContent = label;
        status.textContent = "";
      }, SHOWN_MS);
    });
  }
}
