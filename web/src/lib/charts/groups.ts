// Which group of a country page's charts a measurement belongs to
// (docs/design/country-charts.md, "Groups"). Picked by measurement ID only.

import type { Lang, MessageKey } from "../i18n/lang";

export type ChartGroupId =
  "temperature" | "precipitation" | "snow" | "other" | "fires" | "emissions";

export const CHART_GROUPS: readonly { id: ChartGroupId; name: MessageKey }[] = [
  { id: "temperature", name: "charts.groupTemperature" },
  { id: "precipitation", name: "charts.groupPrecipitation" },
  { id: "snow", name: "charts.groupSnow" },
  { id: "other", name: "charts.groupOther" },
  // Only the map picker: the country pages show fires in a section of their own.
  { id: "fires", name: "charts.groupFires" },
  { id: "emissions", name: "charts.groupEmissions" },
];

// In page order: within a group, charts follow the order of the first rule they match,
// then their name. A measurement no rule matches is in Other (fog, thunder, evaporation,
// CO2 in the air, sea ice).
const RULES: readonly (readonly [prefix: string, group: ChartGroupId])[] = [
  ["temperature.mean", "temperature"],
  ["temperature.max", "temperature"],
  ["temperature.min", "temperature"],
  ["temperature.", "temperature"],
  ["days.max_", "temperature"],
  ["days.min_", "temperature"],
  ["days.frost_free", "temperature"],
  ["degree_days.", "temperature"],
  ["precipitation.", "precipitation"],
  ["days.precipitation_", "precipitation"],
  ["snowfall.", "snow"],
  ["snow_depth.", "snow"],
  ["days.snow", "snow"],
  ["fires.", "fires"],
  ["co2.emissions.fossil", "emissions"],
];

function rule(id: string): number {
  const index = RULES.findIndex(([prefix]) => id.startsWith(prefix));
  return index < 0 ? RULES.length : index;
}

/** The group of a measurement ID. */
export function groupOf(id: string): ChartGroupId {
  return RULES[rule(id)]?.[1] ?? "other";
}

/** Sorts measurements into page order: by rule, then by name. */
export function compareMeasurements(
  l: Lang,
  a: { id: string; name: string },
  b: { id: string; name: string },
): number {
  return rule(a.id) - rule(b.id) || l.compare(a.name, b.name);
}

/** Whether a rise in the measurement is warming, so a trend can be called "warmed". */
export function isTemperature(id: string): boolean {
  return id.startsWith("temperature.");
}
