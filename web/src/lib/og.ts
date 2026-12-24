// The social preview images (docs/design/structured-data.md, "Preview images"), as SVG, in
// the night scene of docs/design/visual-design.md whatever the visitor's theme. Words,
// numbers and colours are the output set's; nothing about the climate is computed here
// beyond placing them.
import { countryPage, type SeriesEntry } from "./country";
import { isSample, type DataSet } from "./data/load";
import { mapStateOptions } from "./data/site";
import { ERA5 } from "./era5";
import { type Lang } from "./i18n/lang";
import { MARK_INSET, markSvg, WORDMARK } from "./logo";
import {
  colourStops,
  MAP_COLOURS,
  middleColour,
  scaleFor,
  scalePosition,
  stripeColour,
} from "./map/colour";
import { legendFor, type Legend } from "./map/legend";
import { globeSvg, type GlobeFill } from "./og-globe";
import { countryImagePath, siteImagePath } from "./paths";
import { FONT_FAMILY, textWidth, xml, type Weight } from "./png";
import { homeMeta, SITE_NAME, siteUrl } from "./seo";
import { BASELINE, commercialUseOf, CONCEPT_URL, stripesPage } from "./stripes/model";
import { spanText, valueIn } from "./years";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

export interface PreviewImage {
  /** The image's path, with the data version that makes services fetch it again. */
  path: string;
  alt: string;
}

const MARGIN = 64;
const INNER = OG_WIDTH - 2 * MARGIN;
/** The night tokens of src/styles/global.css, which an image cannot read. */
export const NIGHT = {
  background: "#070b10",
  spaceCentre: "#0d1826",
  spaceEdge: "#04070b",
  /** The glass of floating panels. */
  panel: "#0c1219",
  panelOpacity: 0.85,
  line: "#ffffff",
  lineOpacity: 0.12,
  text: "#eef2f6",
  muted: "#93a1b0",
  accent: "#ff8a5c",
} as const;
/** The band a country's stripes fill, and where they start to fade into the page. */
export const BAND = { top: 96, fade: 186, covered: 292, bottom: 398 } as const;
const GLOBE = { x: 902, y: 264, r: 252 } as const;
/** The home page's column of words beside the globe. */
const COLUMN = 520;
const STARS: readonly [x: number, y: number, r: number][] = [
  [590, 38, 1.2],
  [622, 214, 0.8],
  [575, 452, 1],
  [655, 96, 0.7],
  [1165, 58, 1.1],
  [1182, 260, 0.8],
  [1140, 392, 1.3],
  [600, 505, 0.7],
  [488, 40, 0.9],
  [1096, 22, 0.7],
  [250, 28, 0.9],
  [38, 244, 0.8],
  [30, 450, 1],
  [610, 142, 1],
  [1178, 486, 0.9],
];

export interface Years {
  first: number;
  last: number;
  /** One per year from `first`; `null` for a year that is not shown. */
  values: (number | null)[];
}

/** A stripe per year's anomaly, or, for a series without anomalies, a line of its values. */
export type SeriesGraphic = Years & {
  kind: "stripes" | "line";
  /** The ID of the measurement drawn. */
  id: string;
};

/** The globe of the home page's image: one year of the measurement the map opens on. */
export interface GlobeGraphic {
  kind: "globe";
  /** The ID of the measurement drawn, and its name. */
  id: string;
  of: string;
  year: number;
  /** The countries of the map file, by code. */
  fills: Record<string, GlobeFill>;
  legend: Legend;
  /** The colours of the legend's bar, low to high. */
  ramp: readonly string[];
}

export type Graphic = SeriesGraphic | GlobeGraphic;

export interface Card {
  title: string;
  /** What the headline is of. */
  label: string | null;
  headline: string | null;
  /** Lines of further text, on the home page's image. */
  text: string | null;
  graphic: Graphic | null;
  caption: string | null;
  /** The credits of the drawn values' sources, as the manifest words them. */
  notice: string | null;
  /** False where the drawn values may not be used commercially. */
  commercialUse: boolean;
  sample: boolean;
}

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const withVersion = (data: DataSet, path: string) => `${path}?v=${data.manifest.data_version}`;

