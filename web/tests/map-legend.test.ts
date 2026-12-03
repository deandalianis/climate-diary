import { describe, expect, it } from "vitest";
import { PALETTES, scaleFor } from "../src/lib/map/colour";
import type { MeasurementInfo } from "../src/lib/map/describe";
import { rampGradient, legendFor } from "../src/lib/map/legend";

const info = (name: string, unit: string, anomalyUnit: string): MeasurementInfo => ({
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
    const percent = legendFor(scaleFor("precipitation.total", "% of normal", "anomaly"), rain);
    expect(percent).toEqual({
      title: "Share of the 1991–2020 normal (% of normal)",
      ticks: ["≤ 50", "100", "≥ 150"],
      reanalysis: null,
    });
    const millimetres = legendFor(scaleFor("precipitation.total", "% of normal", "value"), rain);
    expect(millimetres).toEqual({
      title: "Total precipitation (mm)",
      ticks: ["0", "1500", "≥ 3000"],
      reanalysis: null,
    });
    const days = info("Days with a minimum of 0 °C or less", "days", "days");
    expect(legendFor(scaleFor("days.min_at_most_0c", "days", "anomaly"), days).title).toBe(
      "Difference from the 1991–2020 normal (days)",
    );
    for (const { title } of [percent, millimetres]) expect(title).not.toContain("°C");
  });

  it("explains the dots where a country on the map shows ERA5", () => {
    const temperature = { ...info("Mean temperature", "°C", "°C"), reanalysis: true };
    const legend = (view: "anomaly" | "value") =>
      legendFor(scaleFor("temperature.mean", "°C", view), temperature).reanalysis;
    expect(legend("anomaly")).toBe("ERA5 reanalysis, a model, not stations");
    expect(legend("value")).toBe("ERA5 reanalysis: only anomalies on this map");
  });

  it("signs differences and marks open ends", () => {
    const temperature = info("Mean temperature", "°C", "°C");
    expect(legendFor(scaleFor("temperature.mean", "°C", "anomaly"), temperature).ticks).toEqual([
      "≤ −3",
      "0",
      "≥ +3",
    ]);
    expect(legendFor(scaleFor("temperature.mean", "°C", "value"), temperature).ticks).toEqual([
      "≤ −10",
      "10",
      "≥ 30",
    ]);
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
