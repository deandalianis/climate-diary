// The chart of the area burned in each year (docs/design/fires.md, "The section"), drawn to
// SVG at build time: a bar a year with its cropland part inside, a ring on the axis for a
// year with none recorded and a shaded column for a year without data.
import * as Plot from "@observablehq/plot";
import type { FireValues, FireYear } from "../fires/section";
import type { Lang } from "../i18n/lang";
import { markup, type Drawing } from "./draw";
import { document } from "./render";

export const FIRE_SIZES = {
  wide: { width: 760, height: 260, ticks: 12 },
  narrow: { width: 380, height: 260, ticks: 5 },
} as const;

const MARGIN = { top: 14, right: 14, bottom: 26, left: 52 } as const;

export function drawFires(l: Lang, values: FireValues, size: keyof typeof FIRE_SIZES): Drawing {
  const compact = new Intl.NumberFormat(l.tag, { notation: "compact" });
  const { width, ticks } = FIRE_SIZES[size];
  const { years } = values;
  const first = years[0]!.year;
  const last = years.at(-1)!.year;
  const top = Math.max(1, ...years.map((y) => y.area ?? 0));
  // With nothing recorded there is only the axis, which needs no tall drawing.
  const height = top === 1 ? 96 : FIRE_SIZES[size].height;
  const bar = { x1: (d: FireYear) => d.year - 0.4, x2: (d: FireYear) => d.year + 0.4, y1: 0 };
  const plot = Plot.plot({
    document: document(),
    width,
    height,
    marginTop: MARGIN.top,
    marginRight: MARGIN.right,
    marginBottom: MARGIN.bottom,
    marginLeft: MARGIN.left,
    x: {
      domain: [first - 0.5, last + 0.5],
      ticks,
      tickFormat: (d: number) => (Number.isInteger(d) ? String(d) : ""),
      label: null,
    },
    y: {
      // A country with nothing recorded still needs an axis with some height.
      domain: [0, top],
      grid: true,
      nice: true,
      ticks: top === 1 ? [0] : size === "wide" ? 6 : 5,
      tickFormat: (d: number) => compact.format(d),
      label: null,
    },
    marks: [
      Plot.rect(
        years.filter((y) => y.area === null),
        {
          x1: (d: FireYear) => d.year - 0.5,
          x2: (d: FireYear) => d.year + 0.5,
          y1: 0,
          y2: top,
          className: "c-nodata",
        },
      ),
      Plot.rect(
        years.filter((y) => y.area !== null && y.area > 0),
        { ...bar, y2: "area", className: "c-burned" },
      ),
      Plot.rect(
        years.filter((y) => y.cropland !== null && y.cropland > 0),
        { ...bar, y2: "cropland", className: "c-cropland" },
      ),
      Plot.dot(
        years.filter((y) => y.area === 0),
        { x: "year", y: () => 0, r: 3.5, className: "c-none" },
      ),
      Plot.ruleY([0], { className: "c-base" }),
    ],
  });
  const svg = markup(plot, size);
  const x = plot.scale("x");
  if (!x?.apply) throw new Error("fires: Plot gave no x scale");
  return {
    svg,
    x: [x.apply(first) as number, x.apply(last) as number],
    y: [MARGIN.top, height - MARGIN.bottom],
  };
}
