// The ranking page's rows in words (docs/design/compare.md, "The ranking"), picked from the
// pipeline's file and formatted.
import type { DataSet } from "../data/load";
import type { Ranking } from "../data/schema";
import { DEFAULT_MEASUREMENT } from "../data/site";
import type { Lang } from "../i18n/lang";
import { given, interval, percent, rate } from "./numbers";
import { regionsOf, type Place, type RankingRow } from "./page";

export interface RankedCountry {
  code: string;
  name: string;
  region: string | null;
  continent: string | null;
  place: number;
  best: number;
  worst: number;
  rate: string;
  interval: string;
  range: string;
  /** The station trend and its interval, or why there is none. */
  station: { rate: string; interval: string } | { why: string };
  /** The station trend less ERA5's, with its interval. */
  less: { rate: string; interval: string } | null;
  records: string;
}

/** Whether the row stands on a station trend too. */
export const hasStationTrend = (row: RankedCountry): boolean => "rate" in row.station;

const WHY = {
  no_stations: "ranking.whyNoStations",
  not_enough_data: "ranking.whyNotEnoughData",
  not_applicable: "ranking.whyNotApplicable",
} as const;

function stationOf(l: Lang, { station }: RankingRow, digits: number): RankedCountry["station"] {
  const trend = given(station.trend);
  if (trend) {
    return {
      rate: rate(l, trend.rate, digits),
      interval: interval(l, trend.low, trend.high, digits),
    };
  }
  if (station.status !== "shown") return { why: l.t(WHY[station.status]) };
  return { why: station.trend?.reason ? l.reason(station.trend.reason) : l.t(WHY.not_enough_data) };
}

export function rankedCountries(l: Lang, data: DataSet, ranking: Ranking): RankedCountry[] {
  const digits = data.measurements()[ranking.measurement ?? DEFAULT_MEASUREMENT]?.trend_decimals;
  if (digits == null) throw new Error(`ranking.json ranks ${ranking.measurement}, not in the set`);
  const regions = data.regions() ?? {};
  return ranking.rows.map((row): RankedCountry => {
    const less = row.station.less_era5;
    return {
      code: row.code,
      name: l.place(row.code, row.name).name,
      region: row.region,
      continent: (row.region && regions[row.region]?.continent) ?? null,
      place: row.place,
      best: row.best,
      worst: row.worst,
      rate: rate(l, row.rate, digits),
      interval: interval(l, row.rate_low, row.rate_high, digits),
      range: row.best === row.worst ? `${row.best}` : `${row.best}–${row.worst}`,
      station: stationOf(l, row, digits),
      less:
        less?.difference == null || less.low === null || less.high === null
          ? null
          : {
              rate: rate(l, less.difference, digits),
              interval: interval(l, less.low, less.high, digits),
            },
      records:
        row.station.stations === 0
          ? l.t("ranking.noRecords", { years: row.station.years })
          : l.t("ranking.records", {
              stations: row.station.stations,
              years: row.station.years,
              land: percent(l, row.station.land_share),
            }),
    };
  });
}

/** The regions a reader can narrow the list to: each continent with its regions. */
export function rankingRegions(l: Lang, data: DataSet): (Place & { regions: Place[] })[] {
  return regionsOf(l, data, "continent").map((continent) => ({
    ...continent,
    regions: regionsOf(l, data, "subregion", continent.code),
  }));
}
