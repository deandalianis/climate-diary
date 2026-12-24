// What a glacier page shows (docs/design/glaciers.md, "The pages"), picked from the glacier
// files and formatted. No number is computed here: the values and running totals are the
// pipeline's.
import type { DataSet } from "../data/load";
import type { Glaciers, Manifest } from "../data/schema";
import { formatSigned } from "../format";
import type { Forms, Lang, MessageKey } from "../i18n/lang";
import { spanText, type YearRange } from "../years";

export type Glacier = Glaciers["glaciers"][number];
export type Stretch = Glacier["stretches"][number];
export type Calving = Glacier["calving"];
export type Front = NonNullable<Glacier["front"]>;
export type NoTotal = NonNullable<Stretch["no_total"]>;
type Status = NonNullable<Glacier["status"][number]>;
type Method = NonNullable<Glacier["method"][number]>;

/** The source ID of the glaciers in the manifest. */
export const SOURCE = "wgms_fog";

/** One glacier with the country file that holds it. */
export interface GlacierEntry {
  code: string;
  file: Glaciers;
  glacier: Glacier;
}

const entries = new WeakMap<DataSet, GlacierEntry[]>();

/** Every glacier of the set, country by country and by name; none in a set without them. */
export function glacierEntries(data: DataSet): GlacierEntry[] {
  let all = entries.get(data);
  if (!all) {
    all = data.glacierCodes().flatMap((code) => {
      const file = data.glaciers(code)!;
      return file.glaciers.map((glacier) => ({ code, file, glacier }));
    });
    entries.set(data, all);
  }
  return all;
}

/** A value as published, at most three decimals, with its sign. */
export function balanceText(l: Lang, value: number, decimals = 3): string {
  return formatSigned(l, value, decimals);
}

/** A total in words and lists: two decimals. */
export const totalText = (l: Lang, value: number) =>
  l.t("glacier.metres", { total: formatSigned(l, value, 2) });

/** Whether calving is counted, in a word, and in a sentence. */
export const CALVING = {
  included: "glacier.calvingIncluded",
  left_out: "glacier.calvingLeftOut",
  not_stated: "glacier.calvingNotStated",
} as const satisfies Record<Calving, MessageKey>;
export const CALVING_LONG = {
  included: "glacier.calvingIncludedLong",
  left_out: "glacier.calvingLeftOutLong",
  not_stated: "glacier.calvingNotStatedLong",
} as const satisfies Record<Calving, MessageKey>;

/** Why a stretch has no running total, on the glacier's page and in a country's list. */
export const NO_TOTAL = {
  calving_left_out: "glacier.noTotalCalving",
  ends_in_water: "glacier.noTotalWater",
} as const satisfies Record<NoTotal, MessageKey>;
export const NO_TOTAL_SHORT = {
  calving_left_out: "glacier.noneCalving",
  ends_in_water: "glacier.noneWater",
} as const satisfies Record<NoTotal, MessageKey>;

const FRONTS = {
  land: "glacier.frontLand",
  cliff: "glacier.frontCliff",
  lake: "glacier.frontLake",
  marine: "glacier.frontMarine",
  shelf: "glacier.frontShelf",
} as const satisfies Record<Front, MessageKey>;

/** Where a glacier ends and, where it is given, the year that was recorded. */
export function frontText(
  l: Lang,
  front: Front,
  year: number | null = null,
  uncertainty: number | null = null,
): string {
  const ends = l.t(FRONTS[front]);
  if (year === null) return ends;
  return uncertainty
    ? l.t("glacier.frontRecordedAbout", { front: ends, year, margin: uncertainty })
    : l.t("glacier.frontRecorded", { front: ends, year });
}

/** `46.80° N, 10.75° E`. */
export function positionText(l: Lang, latitude: number, longitude: number): string {
  const degrees = (value: number) => l.decimal(Math.abs(value).toFixed(2));
  return l.t("glacier.position", {
    latitude: degrees(latitude),
    longitude: degrees(longitude),
    north: latitude < 0 ? "no" : "yes",
    east: longitude < 0 ? "no" : "yes",
  });
}

/** `1953–2024 (72 years)`: the first and last year measured, and how many have a value. */
export const measuredText = (l: Lang, measured: YearRange, years: number) =>
  l.t("glacier.measuredValue", { span: spanText(measured), years });

/** Runs of consecutive years of a list of years. */
export function yearRanges(list: readonly number[]): YearRange[] {
  const ranges: YearRange[] = [];
  for (const year of [...list].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && year === last.last + 1) last.last = year;
    else ranges.push({ first: year, last: year });
  }
  return ranges;
}

/** One year of a glacier from its first to its last, a missing one with no balance. */
export interface GlacierYear {
  year: number;
  balance: number | null;
  total: number | null;
  status: Status | null;
  method: Method | null;
  calving: Calving | null;
}

