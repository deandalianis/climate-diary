// The rows of a country page's station list (docs/design/stations.md). Free of the DOM.
import type { Stations, StationValues } from "./data/schema";
import { inSentence } from "./format";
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

const byName = new Intl.Collator("en", { numeric: true });
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const count = (n: number) => n.toLocaleString("en");

/**
 * The stations that ever had a value of a measurement and whose name or ID holds `filter`:
 * those with a value in the year first, then by name.
 */
export function listStations(
  stations: Stations,
  values: StationValues | null,
  m: StationMeasurement & { id: string },
  year: number,
  filter = "",
): StationTable {
  const wanted = plain(filter.trim());
  const every = measuring(stations, m.id).map((index): StationRow => {
    const value = stationValue(values, index, year);
    return {
      ...stationWords(stations, index),
      value: valueWords(value, m),
      reported: value !== null,
      restricted: value !== null && isRestricted(values, index),
    };
  });
  const reported = every.filter((row) => row.reported).length;
  const rows = every
    .filter((row) => wanted === "" || plain(`${row.name} ${row.id}`).includes(wanted))
    .sort((a, b) => Number(b.reported) - Number(a.reported) || byName.compare(a.name, b.name));
  const found =
    wanted === ""
      ? ""
      : ` ${count(rows.length)} ${rows.length === 1 ? "matches" : "match"} the name.`;
  return {
    summary: `${count(reported)} of the ${count(every.length)} stations that have measured ${inSentence(m.name)} have a value in ${year}.${found}`,
    rows,
  };
}
