// What the Fires section of a country page shows (docs/design/fires.md, "The section"),
// picked from the country's series file. The only thing worked out here is which years had
// the most; every number is the pipeline's.
import type { SeriesEntry } from "../country";
import type { DataSet } from "../data/load";
import { BURNED_AREA, CROPLAND_BURNED, FIRE_SEASON } from "../fires";
import { formatNumber } from "../format";
import { valueIn, yearsFrom } from "../years";
import { FIRES, type YearArea } from "./messages";

/** How many years the sentence of the worst years names, ties aside. */
const WORST = 3;
/** The most it names where years tie with the last of them. */
const WORST_TIED = 5;

export interface FireYear {
  year: number;
  area: number | null;
  cropland: number | null;
  season: number | null;
}

export interface FireRow {
  year: number;
  /** `null` for a year without data, which the table says across the columns. */
  cells: { area: string; cropland: string; season: string } | null;
}

export interface FireValues {
  first: number;
  last: number;
  years: FireYear[];
  rows: FireRow[];
  /** Whether the set publishes the season length at all. */
  hasSeason: boolean;
  /** The worst years in a sentence, or that nothing was recorded. */
  worst: string;
  season: string | null;
  source: string;
}

export interface FiresSection {
  code: string;
  name: string;
  /** `null` for a country the source gives no values of. */
  values: FireValues | null;
  /** What this country's area holds besides its name, where that differs. */
  parts: string | null;
}

/** Hectares with thousands separators. */
export const hectares = (value: number): string => value.toLocaleString("en-GB");

/** The sentence about the years with the most burned area. */
export function worstSentence(name: string, years: readonly FireYear[]): string {
  const burned = years
    .filter((y): y is FireYear & { area: number } => y.area !== null && y.area > 0)
    .sort((a, b) => b.area - a.area || a.year - b.year);
  const given = years.filter((y) => y.area !== null);
  if (burned.length === 0) {
    return FIRES.nothing(name, given[0]!.year, given.at(-1)!.year);
  }
  const named = (list: typeof burned): YearArea[] =>
    list.map((y) => ({ year: y.year, area: hectares(y.area) }));
  if (burned.length <= WORST) return FIRES.onlyYears(named(burned));
  const least = burned[WORST - 1]!.area;
  let worst = burned.filter((y) => y.area >= least);
  if (worst.length > WORST_TIED) {
    worst = burned.filter((y) => y.area > least);
    if (worst.length === 0) {
      const tied = burned.filter((y) => y.area === least);
      return FIRES.tied(tied.length, hectares(least));
    }
  }
  return FIRES.worst(named(worst));
}

/** What the section says of the months, from the latest year's published season. */
function seasonSentence(years: readonly FireYear[]): string | null {
  const latest = years.filter((y) => y.area !== null).at(-1);
  if (!latest || !years.some((y) => y.area! > 0)) return null;
  if (latest.season !== null) return FIRES.seasonLatest(latest.year, latest.season);
  if (years.every((y) => y.season === null)) return FIRES.seasonNever;
  return latest.area! > 0 ? FIRES.seasonLatestTooLittle(latest.year) : null;
}

function row({ year, area, cropland, season }: FireYear): FireRow {
  if (area === null) return { year, cells: null };
  const amount = (v: number | null) => (v === null ? "–" : v === 0 ? FIRES.none : hectares(v));
  return {
    year,
    cells: {
      area: amount(area),
      cropland: amount(cropland),
      season: season !== null ? formatNumber(season, 0) : area > 0 ? FIRES.seasonTooLittle : "–",
    },
  };
}

/** The values of a country's fire series, or `null` when it has none. */
function fireValues(data: DataSet, code: string, name: string): FireValues | null {
  const entries: Partial<Record<string, SeriesEntry>> = data.series(code)?.measurements ?? {};
  const burned = entries[BURNED_AREA];
  if (!burned || burned.status !== "shown") return null;
  const at = (id: string, year: number) => {
    const entry = entries[id];
    return entry ? valueIn(entry.value, entry.first_year, year) : null;
  };
  const years = yearsFrom(burned.first_year, burned.value.length).map((year) => ({
    year,
    area: at(BURNED_AREA, year),
    cropland: at(CROPLAND_BURNED, year),
    season: at(FIRE_SEASON, year),
  }));
  const given = years.filter((y) => y.area !== null);
  if (given.length === 0) return null;
  const hasSeason = data.manifest.measurements.some((m) => m.id === FIRE_SEASON);
  return {
    first: given[0]!.year,
    last: given.at(-1)!.year,
    years,
    rows: years.map(row),
    hasSeason,
    worst: worstSentence(name, years),
    season: hasSeason ? seasonSentence(years) : null,
    source: burned.source,
  };
}

/**
 * The Fires section of a country, or `null` where there is none: for a region or the world,
 * which the source has no total of, and for a set without fire values.
 */
export function firesSection(data: DataSet, code: string): FiresSection | null {
  const country = data.countries()[code];
  if (!country || country.kind !== "country") return null;
  if (!data.manifest.measurements.some((m) => m.id === BURNED_AREA)) return null;
  const values = fireValues(data, code, country.name);
  return {
    code,
    name: country.name,
    values,
    parts: values ? (FIRES.parts[code] ?? null) : null,
  };
}
