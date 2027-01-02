// The home page's "keep the globe turning" choice (docs/design/world-map.md, "Keep
// turning"): where it is kept, and when the globe rests although it is on.

/** The localStorage key of the choice. */
export const SPIN_KEY = "globe-spin";
/** One turn a minute, in degrees a millisecond. */
export const SPIN_SPEED = 360 / 60_000;
/** How long after the visitor's last action on the map the globe turns again. */
export const SPIN_REST_MS = 5000;
/** How far past its first view's zoom the globe still turns. */
const ZOOM_SLACK = 0.5;

type SpinStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The stored choice; off where storage is off. `storage` may throw, as localStorage does. */
export function readSpin(storage: () => SpinStorage): boolean {
  try {
    return storage().getItem(SPIN_KEY) === "on";
  } catch {
    return false;
  }
}

/** Keeps the choice; nothing is kept while it is off. */
export function writeSpin(storage: () => SpinStorage, on: boolean): void {
  try {
    if (on) storage().setItem(SPIN_KEY, "on");
    else storage().removeItem(SPIN_KEY);
  } catch {
    // Storage is off: the choice lasts as long as the page.
  }
}

export interface SpinConditions {
  globe: boolean;
  /** The globe is not yet framed again after a change of projection. */
  framing: boolean;
  /** A drag or another press on the map is under way. */
  pressed: boolean;
  /** The camera is easing: zooming, flying or coasting after a drag. */
  easing: boolean;
  /** A country is named: pointed at, tapped, found or selected with the keyboard. */
  named: boolean;
  /** The map has visible keyboard focus. */
  keyboard: boolean;
  zoom: number;
  /** The zoom of the globe's first view. */
  restZoom: number;
  /** Since the visitor's last action on the map. */
  idleMs: number;
}

/** Whether the globe stays still for now. */
export function spinRests(c: SpinConditions): boolean {
  return (
    !c.globe ||
    c.framing ||
    c.pressed ||
    c.easing ||
    c.named ||
    c.keyboard ||
    c.zoom > c.restZoom + ZOOM_SLACK ||
    c.idleMs < SPIN_REST_MS
  );
}
