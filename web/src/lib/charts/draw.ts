// Draws a chart to SVG with Observable Plot (architecture decision 5): at build time in a
// server-side document (render.ts), and in the browser only for a chart redrawn against
// another reference period (docs/design/reference-period.md). Colours are not set here:
// every mark has a class, and src/styles/chart.css colours it for the light and dark theme.
import * as Plot from "@observablehq/plot";
import { formatNumber } from "../format";
import type { Lang } from "../i18n/lang";
import type { ChartModel } from "./model";

/**
 * The two drawings of every chart; the page shows the one that fits its width. The wide
 * one is sized for a column of the two from 1024 px (docs/design/country-pages.md).
 */
export const SIZES = {
  wide: { width: 520, height: 240, ticks: 8 },
  narrow: { width: 380, height: 260, ticks: 5 },
} as const;
export type Size = keyof typeof SIZES;

const MARGIN = { top: 14, right: 14, bottom: 26, left: 52 } as const;

/** A tick label: as few decimals as the tick needs, a true minus, a plus where signed. */
export function tickLabel(l: Lang, value: number, signed: boolean): string {
  let decimals = 0;
  while (decimals < 3 && Math.abs(Number(value.toFixed(decimals)) - value) > 1e-9) decimals++;
  const text = formatNumber(l, value, decimals);
  return signed && value > 0 ? `+${text}` : text;
}

/** Rounds the numbers in attribute values to one decimal: a tenth of a pixel is enough. */
export function roundAttributes(svg: string): string {
  return svg.replace(
    /="([^"]*)"/g,
    (_, value: string) => `="${value.replace(/(\d\.\d)\d+/g, "$1")}"`,
  );
}

/** Tenths of a pixel as SVG writes them shortest: `-.5`, `2`, `12.3`. */
const short = (tenths: number): string => String(tenths / 10).replace(/^(-?)0\./, "$1.");

/**
 * A path of moves and lines with each point given from the last one: the same picture, as every
 * step is between two rounded points, in text that compresses far better, since a series goes on
 * by the same step each year. Any other path is left as it is.
 */
export function relativePath(d: string): string {
  if (!/^(?:[ML]-?[\d.]+,-?[\d.]+|Z)+$/.test(d)) return d;
  let [x, y] = [0, 0];
  let start: [number, number] = [0, 0];
  let line = false;
  return d.replace(/([MLZ])(?:([^,MLZ]+),([^MLZ]+))?/g, (_, command: string, px, py) => {
    if (command === "Z") {
      [x, y] = start;
      line = false;
      return "Z";
    }
    const to: [number, number] = [Math.round(Number(px) * 10), Math.round(Number(py) * 10)];
    const [dx, dy] = [short(to[0] - x), short(to[1] - y)];
    const moved = command === "M";
    const lead = moved ? "M" : !line ? "l" : dx.startsWith("-") ? "" : " ";
    const point = moved ? `${short(to[0])},${short(to[1])}` : dx + (dy[0] === "-" ? "" : ",") + dy;
    [x, y] = to;
    if (moved) start = to;
    line = !moved;
    return lead + point;
  });
}

export interface Drawing {
  svg: string;
  /** Where years fall on the drawing, for the readout: x of the first and last year. */
  x: [number, number];
  /** Top and bottom of the plot area. */
  y: [number, number];
}

/**
 * The dots of a group of yearly values as one path, each a stroke of no length with round ends,
 * which paints the same circle. A page has thousands of years, and a `<circle>` for each was a
 * fifth of the gzipped page (docs/design/performance.md).
 */
function joinDots(group: Element): void {
  const circles = [...group.querySelectorAll("circle")];
  if (circles.length === 0) return;
  // Cut to a tenth as `roundAttributes` cuts every other number, so a dot keeps its place.
  const tenths = (name: string, c: Element) =>
    Math.round(Number(c.getAttribute(name)!.replace(/(\.\d)\d+/, "$1")) * 10);
  let [x, y] = [0, 0];
  const d = circles.map((c, i) => {
    const to = [tenths("cx", c), tenths("cy", c)] as const;
    const [dx, dy] = [short(to[0] - x), short(to[1] - y)];
    const point =
      i === 0 ? `M${short(to[0])},${short(to[1])}` : `m${dx}${dy[0] === "-" ? "" : ","}${dy}`;
    [x, y] = to;
    return `${point}h0`;
  });
  const path = group.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("class", "c-joined");
  path.setAttribute("d", d.join(""));
  path.setAttribute("stroke-width", String((tenths("r", circles[0]!) * 2) / 10));
  group.replaceChildren(path);
}

