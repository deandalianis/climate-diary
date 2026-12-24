// What the warming stripes of a country show and say (docs/design/warming-stripes.md).
// Every value is the pipeline's mean temperature anomaly; nothing is computed here.
import { BASE_PERIOD } from "../charts/model";
import { sourceLabel } from "../country";
import { DEFAULT_MEASUREMENT } from "../data/site";
import type { Licence } from "../data/licences";
import type { DataSet } from "../data/load";
import type { Manifest } from "../data/schema";
import { countryPath, stripesPath } from "../paths";
import { escapeHtml, quoted, type Forms, type Lang } from "../i18n/lang";
import { yearAt, type YearRange } from "../years";

export const CONCEPT_URL = "https://showyourstripes.info/";
export const BASELINE = BASE_PERIOD;

export interface Stripes {
  code: string;
  place: Forms;
  /** First year with an anomaly, and the last year of the series. */
  first: number;
  last: number;
  /** One anomaly in °C per year from `first` to `last`; `null` is a gap. */
  values: (number | null)[];
  gaps: YearRange[];
  gapYears: number;
  /** The reasons for the gaps in words, each once. */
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
 * The licences of the restricted values (ECA&D, HadISD and the like) of `source` that a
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

export function stripesPage(l: Lang, data: DataSet, code: string): StripesPage {
  const country = data.countries()[code];
  if (!country) throw new Error(`No country ${code} in the output set`);
  if (country.measurements[DEFAULT_MEASUREMENT]?.status !== "shown") return null;
  const entry = data.series(code)?.measurements[DEFAULT_MEASUREMENT];
  if (!entry) throw new Error(`${code} shows its temperature but series/${code}.json lacks it`);
  const source = sourceLabel(l, entry.source, data.manifest.sources);
  const anomaly = entry.anomaly_unit === "°C" ? (entry.anomaly ?? []) : [];
  const all = entry.value.map((value, i) => (value === null ? null : (anomaly[i] ?? null)));
  const start = all.findIndex((v) => v !== null);
  if (start < 0) {
    return { missing: l.t("stripes.missing", { place: l.place(code, country.name) }) };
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
    if (reason) reasons.add(l.reason(reason));
  });

  return {
    stripes: {
      code,
      place: l.place(code, country.name),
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

export function stripesTitle(l: Lang, s: Stripes): string {
  return l.t("stripes.title", { place: s.place, first: s.first, last: s.last });
}

/**
 * HTML that shows the PNG elsewhere, linking back to the country page. It names no year:
 * the picture at that address follows each release.
 */
export function embedSnippet(l: Lang, s: Stripes, site: URL): string {
  const url = (path: string) => new URL(path, site).href;
  const page = url(l.path(countryPath(s.code)));
  const title = l.t("stripes.embedTitle", { place: s.place });
  const link = (licence: Licence) =>
    `<a href="${escapeHtml(licence.url)}">${quoted(l, licence.name).html}</a>`;
  const caption = [
    l.html(
      "stripes.embedCaption",
      { title, base: BASELINE, source: s.source },
      { a: { href: page } },
    ),
    ...(s.commercialUse
      ? []
      : [l.html("stripes.embedNotCommercial", {}, { a: { href: url(l.path("/data/")) } })]),
    l.html("stripes.embedConcept", { author: l.t("stripes.author") }, { a: { href: CONCEPT_URL } }),
  ].join(" ");
  // Environment Canada asks for its credit in words; its values are Canada's.
  const canada = s.code === "CAN" ? s.licences.find((licence) => licence.id === "eccc") : undefined;
  const credit = l.html(
    "stripes.embedCredit",
    { credit: quoted(l, s.credit), licences: { html: s.licences.map(link).join(", ") } },
    { a: { href: url(l.path("/about/#suppliers")) } },
  );
  const restricted = s.restrictions.length
    ? ` <small>${escapeHtml(l.t("stripes.embedRestricted"))} ` +
      s.restrictions.map((r) => `${link(r)}${l.colon}${quoted(l, r.conditions).html}`).join(" ") +
      "</small>"
    : "";
  return [
    "<figure>",
    `  <a href="${escapeHtml(page)}"><img src="${escapeHtml(url(stripesPath(s.code, "png")))}" ` +
      `alt="${escapeHtml(title)}" width="600" height="300"></a>`,
    `  <figcaption>${caption} <small>${credit}${canada ? ` ${quoted(l, canada.conditions).html}` : ""}` +
      `</small>${restricted}</figcaption>`,
    "</figure>",
  ].join("\n");
}
