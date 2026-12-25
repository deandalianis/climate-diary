import { describe, expect, it } from "vitest";
import method from "../../pipeline/src/climate_diary/aggregate/method.json";
import measurements from "../../pipeline/src/climate_diary/measurements.json";
import {
  colourStops,
  HATCH_TILE,
  MAP_COLOURS,
  middleColour,
  PALETTES,
  paletteFor,
  SCALE_DOMAINS,
  scaleFor,
  scalePosition,
  SERIES_DOMAINS,
} from "../src/lib/map/colour";

/** The palettes of values: five colours in one order. */
const VALUE_RAMPS = new Set(["sequential", "emissions", "fires"]);

describe("paletteFor", () => {
  it("follows what more of a measurement means", () => {
    expect(paletteFor("temperature.mean")).toBe("warmer");
    expect(paletteFor("temperature.lowest")).toBe("warmer");
    expect(paletteFor("days.max_at_least_32.2c")).toBe("warmer");
    expect(paletteFor("days.max_at_least_21.1c")).toBe("warmer");
    expect(paletteFor("degree_days.cooling")).toBe("warmer");
    expect(paletteFor("days.min_at_most_0c")).toBe("colder");
    expect(paletteFor("days.frost_free_season")).toBe("warmer");
    expect(paletteFor("days.max_at_most_0c")).toBe("colder");
    expect(paletteFor("days.min_at_most_-17.8c")).toBe("colder");
    expect(paletteFor("degree_days.heating")).toBe("colder");
    expect(paletteFor("precipitation.total")).toBe("wetter");
    expect(paletteFor("days.precipitation_at_least_2.5mm")).toBe("wetter");
    expect(paletteFor("days.precipitation_at_least_25.4mm")).toBe("wetter");
  });
});

