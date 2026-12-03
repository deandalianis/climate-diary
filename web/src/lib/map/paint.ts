// The MapLibre expressions that colour the countries (docs/design/world-map.md,
// "Drawing"), apart from the island so tests can evaluate them.
import type { ExpressionSpecification } from "maplibre-gl";
import { colourStops, type ColourScale } from "./colour";

/** A country's value in its feature state. */
const shownValue: ExpressionSpecification = ["feature-state", "v"];

/** Whether a country has a value: any number, 0 included (review F5). */
const hasValue: ExpressionSpecification = ["==", ["typeof", shownValue], "number"];

/** The value layer covers the hatched "no data" layer exactly where there is a value. */
export const VALUE_OPACITY: ExpressionSpecification = ["case", hasValue, 1, 0];

export function fillColour(scale: ColourScale, dark: boolean): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["to-number", ["coalesce", shownValue, scale.centre]],
    ...colourStops(scale, dark).flat(),
  ] as ExpressionSpecification;
}