/** The shown years of a series as a line of its values draws them. */
function yearly(
  entry: SeriesEntry,
  shown: { first: number; last: number },
  id: string,
): SeriesGraphic {
  const values = Array.from(
    { length: shown.last - shown.first + 1 },
    (_, i) => entry.value[shown.first - entry.first_year + i] ?? null,
  );
  return { ...shown, id, kind: "line", values };
}

/**
 * The country's warming stripes as its page draws them (to the series' last year, with the
 * years that fail hatched), or `null` where it has none.
 */
function stripesGraphic(l: Lang, data: DataSet, code: string, id: string): SeriesGraphic | null {
  const page = stripesPage(l, data, code);
  if (!page || !("stripes" in page)) return null;
  const { first, last, values } = page.stripes;
  return { kind: "stripes", id, first, last, values };
}

export function countryCard(l: Lang, data: DataSet, code: string): Card {
  const page = countryPage(l, data, code);
  const { temperature, name, years, latest } = page;
  const blank: Card = {
    title: name.name,
    label: null,
    headline: null,
    text: null,
    graphic: null,
    caption: null,
    notice: null,
    commercialUse: true,
    sample: isSample(data.manifest),
  };
  // Mean temperature where the page has it, else the first series it shows.
  const row = latest[0];
  if (!row || !page.hasData) return { ...blank, headline: l.t("country.lineNone") };
  const entry = data.series(code)!.measurements[row.id]!;
  const index = data.countries()[code]!.measurements[row.id]!;
  const shown =
    index.first_year !== null && index.last_year !== null
      ? { first: index.first_year, last: index.last_year }
      : null;
  const graphic =
    (temperature && stripesGraphic(l, data, code, row.id)) ??
    (shown && yearly(entry, shown, row.id));
  const gaps = graphic?.values.includes(null) ? ` ${l.t("meta.imageHatched")}` : "";
  const drawn =
    graphic?.kind === "stripes"
      ? l.t("meta.imageStripes", {
          first: graphic.first,
          last: graphic.last,
          base: BASELINE,
        }) + gaps
      : l.t("meta.imageLine", { name: row.name });
  const terms = {
    graphic,
    caption: [graphic && drawn, l.t("meta.placeSource", { source: row.source })]
      .filter(Boolean)
      .join(" "),
    notice: sourceNotice(l, data, entry.source),
    commercialUse: commercialUseOf(data.manifest, `series/${code}.json`, entry.source),
  };
  if (temperature) {
    // Every number from the reanalysis says so (docs/design/methodology.md).
    const subject = temperature.reanalysis
      ? l.t("meta.imageEra5", { name: l.measurement(row.id, row.name) })
      : temperature.name;
    return {
      ...blank,
      ...terms,
      label: [subject, shown && spanText(shown)].filter(Boolean).join(", "),
      // Without a rate, the page's own sentence says why.
      headline: temperature.summary
        ? capitalised(temperature.summary)
        : temperature.sentence.replace(/\.$/, ""),
    };
  }
  return {
    ...blank,
    ...terms,
    headline: l
      .t("country.lineRecords", { first: years?.first ?? "", last: years?.last ?? "" })
      .replace(/ –$/, ""),
  };
}

/**
 * What travels with the drawn values: the source's credit (its first two sentences, which
 * for ERA5 are the Copernicus notice and disclaimer), the DOI of its citation and, where
 * the source has a single licence, that licence's name.
 */
