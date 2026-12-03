// The map's colours (docs/design/world-map.md, "Drawing"), in one place: which numbers of
// a map file colour the map, the scale's centre and ends, and the palettes. The legend of
// CLIMATEDIARY-21 reads them from here. The scale is a display setting; the values it
// colours are only read from the map file.
import type { MapFile } from "../data/schema";

/** The anomaly unit whose normal is 100 rather than 0. */
export const PERCENT_OF_NORMAL = "% of normal";

/** Share of the file's values the scale spans before the end colours take over. */
export const SCALE_QUANTILE = 0.95;

export type PaletteName = "warmer" | "colder" | "wetter" | "sequential";

/** Low, middle and high colour of a palette, for a light and a dark page. */
export const PALETTES: Readonly<
  Record<PaletteName, { light: readonly string[]; dark: readonly string[] }>
> = {
  // More means warmer: blue below the normal, red above (ColorBrewer RdBu).
  warmer: { light: ["#2166ac", "#f7f7f7", "#b2182b"], dark: ["#4393c3", "#5a626c", "#e0644f"] },
  // More means colder (frost days, heating degree days): red below, blue above.
  colder: { light: ["#b2182b", "#f7f7f7", "#2166ac"], dark: ["#e0644f", "#5a626c", "#4393c3"] },
  // Precipitation: brown below the normal, blue-green above (ColorBrewer BrBG).
  wetter: { light: ["#8c510a", "#f7f7f7", "#01665e"], dark: ["#c98a3b", "#5a626c", "#35a89c"] },
  // Values without anomalies: light to dark.
  sequential: { light: ["#fbe3cf", "#e98c4f", "#8c2d04"], dark: ["#4a3426", "#c7693a", "#ffb27a"] },
};

/**
 * The map's other colours. "No data" is a grey hatch whose average tone sits between the
 * sea and the palettes' near-normal middle, and whose stripes no scale has; the sea is a
 * cool tint, so neither is taken for a value.
 */
export const MAP_COLOURS = {
  light: {
    sea: "#d6e0e8",
    border: "#ffffff",
    outline: "#1b2129",
    hatchBase: "#e4e4e2",
    hatchLine: "#8a8f94",
  },
  dark: {
    sea: "#0b1016",
    border: "#0b1016",
    outline: "#e6e9ed",
    hatchBase: "#1b2128",
    hatchLine: "#6b7682",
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

export interface ColourScale {
  /** Which array of the map file colours the map. */
  field: "anomaly" | "value";
  palette: PaletteName;
  /** The numbers of the low, middle and high colour, in ascending order. */
  low: number;
  centre: number;
  high: number;
}

/** The smallest of 1, 2, 2.5 and 5 times a power of ten that is at least `x` (> 0). */
export function roundUp(x: number): number {
  if (!(x > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(x));
  for (const step of [1, 2, 2.5, 5, 10]) {
    const candidate = step * power;
    // Guards against 0.30000000000000004-style rounding of the product.
    if (candidate >= x * (1 - 1e-12)) return Number(candidate.toPrecision(12));
  }
  return 10 * power;
}

/** Nearest-rank quantile of numbers sorted ascending, or `null` for none. */
export function quantile(sorted: readonly number[], q: number): number | null {
  if (sorted.length === 0) return null;
  // The small allowance keeps 1 - 0.95 (0.050000000000000044) on rank 1 of 20, not 2.
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil(q * sorted.length - 1e-9)));
  return sorted[rank - 1] ?? null;
}

function numbersOf(file: MapFile, field: "anomaly" | "value"): number[] {
  const numbers: number[] = [];
  for (const entry of Object.values(file.countries)) {
    for (const x of entry[field]) if (x !== null && Number.isFinite(x)) numbers.push(x);
  }
  return numbers.sort((a, b) => a - b);
}

/**
 * The scale of a map file, fixed over all its years so a colour means the same in every
 * year. With anomalies: centred on the normal (0, or 100 for `% of normal`), reaching the
 * 95th percentile of the distance from it, rounded up. Without: from the 5th to the 95th
 * percentile of the values.
 */
export function scaleFor(file: MapFile): ColourScale {
  if (file.anomaly_unit !== null) {
    const centre = file.anomaly_unit === PERCENT_OF_NORMAL ? 100 : 0;
    const distances = numbersOf(file, "anomaly")
      .map((x) => Math.abs(x - centre))
      .sort((a, b) => a - b);
    const spread = roundUp(quantile(distances, SCALE_QUANTILE) ?? 1);
    const low = centre === 100 ? Math.max(0, centre - spread) : centre - spread;
    return {
      field: "anomaly",
      palette: paletteFor(file.measurement),
      low,
      centre,
      high: centre + spread,
    };
  }
  const values = numbersOf(file, "value");
  let low = quantile(values, 1 - SCALE_QUANTILE) ?? 0;
  let high = quantile(values, SCALE_QUANTILE) ?? low + 1;
  if (high <= low) [low, high] = [low - 0.5, low + 0.5];
  return { field: "value", palette: "sequential", low, centre: (low + high) / 2, high };
}

/** The scale's stops as `[number, colour]` pairs, ascending, for a light or dark page. */
export function colourStops(scale: ColourScale, dark: boolean): [number, string][] {
  const colours = PALETTES[scale.palette][dark ? "dark" : "light"];
  const numbers = [scale.low, scale.centre, scale.high];
  const stops: [number, string][] = [];
  numbers.forEach((n, i) => {
    const colour = colours[i];
    // Interpolation needs strictly ascending stops; a low clamped onto the centre is dropped.
    if (colour !== undefined && (stops.length === 0 || n > (stops.at(-1)?.[0] ?? n)))
      stops.push([n, colour]);
  });
  return stops;
}
