// The towns of the lifetime page (docs/design/lifetime.md, "Towns"): finding one by name, and
// its stations' records of a birth year, chosen by the pipeline and picked here.
import type { TownStations, Towns } from "../data/schema";
import type { Lang } from "../i18n/lang";
import type { LifetimeMeasurement, ShownMeasurement } from "./page";

/** What the page knows of the set's towns before a country is chosen. */
export interface TownSettings {
  /** The countries that have a town with a station. */
  countries: string[];
  /** The decimals of each measurement. */
  decimals: Record<LifetimeMeasurement, number>;
}

export interface Town {
  id: number;
  name: string;
  region: string | null;
  /** A larger town near it, where another town has its name and region. */
  near: string | null;
  /** Which file has its stations, or that it has none. */
  part: number;
}

/** A town and the names a search compares. */
interface Entry {
  town: Town;
  names: string[];
  folded: string[];
}

export type TownList = readonly Entry[];

export interface Match {
  town: Town;
  /** The name that matched, where it is not the town's main one. */
  other: string | null;
}

/** Letters that no accent rule takes apart, as a plain keyboard types them. */
const PLAIN: Record<string, string> = {
  ı: "i",
  ł: "l",
  ø: "o",
  đ: "d",
  ð: "d",
  þ: "th",
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ς: "σ",
};

/**
 * A name without case, accents and punctuation, as `fold` in the pipeline's
 * sources/geonames/run.py has it.
 */
export function foldTown(name: string): string {
  return name
    .toLowerCase()
    .replace(/[ıłøđðþßæœς]/g, (letter) => PLAIN[letter]!)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The towns of a file, still the largest first. */
export function readTowns({ regions, near, towns }: Towns): TownList {
  return towns.id.map((id, i) => {
    const names = [towns.name[i]!, ...towns.other_names[i]!];
    const region = towns.region[i] ?? null;
    return {
      town: {
        id,
        name: names[0]!,
        region: region === null ? null : regions[region]!,
        near: near[id] ?? null,
        part: towns.part[i]!,
      },
      names,
      folded: names.map(foldTown),
    };
  });
}

export const townById = (list: TownList, id: number): Town | null =>
  list.find((entry) => entry.town.id === id)?.town ?? null;

/** What follows a town's name to tell it apart: `Iowa`, or `England, near Weymouth`. */
export const townPlace = (l: Lang, { region, near }: Town): string =>
  [region, near === null ? null : l.t("lifetime.townNear", { town: near })]
    .filter(Boolean)
    .join(", ");

/** `Clinton, Iowa`, as the field shows a chosen town. */
export const townLabel = (l: Lang, town: Town): string =>
  [town.name, townPlace(l, town)].filter(Boolean).join(", ");

const matchOf = ({ town, names }: Entry, at: number): Match => ({
  town,
  other: at === 0 ? null : names[at]!,
});

/** The towns with exactly this name, with or without what tells them apart. */
export function townsNamed(l: Lang, list: TownList, text: string): Match[] {
  const wanted = foldTown(text);
  if (wanted === "") return [];
  return list.flatMap((entry) => {
    const { town } = entry;
    const labels = [townLabel(l, town), townLabel(l, { ...town, near: null })];
    if (labels.some((label) => foldTown(label) === wanted)) return [matchOf(entry, 0)];
    const at = entry.folded.indexOf(wanted);
    return at < 0 ? [] : [matchOf(entry, at)];
  });
}

/**
 * The towns with a name, or a word in one, that starts with the text: those of exactly that
 * name first, then the largest.
 */
export function searchTowns(list: TownList, text: string): Match[] {
  const wanted = foldTown(text);
  if (wanted === "") return [];
  const exact: Match[] = [];
  const rest: Match[] = [];
  for (const entry of list) {
    const whole = entry.folded.indexOf(wanted);
    if (whole >= 0) {
      exact.push(matchOf(entry, whole));
      continue;
    }
    const at = entry.folded.findIndex((name) => ` ${name}`.includes(` ${wanted}`));
    if (at >= 0) rest.push(matchOf(entry, at));
  }
  return [...exact, ...rest];
}

type Station = TownStations["stations"][number];
type StationRecord = NonNullable<Station["records"][LifetimeMeasurement]>;
type Births = StationRecord["births"];

/** The station behind a card. */
export interface TownStation {
  id: string;
  name: string;
  /** Its country's code, where that is not the town's. */
  abroad: string | null;
  km: number;
  /** Metres it lies above the town. */
  higher: number;
  /** The first and last year of its record, and how many years have a value. */
  record: { first: number; last: number };
  years: number;
}

export type TownEntry =
  | { id: LifetimeMeasurement; status: "station"; station: TownStation; shown: ShownMeasurement }
  /** `births`: the birth years the stations near can answer for, if any. */
  | { id: LifetimeMeasurement; status: "none"; births: number[] };

/** The one row of a birth year, from the file's lists per field. */
function rowAt(births: Births, at: number): ShownMeasurement["comparison"]["births"][number] {
  return {
    birth_year: births.birth_year[at]!,
    years: births.years[at]!,
    first_shown: births.first_shown[at]!,
    last_shown: births.last_shown[at]!,
    value: births.value[at]!,
    change: births.change[at] ?? null,
    change_low: births.change_low[at] ?? null,
    change_high: births.change_high[at] ?? null,
    result: births.result[at]!,
  };
}

/** For one measurement, the nearest station with a row for the birth year. */
export function townEntry(
  file: TownStations,
  town: Town,
  id: LifetimeMeasurement,
  born: number,
  settings: TownSettings,
): TownEntry {
  const measurement = file.measurements[id];
  const births = new Set<number>();
  for (const [index, km, higher] of file.towns[String(town.id)]?.[id] ?? []) {
    const station = file.stations[index!]!;
    const record = station.records[id];
    if (!record || !measurement) continue;
    const at = record.births.birth_year.indexOf(born);
    if (at < 0) {
      for (const year of record.births.birth_year) births.add(year);
      continue;
    }
    const { source, unit, first_year, last_year } = measurement;
    const last = record.first_year + record.values.length - 1;
    const reported = record.values.filter((value) => value !== null).length;
    return {
      id,
      status: "station",
      station: {
        id: station.id,
        name: station.name?.trim() || station.id,
        abroad: station.country === file.code ? null : station.country,
        km: km!,
        higher: higher!,
        record: { first: record.first_year, last },
        years: reported,
      },
      shown: {
        id,
        status: "shown",
        source,
        restricted: record.restricted,
        unit,
        decimals: settings.decimals[id],
        firstYear: record.first_year,
        values: record.values,
        comparison: {
          source,
          unit,
          latest: { first_year, last_year, ...record.latest },
          births: [rowAt(record.births, at)],
        },
      },
    };
  }
  return { id, status: "none", births: [...births].sort((a, b) => a - b) };
}
