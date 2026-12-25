// The map's colouring as MapLibre evaluates it. Review F5: 0 is a value, not "no data".
import {
  createExpression,
  latest,
  type StylePropertySpecification,
} from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";
import { MAP_COLOURS, middleColour, PALETTES, scaleFor } from "../src/lib/map/colour";
import { describeValue } from "../src/lib/map/describe";
import { countryState, fillColour, REANALYSIS_OPACITY, VALUE_OPACITY } from "../src/lib/map/paint";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

function evaluate(expression: unknown, property: unknown, state: Record<string, unknown>) {
  const compiled = createExpression(expression, "paint", property as StylePropertySpecification);
  if (compiled.result !== "success") throw new Error(JSON.stringify(compiled.value));
  return compiled.value.evaluate({ zoom: 1 }, { type: "Polygon", properties: {} }, state);
}
const opacity = (state: Record<string, unknown>) =>
  evaluate(VALUE_OPACITY, latest.paint_fill["fill-opacity"], state) as number;
const hex = (state: Record<string, unknown>, view: "anomaly" | "value") => {
  const scale = scaleFor("temperature.mean", "°C", view);
  const colour = evaluate(fillColour(scale, false), latest.paint_fill["fill-color"], state) as {
    r: number;
    g: number;
    b: number;
  };
  return `#${[colour.r, colour.g, colour.b]
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};

describe("a value of 0", () => {
  it("is drawn on the value layer, unlike a missing one", () => {
    expect(opacity({ v: 0 })).toBe(1);
    expect(opacity({ v: -0.5 })).toBe(1);
    expect(opacity({ v: null })).toBe(0);
    expect(opacity({})).toBe(0);
  });

  it("takes the scale's colour for 0", () => {
    // The centre of the anomaly scale.
    expect(hex({ v: 0 }, "anomaly")).toBe(middleColour(PALETTES.warmer.light));
    // A quarter of the way along the value scale from -10 to 30, not an end or the middle.
    const zero = hex({ v: 0 }, "value");
    expect(zero).not.toBe(PALETTES.sequential.light[0]);
    expect(zero).not.toBe(middleColour(PALETTES.sequential.light));
  });

  it("is described as a value", () => {
    const info = {
      name: "Mean temperature",
      unit: "°C",
      decimals: 1,
      anomaly_unit: "°C",
      anomaly_decimals: 1,
    };
    const entry = { value: [0], anomaly: [0] };
    expect(describeValue(en, entry, undefined, 2000, 2000, info, "value")).toBe(
      "0.0 °C, 0.0 °C against 1991–2020",
    );
  });
});

describe("fillColour", () => {
  it("gives values past an end the end colour", () => {
    expect(hex({ v: 99 }, "anomaly")).toBe(PALETTES.warmer.light.at(-1));
    expect(hex({ v: -99 }, "anomaly")).toBe(PALETTES.warmer.light[0]);
  });
});

describe("a country on ERA5", () => {
  // The map holds only ERA5's anomalies: `value` is null throughout.
  const entry = { source: "cckp_era5", value: [null, null], anomaly: [0.8, null] };
  const dots = (state: Record<string, unknown>) =>
    evaluate(REANALYSIS_OPACITY, latest.paint_fill["fill-opacity"], state) as number;
  const info = {
    name: "Mean temperature",
    unit: "°C",
    decimals: 2,
    anomaly_unit: "°C",
    anomaly_decimals: 2,
  };

  it("takes the scale's colour and dots in the difference view", () => {
    const state = countryState(entry, "anomaly", 2000, 2000);
    expect(state).toEqual({ v: 0.8, era5: true });
    expect(opacity(state)).toBe(1);
    expect(dots(state)).toBe(1);
  });

  it("takes a tone of no scale and dots in the value view, not the no-data hatch", () => {
    const state = countryState(entry, "value", 2000, 2000);
    expect(state).toEqual({ v: null, era5: true });
    expect(opacity(state)).toBe(1);
    expect(dots(state)).toBe(1);
    expect(hex(state, "value")).toBe(MAP_COLOURS.light.reanalysisBase);
  });

  it("is hatched as no data in a year without an anomaly", () => {
    for (const view of ["anomaly", "value"] as const) {
      const state = countryState(entry, view, 2000, 2001);
      expect(opacity(state)).toBe(0);
      expect(dots(state)).toBe(0);
      expect(describeValue(en, entry, undefined, 2000, 2001, info, view)).toBe("No data");
    }
  });

  it("is named in the tooltip, which says why the value view has no number", () => {
    expect(describeValue(en, entry, undefined, 2000, 2000, info, "anomaly")).toBe(
      "+0.80 °C against 1991–2020, ERA5 reanalysis",
    );
    expect(describeValue(en, entry, undefined, 2000, 2000, info, "value")).toBe(
      "ERA5 reanalysis, only anomalies on this map: +0.80 °C against 1991–2020",
    );
  });

  it("leaves a station country without dots", () => {
    const station = { source: "ghcnm", value: [10], anomaly: [0.5] };
    expect(dots(countryState(station, "anomaly", 2000, 2000))).toBe(0);
    expect(dots({})).toBe(0);
  });
});

// Nothing burned is a value, and is not the same as no data (docs/design/fires.md).
describe("a country's share of the land that burned", () => {
  const scale = scaleFor("fires.burned_share", null, "anomaly");
  const info = {
    name: "Share of land burned by fires",
    unit: "% of land",
    decimals: 6,
    anomaly_unit: null,
    anomaly_decimals: null,
  };
  const entry = {
    source: "gwis_burned_area",
    value: [0, null, 1, 56.4],
    anomaly: [null, null, null, null],
  };
  const state = (year: number) => countryState(entry, scale.field, 2002, year);
  const opacity = (year: number) =>
    evaluate(VALUE_OPACITY, latest.paint_fill["fill-opacity"], state(year)) as number;
  const said = (year: number) => describeValue(en, entry, undefined, 2002, year, info, scale.field);
  const spec = latest.paint_fill["fill-color"];
  const colour = (year: number) => String(evaluate(fillColour(scale, true), spec, state(year)));
  const plain = (hex: string) => String(evaluate(hex, spec, {}));

  it("is the lowest colour where it is 0, and the hatch where there is no data", () => {
    expect(state(2002)).toEqual({ v: 0, era5: false });
    expect(opacity(2002)).toBe(1);
    expect(colour(2002)).toBe(plain(PALETTES.fires.dark[0]!));
    expect(said(2002)).toBe("0 % of land");
    expect(opacity(2003)).toBe(0);
    expect(said(2003)).toBe("No data");
  });

  it("is the middle colour at 1 % of the land", () => {
    expect(opacity(2004)).toBe(1);
    expect(colour(2004)).toBe(plain(middleColour(PALETTES.fires.dark)));
    expect(said(2005)).toBe("56.40 % of land");
  });
});
