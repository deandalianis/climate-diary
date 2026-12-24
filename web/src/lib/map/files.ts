// Fetches the map's files in the browser, each once per page (docs/design/world-map.md,
// "Loading"). Small and free of MapLibre, so the page starts a fetch while the map island
// is still loading.
import { kept } from "../fetched";
import { mapFilePath, supportFilePath } from "../paths";
import type { MapFile } from "../data/schema";
import type { SupportFile } from "../data/support";
import { isDefaultPeriod, rebaseMapEntry, writePeriod, type Period } from "../reference";

export interface MeasurementFiles {
  map: MapFile;
  support: SupportFile;
}

/** The files of a measurement in a data version; fetched on first use, then kept. */
export async function loadMeasurementFiles(
  dataVersion: string,
  measurement: string,
): Promise<MeasurementFiles> {
  const [map, support] = await Promise.all([
    kept<MapFile>(mapFilePath(dataVersion, measurement)),
    kept<SupportFile>(supportFilePath(dataVersion, measurement)),
  ]);
  return { map, support };
}

/** A map file's countries as the map reads them, each perhaps without a reference. */
export type ShownMap = Omit<MapFile, "countries"> & {
  countries: Record<string, MapFile["countries"][string] & { noReference?: true }>;
};

const rebased = new WeakMap<MapFile, Map<string, ShownMap>>();

/**
 * A map file against a reference period (docs/design/reference-period.md): each country
 * re-based on its own mean over the period, or marked as without a reference. The file as
 * fetched for 1991–2020, and each other period's once, then kept.
 */
export function mapAgainst(map: MapFile, period: Period): ShownMap {
  if (isDefaultPeriod(period) || map.anomaly_unit === null || map.first_year === null) return map;
  const kept = rebased.get(map) ?? new Map<string, ShownMap>();
  rebased.set(map, kept);
  const key = writePeriod(period);
  let shown = kept.get(key);
  if (!shown) {
    const { anomaly_unit: unit, first_year: first } = map;
    shown = {
      ...map,
      countries: Object.fromEntries(
        Object.entries(map.countries).map(([code, entry]) => [
          code,
          rebaseMapEntry(entry, first, unit, period),
        ]),
      ),
    };
    kept.set(key, shown);
  }
  return shown;
}
