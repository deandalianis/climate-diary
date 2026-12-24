// What a country page's script needs to redraw the page against another reference period
// (docs/design/reference-period.md, "What follows the period"): the country's shown series
// entries as the series file gives them, with the measurement and source details their
// words need. Served as /files/<version>/page/<code>.json and fetched only when a reader
// chooses a period other than 1991–2020.
import { areaOf, type LandOf } from "./country";
import type { DataSet } from "./data/load";
import type { Manifest, Measurements, Series } from "./data/schema";
import { mapStateOptions } from "./data/site";
import { latestYear } from "./map-state";
import { isFires } from "./fires";

export interface PageData {
  code: string;
  /** The area of the world or a region, null for a country. */
  area: LandOf | null;
  /** The last year a reference period may end in, as on the map. */
  latest: number;
  /** Every shown series of the country, keyed by measurement ID. */
  series: Record<
    string,
    { measurement: Measurements[string]; entry: Series["measurements"][string] }
  >;
  sources: Manifest["sources"];
}

/** The page data of a country or region, or null for one without a shown series. */
export function pageData(data: DataSet, code: string): PageData | null {
  const country = data.countries()[code];
  if (!country) throw new Error(`No country ${code} in the output set`);
  const measurements = data.measurements();
  const entries = data.series(code)?.measurements ?? {};
  const series: PageData["series"] = {};
  for (const [id, index] of Object.entries(country.measurements)) {
    const measurement = measurements[id];
    const entry = entries[id];
    // The fires have no reference period, and no chart this redraws.
    if (index.status !== "shown" || !measurement || !entry || isFires(id)) continue;
    series[id] = { measurement, entry };
  }
  if (Object.keys(series).length === 0) return null;
  return {
    code,
    area: areaOf(code, country.kind),
    latest: latestYear(mapStateOptions(data)),
    series,
    sources: data.manifest.sources,
  };
}
