import { describe, expect, it } from "vitest";
import pipelineMeasurements from "../../pipeline/src/climate_diary/measurements.json";
import { pickerGroups } from "../src/lib/map/picker";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const all = Object.entries(pipelineMeasurements).map(([id, m]) => ({ id, name: m.name }));

// Review F9: only 5 of 14 measurements could be picked.
describe("pickerGroups", () => {
  it("lists every measurement once, in the six groups", () => {
    const groups = pickerGroups(en, all, new Set(["temperature.mean"]));
    expect(groups.map((g) => g.name)).toEqual([
      "Temperature",
      "Precipitation",
      "Snow",
      "Other",
      "Fires",
      "CO2 emissions",
    ]);
    const listed = groups.flatMap((g) => g.options.map((o) => o.id));
    expect(listed.sort()).toEqual(all.map((m) => m.id).sort());
    const mapped = groups.flatMap((g) => g.options).filter((o) => o.mapped);
    expect(mapped.map((o) => o.id)).toEqual(["temperature.mean"]);
  });

  it("leaves out a group without a measurement", () => {
    const groups = pickerGroups(en, [{ id: "precipitation.total", name: "Rain" }], new Set());
    expect(groups.map((g) => g.name)).toEqual(["Precipitation"]);
  });
});
