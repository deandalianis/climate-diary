// The address of a comparison (docs/design/compare.md, "The compare page"):
// `/compare/?m=temperature.mean&places=grc,xue,wld`, with the places in the order chosen.
import { COMPARE_PATH, codeFromSlug, countrySlug } from "../paths";

/** How many places one chart holds. */
export const MOST_PLACES = 5;

/** What the page can show, and what it opens on. */
export interface Options {
  measurements: readonly string[];
  places: readonly string[];
  defaultMeasurement: string;
  defaultPlaces: readonly string[];
}

export interface Choice {
  measurement: string;
  /** Codes, in the order chosen. */
  places: string[];
}

/** What of an address was not followed, for the page to say. */
export interface Dropped {
  measurement: boolean;
  /** As written in the address. */
  unknown: string[];
  repeated: boolean;
  extra: boolean;
}

/** Reads a choice; what the address leaves out is what the page opens on. */
export function readChoice(search: string, options: Options): Choice & { dropped: Dropped } {
  const params = new URLSearchParams(search);
  const dropped: Dropped = { measurement: false, unknown: [], repeated: false, extra: false };
  const m = params.get("m");
  dropped.measurement = m !== null && !options.measurements.includes(m);
  const measurement = m === null || dropped.measurement ? options.defaultMeasurement : m;
  const asked = params.get("places");
  if (asked === null) return { measurement, places: [...options.defaultPlaces], dropped };
  const places: string[] = [];
  for (const text of asked.split(",").map((part) => part.trim())) {
    if (!text) continue;
    const code = codeFromSlug(text.toLowerCase());
    if (code === null || !options.places.includes(code)) dropped.unknown.push(text);
    else if (places.includes(code)) dropped.repeated = true;
    else if (places.length === MOST_PLACES) dropped.extra = true;
    else places.push(code);
  }
  return { measurement, places, dropped };
}

/** The query of a choice: `?m=…&places=…`. Codes and IDs need no escaping. */
export function writeChoice({ measurement, places }: Choice): string {
  return `?m=${measurement}&places=${places.map(countrySlug).join(",")}`;
}

/** The compare page with a choice made. */
export function comparePath(measurement: string, places: readonly string[]): string {
  return COMPARE_PATH + writeChoice({ measurement, places: [...places] });
}
