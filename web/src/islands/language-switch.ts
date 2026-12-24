// The language switch (components/LanguageSwitch.astro): a link takes the page's query and
// fragment along, so the map's year or a comparison is kept; the open list closes with
// Escape and with a press or a focus elsewhere.

/** The address of a page in another language, with what the reader chose on this one. */
export function keepingState(href: string, from: { search: string; hash: string }): string {
  return `${href.replace(/[?#].*$/, "")}${from.search}${from.hash}`;
}

export function initLanguageSwitches(): void {
  for (const root of document.querySelectorAll<HTMLElement>("[data-languages]")) {
    // As late as can be: scripts change the address without leaving the page.
    const update = (event: Event) => {
      const link = (event.target as Element).closest("a");
      if (link) link.href = keepingState(link.getAttribute("href") ?? "", location);
    };
    for (const type of ["pointerdown", "focusin", "click"]) root.addEventListener(type, update);

    if (!(root instanceof HTMLDetailsElement)) continue;
    const outside = (target: EventTarget | null) =>
      target instanceof Node && !root.contains(target);
    root.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !root.open) return;
      event.preventDefault();
      root.open = false;
      root.querySelector("summary")?.focus();
    });
    root.addEventListener("focusout", (event) => {
      if (outside(event.relatedTarget)) root.open = false;
    });
    document.addEventListener("pointerdown", (event) => {
      if (outside(event.target)) root.open = false;
    });
  }
}
