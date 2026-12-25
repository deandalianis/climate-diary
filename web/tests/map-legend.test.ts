import { describe, expect, it } from "vitest";
import { PALETTES, scaleFor } from "../src/lib/map/colour";
import type { MeasurementInfo } from "../src/lib/map/describe";
import { rampGradient, legendFor } from "../src/lib/map/legend";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const info = (name: string, unit: string, anomalyUnit: string | null): MeasurementInfo => ({
  name,
  unit,
  anomaly_unit: anomalyUnit,
  decimals: 1,
  anomaly_decimals: 1,
});

// Review F8: the legend always said °C.
describe("legendFor", () => {
  it("names the measurement's own unit in each view", () => {
    const rain = info("Total precipitation", "mm", "% of normal");
    const percent = legendFor(en, scaleFor("precipitation.total", "% of normal", "anomaly"), rain);
    expect(percent).toEqual({
      title: "Share of the 1991–2020 normal (% of normal)",
      ticks: ["≤ 50", "100", "≥ 150"],
      reanalysis: null,
    });
    const millimetres = legendFor(
      en,
      scaleFor("precipitation.total", "% of normal", "value"),
      rain,
    );
    expect(millimetres).toEqual({
      title: "Total precipitation (mm)",
      ticks: ["0", "1500", "≥ 3000"],
      reanalysis: null,
    });
    const days = info("Days with a minimum of 0 °C or less", "days", "days");
    expect(legendFor(en, scaleFor("days.min_at_most_0c", "days", "anomaly"), days).title).toBe(
      "Difference from the 1991–2020 normal (days)",
    );
    for (const { title } of [percent, millimetres]) expect(title).not.toContain("°C");
  });

  it("explains the dots where a country on the map shows ERA5", () => {
    const temperature = { ...info("Mean temperature", "°C", "°C"), reanalysis: true };
    const legend = (view: "anomaly" | "value") =>
      legendFor(en, scaleFor("temperature.mean", "°C", view), temperature).reanalysis;
    expect(legend("anomaly")).toBe("ERA5 reanalysis, a model, not stations");
    expect(legend("value")).toBe("ERA5 reanalysis: only anomalies on this map");
  });

  it("signs differences and marks open ends", () => {
    const temperature = info("Mean temperature", "°C", "°C");
    expect(legendFor(en, scaleFor("temperature.mean", "°C", "anomaly"), temperature).ticks).toEqual(
      ["≤ −3", "0", "≥ +3"],
    );
    expect(legendFor(en, scaleFor("temperature.mean", "°C", "value"), temperature).ticks).toEqual([
      "≤ −10",
      "10",
      "≥ 30",
    ]);
  });
});

describe("the legend of CO2 emissions", () => {
  it("gives the values and says where the scale is logarithmic", () => {
    const total = legendFor(
      en,
      scaleFor("co2.emissions.fossil", null, "anomaly"),
      info("Fossil CO2 emissions", "million tonnes", null),
    );
    expect(total.title).toBe("Fossil CO2 emissions (million tonnes, logarithmic scale)");
    expect(total.ticks).toEqual(["≤ 1", "100", "≥ 10000"]);
    const perPerson = legendFor(
      en,
      scaleFor("co2.emissions.fossil_per_person", null, "anomaly"),
      info("Fossil CO2 emissions per person", "tonnes per person", null),
    );
    expect(perPerson.title).toBe("Fossil CO2 emissions per person (tonnes per person)");
    expect(perPerson.ticks).toEqual(["0", "10", "≥ 20"]);
  });
});

describe("the legend of the share of the land that burned", () => {
  it("runs from a hundredth of a percent to all of the land", () => {
    const share = legendFor(
      en,
      scaleFor("fires.burned_share", null, "anomaly"),
      info("Share of land burned by fires", "% of land", null),
    );
    expect(share).toEqual({
      title: "Share of land burned by fires (% of land, logarithmic scale)",
      ticks: ["≤ 0.01", "1", "100"],
      reanalysis: null,
    });
  });
});

describe("rampGradient", () => {
  it("draws every stop of the ramp, evenly, for both themes", () => {
    for (const name of ["warmer", "sequential"] as const) {
      const { light, dark } = PALETTES[name];
      expect(rampGradient(name)).toBe(
        `linear-gradient(90deg, ${light.map((c, i) => `light-dark(${c}, ${dark[i]})`).join(", ")})`,
      );
    }
    expect(rampGradient("warmer").match(/light-dark/g)).toHaveLength(11);
    expect(rampGradient("sequential").match(/light-dark/g)).toHaveLength(5);
    expect(rampGradient("warmer", "night")).toBe(
      `linear-gradient(90deg, ${PALETTES.warmer.dark.join(", ")})`,
    );
  });
});
