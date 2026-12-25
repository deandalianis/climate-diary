// The readout of the country charts (docs/design/country-charts.md, "Readout"): pointing
// at a chart, or moving through it with the arrow keys, shows that year's values. The
// text is the year's row of the chart's table, so the readout and the table never differ.
// The charts themselves are SVG drawn at build time; this adds only the cursor line.

import { pageLang } from "../lib/i18n/client";
import type { Lang } from "../lib/i18n/lang";

const SVG_NS = "http://www.w3.org/2000/svg";

function numbers(text: string | undefined): [number, number] | null {
  const [a, b] = (text ?? "").split(",").map(Number);
  return a !== undefined && b !== undefined && Number.isFinite(a) && Number.isFinite(b)
    ? [a, b]
    : null;
}

/** The year nearest to `x` on a drawing whose first and last year fall at `xs`. */
export function yearAtX(x: number, xs: [number, number], first: number, last: number): number {
  if (last === first) return first;
  const year = first + ((x - xs[0]) / (xs[1] - xs[0])) * (last - first);
  return Math.min(Math.max(Math.round(year), first), last);
}

/** The x of `year` on a drawing whose first and last year fall at `xs`. */
export function xOfYear(year: number, xs: [number, number], first: number, last: number): number {
  return last === first ? xs[0] : xs[0] + ((year - first) / (last - first)) * (xs[1] - xs[0]);
}

function text(element: Element): string {
  return (element.textContent ?? "").replaceAll(/\s+/g, " ").trim();
}

/**
 * A row of a chart's table as one line: "1997: Value 15.23 °C, Against 1991–2020
 * −0.93 °C, Stations 24". Empty cells ("–") are left out; a cell across several columns
 * (why a year is not shown) is read without a header.
 */
export function readoutOf(l: Lang, row: HTMLTableRowElement, headers: readonly string[]): string {
  const [year, ...cells] = [...row.children];
  const parts: string[] = [];
  let column = 1;
  for (const cell of cells) {
    const value = text(cell);
    const span = Number(cell.getAttribute("colspan") ?? 1);
    if (value !== "" && value !== "–") {
      parts.push(span > 1 ? value : `${headers[column] ?? ""} ${value}`.trim());
    }
    column += span;
  }
  return l.t("page.readout", { year: year ? text(year) : "", values: parts.join(", ") });
}

function setUp(l: Lang, plot: HTMLElement): void {
  const figure = plot.closest("figure");
  const readout = figure?.querySelector<HTMLElement>(".chart-readout");
  if (!figure || !readout) return;
  const first = Number(plot.dataset.first);
  const last = Number(plot.dataset.last);
  if (!Number.isInteger(first) || !Number.isInteger(last)) return;

  // The chart's first table is the one of its years; each row starts with the year.
  const table = figure.querySelector("table");
  const headers = [...(table?.querySelectorAll("thead th") ?? [])].map((th) => text(th));
  const rows = new Map<number, string>();
  for (const row of table?.querySelectorAll<HTMLTableRowElement>("tbody tr") ?? []) {
    const year = Number(row.firstElementChild?.textContent);
    // A row for several years without a value has no one year to show it at.
    if (Number.isInteger(year)) rows.set(year, readoutOf(l, row, headers));
  }

  const drawings = [...plot.querySelectorAll<SVGSVGElement>("svg.chart-svg")].flatMap((svg) => {
    const size = svg.classList.contains("chart-narrow") ? "narrow" : "wide";
    const xs = numbers(plot.dataset[`${size}X`]);
    const ys = numbers(plot.dataset[`${size}Y`]);
    if (!xs || !ys) return [];
    const cursor = document.createElementNS(SVG_NS, "line");
    cursor.setAttribute("class", "c-cursor");
    cursor.setAttribute("y1", String(ys[0]));
    cursor.setAttribute("y2", String(ys[1]));
    cursor.setAttribute("visibility", "hidden");
    svg.append(cursor);
    return [{ svg, xs, cursor }];
  });
  if (drawings.length === 0) return;

  const prompt = l.t("page.prompt");
  readout.hidden = false;
  readout.textContent = prompt;
  plot.tabIndex = 0;
  plot.setAttribute("role", "group");
  plot.setAttribute("aria-roledescription", l.t("page.roleDescription"));
  plot.setAttribute(
    "aria-label",
    `${figure.querySelector("figcaption :is(h2, h3, h4)")?.textContent ?? l.t("page.chart")}`,
  );

  let current: number | null = null;
  const show = (year: number | null) => {
    // Rewrite the live region only when the year changes, so a screen reader is not
    // interrupted on every pointer move.
    if (year === current && year !== null) return;
    current = year;
    for (const d of drawings) {
      if (year === null) {
        d.cursor.setAttribute("visibility", "hidden");
        continue;
      }
      const x = String(xOfYear(year, d.xs, first, last));
      d.cursor.setAttribute("x1", x);
      d.cursor.setAttribute("x2", x);
      d.cursor.setAttribute("visibility", "visible");
    }
    // Values keep their width from year to year; the sentence before them is plain text.
    readout.classList.toggle("num", year !== null);
    readout.textContent =
      year === null ? prompt : (rows.get(year) ?? l.t("page.readoutNone", { year }));
  };

  const point = (event: PointerEvent) => {
    const d = drawings.find((v) => v.svg.getBoundingClientRect().width > 0);
    if (!d) return;
    const box = d.svg.getBoundingClientRect();
    const width = d.svg.viewBox.baseVal.width || box.width;
    const x = ((event.clientX - box.left) / box.width) * width;
    show(yearAtX(x, d.xs, first, last));
  };
  // A tap gives no move, so a press shows its year too.
  plot.addEventListener("pointermove", point);
  plot.addEventListener("pointerdown", point);
  // A touch leaves the chart as soon as the finger lifts, before the chart takes focus;
  // only a mouse leaving clears the year.
  plot.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse" && document.activeElement !== plot) show(null);
  });
  plot.addEventListener("blur", () => show(null));
  plot.addEventListener("focus", () => show(current ?? last));
  plot.addEventListener("keydown", (event) => {
    const year = current ?? last;
    const step = event.shiftKey ? 10 : 1;
    const next =
      event.key === "ArrowLeft"
        ? year - step
        : event.key === "ArrowRight"
          ? year + step
          : event.key === "Home"
            ? first
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    show(Math.min(Math.max(next, first), last));
  });
}

/** Adds the readout to every chart on the page that does not have it yet. */
export function initChartReadouts(): void {
  const plots = document.querySelectorAll<HTMLElement>("[data-chart]:not([data-ready])");
  for (const plot of plots) {
    plot.dataset.ready = "";
    setUp(pageLang(), plot);
  }
}