describe("SCALE_DOMAINS", () => {
  it("has an entry for every measurement the pipeline maps, and for no other", () => {
    expect(Object.keys(SCALE_DOMAINS).sort()).toEqual(Object.keys(method.measurements).sort());
  });

  it("says what more of each means with a palette of anomalies", () => {
    for (const [id, domain] of Object.entries(SCALE_DOMAINS))
      expect(["warmer", "colder", "wetter"], id).toContain(domain.more);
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

describe("SERIES_DOMAINS", () => {
  it("has an entry for every mapped measurement without anomalies, and for no other", () => {
    expect(Object.keys(SERIES_DOMAINS).sort()).toEqual(
      Object.keys(measurements)
        .filter((id) => id.startsWith("co2.emissions.") || id === "fires.burned_share")
        .sort(),
    );
  });

  it("spaces the totals by powers of ten, and the values per person evenly", () => {
    const total = scaleFor("co2.emissions.fossil", null, "anomaly");
    expect(total).toEqual({
      field: "value",
      palette: "emissions",
      low: 1,
      centre: 100,
      high: 10_000,
      log: true,
    });
    expect(colourStops(total, true).map(([at]) => at)).toEqual([0, 1, 2, 3, 4]);
    expect(scalePosition(total, 1000)).toBeCloseTo(3);
    // Nothing lies below the lowest colour, a 0 included.
    expect(scalePosition(total, 0)).toBe(0);
    const perPerson = scaleFor("co2.emissions.fossil_per_person", null, "value");
    expect(colourStops(perPerson, true).map(([at]) => at)).toEqual([0, 5, 10, 15, 20]);
    expect(scalePosition(perPerson, 7)).toBe(7);
  });
});

describe("the share of the land that burned", () => {
  const scale = scaleFor("fires.burned_share", null, "anomaly");

  it("has a power of ten to each colour, up to all of the land", () => {
    expect(scale).toEqual({
      field: "value",
      palette: "fires",
      low: 0.01,
      centre: 1,
      high: 100,
      log: true,
    });
    expect(colourStops(scale, true).map(([at]) => at)).toEqual([-2, -1, 0, 1, 2]);
    expect(scalePosition(scale, 0)).toBe(-2);
  });

  it("cannot be mistaken for another scale", () => {
    for (const theme of ["light", "dark"] as const) {
      const own = PALETTES.fires[theme].map((c) => seen(c, SIGHT["full"]!));
      for (const [name, palette] of Object.entries(PALETTES))
        if (name !== "fires")
          for (const other of palette[theme])
            // The palest and the darkest colour of any ramp are near white or near black.
            for (const colour of own.slice(1, -1))
              expect(distance(colour, seen(other, SIGHT["full"]!)), name).toBeGreaterThan(30);
    }
  });

  it("shows 0 in a colour that is not the hatch of no records", () => {
    for (const [sight, matrix] of Object.entries(SIGHT))
      for (const hatch of [MAP_COLOURS.dark.hatchBase, MAP_COLOURS.dark.hatchLine])
        expect(
          distance(seen(PALETTES.fires.dark[0]!, matrix), seen(hatch, matrix)),
          sight,
        ).toBeGreaterThan(15);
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

describe("PALETTES", () => {
  it("has 11 stops for an anomaly and 5 for a value, by day and by night", () => {
    for (const [name, palette] of Object.entries(PALETTES))
      for (const ramp of [palette.light, palette.dark]) {
        expect(ramp, name).toHaveLength(VALUE_RAMPS.has(name) ? 5 : 11);
        for (const colour of ramp) expect(colour, name).toMatch(/^#[0-9a-f]{6}$/);
        expect(new Set(ramp).size, name).toBe(ramp.length);
      }
  });

  it("turns the temperature ramp round where more means colder", () => {
    for (const theme of ["light", "dark"] as const)
      expect(PALETTES.colder[theme]).toEqual([...PALETTES.warmer[theme]].reverse());
  });
});

describe("colourStops", () => {
  it("spreads the ramp of the theme evenly, its middle on the centre", () => {
    const scale = scaleFor("temperature.mean", "°C", "anomaly");
    const day = colourStops(scale, false);
    expect(day.map(([, colour]) => colour)).toEqual(PALETTES.warmer.light);
    expect(day.map(([at]) => Math.round(at * 10) / 10)).toEqual([
      -3, -2.4, -1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8, 2.4, 3,
    ]);
    expect(day[5]).toEqual([0, middleColour(PALETTES.warmer.light)]);
    expect(colourStops(scale, true).map(([, colour]) => colour)).toEqual(PALETTES.warmer.dark);
  });

  it("runs a value scale from end to end of its domain", () => {
    const stops = colourStops(scaleFor("temperature.mean", "°C", "value"), false);
    expect(stops.map(([at]) => at)).toEqual([-10, 0, 10, 20, 30]);
  });

  it("is ascending and centred for every measurement in both views", () => {
    for (const [id, domain] of Object.entries(SCALE_DOMAINS))
      for (const [unit, view] of [
        ["days", "anomaly"],
        ["% of normal", "anomaly"],
        ["days", "value"],
      ] as const) {
        const scale = scaleFor(id, unit, view);
        const stops = colourStops(scale, false);
        expect(stops[0]![0], id).toBe(scale.low);
        expect(stops.at(-1)![0], id).toBe(scale.high);
        expect(stops[(stops.length - 1) / 2]![0], id).toBe(scale.centre);
        for (let i = 1; i < stops.length; i++)
          expect(stops[i]![0], `${id} ${domain.spread}`).toBeGreaterThan(stops[i - 1]![0]);
      }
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
          const ramp = palette[theme].map((c) => seen(c, matrix));
          const low = ramp[0]!;
          const middle = ramp[(ramp.length - 1) / 2]!;
          const high = ramp.at(-1)!;
          expect(distance(low, middle)).toBeGreaterThan(20);
          expect(distance(middle, high)).toBeGreaterThan(20);
          expect(distance(low, high)).toBeGreaterThan(20);
          // A sequential ramp must also read as one order: its lightness only rises or falls.
          if (VALUE_RAMPS.has(name)) {
            const direction = Math.sign(high[0] - low[0]);
            for (let i = 1; i < ramp.length; i++)
              expect(direction * (ramp[i]![0] - ramp[i - 1]![0])).toBeGreaterThan(0);
          }
        });
      }
    }
  }
});

// The "no records" hatch is quiet: as a tone it lies between the sea and a normal year, so
// it is read as neither (docs/design/world-map.md, "No data").
describe("the no records hatch", () => {
  const luminance = (hex: string) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
      const c = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
      return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
  // The share of the map's tile that its diagonal line covers.
  const share = HATCH_TILE.line / (HATCH_TILE.size / Math.SQRT2);

  it("uses the colours of the design note", () => {
    expect([MAP_COLOURS.dark.hatchBase, MAP_COLOURS.dark.hatchLine]).toEqual([
      "#161e27",
      "#222c37",
    ]);
    expect([MAP_COLOURS.light.hatchBase, MAP_COLOURS.light.hatchLine]).toEqual([
      "#ebe6da",
      "#d4ccbb",
    ]);
  });

  for (const theme of ["light", "dark"] as const) {
    it(`averages to a tone between the sea and every anomaly ramp's middle (${theme})`, () => {
      const colours = MAP_COLOURS[theme];
      const tone =
        (1 - share) * luminance(colours.hatchBase) + share * luminance(colours.hatchLine);
      const sea = luminance(colours.sea);
      for (const name of ["warmer", "colder", "wetter"] as const) {
        const middle = luminance(middleColour(PALETTES[name][theme]));
        expect((tone - sea) * (middle - tone), name).toBeGreaterThan(0);
      }
    });
  }
});
