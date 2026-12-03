// The measurement picker's contents (docs/design/map-controls.md, "Picker"): every
// measurement the manifest publishes, in the groups of the country charts, and where to
// find the ones the map cannot show.
import { CHART_GROUPS, compareMeasurements, groupOf } from "../charts/groups";
import type { Countries } from "../data/schema";
import { sortedCountries } from "../data/site";

export interface PickerOption {
  id: string;
  name: string;
  /** Whether the map can show it. */
  mapped: boolean;
}

export interface PickerGroup {
  name: string;
  options: PickerOption[];
}

/** Every measurement by group, in the charts' order; a group without one is left out. */
export function pickerGroups(
  measurements: readonly { id: string; name: string }[],
  mapped: ReadonlySet<string>,
): PickerGroup[] {
  const sorted = [...measurements].sort(compareMeasurements);
  return CHART_GROUPS.map((group) => ({
    name: group.name,
    options: sorted
      .filter((m) => groupOf(m.id) === group.id)
      .map((m) => ({ id: m.id, name: m.name, mapped: mapped.has(m.id) })),
  })).filter((group) => group.options.length > 0);
}

export interface Unmapped {
  name: string;
  /** The pages that chart it: regions first, then countries by name. */
  places: { code: string; name: string }[];
}

/** The measurements without a map, each with the pages that show it. */
export function unmapped(groups: readonly PickerGroup[], countries: Countries): Unmapped[] {
  const sorted = sortedCountries(countries);
  return groups
    .flatMap((group) => group.options)
    .filter((option) => !option.mapped)
    .map((option) => ({
      name: option.name,
      places: sorted
        .filter((c) => c.measurements[option.id]?.status === "shown")
        .map((c) => ({ code: c.code, name: c.name })),
    }));
}
