// Fetches map files in the browser, each once per page (docs/design/world-map.md,
// "Loading"). Small and free of MapLibre, so the page starts a fetch while the map island
// is still loading.
import { mapFilePath } from "../paths";
import type { MapFile } from "../data/schema";

const files = new Map<string, Promise<MapFile>>();

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

/** The map file of a measurement in a data version; fetched on first use, then kept. */
export function loadMapFile(dataVersion: string, measurement: string): Promise<MapFile> {
  const url = mapFilePath(dataVersion, measurement);
  let file = files.get(url);
  if (!file) {
    file = fetchJson<MapFile>(url);
    // A failed fetch is not kept, so the next request tries again.
    file.catch(() => files.delete(url));
    files.set(url, file);
  }
  return file;
}

/** A JSON file of the site, such as the boundary file. */
export function loadJson<T>(url: string): Promise<T> {
  return fetchJson<T>(url);
}
