// The comparison of a country with its region and the world on its page, and the list of
// countries on a region's (docs/design/compare.md). Every number is picked from the
// pipeline's files and formatted.
import { compareMeasurements } from "../charts/groups";
import { WORLD } from "../country";
import type { DataSet } from "../data/load";
import { DEFAULT_MEASUREMENT } from "../data/site";
import { ERA5 } from "../era5";
import { unitOf } from "../format";
import { GPCC } from "../gpcc";
import type { Forms, Lang } from "../i18n/lang";
import { comparePath } from "./address";
import { given, interval, percent, rate, rateOf, type Given } from "./numbers";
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
  source: string;
  /** The trend of the country's stations, where the row compares ERA5 or GPCC instead. */
  stations: string | null;
  restricted: boolean;
  /** One for each place compared with, in the order of `others`. */
  cells: { short: string; details: string[] }[];
}

export interface ComparedSection {
  country: Forms;
  title: string;
  /** What the country is compared with. */
  others: Forms[];
  temperature: { intro: string; sentences: string[]; rows: TrendRow[] } | null;
  /** The heading over `measurements`: what they are and, where it is one, their source. */
  othersTitle: string;
  measurements: MeasurementRow[];
  notes: string[];
  ranking: string | null;
  chart: string;
}

/** The sources that a row names, since they are not the country's weather stations. */
const MARKED: Readonly<Record<string, "compared.ofEra5" | "compared.ofGpcc">> = {
  [ERA5]: "compared.ofEra5",
  [GPCC]: "compared.ofGpcc",
};

function trendCells(
  l: Lang,
  trend: Given | null,
  unit: string,
  digits: number,
  reason: string | null,
) {
  if (trend) {
    return {
      trend: rateOf(l, trend.rate, unit, digits),
      interval: interval(l, trend.low, trend.high, digits),
    };
  }
  const none = reason
    ? l.t("compare.noTrendWhy", { reason: l.reason(reason) })
    : l.t("compare.noTrend");
  return { trend: none, interval: null };
}

function details(l: Lang, c: Comparison, unit: string, digits: number, country: Forms): string[] {
  if (
    c.rate == null ||
    c.other_rate == null ||
    c.difference == null ||
    c.low == null ||
    c.high == null
  ) {
    return c.reason ? [l.reason(c.reason)] : [];
  }
  return [
    l.t("compared.detail", {
      rate: rate(l, c.rate, digits),
      other: rate(l, c.other_rate, digits),
      unit: unitOf(l, c.other_rate, unit, digits),
      first: c.first_year!,
      last: c.last_year!,
    }),
    l.t("compared.detailDifference", {
      difference: rate(l, c.difference, digits),
      low: rate(l, c.low, digits),
      high: rate(l, c.high, digits),
    }),
    ...(c.years_alone
      ? [l.t("compared.yearsAlone", { years: c.years_alone, place: country })]
      : []),
  ];
}

