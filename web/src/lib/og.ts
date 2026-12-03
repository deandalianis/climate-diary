// The social preview images (docs/design/structured-data.md, "Preview images"), as SVG.
// Words, numbers and bars are the output set's; nothing about the climate is computed here
// beyond placing them.
import { countryPage, type SeriesEntry } from "./country";
import { inSentence } from "./format";
import { MARK_INSET, markSvg } from "./logo";
import { isSample, type DataSet } from "./data/load";
import { countryImagePath, SITE_IMAGE_PATH } from "./paths";
import { FONT_FAMILY, textWidth, xml } from "./png";
import { homeMeta, SITE_NAME, siteUrl } from "./seo";
import { commercialUseOf } from "./stripes/model";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

export interface PreviewImage {
  /** The image's path, with the data version that makes services fetch it again. */
  path: string;
  alt: string;
}

const MARGIN = 64;
const INNER = OG_WIDTH - 2 * MARGIN;
const COLOURS = {
  background: "#f8f6f1",
  text: "#1b2129",
  muted: "#5a6470",
  accent: "#b3401d",
  // The charts' warmer and colder (src/styles/chart.css, light theme).
  warmer: "#b2182b",
  colder: "#2166ac",
  axis: "#5a6470",
} as const;
const SAMPLE_MARK = "Sample data: made up, not climate records";
const NOT_COMMERCIAL = "Not for commercial use";

export interface Years {
  first: number;
  last: number;
  /** One per year from `first`; `null` for a year that is not shown. */
  values: (number | null)[];
}

/** Bars of each year's anomaly, or, for a series without anomalies, a line of its values. */
export type Graphic = Years & {
  kind: "bars" | "line";
  /** The measurement drawn. */
  of: string;
};

export interface Card {
  title: string;
  /** What the headline is of. */
  label: string | null;
  headline: string | null;
  /** Lines of further text, where there is no graphic. */
  text: string | null;
  graphic: Graphic | null;
  caption: string | null;
  /** The credit of the drawn values' source, as the manifest words it. */
  notice: string | null;
  /** False where the drawn values may not be used commercially. */
  commercialUse: boolean;
  sample: boolean;
}

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const withVersion = (data: DataSet, path: string) => `${path}?v=${data.manifest.data_version}`;

/**
 * The shown years of a series as its picture draws them: bars of anomalies where `bars`
 * and the series has them, else a line of its values.
 */
function yearly(
  entry: SeriesEntry,
  shown: { first: number; last: number },
  bars: boolean,
  of: string,
): Graphic {
  const pick = (values: readonly (number | null)[] | null | undefined) =>
    Array.from(
      { length: shown.last - shown.first + 1 },
      (_, i) => values?.[shown.first - entry.first_year + i] ?? null,
    );
  const anomalies = pick(entry.anomaly);
  return bars && anomalies.some((v) => v !== null)
    ? { ...shown, of, kind: "bars", values: anomalies }
    : { ...shown, of, kind: "line", values: pick(entry.value) };
}

