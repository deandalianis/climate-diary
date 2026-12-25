// Burned area and fire seasons (docs/design/fires.md). They are no climate record, so the
// pages keep them out of what they say about a country's climate and show them in a
// section of their own (lib/fires/section.ts). The map shows the share of the land.

/** Whether a measurement ID is of fires. */
export function isFires(id: string): boolean {
  return id.startsWith("fires.");
}

export const BURNED_AREA = "fires.burned_area";
export const CROPLAND_BURNED = "fires.burned_area.cropland";
/** The share of a country's land that burned: the one measurement of fires with a map. */
export const BURNED_SHARE = "fires.burned_share";
export const FIRE_SEASON = "fires.season_length";