export function glacierYears(glacier: Glacier): GlacierYear[] {
  return glacier.balance.map((balance, i) => ({
    year: glacier.first_year + i,
    balance,
    total: glacier.total[i] ?? null,
    status: glacier.status[i] ?? null,
    method: glacier.method[i] ?? null,
    calving: glacier.calving_by_year[i] ?? null,
  }));
}

export const lastYear = (glacier: Glacier) => glacier.first_year + glacier.balance.length - 1;

/** The years of a stretch that its running total sums, or the whole stretch without one. */
export const stretchSpan = (stretch: Stretch): YearRange => ({
  first: stretch.total_from ?? stretch.first_year,
  last: stretch.last_year,
});

/** Whether a stretch's total holds a value that is open to change. */
export function totalIsOpen(stretch: Stretch): boolean {
  const { first } = stretchSpan(stretch);
  return (
    stretch.total !== null &&
    [...stretch.preliminary, ...stretch.recent].some((year) => year >= first)
  );
}

export interface GlacierModel {
  code: string;
  /** The country's name, and whether it has a page. */
  country: Forms;
  hasCountryPage: boolean;
  glacier: Glacier;
  measured: YearRange;
  years: GlacierYear[];
  gaps: YearRange[];
  preliminary: YearRange[];
  recent: YearRange[];
  spread: YearRange[];
  reconstructed: YearRange[];
  /** Whether calving differs between the years, so the table says it for each. */
  calvingMixed: boolean;
  lead: Stretch;
  /** The names beside the one shown. */
  otherNames: string[];
  parent: { name: string; id: number | null } | null;
  /** Glaciers of the country with a value, and those with a page. */
  countryMeasured: number;
  countryPublished: number;
  source: Manifest["sources"][number];
}

export function glacierModel(l: Lang, data: DataSet, id: number): GlacierModel {
  const all = glacierEntries(data);
  const entry = all.find((e) => e.glacier.id === id);
  if (!entry) throw new Error(`The set has no glacier ${id}`);
  const { code, file, glacier } = entry;
  const source = data.manifest.sources.find((s) => s.id === SOURCE);
  if (!source) throw new Error(`The manifest lacks the source ${SOURCE}`);
  const years = glacierYears(glacier);
  const where = (test: (y: GlacierYear) => boolean) =>
    yearRanges(years.filter(test).map((y) => y.year));
  const lead = glacier.stretches[glacier.lead];
  if (!lead) throw new Error(`Glacier ${id} leads with no stretch`);
  const country = data.countries()[code];
  const calvings = new Set(years.flatMap((y) => (y.calving ? [y.calving] : [])));
  const parentHasPage = all.some((e) => e.glacier.id === glacier.parent);
  const name = glacier.name;
  return {
    code,
    country: l.place(code, country?.name ?? file.name),
    hasCountryPage: country !== undefined,
    glacier,
    measured: { first: glacier.first_year, last: lastYear(glacier) },
    years,
    gaps: where((y) => y.balance === null),
    preliminary: where((y) => y.status === "preliminary"),
    recent: where((y) => y.status === "recent"),
    spread: where((y) => y.method === "spread"),
    reconstructed: where((y) => y.method === "reconstructed"),
    calvingMixed: calvings.size > 1,
    lead,
    otherNames: glacier.full_names.filter((other) => other !== name),
    parent: glacier.parent_name
      ? { name: glacier.parent_name, id: parentHasPage ? glacier.parent : null }
      : null,
    countryMeasured: file.measured,
    countryPublished: file.glaciers.length,
    source,
  };
}

/** One glacier of a country page's list. */
export interface CountryGlacier {
  id: number;
  name: string;
  measured: YearRange;
  years: number;
  /** The latest qualifying stretch: what its total covers, or why it has none. */
  lead: Stretch;
  open: boolean;
  calving: Calving;
  front: Glacier["front"];
}

export interface CountryGlaciers {
  /** The country's name. */
  name: Forms;
  /** How many glaciers have a value, listed or not. */
  measured: number;
  /** The years without a gap a glacier needs to be listed. */
  minYears: number;
  glaciers: CountryGlacier[];
}

/** What the Glaciers section of a country lists, or `null` where the set has none. */
export function countryGlaciers(l: Lang, data: DataSet, code: string): CountryGlaciers | null {
  const file = data.glaciers(code);
  if (!file) return null;
  return {
    name: l.place(code, data.countries()[code]?.name ?? file.name),
    measured: file.measured,
    minYears: file.min_years,
    glaciers: file.glaciers.map((glacier) => {
      const lead = glacier.stretches[glacier.lead]!;
      return {
        id: glacier.id,
        name: glacier.name,
        measured: { first: glacier.first_year, last: lastYear(glacier) },
        years: glacier.years,
        lead,
        open: totalIsOpen(lead),
        // The total's own calving beside it, the glacier's where there is none.
        calving: lead.total === null ? glacier.calving : lead.calving,
        front: glacier.front,
      };
    }),
  };
}
