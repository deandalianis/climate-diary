// What the warming stripes of a country show and say (docs/design/warming-stripes.md).
// Every value is the pipeline's mean temperature anomaly; nothing is computed here.
import { BASE_PERIOD } from "../charts/model";
import { sourceLabel } from "../country";
import { DEFAULT_MEASUREMENT } from "../data/site";
import type { Licence } from "../data/licences";
import type { DataSet } from "../data/load";
import type { Manifest } from "../data/schema";
import { STRIPE_SPREAD } from "../map/colour";
import { countryPath, stripesPath } from "../paths";
import { yearAt } from "../years";

export const CONCEPT_URL = "https://showyourstripes.info/";
export const CONCEPT_AUTHOR = "Professor Ed Hawkins (University of Reading)";
export const BASELINE = BASE_PERIOD;

export interface YearRange {
  first: number;
  last: number;
}

export interface Stripes {
  code: string;
  name: string;
  /** First year with an anomaly, and the last year of the series. */
  first: number;
  last: number;
  /** One anomaly in °C per year from `first` to `last`; `null` is a gap. */
  values: (number | null)[];
  gaps: YearRange[];
  gapYears: number;
  /** The pipeline's reasons for the gaps, each once. */
  gapReasons: string[];
  source: string;
  /** The credit the source asks for, as the manifest words it. */
  credit: string;
  /** The licences of the source's values, without those of restricted values. */
  licences: Licence[];
  /** False where a licence of the series' values forbids commercial use. */
  commercialUse: boolean;
  /** The supplier terms where the series' data file holds restricted values; else empty. */
  restrictions: Licence[];
}

/** The stripes of a country, why it has none, or `null` without a shown series. */
export type StripesPage = { stripes: Stripes } | { missing: string } | null;

/** "1983–1985, 1990 and 1992–1993". */
export function yearRanges(ranges: readonly YearRange[]): string {
  const texts = ranges.map((r) => (r.first === r.last ? `${r.first}` : `${r.first}–${r.last}`));
  const last = texts.pop() ?? "";
  return texts.length ? `${texts.join(", ")} and ${last}` : last;
}

/**
 * Whether the values of `source` in a file of the set may be used commercially: its own
 * licences allow it, and so do those of its restricted values where the file holds any.
 */
export function commercialUseOf(manifest: Manifest, path: string, source: string): boolean {
  const listed = manifest.sources.find((s) => s.id === source);
  const file = manifest.files.find((f) => f.path === path);
  if (!listed || !file) throw new Error(`The manifest lacks ${source} or ${path}`);
  const ids = [
    ...listed.licences,
    ...(file.restricted.includes(source) ? listed.restricted_licences : []),
  ];
  return ids.every((id) => manifest.licences.find((l) => l.id === id)?.commercial_use === true);
}

/**
 * The licences of the restricted values (ECA&D, synoptic summaries) of `source` that a
 * file of the set holds or is computed from; empty where it holds none.
 */
export function restrictionsOf(manifest: Manifest, path: string, source: string): Licence[] {
  const listed = manifest.sources.find((s) => s.id === source);
  const file = manifest.files.find((f) => f.path === path);
  if (!listed || !file) throw new Error(`The manifest lacks ${source} or ${path}`);
  if (!file.restricted.includes(source)) return [];
  return listed.restricted_licences.map((id) => {
    const licence = manifest.licences.find((l) => l.id === id);
    if (!licence) throw new Error(`${source} names the licence ${id}, which the manifest lacks`);
    return licence;
  });
}

/** The source's own entry in the manifest, with its licences looked up. */
function sourceTerms(manifest: Manifest, source: string): Pick<Stripes, "credit" | "licences"> {
  const listed = manifest.sources.find((s) => s.id === source);
  if (!listed) throw new Error(`The manifest lacks ${source}`);
  const licences = listed.licences.map((id) => {
    const licence = manifest.licences.find((l) => l.id === id);
    if (!licence) throw new Error(`${source} names the licence ${id}, which the manifest lacks`);
    return licence;
  });
  return { credit: listed.credit, licences };
}

