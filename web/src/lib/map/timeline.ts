// The home page's time slider drawn as stripes, one per year of its range
// (docs/design/visual-design.md, "The timeline"). Which series the track shows and the
// colour of each year, apart from the page so tests can check them. The colours are the
// map's own: the same scale, the same night ramp and the same tone for ERA5 without a value.
import { ERA5 } from "../era5";
import { GPCC } from "../gpcc";
import { MAP_COLOURS, colourStops, scalePosition, type ColourScale, type View } from "./colour";
import type { MapEntry } from "./describe";
import { countryState } from "./paint";

/** A series the track can draw: a country's entry of a map file, or the world's series. */
export interface TrackSeries extends MapEntry {
  /** Year of entry 0 of both arrays. */
  first_year: number;
}

export type TrackChoice =
  { kind: "country"; code: string; series: TrackSeries } | { kind: "world"; series: TrackSeries };

/** The map file's parts the track reads. */
export interface TrackMapFile {
  first_year: number | null;
  countries: Readonly<Record<string, MapEntry>>;
}

/**
 * What the track shows, in order of preference: the named country (hovered, focused,
 * tapped or linked), whose years are all "no records" where the map file has none of them;
 * else the world's series where it has a number in the field the map colours (never the
 * value of ERA5, which the map does not show); else nothing, the plain track.
 */
export function trackSeries(
  code: string | null,
  map: TrackMapFile | null,
  world: TrackSeries | null | undefined,
  field: View,
): TrackChoice | null {
  if (code) {
    const entry = map?.countries[code];
    const first = map?.first_year;
    return {
      kind: "country",
      code,
      series:
        entry && first != null
          ? { ...entry, first_year: first }
          : { first_year: 0, anomaly: [], value: [] },
    };
  }
  // The map shows no value of an ERA5 series (map files hold only its anomalies) and none of
  // GPCC, so neither does the track.
  const gridded = world?.source === ERA5 || world?.source === GPCC;
  const numbers = field === "value" && gridded ? [] : (world?.[field] ?? []);
  if (world && numbers.some((v) => v !== null)) return { kind: "world", series: world };
  return null;
}

const channels = (colour: string): number[] =>
  [0, 1, 2].map((i) => parseInt(colour.slice(1 + 2 * i, 3 + 2 * i), 16));

/**
 * The colour of a number on a scale of the night map, mixed between its stops as MapLibre's
 * `interpolate` mixes them, and the end colour past either end.
 */
export function scaleColour(scale: ColourScale, value: number): string {
  const x = scalePosition(scale, value);
  const stops = colourStops(scale, true);
  const [first, last] = [stops[0]!, stops.at(-1)!];
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  const upper = stops.findIndex(([at]) => at >= x);
  const [fromAt, from] = stops[upper - 1]!;
  const [toAt, to] = stops[upper]!;
  const share = (x - fromAt) / (toAt - fromAt);
  const [a, b] = [channels(from), channels(to)];
  return `#${a
    .map((c, i) =>
      Math.round(c + (b[i]! - c) * share)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * The colour of each year from `from` to `to`: the scale's colour of its number, the plain
 * ERA5 tone where the map shows ERA5 without a number (the value view), or null for a year
 * without records.
 */
export function stripeColours(
  series: TrackSeries,
  scale: ColourScale,
  from: number,
  to: number,
): (string | null)[] {
  const colours: (string | null)[] = [];
  for (let year = from; year <= to; year++) {
    const { v, era5 } = countryState(series, scale.field, series.first_year, year);
    colours.push(
      v !== null ? scaleColour(scale, v) : era5 ? MAP_COLOURS.dark.reanalysisBase : null,
    );
  }
  return colours;
}

/**
 * The stripes as a CSS gradient over the slider. A year's stripe is centred where the
 * slider's 4 px thumb stands for it (`2px + share × (100% − 4px)`, as the marker) and reaches
 * halfway to its neighbours; the first and last run to the ends. A year without records is
 * transparent, over the "no records" hatch below it. Neighbours of one colour are one stop.
 */
export function stripeGradient(colours: readonly (string | null)[]): string {
  const n = colours.length;
  if (n === 0) return "none";
  const edge = (k: number): string =>
    `calc(2px + ${((k + 0.5) / (n - 1)).toFixed(5)} * (100% - 4px))`;
  const stops: string[] = [];
  let start = 0;
  for (let i = 0; i < n; i++) {
    if (i < n - 1 && colours[i + 1] === colours[i]) continue;
    const colour = colours[i] ?? "transparent";
    stops.push(
      `${colour} ${start === 0 ? "0%" : edge(start - 1)} ${i === n - 1 ? "100%" : edge(i)}`,
    );
    start = i + 1;
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}