function sourceNotice(l: Lang, data: DataSet, id: string): string {
  const source = data.manifest.sources.find((s) => s.id === id);
  if (!source) throw new Error(`The manifest lacks the source ${id}`);
  const sentence = (text: string) => `${text.replace(/\.$/, "")}.`;
  const credit = source.credit
    .split(/(?<=\.)\s+/)
    .slice(0, 2)
    .join(" ");
  const doi = /doi:\s?(10\.\S*[^\s.,;])/.exec(source.citation ?? "")?.[1];
  const [only, ...others] = source.licences;
  const licence = others.length ? undefined : data.manifest.licences.find((l) => l.id === only);
  return [
    sentence(credit),
    doi && `doi:${doi}.`,
    licence && l.t("meta.imageLicence", { licence: licence.name.replace(/\.$/, "") }),
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * The latest year of the measurement the map opens on: every country of its map file in
 * the night map's colour, with the credits of the sources whose values are coloured.
 */
export function siteCard(l: Lang, data: DataSet): Card {
  const { title, description } = homeMeta(l, data);
  const { spans, defaultMeasurement: id } = mapStateOptions(data);
  const year = spans[id]!.last;
  const file = data.map(id)!;
  const measurement = data.measurements()[id]!;
  const { name } = l.measurement(id, measurement.name);
  const scale = scaleFor(id, file.anomaly_unit, "anomaly");
  const stops = colourStops(scale, true);
  const sources = new Set<string>();
  const fills: Record<string, GlobeFill> = {};
  for (const [code, entry] of Object.entries(file.countries)) {
    const value = valueIn(entry[scale.field], file.first_year!, year);
    const reanalysis = entry.source === ERA5;
    fills[code] = {
      colour: value === null ? null : colourAt(stops, scalePosition(scale, value)),
      reanalysis,
    };
    if (value !== null) sources.add(entry.source);
  }
  const drawn = [...sources].sort();
  const legend = legendFor(l, scale, { ...measurement, name, reanalysis: sources.has(ERA5) });
  return {
    title,
    label: null,
    headline: null,
    text: description,
    graphic: {
      kind: "globe",
      id,
      of: name,
      year,
      fills,
      legend,
      ramp: stops.map(([, colour]) => colour),
    },
    caption: null,
    notice: [...drawn.map((source) => sourceNotice(l, data, source)), l.t("meta.imageShapes")].join(
      " ",
    ),
    commercialUse: drawn.every((source) =>
      commercialUseOf(data.manifest, `map/${id}.json`, source),
    ),
    sample: isSample(data.manifest),
  };
}

/** The colour of a position on a scale's stops (`scalePosition`), blended as the map blends them. */
export function colourAt(stops: readonly [number, string][], value: number): string {
  const next = stops.findIndex(([at]) => at >= value);
  if (next === 0) return stops[0]![1];
  if (next < 0) return stops.at(-1)![1];
  const [low, from] = stops[next - 1]!;
  const [high, to] = stops[next]!;
  const share = (value - low) / (high - low);
  const channel = (colour: string, i: number) => parseInt(colour.slice(1 + 2 * i, 3 + 2 * i), 16);
  const mixed = [0, 1, 2].map((i) =>
    Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * share)
      .toString(16)
      .padStart(2, "0"),
  );
  return `#${mixed.join("")}`;
}

/** The preview image a country page names. */
export function countryImage(l: Lang, data: DataSet, code: string): PreviewImage {
  const card = countryCard(l, data, code);
  const said = [card.label, card.headline].filter(Boolean).join(l.colon);
  return {
    path: withVersion(data, countryImagePath(l.locale, code)),
    alt: `${card.title}. ${said}.${graphicAlt(l, data, card.graphic)}${marksAlt(l, card)}`,
  };
}

/** The preview image of every other page. */
export function siteImage(l: Lang, data: DataSet): PreviewImage {
  const card = siteCard(l, data);
  return {
    path: withVersion(data, siteImagePath(l.locale)),
    alt: `${SITE_NAME}${l.colon}${card.title}.${graphicAlt(l, data, card.graphic)}${marksAlt(l, card)}`,
  };
}

function graphicAlt(l: Lang, data: DataSet, graphic: Graphic | null): string {
  if (!graphic) return "";
  const name = l.measurement(graphic.id, data.measurements()[graphic.id]?.name);
  switch (graphic.kind) {
    case "stripes":
      return ` ${l.t("meta.altStripes", { base: BASELINE })}`;
    case "line":
      return ` ${l.t("meta.altLine", { name })}`;
    case "globe":
      return ` ${l.t("meta.altGlobe", { name, year: graphic.year })}`;
  }
}

function marksAlt(l: Lang, card: Card): string {
  const terms = card.commercialUse ? "" : ` ${l.t("common.notCommercial")}.`;
  return card.sample ? `${terms} ${l.t("meta.imageSample")}.` : terms;
}

interface Line {
  y: number;
  size: number;
  weight?: Weight;
  fill?: string;
  x?: number;
  anchor?: "middle" | "end";
  /** Letter spacing, in em. */
  tracking?: number;
}

function line(
  text: string,
  { y, size, weight = 400, fill = NIGHT.text, x = MARGIN, anchor, tracking }: Line,
) {
  const end = anchor ? ` text-anchor="${anchor}"` : "";
  const spaced = tracking ? ` letter-spacing="${Number((tracking * size).toFixed(2))}"` : "";
  return (
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}"` +
    `${end}${spaced}>${xml(text)}</text>`
  );
}

