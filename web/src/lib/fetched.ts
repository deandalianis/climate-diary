// Fetches the site's JSON files in the browser, each once per page. It imports nothing, as
// every page's scripts have it.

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
