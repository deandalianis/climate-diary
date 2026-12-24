// What the pages need from an output set, derived only by picking and sorting, never by
// computing a climate number.
import type { Lang } from "../i18n/lang";
import type { MapStateOptions, YearSpan } from "../map-state";
import type { DataSet } from "./load";
import type { Countries } from "./schema";

/** The measurement the map opens on, when the set has a map of it. */
export const DEFAULT_MEASUREMENT = "temperature.mean";

/** Map years of every measurement with a map file that has countries, keyed by ID. */
export function mapSpans(data: DataSet): Record<string, YearSpan> {
  const spans: Record<string, YearSpan> = {};
  for (const [id, measurement] of Object.entries(data.measurements())) {
    if (!measurement.map) continue;
    const file = data.map(id);
    if (file?.first_year == null || file.last_year == null) continue;
    spans[id] = { first: file.first_year, last: file.last_year };
  }
  return spans;
}

/** The map state options of a set: its map years and the measurement the map opens on. */
export function mapStateOptions(data: DataSet): MapStateOptions {
  const spans = mapSpans(data);
  const ids = Object.keys(spans).sort();
  const first = ids[0];
  if (first === undefined) throw new Error("The output set has no map file with countries");
  return { spans, defaultMeasurement: DEFAULT_MEASUREMENT in spans ? DEFAULT_MEASUREMENT : first };
}

export type CountryEntry = Countries[string] & {
  code: string;
  /** The English name, where the language has another. */
  english?: string;
};

/** Every country and region by its name in a language, regions first, then by name. */
export function sortedCountries(l: Lang, countries: Countries): CountryEntry[] {
  return Object.entries(countries)
    .map(([code, entry]) => {
      const { name } = l.place(code, entry.name);
      return { ...entry, code, name, ...(name !== entry.name && { english: entry.name }) };
    })
    .sort((a, b) => (a.kind === b.kind ? l.compare(a.name, b.name) : a.kind === "region" ? -1 : 1));
}
