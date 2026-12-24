// The ranking page's rows in words (docs/design/compare.md, "The ranking"), picked from the
// pipeline's file and formatted.
import type { DataSet } from "../data/load";
import type { Ranking } from "../data/schema";
import { DEFAULT_MEASUREMENT } from "../data/site";
import { CHART, RANKING } from "./messages";
import { given, percent, rate } from "./numbers";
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

function stationOf({ station }: RankingRow, digits: number): RankedCountry["station"] {
  const trend = given(station.trend);
  if (trend) {
    return {
      rate: rate(trend.rate, digits),
      interval: RANKING.interval(rate(trend.low, digits), rate(trend.high, digits)),
    };
  }
  if (station.status !== "shown") return { why: RANKING.why[station.status] };
  return { why: station.trend?.reason ?? RANKING.why.not_enough_data };
}

export function rankedCountries(data: DataSet, ranking: Ranking): RankedCountry[] {
  const digits = data.measurements()[ranking.measurement ?? DEFAULT_MEASUREMENT]?.trend_decimals;
  if (digits == null) throw new Error(`ranking.json ranks ${ranking.measurement}, not in the set`);
  const regions = data.regions() ?? {};
  return ranking.rows.map((row): RankedCountry => {
    const less = row.station.less_era5;
    return {
      code: row.code,
      name: row.name,
      region: row.region,
      continent: (row.region && regions[row.region]?.continent) ?? null,
      place: row.place,
      best: row.best,
      worst: row.worst,
      rate: rate(row.rate, digits),
      interval: CHART.interval(rate(row.rate_low, digits), rate(row.rate_high, digits)),
      range: RANKING.range(row.best, row.worst),
      station: stationOf(row, digits),
      less:
        less?.difference == null || less.low === null || less.high === null
          ? null
          : {
              rate: rate(less.difference, digits),
              interval: RANKING.interval(rate(less.low, digits), rate(less.high, digits)),
            },
      records:
        row.station.stations === 0
          ? RANKING.noRecords(row.station.years)
          : RANKING.records(
              row.station.stations,
              row.station.years,
              percent(row.station.land_share),
            ),
    };
  });
}

/** The regions a reader can narrow the list to: each continent with its regions. */
export function rankingRegions(data: DataSet): (Place & { regions: Place[] })[] {
  return regionsOf(data, "continent").map((continent) => ({
    ...continent,
    regions: regionsOf(data, "subregion", continent.code),
  }));
}
