// Draws a chart to SVG at build time with Observable Plot (architecture decision 5), so
// Plot never reaches the browser. Colours are not set here: every mark has a class, and
// src/styles/chart.css colours it for the light and dark theme.
import * as Plot from "@observablehq/plot";
import { parseHTML } from "linkedom";
import { formatNumber } from "../format";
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

let shared: Document | null = null;
/** The document Plot builds its SVG in. */
export function document(): Document {
  shared ??= parseHTML("<!doctype html><html><body></body></html>").document as Document;
  return shared;
}

/** A tick label: as few decimals as the tick needs, a true minus, a plus where signed. */
export function tickLabel(value: number, signed: boolean): string {
  let decimals = 0;
  while (decimals < 3 && Math.abs(Number(value.toFixed(decimals)) - value) > 1e-9) decimals++;
  const text = formatNumber(value, decimals);
  return signed && value > 0 ? `+${text}` : text;
}

/** Rounds the numbers in attribute values to one decimal: a tenth of a pixel is enough. */
export function roundAttributes(svg: string): string {
  return svg.replace(
    /="([^"]*)"/g,
    (_, value: string) => `="${value.replace(/(\d\.\d)\d+/g, "$1")}"`,
  );
}

export interface Drawing {
  svg: string;
  /** Where years fall on the drawing, for the readout: x of the first and last year. */
  x: [number, number];
  /** Top and bottom of the plot area. */
  y: [number, number];
}

/** A Plot as the page holds it: without Plot's own styles, hidden from screen readers. */
export function markup(plot: Element, size: Size): string {
  plot.querySelector("style")?.remove();
  plot.removeAttribute("font-family");
  plot.removeAttribute("font-size");
  plot.setAttribute("class", `chart-svg chart-${size}`);
  plot.setAttribute("aria-hidden", "true");
  plot.setAttribute("focusable", "false");
  return roundAttributes(plot.outerHTML);
}

/** One chart at one size, as SVG markup without the `<style>` Plot adds (the CSP has none). */
export function drawChart(model: ChartModel, size: Size): Drawing {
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
    document: document(),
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
      tickFormat: (d: number) => tickLabel(d, model.signed),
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
