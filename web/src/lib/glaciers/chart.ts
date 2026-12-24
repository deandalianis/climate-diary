// The two drawings of a glacier page (docs/design/glaciers.md, "The pages"), made at build
// time with Observable Plot like the country charts (lib/charts/draw.ts). Gaps are shaded;
// a value open to change is hollow; a divided year is a triangle and a reconstructed one a
// square. Colours are in styles/chart.css and styles/glacier.css.
import * as Plot from "@observablehq/plot";
import { markup, SIZES, tickLabel, type Drawing, type Size } from "../charts/draw";
import type { Lang } from "../i18n/lang";
import type { YearRange } from "../years";
import { stretchSpan, type Glacier, type GlacierYear } from "./model";

const MARGIN = { top: 14, right: 14, bottom: 26, left: 52 } as const;

/** Whether a later version of the database can well change the value. */
export const isOpen = (y: GlacierYear) => y.status === "preliminary" || y.status === "recent";

const symbolOf = (y: GlacierYear) =>
  y.method === "spread" ? "triangle" : y.method === "reconstructed" ? "square" : "circle";

/** A point of the running total: `line` numbers the stretch it is joined within. */
export interface TotalPoint {
  year: number;
  y: number;
  line: number;
  /** The year's values; `null` for the point at zero before a stretch's first year. */
  of: GlacierYear | null;
}

/** The running total of each stretch that has one, each from zero. */
export function totalPoints(glacier: Glacier, years: readonly GlacierYear[]): TotalPoint[] {
  return glacier.stretches.flatMap((stretch, line) => {
    if (stretch.total === null) return [];
    const { first, last } = stretchSpan(stretch);
    const points: TotalPoint[] = years
      .filter((y) => y.year >= first && y.year <= last && y.total !== null)
      .map((y) => ({ year: y.year, y: y.total!, line, of: y }));
    return [{ year: first - 1, y: 0, line, of: null }, ...points];
  });
}

const gapRects = (gaps: readonly YearRange[], from: number, to: number) =>
  gaps
    .filter((g) => g.last >= from && g.first <= to)
    .map((g) => ({ x1: Math.max(g.first, from) - 0.5, x2: Math.min(g.last, to) + 0.5 }));

function plot(
  l: Lang,
  doc: Document,
  size: Size,
  domain: YearRange,
  marks: Plot.Markish[],
): { drawing: (first: number, last: number) => Drawing } {
  const { width, height, ticks } = SIZES[size];
  const drawn = Plot.plot({
    document: doc,
    width,
    height,
    marginTop: MARGIN.top,
    marginRight: MARGIN.right,
    marginBottom: MARGIN.bottom,
    marginLeft: MARGIN.left,
    x: {
      domain: [domain.first - 0.5, domain.last + 0.5],
      ticks,
      tickFormat: (d: number) => (Number.isInteger(d) ? String(d) : ""),
      label: null,
    },
    // The radius of a dot is in pixels, not scaled to the data.
    r: { type: "identity" },
    y: {
      grid: true,
      nice: true,
      ticks: size === "wide" ? 6 : 5,
      tickFormat: (d: number) => tickLabel(l, d, true),
      label: null,
    },
    marks,
  });
  const x = drawn.scale("x");
  if (!x?.apply) throw new Error("Plot gave no x scale");
  const svg = markup(drawn, size);
  return {
    drawing: (first, last) => ({
      svg,
      x: [x.apply(first) as number, x.apply(last) as number],
      y: [MARGIN.top, height - MARGIN.bottom],
    }),
  };
}

/** The dots of marked and other years: shape by how the value was made, hollow when open. */
function dots<T>(
  data: readonly T[],
  size: Size,
  year: (d: T) => GlacierYear,
  y: (d: T) => number,
  [filled, hollow]: readonly [string, string] = ["c-dot", "c-open"],
): Plot.Markish[] {
  const r = size === "wide" ? 3 : 2.5;
  return [[filled, false] as const, [hollow, true] as const].map(([className, open]) =>
    Plot.dot(
      data.filter((d) => isOpen(year(d)) === open),
      {
        x: (d: T) => year(d).year,
        y,
        r: (d: T) => (year(d).method ? r + 1 : r),
        symbol: (d: T) => symbolOf(year(d)),
        className,
      },
    ),
  );
}

/** The running total from `first` to `last`, the years its total covers. */
export function drawTotals(
  l: Lang,
  points: readonly TotalPoint[],
  gaps: readonly YearRange[],
  size: Size,
  doc: Document,
): { drawing: Drawing; first: number; last: number } {
  const measured = points.filter((p): p is TotalPoint & { of: GlacierYear } => p.of !== null);
  const first = Math.min(...measured.map((p) => p.year));
  const last = Math.max(...measured.map((p) => p.year));
  const domain = { first: Math.min(...points.map((p) => p.year)), last };
  const marks: Plot.Markish[] = [
    Plot.rect(gapRects(gaps, domain.first, domain.last), {
      x1: "x1",
      x2: "x2",
      className: "c-gap",
    }),
    Plot.ruleY([0], { className: "c-base" }),
    Plot.lineY(points, { x: "year", y: "y", z: "line", className: "c-line" }),
    ...dots(
      measured,
      size,
      (p) => p.of,
      (p) => p.y,
    ),
  ];
  return { drawing: plot(l, doc, size, domain, marks).drawing(first, last), first, last };
}

/** The yearly balances as bars, over every year from the first to the last. */
export function drawBalances(
  l: Lang,
  years: readonly GlacierYear[],
  gaps: readonly YearRange[],
  size: Size,
  doc: Document,
): Drawing {
  const domain = { first: years[0]!.year, last: years.at(-1)!.year };
  const shown = years.filter((y): y is GlacierYear & { balance: number } => y.balance !== null);
  const bars = (gain: boolean, open: boolean) =>
    Plot.rectY(
      shown.filter((y) => y.balance > 0 === gain && isOpen(y) === open),
      {
        x1: (y: GlacierYear) => y.year - 0.4,
        x2: (y: GlacierYear) => y.year + 0.4,
        y: "balance",
        className: `${gain ? "c-gain" : "c-loss"}${open ? " c-hollow" : ""}`,
      },
    );
  // A dot too where a bar alone would not say enough: none at zero, and a hollow one of a
  // few pixels looks solid.
  const marked = shown.filter((y) => y.method !== null || y.balance === 0 || isOpen(y));
  const marks: Plot.Markish[] = [
    Plot.rect(gapRects(gaps, domain.first, domain.last), {
      x1: "x1",
      x2: "x2",
      className: "c-gap",
    }),
    bars(false, false),
    bars(false, true),
    bars(true, false),
    bars(true, true),
    Plot.ruleY([0], { className: "c-base" }),
    ...dots(
      marked,
      size,
      (y) => y,
      (y) => y.balance!,
      // Apart from the bars they sit on.
      ["c-mark", "c-mark c-open"],
    ),
  ];
  return plot(l, doc, size, domain, marks).drawing(domain.first, domain.last);
}
