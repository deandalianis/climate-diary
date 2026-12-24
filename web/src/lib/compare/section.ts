// The comparison of a country with its region and the world on its page, and the list of
// countries on a region's (docs/design/compare.md). Every number is picked from the
// pipeline's files and formatted.
import { compareMeasurements } from "../charts/groups";
import { WORLD } from "../country";
import type { DataSet } from "../data/load";
import { DEFAULT_MEASUREMENT } from "../data/site";
import { ERA5 } from "../era5";
import { comparePath } from "./address";
import { CHART, inText, REGION, SECTION } from "./messages";
import { given, percent, rate, type Given } from "./numbers";
import {
  hasCompare,
  hasRanking,
  mostOfRegion,
  regionOf,
  regionsOf,
  restrictedIn,
  type Comparison,
  type Place,
} from "./page";
import { verdict } from "./verdict";

export interface TrendRow {
  label: string;
  trend: string;
  interval: string | null;
  /** The country's trend less this one's, with its interval. */
  difference: string | null;
}

export interface MeasurementRow {
  name: string;
  /** The trend of the country's stations, where the row compares ERA5 instead. */
  stations: string | null;
  restricted: boolean;
  /** One for each place compared with, in the order of `others`. */
  cells: { short: string; details: string[] }[];
}

export interface ComparedSection {
  country: string;
  title: string;
  /** What the country is compared with. */
  others: Place[];
  temperature: { intro: string; sentences: string[]; rows: TrendRow[] } | null;
  /** The heading over `measurements`: what they are and, where it is one, their source. */
  othersTitle: string;
  measurements: MeasurementRow[];
  notes: string[];
  ranking: string | null;
  chart: string;
}

function trendCells(trend: Given | null, unit: string, digits: number, reason: string | null) {
  return trend
    ? {
        trend: `${rate(trend.rate, digits)} ${unit}`,
        interval: CHART.interval(rate(trend.low, digits), rate(trend.high, digits)),
      }
    : { trend: CHART.noTrend(reason), interval: null };
}

function details(c: Comparison, unit: string, digits: number, country: string): string[] {
  if (c.rate == null || c.other_rate == null) return c.reason ? [c.reason] : [];
  if (c.difference == null || c.low == null || c.high == null) return c.reason ? [c.reason] : [];
  return [
    SECTION.detail(
      rate(c.rate, digits),
      rate(c.other_rate, digits),
      unit,
      c.first_year!,
      c.last_year!,
    ),
    SECTION.detailDifference(rate(c.difference, digits), rate(c.low, digits), rate(c.high, digits)),
    ...(c.years_alone ? [SECTION.yearsAlone(c.years_alone, country)] : []),
  ];
}

