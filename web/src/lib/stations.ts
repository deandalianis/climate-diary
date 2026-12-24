// The weather stations of a country (docs/design/stations.md): their files, fetched on
// demand, and what the map and the country pages say about one. Numbers are the set's own.
import type { StationCounts, Stations, StationValues } from "./data/schema";
import { formatNumber, formatValue } from "./format";
import type { Lang } from "./i18n/lang";
import { kept } from "./map/files";
import { stationCountsPath, stationsPath, stationValuesPath } from "./paths";
import { valueIn } from "./years";

export const loadStations = (version: string, code: string): Promise<Stations> =>
  kept(stationsPath(version, code));

export const loadStationCounts = (version: string, measurement: string): Promise<StationCounts> =>
  kept(stationCountsPath(version, measurement));

export const loadStationValues = (
  version: string,
  code: string,
  measurement: string,
  firstYear: number,
): Promise<StationValues> => kept(stationValuesPath(version, code, measurement, firstYear));

/** First year of the value file that holds `year`, or `null` where no station has a value. */
export function runOf(stations: Stations, measurement: string, year: number): number | null {
  const files = stations.measurements.find((m) => m.id === measurement)?.files ?? [];
  return files.find(([first, last]) => year >= first! && year <= last!)?.[0] ?? null;
}

/** The stations that have a value of a measurement in any year, by their index. */
export function measuring(stations: Stations, measurement: string): number[] {
  const position = stations.measurements.findIndex((m) => m.id === measurement);
  if (position < 0) return [];
  const bit = 1 << position;
  return stations.stations.measured.flatMap((bits, index) => (bits & bit ? [index] : []));
}

const rows = new WeakMap<StationValues, Map<number, number>>();

/** Where each station is in a value file. */
function rowOf(values: StationValues, index: number): number | undefined {
  let found = rows.get(values);
  if (!found) {
    found = new Map(values.stations.map((station, row) => [station, row]));
    rows.set(values, found);
  }
  return found.get(index);
}

/** A station's value in a year; `null` where it has none, or the year has no file. */
export function stationValue(
  values: StationValues | null,
  index: number,
  year: number,
): number | null {
  const row = values ? rowOf(values, index) : undefined;
  if (!values || row === undefined) return null;
  return valueIn(values.values[row]!, values.first_years[row]!, year);
}

/** Whether a supplier's terms keep a station's values from commercial use. */
export const isRestricted = (values: StationValues | null, index: number): boolean =>
  values?.restricted.includes(index) ?? false;

/** One station in words. */
export interface StationWords {
  id: string;
  name: string;
  /** `340 m`, or `Not known`. */
  elevation: string;
  /** `1961–2020 (60 years)`, or `None`. */
  years: string;
}

export function stationWords(l: Lang, stations: Stations, index: number): StationWords {
  const all = stations.stations;
  const [first, last, years] = [all.first_year[index], all.last_year[index], all.years[index]!];
  const elevation = all.elevation[index];
  const id = all.id[index]!;
  return {
    id,
    // GHCN-Monthly writes names with underscores.
    name: all.name[index]?.replaceAll("_", " ").trim() || id,
    elevation: elevation == null ? l.t("stations.notKnown") : `${formatNumber(l, elevation, 0)} m`,
    years:
      first == null || last == null
        ? l.t("stations.noYears")
        : l.t("stations.years", { span: first === last ? first : `${first}–${last}`, years }),
  };
}

/** What names a measurement and formats its values. */
export interface StationMeasurement {
  id: string;
  name: string;
  unit: string;
  decimals: number;
}

/** A station's value as text: `17.24 °C`, or `No value`. */
export const valueWords = (l: Lang, value: number | null, m: StationMeasurement): string =>
  value === null ? l.t("common.noValue") : formatValue(l, value, m.unit, m.decimals);
