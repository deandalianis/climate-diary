import { describe, expect, it } from "vitest";
import type { MapFile } from "../src/lib/data/schema";
import {
  colourStops,
  PALETTES,
  paletteFor,
  quantile,
  roundUp,
  scaleFor,
} from "../src/lib/map/colour";

function mapFile(
  measurement: string,
  anomalyUnit: string | null,
  countries: Record<string, { anomaly: (number | null)[]; value: (number | null)[] }>,
): MapFile {
  return {
    schema_version: 1,
    data_version: "2026.12.02",
    measurement,
    unit: "°C",
    anomaly_unit: anomalyUnit,
    first_year: 2000,
    last_year: 2000 + (Object.values(countries)[0]?.value.length ?? 1) - 1,
    countries: Object.fromEntries(
      Object.entries(countries).map(([code, arrays]) => [code, { source: "gsoy", ...arrays }]),
    ),
  };
}

describe("roundUp", () => {
  it("rounds up to 1, 2, 2.5 or 5 times a power of ten", () => {
    expect(roundUp(2.12)).toBe(2.5);
    expect(roundUp(0.3)).toBe(0.5);
    expect(roundUp(126.2)).toBe(200);
    expect(roundUp(694)).toBe(1000);
    expect(roundUp(20)).toBe(20);
    expect(roundUp(0.2)).toBe(0.2);
  });

  it("gives 1 for nothing to span", () => {
    expect(roundUp(0)).toBe(1);
    expect(roundUp(Number.NaN)).toBe(1);
  });
});

describe("quantile", () => {
  it("takes the nearest rank", () => {
    const sorted = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(quantile(sorted, 0.95)).toBe(95);
    expect(quantile([3], 0.95)).toBe(3);
    expect(quantile([], 0.5)).toBeNull();
  });
});

describe("paletteFor", () => {
  it("follows what more of a measurement means", () => {
    expect(paletteFor("temperature.mean")).toBe("warmer");
    expect(paletteFor("temperature.lowest")).toBe("warmer");
    expect(paletteFor("days.max_at_least_32.2c")).toBe("warmer");
    expect(paletteFor("degree_days.cooling")).toBe("warmer");
    expect(paletteFor("days.min_at_most_0c")).toBe("colder");
    expect(paletteFor("days.max_at_most_0c")).toBe("colder");
    expect(paletteFor("days.min_at_most_-17.8c")).toBe("colder");
    expect(paletteFor("degree_days.heating")).toBe("colder");
    expect(paletteFor("precipitation.total")).toBe("wetter");
    expect(paletteFor("days.precipitation_at_least_2.5mm")).toBe("wetter");
  });
});

describe("scaleFor", () => {
  it("centres anomalies on 0 and spans the rounded 95th percentile of their distance", () => {
    const anomaly = Array.from({ length: 20 }, (_, i) => (i % 2 ? 1 : -1) * (i + 1) * 0.1);
    anomaly[19] = 9; // one outlier does not stretch the scale
    const file = mapFile("temperature.mean", "°C", {
      AAA: { anomaly, value: anomaly.map(() => 10) },
      BBB: { anomaly: anomaly.map(() => null), value: anomaly.map(() => null) },
    });
    expect(scaleFor(file)).toEqual({
      field: "anomaly",
      palette: "warmer",
      low: -2,
      centre: 0,
      high: 2,
    });
  });

  it("centres a share of the normal on 100 and never goes below 0", () => {
    const file = mapFile("precipitation.total", "% of normal", {
      AAA: { anomaly: [10, 50, 190, 260], value: [1, 2, 3, 4] },
    });
    expect(scaleFor(file)).toEqual({
      field: "anomaly",
      palette: "wetter",
      low: 0,
      centre: 100,
      high: 300,
    });
  });

  it("colours values when the measurement has no anomalies", () => {
    const value = Array.from({ length: 20 }, (_, i) => i + 1);
    const file = mapFile("sea_ice.extent.lowest_month", null, {
      AAA: { anomaly: value.map(() => null), value },
    });
    expect(scaleFor(file)).toEqual({
      field: "value",
      palette: "sequential",
      low: 1,
      centre: 10,
      high: 19,
    });
  });

  it("still has a range when the file holds no number", () => {
    const file = mapFile("temperature.mean", "°C", {
      AAA: { anomaly: [null], value: [null] },
    });
    const scale = scaleFor(file);
    expect(scale.low).toBeLessThan(scale.centre);
    expect(scale.centre).toBeLessThan(scale.high);
  });
});

describe("colourStops", () => {
  it("gives three ascending stops in the palette of the theme", () => {
    const scale = { field: "anomaly", palette: "warmer", low: -2, centre: 0, high: 2 } as const;
    expect(colourStops(scale, false)).toEqual([
      [-2, PALETTES.warmer.light[0]],
      [0, PALETTES.warmer.light[1]],
      [2, PALETTES.warmer.light[2]],
    ]);
    expect(colourStops(scale, true).map(([, colour]) => colour)).toEqual(PALETTES.warmer.dark);
  });

  it("drops a low end that falls on the centre", () => {
    const scale = {
      field: "anomaly",
      palette: "wetter",
      low: 100,
      centre: 100,
      high: 200,
    } as const;
    expect(colourStops(scale, false).map(([n]) => n)).toEqual([100, 200]);
  });

  it("has a light and a dark colour for each stop of every palette", () => {
    for (const palette of Object.values(PALETTES)) {
      expect(palette.light).toHaveLength(3);
      expect(palette.dark).toHaveLength(3);
    }
  });
});
