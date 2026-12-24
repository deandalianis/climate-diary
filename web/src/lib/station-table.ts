// The rows of a country page's station list (docs/design/stations.md). Free of the DOM.
import type { Stations, StationValues } from "./data/schema";
import type { Lang } from "./i18n/lang";
import {
  isRestricted,
  measuring,
  stationValue,
  stationWords,
  valueWords,
  type StationMeasurement,
  type StationWords,
} from "./stations";

export interface StationRow extends StationWords {
  value: string;
  reported: boolean;
  restricted: boolean;
}

export interface StationTable {
  /** How many have a value, as a sentence. */
  summary: string;
  rows: StationRow[];
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * The stations that ever had a value of a measurement and whose name or ID holds `filter`:
 * those with a value in the year first, then by name.
 */
export function listStations(
  l: Lang,
  stations: Stations,
  values: StationValues | null,
  m: StationMeasurement,
  year: number,
  filter = "",
): StationTable {
  const wanted = plain(filter.trim());
  const every = measuring(stations, m.id).map((index): StationRow => {
    const value = stationValue(values, index, year);
    return {
      ...stationWords(l, stations, index),
      value: valueWords(l, value, m),
      reported: value !== null,
      restricted: value !== null && isRestricted(values, index),
    };
  });
  const reported = every.filter((row) => row.reported).length;
  const rows = every
    .filter((row) => wanted === "" || plain(`${row.name} ${row.id}`).includes(wanted))
    .sort((a, b) => Number(b.reported) - Number(a.reported) || l.compare(a.name, b.name));
  const summary = l.t("stations.summary", {
    reported: l.count(reported),
    every: l.count(every.length),
    name: l.measurement(m.id, m.name),
    year,
  });
  const found = l.t("stations.matches", { count: rows.length });
  return {
    summary: wanted === "" ? summary : `${summary} ${found}`,
    rows,
  };
}