/** A Plot as the page holds it: without Plot's own styles, hidden from screen readers. */
export function markup(plot: Element, size: Size): string {
  plot.querySelector("style")?.remove();
  plot.removeAttribute("font-family");
  plot.removeAttribute("font-size");
  plot.setAttribute("class", `chart-svg chart-${size}`);
  plot.setAttribute("aria-hidden", "true");
  plot.setAttribute("focusable", "false");
  plot.querySelectorAll("g.c-dot").forEach(joinDots);
  return roundAttributes(plot.outerHTML).replace(
    / d="([^"]*)"/g,
    (_, d: string) => ` d="${relativePath(d)}"`,
  );
}

/**
 * One chart at one size, as SVG markup without the `<style>` Plot adds (the CSP has none),
 * built in `doc`.
 */
export function drawChart(l: Lang, model: ChartModel, size: Size, doc: Document): Drawing {
  const { width, height, ticks } = SIZES[size];
  const marks: Plot.Markish[] = [];
  if (model.baseline !== null) marks.push(Plot.ruleY([model.baseline], { className: "c-base" }));
  if (model.hasBand) {
    marks.push(Plot.areaY(model.points, { x: "year", y1: "low", y2: "high", className: "c-band" }));
  }
  if (model.trend) {
    const points = model.trend.points;
    marks.push(
      Plot.areaY(points, { x: "year", y1: "low", y2: "high", className: "c-trend-range" }),
      Plot.lineY(points, { x: "year", y: "y", className: "c-trend" }),
    );
  }
  model.comparisons.forEach((c) => {
    marks.push(
      Plot.lineY(c.points, {
        x: "year",
        y: "y",
        className: c.era5 ? "c-compare c-era5" : "c-compare",
      }),
    );
  });
  if (model.smooth) {
    // One piece per line number: `z` keeps the pieces of different numbers apart.
    marks.push(
      Plot.lineY(model.smooth.points, {
        x: "year",
        y: "y",
        z: "line",
        className: "c-smooth",
      }),
    );
  }
  marks.push(
    Plot.lineY(model.points, { x: "year", y: "y", className: "c-line" }),
    Plot.dot(model.points, {
      x: "year",
      y: "y",
      r: size === "wide" ? 2.25 : 1.75,
      className: "c-dot",
    }),
    // A decade needs 7 of its 10 years, so it can reach past the first or last year drawn;
    // its bar stops at the frame.
    Plot.ruleY(model.decades, {
      x1: (d: ChartModel["decades"][number]) => Math.max(d.first, model.first) - 0.5,
      x2: (d: ChartModel["decades"][number]) => Math.min(d.last, model.last) + 0.5,
      y: "y",
      className: "c-decade",
    }),
  );

  const plot = Plot.plot({
    document: doc,
    width,
    height,
    marginTop: MARGIN.top,
    marginRight: MARGIN.right,
    marginBottom: MARGIN.bottom,
    marginLeft: MARGIN.left,
    x: {
      domain: [model.first - 0.5, model.last + 0.5],
      ticks,
      tickFormat: (d: number) => (Number.isInteger(d) ? String(d) : ""),
      label: null,
    },
    y: {
      grid: true,
      nice: true,
      ticks: size === "wide" ? 6 : 5,
      tickFormat: (d: number) => tickLabel(l, d, model.signed),
      label: null,
    },
    marks,
  });

  const svg = markup(plot, size);
  const x = plot.scale("x");
  if (!x?.apply) throw new Error(`${model.id}: Plot gave no x scale`);
  return {
    svg,
    x: [x.apply(model.first) as number, x.apply(model.last) as number],
    y: [MARGIN.top, height - MARGIN.bottom],
  };
}