/** The size of a text, smaller where it would not fit the width. */
function fittedSize(text: string, size: number, weight: Weight = 400, width = INNER): number {
  const natural = textWidth(text, size, weight);
  return natural > width ? Math.floor((size * width * 10) / natural) / 10 : size;
}

/** A line shrunk as far as it must be to fit the width. */
function fitted(text: string, options: Line, width = INNER): string {
  return line(text, { ...options, size: fittedSize(text, options.size, options.weight, width) });
}

/** Words put into at most `most` lines of the width; the last line takes what is left. */
export function wrap(
  text: string,
  size: number,
  most: number,
  width = INNER,
  weight: Weight = 400,
): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const current = lines.at(-1);
    const joined = current === undefined ? word : `${current} ${word}`;
    if (current !== undefined && textWidth(joined, size, weight) <= width)
      lines[lines.length - 1] = joined;
    else if (lines.length < most) lines.push(word);
    else lines[lines.length - 1] = joined;
  }
  return lines;
}

const n = (value: number) => Number(value.toFixed(2));

/** A stripe per shown year, in the warming stripes' colours; a year not shown is hatched. */
export function stripesBandSvg(
  stripes: Years,
  x: number,
  y: number,
  width: number,
  height: number,
): string {
  const count = stripes.values.length;
  const edge = (i: number) => x + Math.round((i * width) / count);
  const { hatchBase, hatchLine } = MAP_COLOURS.dark;
  const rects = stripes.values.map(
    (value, i) =>
      `<rect data-year="${stripes.first + i}" x="${edge(i)}" y="${y}" ` +
      `width="${edge(i + 1) - edge(i)}" height="${height}" ` +
      `fill="${value === null ? "url(#gap)" : stripeColour(value)}"/>`,
  );
  return (
    `<defs><pattern id="gap" width="12" height="12" patternUnits="userSpaceOnUse" ` +
    `patternTransform="rotate(45)"><rect width="12" height="12" fill="${hatchBase}"/>` +
    `<rect width="4" height="12" fill="${hatchLine}"/></pattern></defs>` +
    `<g shape-rendering="crispEdges">${rects.join("")}</g>`
  );
}

/** The page colour laid over the stripes' lower part, as on a country page's top. */
function fadeSvg(): string {
  const height = BAND.bottom - BAND.top;
  const stop = (y: number, opacity: number) =>
    `<stop offset="${n((y - BAND.top) / height)}" stop-color="${NIGHT.background}" ` +
    `stop-opacity="${opacity}"/>`;
  return (
    `<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">` +
    stop(BAND.fade, 0) +
    stop(BAND.covered, 0.86) +
    stop(BAND.bottom, 1) +
    `</linearGradient></defs>` +
    `<rect y="${BAND.top}" width="${OG_WIDTH}" height="${height + 1}" fill="url(#fade)"/>`
  );
}

/** A line through the shown years, broken where a year is not shown; low to high fills it. */
export function lineSvg(line: Years, x: number, y: number, width: number, height: number): string {
  const shown = line.values.filter((v): v is number => v !== null);
  const low = Math.min(...shown);
  const range = Math.max(...shown) - low;
  const step = width / line.values.length;
  let open = false;
  const path = line.values.map((value, i) => {
    if (value === null) {
      open = false;
      return "";
    }
    const at = `${n(x + (i + 0.5) * step)} ${n(y + height * (range ? 1 - (value - low) / range : 0.5))}`;
    const command = open ? `L${at}` : `M${at}h0`;
    open = true;
    return command;
  });
  return (
    `<path d="${path.join("")}" fill="none" stroke="${NIGHT.text}" stroke-width="4" ` +
    `stroke-linecap="round" stroke-linejoin="round"/>`
  );
}

