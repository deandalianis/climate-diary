// The section bar of a country page (docs/design/country-pages.md, "The top"): marks the
// link of the section in view with aria-current, keeps that link in sight when the bar
// scrolls sideways, and works the arrows that scroll it. The links work without this.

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

/** The sides of the bar that hide some of its links, for the fade and arrows: "before after". */
export function hiddenSides(scrolled: number, shown: number, whole: number): string {
  const sides: string[] = [];
  // A pixel of play: a browser may stop a fraction short of the end.
  if (scrolled > 1) sides.push("before");
  if (scrolled + shown < whole - 1) sides.push("after");
  return sides.join(" ");
}

/**
 * How far an arrow scrolls: what is shown less the room `covered` at both sides, so that no
 * link is jumped over, and at least half of what is shown on a very narrow bar.
 */
export function arrowStep(shown: number, covered: number): number {
  return Math.max(shown - 2 * covered, shown / 2);
}

export function initSectionBar(): void {
  const bar = document.querySelector<HTMLElement>("[data-section-bar]");
  const list = bar?.querySelector<HTMLElement>("[data-section-list]");
  if (!bar || !list) return;
  const arrows = [...bar.querySelectorAll<HTMLButtonElement>("[data-section-arrow]")];
  // The room an arrow and the fade beside it take at a side of the list: 4rem.
  const covered = () => 4 * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const fade = () => {
    const sides = hiddenSides(list.scrollLeft, list.clientWidth, list.scrollWidth);
    if (sides) list.dataset["more"] = sides;
    else delete list.dataset["more"];
    for (const arrow of arrows) {
      arrow.hidden = !sides.split(" ").includes(arrow.dataset["sectionArrow"]!);
    }
  };
  for (const arrow of arrows) {
    const way = arrow.dataset["sectionArrow"] === "before" ? -1 : 1;
    arrow.addEventListener("click", () => {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      list.scrollBy({
        left: way * arrowStep(list.clientWidth, covered()),
        behavior: still ? "auto" : "smooth",
      });
    });
  }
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
  // link that is partly in view where it is. It clears the arrow and the fade too. Only the
  // keyboard: a pointer focuses what it presses, and moving the bar then would move a link
  // from under it, or add to an arrow's own step.
  list.addEventListener("focusin", (event) => {
    const link = event.target as HTMLElement;
    if (!link.matches(":focus-visible")) return;
    const box = list.getBoundingClientRect();
    const { left, right } = link.getBoundingClientRect();
    const clear = covered();
    const fromStart = left - box.left - clear;
    // A link too wide for the room between the arrows keeps its start in view.
    if (fromStart < 0) list.scrollBy({ left: fromStart });
    else if (right > box.right - clear) {
      list.scrollBy({ left: Math.min(right - box.right + clear, fromStart) });
    }
  });
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  update();
}