export function stripesPage(data: DataSet, code: string): StripesPage {
  const country = data.countries()[code];
  if (!country) throw new Error(`No country ${code} in the output set`);
  if (country.measurements[DEFAULT_MEASUREMENT]?.status !== "shown") return null;
  const entry = data.series(code)?.measurements[DEFAULT_MEASUREMENT];
  if (!entry) throw new Error(`${code} shows its temperature but series/${code}.json lacks it`);
  const source = sourceLabel(entry.source, data.manifest.sources);
  const anomaly = entry.anomaly_unit === "°C" ? (entry.anomaly ?? []) : [];
  const all = entry.value.map((value, i) => (value === null ? null : (anomaly[i] ?? null)));
  const start = all.findIndex((v) => v !== null);
  if (start < 0) {
    return {
      missing:
        `This data version gives no anomalies for the mean temperature series of ` +
        `${country.name}, so there are no warming stripes for it.`,
    };
  }
  // Years before the series begins are left off; a year that fails at the end stays, as a gap.
  const values = all.slice(start);
  const first = yearAt(entry.first_year, start);

  const gaps: YearRange[] = [];
  const reasons = new Set<string>();
  values.forEach((value, i) => {
    if (value !== null) return;
    const year = first + i;
    const open = gaps.at(-1);
    if (open && open.last === year - 1) open.last = year;
    else gaps.push({ first: year, last: year });
    const reason = entry.reason?.[start + i];
    if (reason) reasons.add(reason);
  });

  return {
    stripes: {
      code,
      name: country.name,
      first,
      last: yearAt(entry.first_year, all.length - 1),
      values,
      gaps,
      gapYears: values.filter((v) => v === null).length,
      gapReasons: [...reasons],
      source,
      ...sourceTerms(data.manifest, entry.source),
      commercialUse: commercialUseOf(data.manifest, `series/${code}.json`, entry.source),
      restrictions: restrictionsOf(data.manifest, `series/${code}.json`, entry.source),
    },
  };
}

export function stripesTitle(s: Stripes): string {
  return `Warming stripes of ${s.name}, ${s.first}–${s.last}`;
}

/** The words that travel inside the image files. */
export function stripesDescription(s: Stripes): string {
  return [
    `Mean temperature, one stripe per year from ${s.first} to ${s.last}: each year's ` +
      `difference from the ${BASELINE} mean, blue below and red above, on a scale of ` +
      `${STRIPE_SPREAD} °C each side shared by every country.`,
    s.gaps.length ? `Hatched grey: no value (${yearRanges(s.gaps)}).` : "",
    `Data: ${s.source}, as processed by Climate Diary. Credit: ${s.credit}.`,
    ...s.licences.map((l) => `${l.name}: ${l.conditions} (${l.url})`),
    s.commercialUse ? "" : "Not for commercial use: see the data terms of Climate Diary.",
    s.restrictions.length
      ? `The data file of this series includes restricted values. ` +
        s.restrictions.map((l) => `${l.name}: ${l.conditions} (${l.url})`).join(" ")
      : "",
    `Warming stripes concept: ${CONCEPT_AUTHOR}, ${CONCEPT_URL} (CC BY 4.0).`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * HTML that shows the PNG elsewhere, linking back to the country page. It names no year:
 * the picture at that address follows each release.
 */
export function embedSnippet(s: Stripes, site: URL): string {
  const url = (path: string) => escapeXml(new URL(path, site).href);
  const page = url(countryPath(s.code));
  const title = `Warming stripes of ${escapeXml(s.name)}`;
  const terms = s.commercialUse ? "" : ` <a href="${url("/data/")}">Not for commercial use</a>.`;
  const restricted = s.restrictions.length
    ? ` <small>The data file of this series includes restricted values. ` +
      s.restrictions
        .map(
          (l) =>
            `<a href="${escapeXml(l.url)}">${escapeXml(l.name)}</a>: ${escapeXml(l.conditions)}`,
        )
        .join(" ") +
      "</small>"
    : "";
  const licences = s.licences
    .map((l) => `<a href="${escapeXml(l.url)}">${escapeXml(l.name)}</a>`)
    .join(", ");
  // Environment Canada asks for its credit in words; its values are Canada's.
  const canada = s.code === "CAN" ? s.licences.find((l) => l.id === "eccc") : undefined;
  const credit =
    ` <small>Credit: ${escapeXml(s.credit)}. Data licences: ${licences}; ` +
    `<a href="${url("/about/#suppliers")}">supplier credits</a>.` +
    (canada ? ` ${escapeXml(canada.conditions)}` : "") +
    "</small>";
  return [
    "<figure>",
    `  <a href="${page}"><img src="${url(stripesPath(s.code, "png"))}" ` +
      `alt="${title}" width="600" height="300"></a>`,
    `  <figcaption><a href="${page}">${title}</a>: yearly mean temperature against ` +
      `${BASELINE}, by Climate Diary. Data: ${escapeXml(s.source)}.${terms} Concept: ` +
      `<a href="${CONCEPT_URL}">${CONCEPT_AUTHOR}</a>, CC BY 4.0.${credit}${restricted}</figcaption>`,
    "</figure>",
  ].join("\n");
}