/**
 * The logo at the card's top left: the mark, and the site's name where the lockup puts the
 * wordmark (scripts/logo.mjs), with the mark's cover on the margin.
 */
function brand(): string[] {
  const size = 28;
  const mark = (size * 32) / WORDMARK.size;
  const x = MARGIN - mark * MARK_INSET;
  const baseline = 62;
  const y = baseline - (mark * WORDMARK.baseline) / 32;
  return [
    markSvg(`x="${n(x)}" y="${n(y)}" width="${n(mark)}" height="${n(mark)}"`, NIGHT.text),
    line(SITE_NAME, {
      x: n(x + (mark * WORDMARK.x) / 32),
      y: baseline,
      size,
      weight: 700,
      tracking: WORDMARK.tracking / WORDMARK.size,
    }),
  ];
}

/** A country's name and figures under its stripes, or under the line of its values. */
function countryParts(l: Lang, card: Card): string[] {
  const parts = [`<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${NIGHT.background}"/>`];
  if (card.graphic?.kind === "stripes") {
    parts.push(
      stripesBandSvg(card.graphic, 0, BAND.top, OG_WIDTH, BAND.bottom - BAND.top),
      fadeSvg(),
    );
  } else if (card.graphic?.kind === "line") {
    parts.push(lineSvg(card.graphic, MARGIN, 118, INNER, 144));
  }
  parts.push(...brand());
  if (card.sample) {
    parts.push(
      line(l.t("meta.imageSample"), {
        x: OG_WIDTH - MARGIN,
        y: 62,
        size: 24,
        weight: 600,
        fill: NIGHT.accent,
        anchor: "end",
      }),
    );
  }
  // The name in the hero's type (visual-design.md, "Type").
  parts.push(fitted(card.title, { y: 368, size: 96, weight: 800, tracking: -0.045 }));
  if (card.label) parts.push(fitted(card.label, { y: 420, size: 28, fill: NIGHT.muted }));
  if (card.headline) {
    // A warming figure takes the accent, as the page's tiles do.
    const fill = card.headline.startsWith("+") ? NIGHT.accent : NIGHT.text;
    const y = card.label ? 472 : 450;
    parts.push(fitted(card.headline, { y, size: 40, weight: 800, tracking: -0.03, fill }));
  }
  if (card.caption) parts.push(fitted(card.caption, { y: 516, size: 20, fill: NIGHT.muted }));
  return parts;
}

