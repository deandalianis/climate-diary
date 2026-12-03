// The map's colours (docs/design/map-controls.md, "Colour scales"), in one place: the
// palettes, each measurement's fixed domain, and which numbers of a map file colour the
// map. Scales are display settings and never follow the data; the values they colour are
// only read from the map file. The country charts take their colours from here too.

/** The anomaly unit whose normal is 100 rather than 0. */
export const PERCENT_OF_NORMAL = "% of normal";

/** What the map colours by: the difference from the 1991–2020 normal, or the value. */
export type View = "anomaly" | "value";

export type PaletteName = "warmer" | "colder" | "wetter" | "sequential";

/** Low, middle and high colour. */
export type Ramp = readonly [low: string, middle: string, high: string];

/** Low, middle and high colour of a palette, for a light and a dark page. */
export const PALETTES: Readonly<Record<PaletteName, { light: Ramp; dark: Ramp }>> = {
  // More means warmer: blue below the normal, red above (ColorBrewer RdBu).
  warmer: { light: ["#2166ac", "#f7f7f7", "#b2182b"], dark: ["#4393c3", "#5a626c", "#e0644f"] },
  // More means colder (frost days, heating degree days): red below, blue above.
  colder: { light: ["#b2182b", "#f7f7f7", "#2166ac"], dark: ["#e0644f", "#5a626c", "#4393c3"] },
  // Precipitation: brown below the normal, blue-green above (ColorBrewer BrBG).
  wetter: { light: ["#8c510a", "#f7f7f7", "#01665e"], dark: ["#c98a3b", "#5a626c", "#3db8aa"] },
  // The value view: one ramp of rising contrast with the page.
  sequential: { light: ["#fbe3cf", "#e98c4f", "#8c2d04"], dark: ["#4a3426", "#c7693a", "#ffb27a"] },
};

/**
 * The map's other colours. "No data" is a grey hatch whose average tone sits between the
 * sea and the palettes' near-normal middle, and whose stripes no scale has; the sea is a
 * cool tint, so neither is taken for a value. A country on ERA5 carries dots, each with a
 * ring of the other tone so they show on every colour, over `reanalysisBase` where the
 * view has no value for it.
 */
export const MAP_COLOURS = {
  light: {
    sea: "#d6e0e8",
    border: "#ffffff",
    outline: "#1b2129",
    hatchBase: "#e4e4e2",
    hatchLine: "#8a8f94",
    reanalysisBase: "#ece8f4",
    dot: "#1b2129",
    dotRing: "#ffffff",
  },
  dark: {
    sea: "#0b1016",
    border: "#0b1016",
    outline: "#e6e9ed",
    hatchBase: "#1b2128",
    hatchLine: "#6b7682",
    reanalysisBase: "#3b3550",
    dot: "#f2f4f6",
    dotRing: "#0b1016",
  },
} as const;

/** The palette of a measurement with anomalies, by what "more" means for it. */
export function paletteFor(measurement: string): Exclude<PaletteName, "sequential"> {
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

/**
 * The warming stripes' colours (docs/design/warming-stripes.md, "Colours"): ColorBrewer
 * RdBu in nine steps, whose ends and middle are the light "warmer" ramp of the map.
 */
export const STRIPE_RAMP: readonly string[] = [
  PALETTES.warmer.light[0],
  "#4393c3",
  "#92c5de",
  "#d1e5f0",
  PALETTES.warmer.light[1],
  "#fddbc7",
  "#f4a582",
  "#d6604d",
  PALETTES.warmer.light[2],
];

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
}

/**
 * The scale of a measurement in a view. The anomaly view is diverging and centred on the
 * normal (0, or 100 for `% of normal`); a measurement without anomalies has the value view
 * only.
 */
export function scaleFor(measurement: string, anomalyUnit: string | null, view: View): ColourScale {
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

/** The scale's stops as `[number, colour]` pairs, ascending, for a light or dark page. */
export function colourStops(scale: ColourScale, dark: boolean): [number, string][] {
  const [low, centre, high] = PALETTES[scale.palette][dark ? "dark" : "light"];
  return [
    [scale.low, low],
    [scale.centre, centre],
    [scale.high, high],
  ];
}
