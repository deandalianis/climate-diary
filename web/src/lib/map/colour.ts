// The map's colours (docs/design/map-controls.md, "Colour scales"), in one place: the
// palettes, each measurement's fixed domain, and which numbers of a map file colour the
// map. Scales are display settings and never follow the data; the values they colour are
// only read from the map file. The country charts take their colours from here too.
import { isEmissions } from "../emissions";

/** The anomaly unit whose normal is 100 rather than 0. */
export const PERCENT_OF_NORMAL = "% of normal";

/** What the map colours by: the difference from the 1991–2020 normal, or the value. */
export type View = "anomaly" | "value";

export type PaletteName = "warmer" | "colder" | "wetter" | "sequential" | "emissions";

/**
 * Colours from the low end to the high, evenly spaced over a scale: an odd number of them,
 * so the middle one lies on the scale's centre.
 */
export type Ramp = readonly string[];

interface Palette {
  light: Ramp;
  dark: Ramp;
}

/** ColorBrewer's 11-step RdBu, blue to red. */
const RD_BU: Ramp = [
  "#053061",
  "#2166ac",
  "#4393c3",
  "#92c5de",
  "#d1e5f0",
  "#f7f7f7",
  "#fddbc7",
  "#f4a582",
  "#d6604d",
  "#b2182b",
  "#67001f",
];

/** The night temperature ramp: dark in the middle, so warm and cold years glow. */
const NIGHT_RD_BU: Ramp = [
  "#7fc4ff",
  "#4a9be0",
  "#2f6fae",
  "#28466a",
  "#262f3b",
  "#2a2f37",
  "#4a2f33",
  "#8a3b35",
  "#c9533f",
  "#f2794f",
  "#ffb38a",
];

const reversed = (ramp: Ramp): Ramp => [...ramp].reverse();

/**
 * The palettes by day (a light page) and by night (a dark one), as
 * docs/design/visual-design.md, "Map colours", sets them.
 */
export const PALETTES: Readonly<Record<PaletteName, Palette>> = {
  // More means warmer: blue below the normal, red above.
  warmer: { light: RD_BU, dark: NIGHT_RD_BU },
  // More means colder (frost days, heating degree days): red below, blue above.
  colder: { light: reversed(RD_BU), dark: reversed(NIGHT_RD_BU) },
  // Precipitation: brown below the normal, blue-green above. By day ColorBrewer's BrBG,
  // by night its hues on the lightness of the night temperature ramp.
  wetter: {
    light: [
      "#543005",
      "#8c510a",
      "#bf812d",
      "#dfc27d",
      "#f6e8c3",
      "#f5f5f5",
      "#c7eae5",
      "#80cdc1",
      "#35978f",
      "#01665e",
      "#003c30",
    ],
    dark: [
      "#eab380",
      "#c48951",
      "#8f632c",
      "#51431e",
      "#332e21",
      "#2a2f37",
      "#1b3c38",
      "#005f55",
      "#00877f",
      "#00afa2",
      "#67d8bb",
    ],
  },
  // The value view: one ramp of rising contrast with the page.
  sequential: {
    light: ["#fbe3cf", "#f4b98f", "#e98c4f", "#bb5c28", "#8c2d04"],
    dark: ["#4a3426", "#874e30", "#c7693a", "#ea8d57", "#ffb27a"],
  },
  // CO2 emissions: gold, which no climate measurement uses (docs/design/co2-emissions.md).
  emissions: {
    light: ["#f7eec9", "#e3cb78", "#bf9b33", "#8a6a16", "#574005"],
    dark: ["#3a3620", "#6b6029", "#9f8c30", "#d1b544", "#ffe27a"],
  },
};

/** The palettes of values rather than anomalies: five colours, the last one "most". */
export type ValuePalette = "sequential" | "emissions";

/** The palette of a measurement's values. */
export function valuePaletteFor(measurement: string): ValuePalette {
  return isEmissions(measurement) ? "emissions" : "sequential";
}

/** The middle colour of a ramp: on the anomaly scale, the colour of a normal year. */
export function middleColour(ramp: Ramp): string {
  return ramp[(ramp.length - 1) / 2]!;
}

