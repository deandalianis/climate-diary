// The warming stripes as an SVG file (docs/design/warming-stripes.md, "Files"). Colours
// are attributes, not styles, and there is no lettering. The words that travel inside the file
// are English in every language: one file serves all.
import { escapeHtml as escapeXml, type Lang } from "../i18n/lang";
import { MAP_COLOURS, stripeColour } from "../map/colour";
import { stripesTitle, type Stripes } from "./model";
import { stripesDescription } from "./words";

export const WIDTH = 1200;
export const HEIGHT = 600;
/** The hatch of a gap: the spacing of its lines and their width, across the lines. */
export const HATCH = { period: 12, line: 4 } as const;

/** The left edge of each of `count` stripes, in whole pixels, and the right end. */
export function stripeEdges(count: number): number[] {
  return Array.from({ length: count + 1 }, (_, i) => Math.round((i * WIDTH) / count));
}

export function stripesSvg(l: Lang, s: Stripes): string {
  const edges = stripeEdges(s.values.length);
  const rects = s.values.map((value, i) => {
    const x = edges[i]!;
    const fill = value === null ? "url(#gap)" : stripeColour(value);
    return (
      `<rect data-year="${s.first + i}" x="${x}" width="${edges[i + 1]! - x}" ` +
      `height="${HEIGHT}" fill="${fill}"/>`
    );
  });
  const { hatchBase, hatchLine } = MAP_COLOURS.light;
  const { period, line } = HATCH;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" ` +
      `viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="none" role="img">`,
    `<title>${escapeXml(stripesTitle(l, s))}</title>`,
    `<desc>${escapeXml(stripesDescription(l, s))}</desc>`,
    `<defs><pattern id="gap" width="${period}" height="${period}" patternUnits="userSpaceOnUse" ` +
      `patternTransform="rotate(45)"><rect width="${period}" height="${period}" fill="${hatchBase}"/>` +
      `<rect width="${line}" height="${period}" fill="${hatchLine}"/></pattern></defs>`,
    `<g shape-rendering="crispEdges">`,
    ...rects,
    "</g>",
    "</svg>",
    "",
  ].join("\n");
}