/** The section of a country, or null where the set has nothing to compare it with. */
export function comparedSection(data: DataSet, code: string): ComparedSection | null {
  const country = data.countries()[code];
  if (!hasCompare(data) || country?.kind !== "country") return null;
  const file = data.compare(code);
  if (!file) return null;
  const { name } = country;
  const measurements = data.measurements();
  const entries = Object.entries(file.measurements)
    .filter(([, entry]) => entry.status === "shown")
    .map(([id, entry]) => ({
      id,
      entry,
      measurement: measurements[id]!,
      name: measurements[id]!.name,
    }))
    .sort(compareMeasurements);
  if (entries.length === 0) return null;

  const region = regionOf(data, code);
  const others: Place[] = [
    ...(region ? [{ code: region.code, name: region.region.name }] : []),
    { code: WORLD, name: data.compare(WORLD)!.name },
  ];
  const against = (comparisons: readonly Comparison[] | undefined, other: Place): Comparison =>
    comparisons?.find((c) => c.with === other.code) ??
    ({ with: other.code, result: "no_series" } as Comparison);

  let temperature: ComparedSection["temperature"] = null;
  const rows: MeasurementRow[] = [];
  let share: number | null = null;
  const restricted = restrictedIn(data, code);
  for (const { id, entry, measurement } of entries) {
    const digits = measurement.trend_decimals ?? measurement.decimals;
    const unit = entry.anomaly_unit!;
    const compared = others.map((other) => ({ other, c: against(entry.comparisons, other) }));
    const headline = data.series(code)?.measurements[id];
    const stations =
      entry.source === ERA5 && headline?.status === "shown" && headline.source !== ERA5
        ? headline.trends.find((t) => t.period === "since_1971")
        : undefined;
    if (id !== DEFAULT_MEASUREMENT || entry.source !== ERA5) {
      const own = given(stations);
      rows.push({
        name: entry.source === ERA5 ? SECTION.era5(measurement.name) : measurement.name,
        stations: own
          ? SECTION.stationTrend(
              rate(own.rate, digits),
              unit,
              stations!.first_year!,
              stations!.last_year!,
            )
          : null,
        restricted: restricted.includes(entry.source),
        cells: compared.map(({ c }) => ({
          short: verdict(id, c).short,
          details: details(c, unit, digits, name),
        })),
      });
      continue;
    }
    const own = entry.trend;
    if (own?.first_year == null || own.last_year == null) continue;
    const inRegion = compared.find(({ other }) => other.code === region?.code);
    share = inRegion?.c.share ?? null;
    temperature = {
      intro: SECTION.temperature(own.first_year, own.last_year),
      sentences: compared.map(({ other, c }) =>
        verdict(id, c).sentence(name, inText(other.code, other.name)),
      ),
      rows: [
        ...(stations
          ? [
              {
                label: SECTION.stations(name),
                ...trendCells(given(stations), unit, digits, stations.reason),
                difference: null,
              },
            ]
          : []),
        {
          label: SECTION.era5(name),
          ...trendCells(given(own), unit, digits, own.reason),
          difference: null,
        },
        ...compared.map(({ other, c }) => {
          const trend = data.compare(other.code)?.measurements[id]?.trend;
          return {
            label: SECTION.era5(other.name),
            ...trendCells(given(trend), unit, digits, trend?.reason ?? null),
            difference:
              c.difference == null || c.low == null || c.high == null
                ? null
                : SECTION.difference(
                    rate(c.difference, digits),
                    rate(c.low, digits),
                    rate(c.high, digits),
                  ),
          };
        }),
      ],
    };
  }
  if (!temperature && rows.length === 0) return null;

  const most = region && mostOfRegion(data, region.code);
  const regionText = region && inText(region.code, region.region.name);
  const notes = [
    SECTION.notes.tested,
    ...(regionText && share !== null
      ? [SECTION.notes.part(name, regionText, percent(share))]
      : [SECTION.notes.partWorld(name)]),
    ...(regionText && most && most.code !== code
      ? [SECTION.notes.most(most.name, regionText, percent(most.share))]
      : []),
    ...(rows.some((row) =>
      row.cells.some((cell) => cell.short === verdict("", { result: "no_series" }).short),
    )
      ? [SECTION.notes.noSeries]
      : []),
  ];
  const ranking = hasRanking(data) ? data.ranking()! : null;
  const place = ranking?.rows.find((row) => row.code === code);
  return {
    country: name,
    title: region ? SECTION.title : SECTION.titleWorld,
    others,
    temperature,
    othersTitle: entries.some(
      ({ id, entry }) => id !== DEFAULT_MEASUREMENT && entry.source === ERA5,
    )
      ? SECTION.othersMixed
      : SECTION.others,
    measurements: rows,
    notes,
    ranking:
      ranking && place
        ? SECTION.ranking(name, place.place, ranking.rows.length, place.best, place.worst)
        : null,
    chart: comparePath(temperature ? DEFAULT_MEASUREMENT : entries[0]!.id, [
      code,
      ...others.map((other) => other.code),
    ]),
  };
}

export interface RegionSection {
  /** The regions of a continent; empty for a finest region. */
  regions: Place[];
  /** The countries of a finest region with their share of its land; empty for a continent. */
  countries: (Place & { share: string })[];
  most: { name: string; share: string } | null;
  chart: string;
}

/** What a region's page says it is made of, or null for anything that is no M49 region. */
export function regionSection(data: DataSet, code: string): RegionSection | null {
  const region = data.regions()?.[code];
  if (!region || !hasCompare(data)) return null;
  const all = data.countries();
  const continent = region.level === "continent";
  const most = mostOfRegion(data, code);
  const collator = new Intl.Collator("en", { sensitivity: "base" });
  return {
    regions: continent ? regionsOf(data, "subregion", code) : [],
    countries: continent
      ? []
      : Object.entries(region.countries)
          .flatMap(([own, share]) =>
            all[own] ? [{ code: own, name: all[own].name, share: percent(share) }] : [],
          )
          .sort((a, b) => collator.compare(a.name, b.name)),
    most: most && { name: most.name, share: percent(most.share) },
    chart: comparePath(
      DEFAULT_MEASUREMENT,
      continent || region.continent === null ? [code, WORLD] : [code, region.continent, WORLD],
    ),
  };
}

/** The line at the top of a region's page: what kind of region it is. */
export function regionLine(data: DataSet, code: string): string {
  const region = data.regions()?.[code];
  if (!region) return REGION.own;
  const continent = region.continent && data.regions()?.[region.continent]?.name;
  return continent ? REGION.regionOf(continent) : REGION.continent;
}
