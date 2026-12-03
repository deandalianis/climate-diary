// The stations and grid boxes behind each value of a map file, for the map's tooltip
// (docs/design/map-controls.md, "Tooltip"). Runs at build time and only rearranges the
// series files' numbers onto the map file's years.
import { valueIn, yearsFrom } from "../years";
import { DataError, type DataSet } from "./load";

/** One country's counts, an entry per year of the file; `null` where its series has none. */
export interface Support {
  stations: (number | null)[];
  boxes: (number | null)[];
}

export interface SupportFile {
  first_year: number | null;
  countries: Record<string, Support>;
}

export function supportFile(data: DataSet, measurement: string): SupportFile {
  const map = data.map(measurement);
  if (!map) throw new DataError(`The output set has no map of ${measurement}`);
  const { first_year: first, last_year: last } = map;
  const countries: Record<string, Support> = {};
  if (first === null || last === null) return { first_year: first, countries };
  const years = yearsFrom(first, last - first + 1);
  for (const [code, onMap] of Object.entries(map.countries)) {
    const entry = data.series(code)?.measurements[measurement];
    if (!entry || entry.source !== onMap.source) {
      throw new DataError(
        `${code} is on the map of ${measurement} from ${onMap.source}, but series/${code}.json has no such series`,
      );
    }
    const along = (counts: readonly (number | null)[] | undefined) =>
      years.map((year) => valueIn(counts ?? [], entry.first_year, year));
    countries[code] = { stations: along(entry.stations), boxes: along(entry.boxes) };
  }
  return { first_year: first, countries };
}
