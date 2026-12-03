// The map's colouring as MapLibre evaluates it. Review F5: 0 is a value, not "no data".
import {
  createExpression,
  latest,
  type StylePropertySpecification,
} from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";
import { PALETTES, scaleFor } from "../src/lib/map/colour";
import { describeValue } from "../src/lib/map/describe";
import { fillColour, VALUE_OPACITY } from "../src/lib/map/paint";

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
    expect(hex({ v: 0 }, "anomaly")).toBe(PALETTES.warmer.light[1]);
    // A quarter of the way along the value scale from -10 to 30, not an end or the middle.
    const zero = hex({ v: 0 }, "value");
    expect(zero).not.toBe(PALETTES.sequential.light[0]);
    expect(zero).not.toBe(PALETTES.sequential.light[1]);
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
    expect(describeValue(entry, undefined, 2000, 2000, info, "value")).toBe(
      "0.0 °C, 0.0 °C against 1991–2020",
    );
  });
});

describe("fillColour", () => {
  it("gives values past an end the end colour", () => {
    expect(hex({ v: 99 }, "anomaly")).toBe(PALETTES.warmer.light[2]);
    expect(hex({ v: -99 }, "anomaly")).toBe(PALETTES.warmer.light[0]);
  });
});
