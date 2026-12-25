// The section bar of a country page (docs/design/country-pages.md, "The top"): marks the
// link of the section in view with aria-current, and keeps that link in sight when the
// bar scrolls sideways on a phone. The links themselves work without this.

/**
 * The section in view: the last one whose top has passed `line`, the bar's lower edge
 * (with a little room), or the first where none has.
 */
export function currentSection(tops: readonly number[], line: number): number {
  let current = 0;
  tops.forEach((top, i) => {
    if (top <= line) current = i;
  });
  return current;
}

/** The sides of the bar that hide some of its links, for the fade: "before after". */
export function hiddenSides(scrolled: number, shown: number, whole: number): string {
  const sides: string[] = [];
  // A pixel of play: a browser may stop a fraction short of the end.
  if (scrolled > 1) sides.push("before");
  if (scrolled + shown < whole - 1) sides.push("after");
  return sides.join(" ");
}

export function initSectionBar(): void {
  const bar = document.querySelector<HTMLElement>("[data-section-bar]");
  const list = bar?.querySelector<HTMLElement>("[data-section-list]");
  if (!bar || !list) return;
  const fade = () => {
    const sides = hiddenSides(list.scrollLeft, list.clientWidth, list.scrollWidth);
    if (sides) list.dataset["more"] = sides;
    else delete list.dataset["more"];
  };
  list.addEventListener("scroll", fade, { passive: true });
  new ResizeObserver(fade).observe(list);
  const links = [...bar.querySelectorAll<HTMLAnchorElement>("a[href^='#']")];
  const sections = links.map((a) => document.getElementById(a.hash.slice(1)));
  if (sections.some((s) => s === null)) return;
  let marked = -1;
  let queued = false;

  const update = () => {
    queued = false;
    const line = bar.getBoundingClientRect().bottom + 16;
    const tops = sections.map((s) => s!.getBoundingClientRect().top);
    // Before the first section, nothing is marked; at the end of the page, the last
    // sections cannot scroll up to the bar, so the last one is.
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    const index = end ? links.length - 1 : tops[0]! > line ? -1 : currentSection(tops, line);
    if (index === marked) return;
    links[marked]?.removeAttribute("aria-current");
    marked = index;
    const link = links[index];
    if (!link) return;
    link.setAttribute("aria-current", "location");
    const from = link.getBoundingClientRect().left - list.getBoundingClientRect().left;
    const left = list.scrollLeft + from - list.clientWidth / 2 + link.offsetWidth / 2;
    list.scrollTo({ left: Math.max(0, left) });
  };

  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  // A link the bar cuts off is shown whole when the keyboard reaches it; browsers leave a
  // link that is partly in view where it is. It clears the fade too, 2rem wide.
  bar.addEventListener("focusin", (event) => {
    const link = event.target as HTMLElement;
    const box = list.getBoundingClientRect();
    const { left, right } = link.getBoundingClientRect();
    const clear = 2 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (left < box.left + clear) list.scrollBy({ left: left - box.left - clear });
    else if (right > box.right - clear) list.scrollBy({ left: right - box.right + clear });
  });
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  update();
}
