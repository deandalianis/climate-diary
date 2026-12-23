// The points of the map's station layer (docs/design/stations.md, "On the map"): a country
// whose stations are not loaded is one point that counts them all, the others a point per
// station. Free of MapLibre, which groups them on the sums of `n` and `r`.
import type { Feature, FeatureCollection, Point } from "geojson";
import type { StationCounts, Stations, StationValues } from "../data/schema";
import { measuring, stationValue } from "../stations";
import { valueIn } from "../years";

export interface StationPoint {
  /** Stations this point stands for, and how many of them have a value in the year. */
  n: number;
  r: number;
  /** The country's code. */
  c: string;
  /** The station's index in its country's list; not there on a country's point. */
  i?: number;
  /** 1 while the values of the year are still loading, so that `r` is of the year before. */
  s?: 1;
}

/** A country whose stations are drawn one by one: its list, and the values of the year. */
export interface CountryDetail {
  stations: Stations;
  /** `null` where no station has a value in the year. */
  values: StationValues | null;
  year: number;
}

const point = (lng: number, lat: number, properties: StationPoint): Feature<Point> => ({
  type: "Feature",
  properties,
  geometry: { type: "Point", coordinates: [lng, lat] },
});

export function stationPoints(
  counts: StationCounts,
  year: number,
  details: ReadonlyMap<string, CountryDetail>,
  middleOf: (code: string) => { lng: number; lat: number } | null,
): FeatureCollection<Point> {
  const features: Feature<Point>[] = [];
  for (const [code, country] of Object.entries(counts.countries)) {
    const detail = details.get(code);
    if (detail) {
      const stale = detail.year === year ? {} : { s: 1 as const };
      const { latitude, longitude } = detail.stations.stations;
      for (const i of measuring(detail.stations, counts.measurement)) {
        const [lng, lat] = [longitude[i], latitude[i]];
        if (lng == null || lat == null) continue;
        const r = stationValue(detail.values, i, detail.year) === null ? 0 : 1;
        features.push(point(lng, lat, { n: 1, r, c: code, i, ...stale }));
      }
      continue;
    }
    const middle = middleOf(code);
    if (!middle) continue;
    const r = valueIn(country.reported, counts.first_year, year) ?? 0;
    features.push(point(middle.lng, middle.lat, { n: country.stations, r, c: code }));
  }
  return { type: "FeatureCollection", features };
}

const stationsOf = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "station" : "stations"}`;

/** `214 stations, 130 with a value in 2025`; `r` is `null` while that year's values load. */
export const groupWords = (n: number, r: number | null, year: number): string =>
  r === null
    ? `${stationsOf(n)}; the values of ${year} are loading`
    : `${stationsOf(n)}, ${r === 0 ? "none" : r.toLocaleString("en")} with a value in ${year}`;