/** The legend of the globe's colours, on a panel over its lower right. */
function legendSvg(l: Lang, { legend, ramp }: GlobeGraphic): string {
  const width = 320;
  const x = OG_WIDTH - 24 - width;
  const height = legend.reanalysis ? 142 : 118;
  const y = GLOBE.y + GLOBE.r - height;
  const left = x + 16;
  const bar = width - 32;
  const small = (text: string, options: Omit<Line, "size" | "fill">, room = bar) =>
    fitted(text, { ...options, size: 14, fill: NIGHT.muted }, room);
  const stops = ramp.map(
    (colour, i) => `<stop offset="${n(i / (ramp.length - 1))}" stop-color="${colour}"/>`,
  );
  const [low, middle, high] = legend.ticks;
  // A swatch of the map's pattern and what it means.
  const key = (pattern: string, text: string, top: number) =>
    `<rect x="${left}" y="${top}" width="24" height="14" rx="3" fill="url(#${pattern})"/>` +
    small(text, { x: left + 32, y: top + 12 }, bar - 32);
  return [
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="14" fill="${NIGHT.panel}" ` +
      `fill-opacity="${NIGHT.panelOpacity}" stroke="${NIGHT.line}" ` +
      `stroke-opacity="${NIGHT.lineOpacity}"/>`,
    small(legend.title, { x: left, y: y + 26 }),
    `<defs><linearGradient id="ramp">${stops.join("")}</linearGradient></defs>`,
    `<rect x="${left}" y="${y + 40}" width="${bar}" height="12" rx="6" fill="url(#ramp)"/>`,
    small(low, { x: left, y: y + 72 }),
    small(middle, { x: left + bar / 2, y: y + 72, anchor: "middle" }),
    small(high, { x: left + bar, y: y + 72, anchor: "end" }),
    key("none", l.t("map.noRecords"), y + 86),
    legend.reanalysis
      ? // The dots are shown on the tone of a normal year.
        `<rect x="${left}" y="${y + 110}" width="24" height="14" rx="3" ` +
        `fill="${middleColour(ramp)}"/>` +
        key("era5", legend.reanalysis, y + 110)
      : "",
  ].join("");
}

/** The home page's image: the globe in space, the year large, the page's words beside it. */
function globeParts(l: Lang, card: Card, globe: GlobeGraphic): string[] {
  const parts = [
    `<defs><radialGradient id="space" gradientUnits="userSpaceOnUse" cx="${GLOBE.x}" ` +
      `cy="${GLOBE.y}" r="880"><stop offset="0" stop-color="${NIGHT.spaceCentre}"/>` +
      `<stop offset="0.7" stop-color="${NIGHT.spaceEdge}"/></radialGradient></defs>`,
    `<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#space)"/>`,
    ...STARS.map(
      ([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${NIGHT.text}" opacity="0.6"/>`,
    ),
    globeSvg(globe.fills, GLOBE),
    ...brand(),
  ];
  if (card.sample) {
    parts.push(
      fitted(
        l.t("meta.imageSample"),
        { y: 104, size: 20, weight: 600, fill: NIGHT.accent },
        COLUMN,
      ),
    );
  }
  // One size for the whole title: the one its longest line needs.
  const title = wrap(card.title, 48, 2, COLUMN, 800);
  const size = Math.min(...title.map((text) => fittedSize(text, 48, 800, COLUMN)));
  title.forEach((text, i) => {
    parts.push(line(text, { y: 166 + i * 52, size, weight: 800, tracking: -0.03 }));
  });
  if (card.text) {
    wrap(card.text, 22, 4, COLUMN - 40).forEach((text, i) => {
      parts.push(fitted(text, { y: 264 + i * 31, size: 22, fill: NIGHT.muted }, COLUMN - 40));
    });
  }
  parts.push(
    fitted(
      globe.of.toLocaleUpperCase(l.tag),
      { y: 411, size: 18, weight: 600, tracking: 0.06, fill: NIGHT.muted },
      COLUMN,
    ),
    line(String(globe.year), { x: MARGIN - 5, y: 512, size: 128, weight: 800, tracking: -0.05 }),
    legendSvg(l, globe),
  );
  return parts;
}

/** The SVG of a card, 1200×630. `site` and `version` are named in its foot. */
export function cardSvg(l: Lang, card: Card, site: URL | undefined, version: string): string {
  const parts =
    card.graphic?.kind === "globe" ? globeParts(l, card, card.graphic) : countryParts(l, card);
  // An image goes where the page does not, so it points to the terms itself and credits
  // the idea of the stripes (docs/design/warming-stripes.md, "Credit").
  const concept =
    card.graphic?.kind === "stripes"
      ? l.t("meta.imageConcept", {
          author: l.t("stripes.author"),
          address: new URL(CONCEPT_URL).host,
        })
      : null;
  const credits = [card.notice, concept].filter(Boolean).join(" ");
  if (credits) {
    wrap(credits, 15, 4).forEach((text, i) => {
      parts.push(fitted(text, { y: 543 + i * 18, size: 15, fill: NIGHT.muted }));
    });
  }
  const foot = [
    card.commercialUse ? null : l.t("common.notCommercial"),
    l.t("meta.imageTerms", { address: siteUrl(site).host + l.path("/data/") }),
    l.t("meta.imageVersion", { version }),
  ]
    .filter(Boolean)
    .join(" · ");
  parts.push(fitted(foot, { y: 618, size: 17, fill: NIGHT.muted }));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" ` +
    `font-family="${FONT_FAMILY}">${parts.join("")}</svg>`
  );
}