/** The section of a country, or null where the set has nothing to compare it with. */
export function comparedSection(l: Lang, data: DataSet, code: string): ComparedSection | null {
  const country = data.countries()[code];
  if (!hasCompare(data) || country?.kind !== "country") return null;
  const file = data.compare(code);
  if (!file) return null;
  const place = l.place(code, country.name);
  const measurements = data.measurements();
  const entries = Object.entries(file.measurements)
    .filter(([, entry]) => entry.status === "shown")
    .map(([id, entry]) => ({
      id,
      entry,
      measurement: measurements[id]!,
      name: l.measurement(id, measurements[id]!.name).name,
    }))
    .sort((a, b) => compareMeasurements(l, a, b));
  if (entries.length === 0) return null;

  const region = regionOf(data, code);
  const others = [
    ...(region ? [{ code: region.code, forms: l.place(region.code, region.region.name) }] : []),
    { code: WORLD, forms: l.place(WORLD, data.compare(WORLD)!.name) },
  ];
  type Other = (typeof others)[number];
  const against = (comparisons: readonly Comparison[] | undefined, other: Other): Comparison =>
    comparisons?.find((c) => c.with === other.code) ??
    ({ with: other.code, result: "no_series" } as Comparison);

  let temperature: ComparedSection["temperature"] = null;
  const rows: MeasurementRow[] = [];
  let share: number | null = null;
  let gaugesTo: number | null = null; // the last year of GPCC, where a row is from it
  const restricted = restrictedIn(data, code);
  for (const { id, entry, measurement, name } of entries) {
    const digits = measurement.trend_decimals ?? measurement.decimals;
    const unit = entry.anomaly_unit!;
    const compared = others.map((other) => ({ other, c: against(entry.comparisons, other) }));
    const headline = data.series(code)?.measurements[id];
    const stations =
      MARKED[entry.source] && headline?.status === "shown" && headline.source !== entry.source
        ? headline.trends.find((t) => t.period === "since_1971")
        : undefined;
    if (id !== DEFAULT_MEASUREMENT || entry.source !== ERA5) {
      const own = given(stations);
      const mark = MARKED[entry.source];
      if (entry.source === GPCC) gaugesTo = entry.trend?.last_year ?? null;
      rows.push({
        name: mark ? l.t(mark, { name }) : name,
        source: entry.source,
        stations: own
          ? l.t("compared.stationTrend", {
              rate: rate(l, own.rate, digits),
              unit: unitOf(l, own.rate, unit, digits),
              first: stations!.first_year!,
              last: stations!.last_year!,
            })
          : null,
        restricted: restricted.includes(entry.source),
        cells: compared.map(({ c }) => ({
          short: l.t(verdict(id, c).short),
          details: details(l, c, unit, digits, place),
        })),
      });
      continue;
    }
    const own = entry.trend;
    if (own?.first_year == null || own.last_year == null) continue;
    const inRegion = compared.find(({ other }) => other.code === region?.code);
    share = inRegion?.c.share ?? null;
    temperature = {
      intro: l.t("compared.temperature", { first: own.first_year, last: own.last_year }),
      sentences: compared.map(({ other, c }) =>
        l.t(verdict(id, c).sentence, { a: place, b: other.forms }),
      ),
      rows: [
        ...(stations
          ? [
              {
                label: l.t("compared.ofStations", { place }),
                ...trendCells(l, given(stations), unit, digits, stations.reason),
                difference: null,
              },
            ]
          : []),
        {
          label: l.t("compared.ofEra5", { name: place }),
          ...trendCells(l, given(own), unit, digits, own.reason),
          difference: null,
        },
        ...compared.map(({ other, c }) => {
          const trend = data.compare(other.code)?.measurements[id]?.trend;
          return {
            label: l.t("compared.ofEra5", { name: other.forms }),
            ...trendCells(l, given(trend), unit, digits, trend?.reason ?? null),
            difference:
              c.difference == null || c.low == null || c.high == null
                ? null
                : l.t("compared.difference", {
                    difference: rate(l, c.difference, digits),
                    low: rate(l, c.low, digits),
                    high: rate(l, c.high, digits),
                  }),
          };
        }),
      ],
    };
  }
  if (!temperature && rows.length === 0) return null;

  const most = region && mostOfRegion(data, region.code);
  const area = region && l.place(region.code, region.region.name);
  const noSeries = l.t(verdict("", { result: "no_series" }).short);
  const without = rows.filter((row) => row.cells.some((cell) => cell.short === noSeries));
  const notes = [
    l.t("compared.noteTested"),
    area && share !== null
      ? l.t("compared.notePart", { place, region: area, share: percent(l, share) })
      : l.t("compared.notePartWorld", { place }),
    ...(area && most && most.code !== code
      ? [
          l.t("compared.noteMost", {
            place: l.place(most.code, most.name),
            region: area,
            share: percent(l, most.share),
          }),
        ]
      : []),
    ...(without.some((row) => row.source !== GPCC) ? [l.t("compared.noteNoSeries")] : []),
    ...(without.some((row) => row.source === GPCC) ? [l.t("compared.noteNoGauges")] : []),
    ...(gaugesTo === null ? [] : [l.t("compared.noteGauges", { last: gaugesTo })]),
  ];
  const ranking = hasRanking(data) ? data.ranking()! : null;
  const ranked = ranking?.rows.find((row) => row.code === code);
  return {
    country: place,
    title: l.t(region ? "compared.title" : "compared.titleWorld"),
    others: others.map((other) => other.forms),
    temperature,
    othersTitle: l.t(
      rows.some((row) => row.source === GPCC)
        ? "compared.othersMarked"
        : rows.some((row) => row.source === ERA5)
          ? "compared.othersMixed"
          : "compared.others",
    ),
    measurements: rows,
    notes,
    ranking:
      ranking && ranked
        ? l.t("compared.ranking", {
            place,
            rank: ranked.place,
            total: ranking.rows.length,
            best: ranked.best,
            worst: ranked.worst,
          })
        : null,
    chart: l.path(
      comparePath(temperature ? DEFAULT_MEASUREMENT : entries[0]!.id, [
        code,
        ...others.map((other) => other.code),
      ]),
    ),
  };
}

export interface RegionSection {
  /** The regions of a continent; empty for a finest region. */
  regions: Place[];
  /** The countries of a finest region with their share of its land; empty for a continent. */
  countries: (Place & { share: string })[];
  most: { place: Forms; share: string } | null;
  chart: string;
}

/** What a region's page says it is made of, or null for anything that is no M49 region. */
export function regionSection(l: Lang, data: DataSet, code: string): RegionSection | null {
  const region = data.regions()?.[code];
  if (!region || !hasCompare(data)) return null;
  const all = data.countries();
  const continent = region.level === "continent";
  const most = mostOfRegion(data, code);
  return {
    regions: continent ? regionsOf(l, data, "subregion", code) : [],
    countries: continent
      ? []
      : Object.entries(region.countries)
          .flatMap(([own, share]) =>
            all[own]
              ? [{ code: own, name: l.place(own, all[own].name).name, share: percent(l, share) }]
              : [],
          )
          .sort((a, b) => l.compare(a.name, b.name)),
    most: most && { place: l.place(most.code, most.name), share: percent(l, most.share) },
    chart: l.path(
      comparePath(
        DEFAULT_MEASUREMENT,
        continent || region.continent === null ? [code, WORLD] : [code, region.continent, WORLD],
      ),
    ),
  };
}

/** The line at the top of a region's page: what kind of region it is. */
export function regionLine(l: Lang, data: DataSet, code: string): string {
  const region = data.regions()?.[code];
  if (!region) return l.t("region.own");
  const { continent } = region;
  return continent && data.regions()?.[continent]
    ? l.t("region.regionOf", { place: l.place(continent, data.regions()![continent]!.name) })
    : l.t("region.continent");
}
