// Draws a chart to SVG at build time with Observable Plot (architecture decision 5), in a
// server-side document; the drawing itself is draw.ts, which the browser shares.
import { parseHTML } from "linkedom";
import { drawChart as draw, type Drawing, type Size } from "./draw";
import type { Lang } from "../i18n/lang";
import type { ChartModel } from "./model";

export { markup, roundAttributes, SIZES, tickLabel, type Drawing, type Size } from "./draw";

let shared: Document | null = null;
/** The document Plot builds its SVG in. */
export function document(): Document {
  shared ??= parseHTML("<!doctype html><html><body></body></html>").document as Document;
  return shared;
}

/** One chart at one size, drawn at build time. */
export function drawChart(l: Lang, model: ChartModel, size: Size): Drawing {
  return draw(l, model, size, document());
}
