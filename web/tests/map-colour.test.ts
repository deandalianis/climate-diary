import { describe, expect, it } from "vitest";
import method from "../../pipeline/src/climate_diary/aggregate/method.json";
import { colourStops, PALETTES, paletteFor, SCALE_DOMAINS, scaleFor } from "../src/lib/map/colour";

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

describe("SCALE_DOMAINS", () => {
  it("has an entry for every measurement the pipeline maps, and for no other", () => {
    expect(Object.keys(SCALE_DOMAINS).sort()).toEqual(Object.keys(method.measurements).sort());
  });

  it("has ordered ends, and keeps a share of the normal at or above 0", () => {
    for (const [id, domain] of Object.entries(SCALE_DOMAINS)) {
      expect(domain.spread, id).toBeGreaterThan(0);
      expect(domain.value[0], id).toBeLessThan(domain.value[1]);
      if ((method.measurements as Record<string, string>)[id] === "ratio")
        expect(domain.spread, id).toBeLessThanOrEqual(100);
    }
  });
});

describe("scaleFor", () => {
  it("centres anomalies on 0, each side reaching the same", () => {
    expect(scaleFor("temperature.mean", "°C", "anomaly")).toEqual({
      field: "anomaly",
      palette: "warmer",
      low: -3,
      centre: 0,
      high: 3,
    });
    for (const id of Object.keys(SCALE_DOMAINS)) {
      const scale = scaleFor(id, "days", "anomaly");
      expect(scale.centre, id).toBe(0);
      expect(scale.low, id).toBe(-scale.high);
    }
  });

  it("centres a share of the normal on 100", () => {
    expect(scaleFor("precipitation.total", "% of normal", "anomaly")).toEqual({
      field: "anomaly",
      palette: "wetter",
      low: 50,
      centre: 100,
      high: 150,
    });
  });

  it("colours values on the sequential scale", () => {
    expect(scaleFor("temperature.mean", "°C", "value")).toEqual({
      field: "value",
      palette: "sequential",
      low: -10,
      centre: 10,
      high: 30,
    });
  });

  it("colours values when the measurement has no anomalies", () => {
    expect(scaleFor("temperature.mean", null, "anomaly").field).toBe("value");
  });

  it("refuses a measurement without a scale", () => {
    expect(() => scaleFor("fog.days", "days", "anomaly")).toThrow(/No colour scale/);
    expect(() => scaleFor("constructor", "days", "anomaly")).toThrow(/No colour scale/);
  });
});

describe("colourStops", () => {
  it("gives three ascending stops in the palette of the theme", () => {
    const scale = scaleFor("temperature.mean", "°C", "anomaly");
    expect(colourStops(scale, false)).toEqual([
      [-3, PALETTES.warmer.light[0]],
      [0, PALETTES.warmer.light[1]],
      [3, PALETTES.warmer.light[2]],
    ]);
    expect(colourStops(scale, true).map(([, colour]) => colour)).toEqual(PALETTES.warmer.dark);
  });
});

// Colour-blind safety: the palettes as a person with each kind of dichromacy sees them
// (Machado, Oliveira and Fernandes 2009, severity 1), compared in CIELAB.
type Triple = [number, number, number];
const SIGHT: Record<string, Triple[]> = {
  full: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

function seen(hex: string, matrix: Triple[]): Triple {
  const linear = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = matrix.map((row) =>
    Math.min(1, Math.max(0, row[0] * linear[0]! + row[1] * linear[1]! + row[2] * linear[2]!)),
  ) as Triple;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 / 116) * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const distance = (a: Triple, b: Triple) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("colour-blind safety", () => {
  for (const [name, palette] of Object.entries(PALETTES)) {
    for (const theme of ["light", "dark"] as const) {
      for (const [sight, matrix] of Object.entries(SIGHT)) {
        it(`keeps ${name} (${theme}) readable with ${sight} vision`, () => {
          const [low, middle, high] = palette[theme].map((c) => seen(c, matrix)) as [
            Triple,
            Triple,
            Triple,
          ];
          expect(distance(low, middle)).toBeGreaterThan(20);
          expect(distance(middle, high)).toBeGreaterThan(20);
          expect(distance(low, high)).toBeGreaterThan(20);
          // A sequential ramp must also read as one order: its lightness only rises or falls.
          if (name === "sequential")
            expect((middle[0] - low[0]) * (high[0] - middle[0])).toBeGreaterThan(0);
        });
      }
    }
  }
});
