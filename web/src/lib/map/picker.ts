// The measurement picker's contents (docs/design/map-controls.md, "Picker"): every
// measurement the manifest publishes, in the groups of the country charts, with the ones
// the map cannot show marked.
import { isFires } from "../fires";
import { CHART_GROUPS, compareMeasurements, groupOf } from "../charts/groups";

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
  const sorted = measurements.filter((m) => !isFires(m.id)).sort(compareMeasurements);
  return CHART_GROUPS.map((group) => ({
    name: group.name,
    options: sorted
      .filter((m) => groupOf(m.id) === group.id)
      .map((m) => ({ id: m.id, name: m.name, mapped: mapped.has(m.id) })),
  })).filter((group) => group.options.length > 0);
}
