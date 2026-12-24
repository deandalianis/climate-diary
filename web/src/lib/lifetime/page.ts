// What the lifetime page needs from an output set (docs/design/lifetime.md): the pipeline's
// comparisons, picked and never computed here. Runs at build time; the browser gets it as
// /files/<version>/lifetime/<code>.json.
import { sourceLabel } from "../country";
import type { DataSet } from "../data/load";
import type { Countries, Lifetime } from "../data/schema";
import { sortedCountries } from "../data/site";
import type { BirthYears } from "./address";
import { comparableBirths } from "./card";
import type { TownSettings } from "./towns";

/** The measurements compared, in page order. */
export const LIFETIME_MEASUREMENTS = [
  "days.max_at_least_32.2c",
  "days.min_at_most_0c",
  "precipitation.total",
] as const;
export type LifetimeMeasurement = (typeof LIFETIME_MEASUREMENTS)[number];

/** The earliest birth year the page takes; the pipeline compares none before it. */
export const FIRST_BIRTH_YEAR = 1900;

export type Comparison = NonNullable<Lifetime["measurements"][LifetimeMeasurement]>;
export type Birth = Comparison["births"][number];

export interface ShownMeasurement {
  id: LifetimeMeasurement;
  status: "shown";
  /** The source in words, and whether its values may not be used commercially. */
  source: string;
  restricted: boolean;
  unit: string;
  decimals: number;
  /** The country's yearly values, as its series file gives them. */
  firstYear: number;
  values: (number | null)[];
  comparison: Comparison;
}

export interface MissingMeasurement {
  id: LifetimeMeasurement;
  status: "not_enough_data" | "not_applicable" | "absent";
  /** Years that can be shown, too few for a series. */
  shownYears: number;
  /** No year can be shown, as too few lie in 1991–2020. */
  noBaseline: boolean;
  /** Years with records in which the threshold was never reached. */
  neverReached: number;
}

export type LifetimeEntry = ShownMeasurement | MissingMeasurement;

export interface LifetimeData {
  code: string;
  name: string;
  measurements: LifetimeEntry[];
}

/** Whether the set has comparisons; one made before they existed has none. */
export function hasLifetime(data: DataSet): boolean {
  return data.manifest.files.some((file) => file.path.startsWith("lifetime/"));
}

/** Whether any birth year can be compared for a country, for whatever measurement. */
export function hasComparison(data: DataSet, code: string): boolean {
  return Object.values(data.lifetime(code)?.measurements ?? {}).some(
    ({ births }) => comparableBirths(births).length > 0,
  );
}

/** The countries the page offers, by name. The world has no day counts of its own. */
export function lifetimeCountries(countries: Countries): { code: string; name: string }[] {
  return sortedCountries(countries)
    .filter((country) => country.kind === "country")
    .map(({ code, name }) => ({ code, name }));
}

/** What the page needs to offer towns, or null for a set that has none. */
export function townSettings(data: DataSet): TownSettings | null {
  const { files, sources } = data.manifest;
  const countries = files.flatMap(({ path }) => /^towns\/([A-Z]{3})\.json$/.exec(path)?.[1] ?? []);
  if (countries.length === 0) return null;
  const used = new Set(
    files.filter(({ path }) => path.startsWith("town-stations/")).flatMap((file) => file.sources),
  );
  return {
    countries,
    sources: Object.fromEntries([...used].map((id) => [id, sourceLabel(id, sources)])),
    decimals: Object.fromEntries(
      LIFETIME_MEASUREMENTS.map((id) => [id, data.measurements()[id]?.decimals ?? 0]),
    ) as TownSettings["decimals"],
  };
}

/** The birth years the page takes: up to the last year any country has a value for. */
export function birthYears(data: DataSet): BirthYears {
  const last = Object.values(data.countries()).flatMap((country) =>
    LIFETIME_MEASUREMENTS.flatMap((id) => country.measurements[id]?.last_year ?? []),
  );
  return { first: FIRST_BIRTH_YEAR, last: Math.max(...last) };
}

/** What the page's script fetches for a country, shown series or not. */
export function lifetimeData(data: DataSet, code: string): LifetimeData {
  const country = data.countries()[code];
  if (!country) throw new Error(`No country ${code} in the output set`);
  const path = `lifetime/${code}.json`;
  const file = data.manifest.files.find((f) => f.path === path);
  const comparisons = data.lifetime(code)?.measurements ?? {};
  const entries = data.series(code)?.measurements ?? {};
  return {
    code,
    name: country.name,
    measurements: LIFETIME_MEASUREMENTS.map((id): LifetimeEntry => {
      const index = country.measurements[id];
      const comparison = comparisons[id];
      const entry = entries[id];
      if (index?.status !== "shown") {
        const reasons = entry?.reason ?? [];
        return {
          id,
          status: index?.status ?? "absent",
          shownYears: index?.shown_years ?? 0,
          noBaseline: reasons.includes("no 1991–2020 baseline"),
          neverReached: reasons.filter((reason) => reason === "threshold never reached").length,
        };
      }
      if (!comparison || !entry) throw new Error(`${path} lacks the shown series ${id}`);
      return {
        id,
        status: "shown",
        source: sourceLabel(entry.source, data.manifest.sources),
        restricted: file?.restricted.includes(entry.source) ?? false,
        unit: entry.unit,
        decimals: data.measurements()[id]!.decimals,
        firstYear: entry.first_year,
        values: entry.value,
        comparison,
      };
    }),
  };
}
