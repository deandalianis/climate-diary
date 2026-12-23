// Fetches the map's files in the browser, each once per page (docs/design/world-map.md,
// "Loading"). Small and free of MapLibre, so the page starts a fetch while the map island
// is still loading.
import { mapFilePath, supportFilePath } from "../paths";
import type { MapFile } from "../data/schema";
import type { SupportFile } from "../data/support";
import { isDefaultPeriod, rebaseMapEntry, writePeriod, type Period } from "../reference";

/** How long a fetch may take before it counts as failed (review F17: nothing waits on). */
export const FETCH_TIMEOUT_MS = 30_000;

const files = new Map<string, Promise<unknown>>();

/** A JSON file of the site, such as the boundary file. */
export async function loadJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

/** A JSON file fetched on first use, then kept. */
export function kept<T>(url: string): Promise<T> {
  let file = files.get(url) as Promise<T> | undefined;
  if (!file) {
    file = loadJson<T>(url);
    // A failed fetch is not kept, so the next request tries again.
    file.catch(() => files.delete(url));
    files.set(url, file);
  }
  return file;
}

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
