// Tables wider than their place scroll sideways (`.table-wrap`), and long ones in a chart
// also down. While one has something to scroll it is a stop for the Tab key with a name, so
// the arrow keys move it (docs/design/visual-design.md, "Accessibility"); one that fits is not.

import { pageLang } from "../lib/i18n/client";

/** What a scrolling table is called: its caption, else the heading or summary before it. */
export function tableName(wrap: Element): string {
  const words = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, " ").trim() ?? "";
  const caption = words(wrap.querySelector("caption"));
  if (caption) return caption;
  for (let around: Element | null = wrap; around; around = around.parentElement)
    for (let e = around.previousElementSibling; e; e = e.previousElementSibling)
      if (e.matches("h2, h3, h4, summary")) return words(e);
  return pageLang().t("common.table");
}

export function initScrollTables(): void {
  if (!document.querySelector(".table-wrap, [data-chart], [data-compare]")) return;
  const update = (wrap: Element) => {
    const scrolls = wrap.scrollWidth > wrap.clientWidth || wrap.scrollHeight > wrap.clientHeight;
    if (scrolls) {
      wrap.setAttribute("tabindex", "0");
      wrap.setAttribute("role", "group");
      wrap.setAttribute("aria-label", tableName(wrap));
    } else if (wrap !== document.activeElement) {
      for (const name of ["tabindex", "role", "aria-label"]) wrap.removeAttribute(name);
    }
  };
  // Also tells when a closed "Show as table" opens, as its table then gets a size.
  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const wrap = target.closest(".table-wrap");
      if (wrap) update(wrap);
    }
  });
  const watched = new WeakSet<Element>();
  const watch = () => {
    for (const wrap of document.querySelectorAll(".table-wrap")) {
      if (watched.has(wrap)) continue;
      watched.add(wrap);
      sizes.observe(wrap);
      const table = wrap.querySelector("table");
      if (table) sizes.observe(table);
    }
  };
  watch();
  // A new reference period draws a country page's charts again, tables included.
  new MutationObserver(watch).observe(document.querySelector("main") ?? document.body, {
    childList: true,
    subtree: true,
  });
}