export function countryCard(data: DataSet, code: string): Card {
  const page = countryPage(data, code);
  const { temperature, name, years, latest } = page;
  const span = (y: { first: number; last: number } | null) => (y ? `${y.first}–${y.last}` : null);
  const blank: Card = {
    title: name,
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
  if (!row) return { ...blank, headline: "No climate series yet" };
  const entry = data.series(code)!.measurements[row.id]!;
  const index = data.countries()[code]!.measurements[row.id]!;
  const shown =
    index.first_year !== null && index.last_year !== null
      ? { first: index.first_year, last: index.last_year }
      : null;
  const graphic = shown && yearly(entry, shown, temperature !== null, row.name);
  const drawn =
    graphic?.kind === "bars"
      ? "Each year against the 1991–2020 mean."
      : `Line: ${row.name}, one value per year.`;
  const terms = {
    graphic,
    caption: [graphic && drawn, `Source: ${row.source}.`].filter(Boolean).join(" "),
    notice: sourceNotice(data, entry.source),
    commercialUse: commercialUseOf(data.manifest, `series/${code}.json`, entry.source),
  };
  if (temperature) {
    // Every number from the reanalysis says so (docs/design/methodology.md).
    const subject = temperature.reanalysis
      ? `ERA5 reanalysis ${temperature.name.toLowerCase()}`
      : temperature.name;
    return {
      ...blank,
      ...terms,
      label: [subject, span(shown)].filter(Boolean).join(", "),
      // Without a rate, the page's own sentence says why.
      headline: temperature.summary
        ? capitalised(temperature.summary)
        : temperature.sentence.replace(/\.$/, ""),
    };
  }
  return {
    ...blank,
    ...terms,
    headline: ["Climate records", span(years)].filter(Boolean).join(" "),
  };
}

/**
 * What travels with the drawn values: the source's credit (its first two sentences, which
 * for ERA5 are the Copernicus notice and disclaimer), the DOI of its citation and, where
 * the source has a single licence, that licence's name.
 */
function sourceNotice(data: DataSet, id: string): string {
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
  return [sentence(credit), doi && `doi:${doi}.`, licence && sentence(`Licence: ${licence.name}`)]
    .filter(Boolean)
    .join(" ");
}

export function siteCard(data: DataSet): Card {
  const { title, description } = homeMeta(data);
  return {
    title: SITE_NAME,
    label: null,
    headline: title,
    text: description,
    graphic: null,
    caption: null,
    notice: null,
    commercialUse: true,
    sample: isSample(data.manifest),
  };
}

/** The preview image a country page names. */
export function countryImage(data: DataSet, code: string): PreviewImage {
  const card = countryCard(data, code);
  const said = [card.label, card.headline].filter(Boolean).join(": ");
  const graphic = card.graphic
    ? card.graphic.kind === "bars"
      ? " Bars show each year against the 1991–2020 mean."
      : ` A line shows ${inSentence(card.graphic.of)}, year by year.`
    : "";
  const terms = card.commercialUse ? "" : ` ${NOT_COMMERCIAL}.`;
  const sample = card.sample ? ` ${SAMPLE_MARK}.` : "";
  return {
    path: withVersion(data, countryImagePath(code)),
    alt: `${card.title}. ${said}.${graphic}${terms}${sample}`,
  };
}

/** The preview image of every other page. */
export function siteImage(data: DataSet): PreviewImage {
  const card = siteCard(data);
  const sample = card.sample ? ` ${SAMPLE_MARK}.` : "";
  return {
    path: withVersion(data, SITE_IMAGE_PATH),
    alt: `${SITE_NAME}: ${card.headline}.${sample}`,
  };
}

interface Line {
  y: number;
  size: number;
  weight?: 400 | 700;
  fill?: string;
  x?: number;
  anchor?: "end";
}

function line(
  text: string,
  { y, size, weight = 400, fill = COLOURS.text, x = MARGIN, anchor }: Line,
) {
  const end = anchor ? ` text-anchor="${anchor}"` : "";
  return (
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}"${end}>` +
    `${xml(text)}</text>`
  );
}

/** A line shrunk as far as it must be to fit the width. */
function fitted(text: string, options: Line, width = INNER): string {
  const natural = textWidth(text, options.size, options.weight ?? 400);
  const size =
    natural > width ? Math.floor((options.size * width * 10) / natural) / 10 : options.size;
  return line(text, { ...options, size });
}

/** Words put into at most `most` lines of the width; the last line takes what is left. */
export function wrap(text: string, size: number, most: number, width = INNER): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const current = lines.at(-1);
    const joined = current === undefined ? word : `${current} ${word}`;
    if (current !== undefined && textWidth(joined, size, 400) <= width)
      lines[lines.length - 1] = joined;
    else if (lines.length < most) lines.push(word);
    else lines[lines.length - 1] = joined;
  }
  return lines;
}