/**
 * The colour of a palette's "more" for a line or bar on a page of the theme: the end of the
 * value ramp, and one step in from the end of an anomaly ramp or of the emissions' gold,
 * whose last colour is too deep by day and too pale by night to stand for the series.
 */
export function seriesColour(palette: PaletteName, theme: keyof Palette): string {
  return PALETTES[palette][theme].at(palette === "sequential" ? -1 : -2)!;
}

/**
 * The map's other colours. "No records" is a quiet hatch whose average tone sits between
 * the sea and the palettes' near-normal middle, so it is read as neither; the borders are
 * the sea's colour, so countries read as shapes. A country on ERA5 carries dots, each with
 * a ring of the other tone so they show on every colour, over `reanalysisBase` where the
 * view has no value for it.
 */
export const MAP_COLOURS = {
  light: {
    sea: "#ccd9e3",
    border: "#ccd9e3",
    graticule: "rgb(60 80 100 / 0.1)",
    outline: "#1b2129",
    hatchBase: "#ebe6da",
    hatchLine: "#d4ccbb",
    reanalysisBase: "#ece8f4",
    dot: "#1b2129",
    dotRing: "#ffffff",
  },
  dark: {
    sea: "#0b141e",
    border: "#0b141e",
    graticule: "rgb(140 170 200 / 0.08)",
    outline: "#ffffff",
    hatchBase: "#161e27",
    hatchLine: "#222c37",
    reanalysisBase: "#3b3550",
    dot: "#f2f4f6",
    dotRing: "#0b141e",
  },
} as const;

/** The weather stations over the night map: near white and near black, on no ramp. */
export const STATION_COLOURS = { reported: "#f4f7fb", none: "#131c27", edge: "#aab6c4" } as const;

/** The map's hatch: a square tile in pixels, crossed by one diagonal line of this width. */
export const HATCH_TILE = { size: 6, line: 1.5 } as const;

/** The palette of a measurement with anomalies, by what "more" means for it. */
export function paletteFor(measurement: string): Exclude<PaletteName, ValuePalette> {
  if (measurement.startsWith("precipitation.") || measurement.startsWith("days.precipitation"))
    return "wetter";
  if (measurement === "degree_days.heating" || /^days\.(max|min)_at_most_/.test(measurement))
    return "colder";
  return "warmer";
}

export interface Domain {
  /** How far the anomaly scale reaches each side of the normal, in the anomaly unit. */
  spread: number;
  /** The ends of the value scale, in the measurement's unit. */
  value: readonly [low: number, high: number];
}

/**
 * The fixed domain of every mapped measurement: the same for every year, range and data
 * version. tests/map-colour.test.ts keeps the entries equal to the measurements the
 * pipeline combines into country values.
 */
export const SCALE_DOMAINS: Readonly<Record<string, Domain>> = {
  "temperature.mean": { spread: 3, value: [-10, 30] },
  "temperature.max": { spread: 3, value: [-5, 35] },
  "temperature.min": { spread: 3, value: [-10, 30] },
  "temperature.highest": { spread: 5, value: [15, 45] },
  "temperature.lowest": { spread: 8, value: [-40, 25] },
  "precipitation.total": { spread: 50, value: [0, 3000] },
  "precipitation.wettest_day": { spread: 50, value: [0, 150] },
  "days.max_at_least_32.2c": { spread: 30, value: [0, 200] },
  "days.max_at_most_0c": { spread: 30, value: [0, 180] },
  "days.min_at_most_0c": { spread: 30, value: [0, 250] },
  "days.min_at_most_-17.8c": { spread: 20, value: [0, 120] },
  "days.precipitation_at_least_0.25mm": { spread: 30, value: [0, 300] },
  "days.precipitation_at_least_2.5mm": { spread: 30, value: [0, 200] },
  "degree_days.heating": { spread: 750, value: [0, 8000] },
  "degree_days.cooling": { spread: 300, value: [0, 4000] },
};

/** The value scale of a mapped measurement without anomalies. */
export interface SeriesDomain {
  value: readonly [low: number, high: number];
  /** Spaced by powers of ten, for values that differ a thousandfold between countries. */
  log?: true;
}

/**
 * The fixed domain of every mapped measurement that has no anomalies. The totals run over
 * four powers of ten: on an even scale the two or three largest countries would take all
 * the colour (docs/design/co2-emissions.md, "On the map").
 */
