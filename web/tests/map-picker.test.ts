import { describe, expect, it } from "vitest";
import pipelineMeasurements from "../../pipeline/src/climate_diary/measurements.json";
import { isFires } from "../src/lib/fires";
import { pickerGroups } from "../src/lib/map/picker";

const all = Object.entries(pipelineMeasurements).map(([id, m]) => ({ id, name: m.name }));

// Review F9: only 5 of 14 measurements could be picked.
describe("pickerGroups", () => {
  it("lists every measurement but the fires once, in the five groups", () => {
    const groups = pickerGroups(all, new Set(["temperature.mean"]));
    expect(groups.map((g) => g.name)).toEqual([
      "Temperature",
      "Precipitation",
      "Snow",
      "Other",
      "CO2 emissions",
    ]);
    const listed = groups.flatMap((g) => g.options.map((o) => o.id));
    expect(listed.sort()).toEqual(
      all
        .map((m) => m.id)
        .filter((id) => !isFires(id))
        .sort(),
    );
    const mapped = groups.flatMap((g) => g.options).filter((o) => o.mapped);
    expect(mapped.map((o) => o.id)).toEqual(["temperature.mean"]);
  });

  it("leaves out a group without a measurement", () => {
    const groups = pickerGroups([{ id: "precipitation.total", name: "Rain" }], new Set());
    expect(groups.map((g) => g.name)).toEqual(["Precipitation"]);
  });
});
