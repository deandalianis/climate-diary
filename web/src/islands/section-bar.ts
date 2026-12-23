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

export function initSectionBar(): void {
  const bar = document.querySelector<HTMLElement>("[data-section-bar]");
  if (!bar) return;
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
    const left = link.offsetLeft - bar.clientWidth / 2 + link.offsetWidth / 2;
    bar.scrollTo({ left: Math.max(0, left) });
  };

  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  // A link the bar cuts off is shown whole when the keyboard reaches it; browsers leave a
  // link that is partly in view where it is.
  bar.addEventListener("focusin", (event) => {
    const link = event.target as HTMLElement;
    const box = bar.getBoundingClientRect();
    const { left, right } = link.getBoundingClientRect();
    if (left < box.left) bar.scrollBy({ left: left - box.left });
    else if (right > box.right) bar.scrollBy({ left: right - box.right });
  });
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  update();
}