export const SERIES_DOMAINS: Readonly<Record<string, SeriesDomain>> = {
  "co2.emissions.fossil": { value: [1, 10_000], log: true },
  "co2.emissions.fossil_per_person": { value: [0, 20] },
};

/**
 * The warming stripes' colours (docs/design/warming-stripes.md, "Colours"): ColorBrewer
 * RdBu in nine steps, which are the inner nine of the day temperature ramp of the map.
 */
export const STRIPE_RAMP: readonly string[] = RD_BU.slice(1, -1);

/**
 * How far the stripe colours reach each side of the normal, in °C. Tighter than the map's:
 * a country's yearly mean seldom goes further, and the map's reach would leave stripes pale.
 */
export const STRIPE_SPREAD = 2;

/** The colour of a year's temperature anomaly, the same for every country. */
export function stripeColour(anomaly: number): string {
  const share = Math.min(Math.max(anomaly / STRIPE_SPREAD, -1), 1);
  const at = ((share + 1) / 2) * (STRIPE_RAMP.length - 1);
  const step = Math.min(Math.floor(at), STRIPE_RAMP.length - 2);
  const channel = (colour: string, i: number) => parseInt(colour.slice(1 + 2 * i, 3 + 2 * i), 16);
  const mixed = [0, 1, 2].map((i) => {
    const from = channel(STRIPE_RAMP[step]!, i);
    const to = channel(STRIPE_RAMP[step + 1]!, i);
    return Math.round(from + (to - from) * (at - step))
      .toString(16)
      .padStart(2, "0");
  });
  return `#${mixed.join("")}`;
}

export interface ColourScale {
  /** Which array of the map file colours the map. */
  field: View;
  palette: PaletteName;
  /** The numbers of the low, middle and high colour, in ascending order. */
  low: number;
  centre: number;
  high: number;
  /** Spaced by powers of ten. Stops and values then meet at `scalePosition`. */
  log?: true;
}

/** Where a number lies along a scale: itself, or its power of ten on a logarithmic one. */
export function scalePosition(scale: ColourScale, x: number): number {
  return scale.log ? Math.log10(Math.max(x, scale.low)) : x;
}

/**
 * The scale of a measurement in a view. The anomaly view is diverging and centred on the
 * normal (0, or 100 for `% of normal`); a measurement without anomalies has the value view
 * only.
 */
export function scaleFor(measurement: string, anomalyUnit: string | null, view: View): ColourScale {
  const series = Object.hasOwn(SERIES_DOMAINS, measurement)
    ? SERIES_DOMAINS[measurement]
    : undefined;
  if (series) {
    const [low, high] = series.value;
    return {
      field: "value",
      palette: valuePaletteFor(measurement),
      low,
      centre: series.log ? Math.sqrt(low * high) : (low + high) / 2,
      high,
      ...(series.log && { log: series.log }),
    };
  }
  const domain = Object.hasOwn(SCALE_DOMAINS, measurement) ? SCALE_DOMAINS[measurement] : undefined;
  if (!domain) throw new Error(`No colour scale for ${measurement} (lib/map/colour.ts)`);
  if (view === "anomaly" && anomalyUnit !== null) {
    const centre = anomalyUnit === PERCENT_OF_NORMAL ? 100 : 0;
    return {
      field: "anomaly",
      palette: paletteFor(measurement),
      low: centre - domain.spread,
      centre,
      high: centre + domain.spread,
    };
  }
  const [low, high] = domain.value;
  return { field: "value", palette: "sequential", low, centre: (low + high) / 2, high };
}

/**
 * The scale's stops as `[position, colour]` pairs, ascending, for a light or dark page. A
 * position is the number itself, or `scalePosition` of it on a logarithmic scale.
 */
export function colourStops(scale: ColourScale, dark: boolean): [number, string][] {
  const ramp = PALETTES[scale.palette][dark ? "dark" : "light"];
  const [low, centre, high] = [scale.low, scale.centre, scale.high].map((x) =>
    scalePosition(scale, x),
  ) as [number, number, number];
  const step = (high - low) / (ramp.length - 1);
  const middle = (ramp.length - 1) / 2;
  // Counted from the centre, which is then exact: it is the normal itself.
  return ramp.map((colour, i) => [centre + (i - middle) * step, colour]);
}
