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

/** Where playing starts: from the first year of the range when the last is shown. */
export function playStart(state: MapState): MapState {
  return state.year >= state.to ? { ...state, year: state.from } : state;
}

/** The next state while playing, or `null` once the last year of the range is shown. */
export function nextPlayState(state: MapState): MapState | null {
  return state.year >= state.to ? null : { ...state, year: state.year + 1 };
}
