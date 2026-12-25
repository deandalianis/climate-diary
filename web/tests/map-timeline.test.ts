// The timeline's stripes (docs/design/visual-design.md, "The timeline"): which series the
// track shows, and that each year takes the colour the map gives it.
import {
  createExpression,
  latest,
  type StylePropertySpecification,
} from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";
import { MAP_COLOURS, PALETTES, middleColour, scaleFor } from "../src/lib/map/colour";
import { fillColour } from "../src/lib/map/paint";
import {
  scaleColour,
  stripeColours,
  stripeGradient,
  trackSeries,
  type TrackSeries,
} from "../src/lib/map/timeline";
import { sampleFiles } from "./helpers/output-set";

const anomalyScale = scaleFor("temperature.mean", "°C", "anomaly");
const valueScale = scaleFor("temperature.mean", "°C", "value");

/** The colour the map's own expression gives a country's state, as hex. */
function mapColour(scale: ReturnType<typeof scaleFor>, state: Record<string, unknown>): string {
  const compiled = createExpression(
    fillColour(scale, true),
    "paint",
    latest.paint_fill["fill-color"] as StylePropertySpecification,
  );
  if (compiled.result !== "success") throw new Error(JSON.stringify(compiled.value));
  const colour = compiled.value.evaluate(
    { zoom: 1 },
    { type: "Polygon", properties: {} },
    state,
  ) as {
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
}

const world: TrackSeries = {
  source: "cckp_era5",
  first_year: 2000,
  anomaly: [-0.4, null, 0.3],
  value: [null, null, null],
};

describe("the series of the track", () => {
  const map = sampleFiles()["map/temperature.mean.json"];

  it("is the named country's, from the map file", () => {
    const choice = trackSeries("GRC", map, world, "anomaly");
    expect(choice?.kind).toBe("country");
    expect(choice?.series.first_year).toBe(map.first_year);
    expect(choice?.series.anomaly).toEqual(map.countries["GRC"]!.anomaly);
  });

  it("is a country without records, rather than the world, for a country not on the map", () => {
    const choice = trackSeries("ATA", map, world, "anomaly");
    expect(choice).toMatchObject({ kind: "country", code: "ATA" });
    expect(stripeColours(choice!.series, anomalyScale, 2000, 2002)).toEqual([null, null, null]);
  });

  it("is the world's without a country, where it has a number in the map's field", () => {
    expect(trackSeries(null, map, world, "anomaly")).toEqual({ kind: "world", series: world });
  });

  it("is the plain track without a country and without a world number to draw", () => {
    // The world has anomalies only, and the value view colours values.
    expect(trackSeries(null, map, world, "value")).toBeNull();
    expect(trackSeries(null, map, undefined, "anomaly")).toBeNull();
    expect(trackSeries(null, map, null, "anomaly")).toBeNull();
  });

  it("is the plain track in the value view for the world's ERA5 or GPCC series, as the map shows none", () => {
    const era5 = { ...world, value: [14.1, 14.3, 14.5] };
    expect(trackSeries(null, map, era5, "value")).toBeNull();
    expect(trackSeries(null, map, { ...era5, source: "gpcc" }, "value")).toBeNull();
    expect(trackSeries(null, map, { ...era5, source: "gsoy" }, "value")?.kind).toBe("world");
  });
});

describe("the colours of the stripes", () => {
  it("are the map's colours of the same numbers", () => {
    for (const v of [-5, -3, -1.37, -0.2, 0, 0.45, 1.9, 2.999, 3, 7])
      expect(scaleColour(anomalyScale, v), String(v)).toBe(mapColour(anomalyScale, { v }));
    for (const v of [-20, 0, 12.3, 30, 41])
      expect(scaleColour(valueScale, v), String(v)).toBe(mapColour(valueScale, { v }));
    const total = scaleFor("co2.emissions.fossil", null, "value");
    for (const v of [0, 0.3, 1, 7.5, 100, 2345.678, 10_000, 12_417])
      expect(scaleColour(total, v), String(v)).toBe(mapColour(total, { v }));
  });

  it("are the map's own on the scale of the burned land, 0 included", () => {
    const share = scaleFor("fires.burned_share", null, "value");
    for (const v of [0, 0.000001, 0.01, 0.4, 1, 33, 100])
      expect(scaleColour(share, v), String(v)).toBe(mapColour(share, { v }));
  });

  it("put the normal on the night ramp's middle", () => {
    expect(scaleColour(anomalyScale, 0)).toBe(middleColour(PALETTES.warmer.dark));
  });

  it("draw one stripe per year of the range, with no records as null", () => {
    // From 1999, a year before the series, to 2003, a year after it.
    expect(stripeColours(world, anomalyScale, 1999, 2003)).toEqual([
      null,
      scaleColour(anomalyScale, -0.4),
      null,
      scaleColour(anomalyScale, 0.3),
      null,
    ]);
  });

  it("give an ERA5 country in the value view the map's plain ERA5 tone", () => {
    const era5 = { ...world, source: "cckp_era5" };
    expect(stripeColours(era5, valueScale, 2000, 2002)).toEqual([
      MAP_COLOURS.dark.reanalysisBase,
      null,
      MAP_COLOURS.dark.reanalysisBase,
    ]);
  });
});

describe("the gradient of the stripes", () => {
  it("centres each stripe under the slider's thumb for its year", () => {
    const gradient = stripeGradient(["#111111", null, "#333333"]);
    expect(gradient).toBe(
      "linear-gradient(90deg, " +
        "#111111 0% calc(2px + 0.25000 * (100% - 4px)), " +
        "transparent calc(2px + 0.25000 * (100% - 4px)) calc(2px + 0.75000 * (100% - 4px)), " +
        "#333333 calc(2px + 0.75000 * (100% - 4px)) 100%)",
    );
  });

  it("joins neighbours of one colour", () => {
    expect(stripeGradient(["#111111", "#111111", "#222222"])).toBe(
      "linear-gradient(90deg, #111111 0% calc(2px + 0.75000 * (100% - 4px)), " +
        "#222222 calc(2px + 0.75000 * (100% - 4px)) 100%)",
    );
  });

  it("fills the track with a single year", () => {
    expect(stripeGradient(["#111111"])).toBe("linear-gradient(90deg, #111111 0% 100%)");
    expect(stripeGradient([])).toBe("none");
  });
});
