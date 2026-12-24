// The projections chart of a country page (docs/design/country-projections.md, "The
// chart"): the observed years, a gap, then a column per 20-year period with a bar per
// scenario. The axis counts years left of the gap and periods right of it, so the two
// never run into each other. Drawn at build time; src/styles/chart.css colours it.
import * as Plot from "@observablehq/plot";
import type { Lang } from "../i18n/lang";
import type { Bar, Observed, ProjectionsModel } from "../projections";
import { document, markup, tickLabel, type Size } from "./render";

const MARGIN = { top: 28, right: 8, left: 44 } as const;

/** Widths as shares of the observed years, per size. */
const LAYOUT = {
  wide: { column: 0.2, gap: 0.07, bottom: 26, yearTicks: 6 },
  narrow: { column: 0.26, gap: 0.08, bottom: 38, yearTicks: 3 },
} as const;

/** In a column: how far a bar sits from the middle, and half its width and its tick's. */
const SPACING = 0.3;
const BAR = 0.1;
const TICK = 0.115; // under half of SPACING, so the ticks of a column stay apart

interface Axis {
  domain: [number, number];
  /** The middle of each period's column. */
  columns: number[];
  /** The width of a column. */
  column: number;
  yearTicks: number[];
}

function axis(observed: Observed | null, periods: number, size: Size): Axis {
  const layout = LAYOUT[size];
  if (!observed) {
    const columns = Array.from({ length: periods }, (_, i) => i + 0.5);
    return { domain: [0, periods], columns, column: 1, yearTicks: [] };
  }
  const { first, last } = observed;
  const span = last - first + 1;
  const column = span * layout.column;
  const start = last + 0.5 + span * layout.gap;
  const columns = Array.from({ length: periods }, (_, i) => start + column * (i + 0.5));
  const step = [10, 20, 25, 50, 100].find((s) => span / s <= layout.yearTicks) ?? 100;
  const yearTicks: number[] = [];
  for (let year = Math.ceil(first / step) * step; year <= last; year += step) yearTicks.push(year);
  return { domain: [first - 0.5, start + column * periods], columns, column, yearTicks };
}

/**
 * The projections chart's two drawings. It spans the page's column, not one of two, so
 * its wide drawing is wider than a country chart's.
 */
export const PROJECTION_SIZES = {
  wide: { width: 760, height: 300 },
  narrow: { width: 380, height: 260 },
} as const satisfies Record<Size, { width: number; height: number }>;

/** The chart at one size, as SVG markup. */
export function drawProjections(l: Lang, model: ProjectionsModel, size: Size): string {
  const { observed, scenarios, periods } = model;
  const { width, height } = PROJECTION_SIZES[size];
  const { domain, columns, column, yearTicks } = axis(observed, periods.length, size);
  const marks: Plot.Markish[] = [Plot.ruleY([0], { className: "c-base" })];
  if (observed) {
    if (observed.trend) {
      const points = observed.trend.points;
      marks.push(
        Plot.areaY(points, { x: "year", y1: "low", y2: "high", className: "c-trend-range" }),
        Plot.lineY(points, { x: "year", y: "y", className: "c-trend" }),
      );
    }
    marks.push(
      Plot.lineY(observed.points, { x: "year", y: "y", className: "c-line" }),
      Plot.dot(observed.points, {
        x: "year",
        y: "y",
        r: size === "wide" ? 2 : 1.5,
        className: "c-dot",
      }),
    );
  }
  scenarios.forEach((scenario, s) => {
    const centre = (i: number) => columns[i]! + (s - (scenarios.length - 1) / 2) * SPACING * column;
    marks.push(
      Plot.rect(scenario.bars, {
        x1: (_: Bar, i: number) => centre(i) - BAR * column,
        x2: (_: Bar, i: number) => centre(i) + BAR * column,
        y1: "low",
        y2: "high",
        title: "label",
        className: `c-proj c-${scenario.id}`,
      }),
      // The median tick over a halo of the background, so it stands out from every bar.
      ...["c-halo", "c-median"].map((className) =>
        Plot.ruleY(scenario.bars, {
          x1: (_: Bar, i: number) => centre(i) - TICK * column,
          x2: (_: Bar, i: number) => centre(i) + TICK * column,
          y: "median",
          className,
        }),
      ),
    );
  });
  const zones = [
    { x: (columns[0]! + columns.at(-1)!) / 2, label: l.t("projections.zoneProjected") },
  ];
  if (observed) {
    const label = l.t(observed.reanalysis ? "projections.zoneEra5" : "projections.zoneObserved");
    zones.unshift({ x: (observed.first + observed.last) / 2, label });
  }
  marks.push(
    Plot.text(zones, {
      x: "x",
      text: "label",
      frameAnchor: "top",
      dy: -18,
      className: "c-zone",
    }),
  );

  const label = (tick: number) => {
    const i = columns.indexOf(tick);
    if (i === -1) return String(tick);
    return size === "wide" ? periods[i]! : periods[i]!.replace("–", "–\n");
  };
  const plot = Plot.plot({
    document: document(),
    width,
    height,
    marginTop: MARGIN.top,
    marginRight: MARGIN.right,
    marginBottom: LAYOUT[size].bottom,
    marginLeft: MARGIN.left,
    x: { domain, ticks: [...yearTicks, ...columns], tickFormat: label, label: null },
    y: {
      grid: true,
      nice: true,
      ticks: size === "wide" ? 6 : 5,
      tickFormat: (d: number) => tickLabel(l, d, true),
      label: null,
    },
    marks,
  });
  return markup(plot, size);
}
