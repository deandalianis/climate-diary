// Burned area and fire seasons (docs/design/fires.md). No page shows them until the country
// pages have their Fires section, so the data set is read without them (lib/data/load.ts).
// Only the Data page names them, since the files it offers hold them.

/** Whether a measurement ID is of fires. */
export function isFires(id: string): boolean {
  return id.startsWith("fires.");
}
