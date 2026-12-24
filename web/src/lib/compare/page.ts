// What the compare page, the ranking and the comparison on a country page need from an output
// set (docs/design/compare.md): the pipeline's numbers, picked and never computed here. Runs
// at build time; the browser gets a place as /files/<version>/compare/<code>.json.
import { compareMeasurements } from "../charts/groups";
import { WORLD } from "../country";
import type { DataSet } from "../data/load";
import type { Compare, Ranking, Regions } from "../data/schema";
import { DEFAULT_MEASUREMENT, sortedCountries } from "../data/site";
import type { Lang } from "../i18n/lang";
import { MOST_PLACES, type Options } from "./address";

export type Region = Regions["regions"][string];
type Entry = Compare["measurements"][string];
export type Trend = NonNullable<Entry["trend"]>;
export type Comparison = NonNullable<Entry["comparisons"]>[number];
export type RankingRow = Ranking["rows"][number];

/** A country with more of its region's land than this is named, as it makes most of the mean. */
const MOST_OF_REGION = 0.5;

const lists = (data: DataSet, path: string) => data.manifest.files.some((f) => f.path === path);

/** Whether the set has series to compare; one made before they existed has none. */
export function hasCompare(data: DataSet): boolean {
  return lists(data, `compare/${WORLD}.json`) && lists(data, "regions.json");
}

export function hasRanking(data: DataSet): boolean {
  return hasCompare(data) && lists(data, "ranking.json");
}

/** The country that is most of a region's land, where one is. */
export function mostOfRegion(
  data: DataSet,
  code: string,
): { code: string; name: string; share: number } | null {
  const shares = Object.entries(data.regions()?.[code]?.countries ?? {});
  const found = shares.find(([, share]) => share > MOST_OF_REGION);
  const name = found && data.countries()[found[0]]?.name;
  return name ? { code: found[0], name, share: found[1] } : null;
}

/** The finest region a country is in, or null (Antarctica, and a set without regions). */
export function regionOf(data: DataSet, country: string): { code: string; region: Region } | null {
  const found = Object.entries(data.regions() ?? {}).find(
    ([, region]) => region.level === "subregion" && Object.hasOwn(region.countries, country),
  );
  return found ? { code: found[0], region: found[1] } : null;
}

export interface Place {
  code: string;
  name: string;
}

/** The regions of a level, by name; those of one continent where it is given. */
export function regionsOf(
  l: Lang,
  data: DataSet,
  level: Region["level"],
  continent: string | null = null,
): Place[] {
  return Object.entries(data.regions() ?? {})
    .filter(([, r]) => r.level === level && (continent === null || r.continent === continent))
    .map(([code, { name }]) => ({ code, name: l.place(code, name).name }))
    .sort((a, b) => l.compare(a.name, b.name));
}

export interface PlaceGroups {
  world: Place[];
  continents: Place[];
  regions: Place[];
  countries: Place[];
}

/** Every place with a file to compare, in the groups of the page's list. */
export function placeGroups(l: Lang, data: DataSet): PlaceGroups {
  const has = ({ code }: Place) => lists(data, `compare/${code}.json`);
  const world = data.compare(WORLD);
  return {
    world: world ? [{ code: WORLD, name: l.place(WORLD, world.name).name }] : [],
    continents: regionsOf(l, data, "continent").filter(has),
    regions: regionsOf(l, data, "subregion").filter(has),
    countries: sortedCountries(l, data.countries())
      .filter((c) => c.kind === "country" && has(c))
      .map(({ code, name }) => ({ code, name })),
  };
}

export interface ComparedMeasurement {
  id: string;
  /** In the language of the page. */
  name: string;
  /** The published unit of the anomalies, and whether they are a share of the normal. */
  unit: string;
  ratio: boolean;
  decimals: number;
  trendDecimals: number;
}

/** The measurements the world can be compared in, mean temperature first. */
export function comparedMeasurements(l: Lang, data: DataSet): ComparedMeasurement[] {
  const measurements = data.measurements();
  return Object.keys(data.compare(WORLD)?.measurements ?? {})
    .map((id): ComparedMeasurement => {
      const m = measurements[id];
      if (!m || m.anomaly_unit === null) throw new Error(`compare/ has no measurement ${id}`);
      const decimals = m.anomaly_decimals ?? m.decimals;
      return {
        id,
        name: l.measurement(id, m.name).name,
        unit: m.anomaly_unit,
        ratio: m.anomaly_unit !== m.unit,
        decimals,
        trendDecimals: m.trend_decimals ?? decimals,
      };
    })
    .sort((a, b) => compareMeasurements(l, a, b));
}

/** What the compare page can show, and what it opens on: the continents' mean temperature. */
export function compareOptions(l: Lang, data: DataSet): Options {
  const groups = placeGroups(l, data);
  const measurements = comparedMeasurements(l, data).map(({ id }) => id);
  const start = groups.continents.length > 0 ? groups.continents : groups.world;
  return {
    measurements,
    places: Object.values(groups)
      .flat()
      .map(({ code }) => code),
    defaultMeasurement: measurements.includes(DEFAULT_MEASUREMENT)
      ? DEFAULT_MEASUREMENT
      : measurements[0]!,
    defaultPlaces: start.slice(0, MOST_PLACES).map(({ code }) => code),
  };
}

export type PlaceSeries = Omit<Entry, "comparisons"> & {
  /** Whether its values may not be used commercially. */
  restricted: boolean;
};

/** What the compare page fetches of a place: the same file for every language. */
export interface PlaceData {
  code: string;
  /** As published. */
  name: string;
  kind: Compare["kind"];
  /** The country that is most of a region's land, where one is. */
  most: { code: string; name: string; share: number } | null;
  /** By measurement ID. */
  measurements: Record<string, PlaceSeries>;
}

/** The sources whose values in the comparison file of a place are restricted. */
export function restrictedIn(data: DataSet, code: string): readonly string[] {
  return data.manifest.files.find((f) => f.path === `compare/${code}.json`)?.restricted ?? [];
}

export function placeData(data: DataSet, code: string): PlaceData {
  const file = data.compare(code);
  if (!file) throw new Error(`The output set has no compare/${code}.json`);
  const most = mostOfRegion(data, code);
  // The terms of the place's own series: the comparisons, whose sources the comparison file
  // is marked for too, are not sent.
  const restricted =
    data.manifest.files.find((f) => f.path === `series/${code}.json`)?.restricted ?? [];
  return {
    code,
    name: file.name,
    kind: file.kind,
    most,
    measurements: Object.fromEntries(
      Object.entries(file.measurements).map(([id, entry]) => {
        const own: Partial<Entry> & Pick<Entry, "source" | "status"> = { ...entry };
        delete own.comparisons;
        return [
          id,
          {
            ...own,
            restricted: entry.status === "shown" && restricted.includes(entry.source),
          },
        ];
      }),
    ),
  };
}
