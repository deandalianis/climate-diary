import { describe, expect, it } from "vitest";
import pipelineMeasurements from "../../pipeline/src/climate_diary/measurements.json";
import type { Countries } from "../src/lib/data/schema";
import { pickerGroups, unmapped } from "../src/lib/map/picker";

const all = Object.entries(pipelineMeasurements).map(([id, m]) => ({ id, name: m.name }));

// Review F9: only 5 of 14 measurements could be picked.
describe("pickerGroups", () => {
  it("lists every measurement once, in the four groups", () => {
    const groups = pickerGroups(all, new Set(["temperature.mean"]));
    expect(groups.map((g) => g.name)).toEqual(["Temperature", "Precipitation", "Snow", "Other"]);
    const listed = groups.flatMap((g) => g.options.map((o) => o.id));
    expect(listed.sort()).toEqual(all.map((m) => m.id).sort());
    const mapped = groups.flatMap((g) => g.options).filter((o) => o.mapped);
    expect(mapped.map((o) => o.id)).toEqual(["temperature.mean"]);
  });

  it("leaves out a group without a measurement", () => {
    const groups = pickerGroups([{ id: "precipitation.total", name: "Rain" }], new Set());
    expect(groups.map((g) => g.name)).toEqual(["Precipitation"]);
  });
});

describe("unmapped", () => {
  it("points to the pages that show a measurement without a map", () => {
    const series = (status: "shown" | "not_enough_data") => ({
      source: "nsidc_sea_ice",
      status,
      shown_years: 40,
      first_year: 1979,
      last_year: 2025,
    });
    const countries: Countries = {
      ATA: {
        name: "Antarctica",
        kind: "country",
        stations: 0,
        measurements: { "sea_ice.extent.mean": series("not_enough_data") },
      },
      XAR: {
        name: "Arctic",
        kind: "region",
        stations: 0,
        measurements: { "sea_ice.extent.mean": series("shown") },
      },
    };
    const groups = pickerGroups(
      [
        { id: "sea_ice.extent.mean", name: "Sea ice" },
        { id: "temperature.mean", name: "Mean temperature" },
      ],
      new Set(["temperature.mean"]),
    );
    expect(unmapped(groups, countries)).toEqual([
      { name: "Sea ice", places: [{ code: "XAR", name: "Arctic" }] },
    ]);
  });
});
