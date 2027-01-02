// The time slider's play and step buttons (docs/design/world-map.md, "Using it"), as pure
// functions of the map state so tests cover them without a timer.
import type { MapState } from "../map-state";
import { clampYear } from "../years";

/** Time between two years while playing, whatever the drawing takes. */
export const PLAY_STEP_MS = 700;

/** The state one year back (`-1`) or forward (`1`), kept within the slider's range. */
export function stepYear(state: MapState, delta: number): MapState {
  return { ...state, year: clampYear(state.year + delta, state.from, state.to) };
}

/** What of a measurement's map file says how many countries each year has. */
export interface CoveredMap {
  anomaly_unit: string | null;
  first_year: number | null;
  countries: Record<string, { anomaly: (number | null)[]; value: (number | null)[] }>;
}

/**
 * The first year in which at least half as many countries have a value as in the
 * best-covered year, or null for a map without values.
 */
export function broadStart(map: CoveredMap): number | null {
  const counts: number[] = [];
  for (const entry of Object.values(map.countries))
    (map.anomaly_unit === null ? entry.value : entry.anomaly).forEach((value, i) => {
      counts[i] = (counts[i] ?? 0) + (value === null ? 0 : 1);
    });
  const most = counts.reduce((a, b) => Math.max(a, b), 0);
  if (map.first_year === null || most === 0) return null;
  return map.first_year + counts.findIndex((count) => count >= most / 2);
}

/**
 * Where playing starts when the last year of the range is shown: at the range's first year,
 * or, where the visitor has not set that, at the first year with broad coverage.
 */
export function playStart(state: MapState, spanFirst?: number, broad?: number | null): MapState {
  if (state.year < state.to) return state;
  const skip = state.from === spanFirst && broad != null && broad > state.from && broad < state.to;
  return { ...state, year: skip ? broad : state.from };
}

/** The next state while playing, or `null` once the last year of the range is shown. */
export function nextPlayState(state: MapState): MapState | null {
  return state.year >= state.to ? null : { ...state, year: state.year + 1 };
}