/** A bar per shown year, up or down from the line of the 1991–2020 mean. */
export function barsSvg(bars: Years, x: number, y: number, width: number, height: number): string {
  const shown = bars.values.filter((v): v is number => v !== null);
  const top = Math.max(0, ...shown);
  const bottom = Math.min(0, ...shown);
  const scale = top === bottom ? 0 : height / (top - bottom);
  const zero = y + top * scale;
  const step = width / bars.values.length;
  const n = (value: number) => Number(value.toFixed(2));
  const rects = bars.values.map((value, i) => {
    if (value === null) return "";
    const size = Math.abs(value) * scale;
    return (
      `<rect data-year="${bars.first + i}" x="${n(x + i * step)}" ` +
      `y="${n(value > 0 ? zero - size : zero)}" width="${n(step * 0.8)}" height="${n(size)}" ` +
      `fill="${value > 0 ? COLOURS.warmer : COLOURS.colder}"/>`
    );
  });
  return (
    rects.join("") +
    `<rect x="${x}" y="${n(zero - 0.75)}" width="${width}" height="1.5" fill="${COLOURS.axis}"/>`
  );
}

/** A line through the shown years, broken where a year is not shown; low to high fills it. */
export function lineSvg(line: Years, x: number, y: number, width: number, height: number): string {
  const shown = line.values.filter((v): v is number => v !== null);
  const low = Math.min(...shown);
  const range = Math.max(...shown) - low;
  const step = width / line.values.length;
  const n = (value: number) => Number(value.toFixed(2));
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
    `<path d="${path.join("")}" fill="none" stroke="${COLOURS.text}" stroke-width="4" ` +
    `stroke-linecap="round" stroke-linejoin="round"/>`
  );
}

/**
 * The logo at the card's top left: the mark, and the site's name where the lockup puts the
 * wordmark (scripts/logo.mjs), with the mark's cover on the margin.
 */
function brand(): string[] {
  const n = (value: number) => Number(value.toFixed(2));
  const size = 28;
  // The lockup sets the wordmark at 20 in the mark's box of 32, from 37, on a baseline at 23.3.
  const mark = (size * 32) / 20;
  const x = MARGIN - mark * MARK_INSET;
  const baseline = 70;
  const y = baseline - (mark * 23.3) / 32;
  return [
    markSvg(`x="${n(x)}" y="${n(y)}" width="${n(mark)}" height="${n(mark)}"`, COLOURS.text),
    line(SITE_NAME, { x: n(x + (mark * 37) / 32), y: baseline, size, weight: 700 }),
  ];
}

/** The SVG of a card, 1200×630. `site` and `version` are named in its foot. */
export function cardSvg(card: Card, site: URL | undefined, version: string): string {
  const parts = [`<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${COLOURS.background}"/>`];
  parts.push(`<rect width="${OG_WIDTH}" height="10" fill="${COLOURS.accent}"/>`);
  parts.push(...brand());
  if (card.sample) {
    parts.push(
      line(SAMPLE_MARK, {
        x: OG_WIDTH - MARGIN,
        y: 70,
        size: 24,
        weight: 700,
        fill: COLOURS.accent,
        anchor: "end",
      }),
    );
  }
  parts.push(fitted(card.title, { y: 164, size: 76, weight: 700 }));
  if (card.label) parts.push(fitted(card.label, { y: 218, size: 30, fill: COLOURS.muted }));
  if (card.headline) {
    parts.push(fitted(card.headline, { y: card.label ? 276 : 256, size: 44, weight: 700 }));
  }
  if (card.text) {
    wrap(card.text, 32, 4).forEach((text, i) => {
      parts.push(fitted(text, { y: 340 + i * 46, size: 32, fill: COLOURS.muted }));
    });
  }
  if (card.graphic) {
    const draw = card.graphic.kind === "bars" ? barsSvg : lineSvg;
    parts.push(draw(card.graphic, MARGIN, 306, INNER, 188));
  }
  if (card.caption) parts.push(fitted(card.caption, { y: 529, size: 22, fill: COLOURS.muted }));
  if (card.notice) {
    wrap(card.notice, 16, 3).forEach((text, i) => {
      parts.push(fitted(text, { y: 555 + i * 19, size: 16, fill: COLOURS.muted }));
    });
  }
  // An image goes where the page does not, so it points to the terms itself.
  const foot = [
    card.commercialUse ? null : NOT_COMMERCIAL,
    `Data terms: ${siteUrl(site).host}/data/`,
    `data version ${version}`,
  ]
    .filter(Boolean)
    .join(" · ");
  parts.push(fitted(foot, { y: 616, size: 20, fill: COLOURS.muted }));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" ` +
    `font-family="${FONT_FAMILY}">${parts.join("")}</svg>`
  );
}
