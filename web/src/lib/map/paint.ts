// The MapLibre expressions that colour the countries (docs/design/world-map.md,
// "Drawing"), apart from the island so tests can evaluate them.
import type { ExpressionSpecification } from "maplibre-gl";
import { ERA5 } from "../era5";
import { valueIn } from "../years";
import { colourStops, MAP_COLOURS, type ColourScale, type View } from "./colour";
import type { MapEntry } from "./describe";

/** A country's value in its feature state. */
const shownValue: ExpressionSpecification = ["feature-state", "v"];

/** Whether a country has a value: any number, 0 included (review F5). */
const hasValue: ExpressionSpecification = ["==", ["typeof", shownValue], "number"];

/** Whether a country shows ERA5 for the year (its feature state, `countryState`). */
const isReanalysis: ExpressionSpecification = ["boolean", ["feature-state", "era5"], false];

/**
 * The value layer covers the hatched "no data" layer where there is a value, and where a
 * country shows ERA5, which has no value on this map but is not without data.
 */
export const VALUE_OPACITY: ExpressionSpecification = [
  "case",
  ["any", hasValue, isReanalysis],
  1,
  0,
];

/** The dots lie over the countries that show ERA5 for the year, and no others. */
export const REANALYSIS_OPACITY: ExpressionSpecification = ["case", isReanalysis, 1, 0];

export function fillColour(scale: ColourScale, dark: boolean): ExpressionSpecification {
  const value: ExpressionSpecification = ["to-number", ["coalesce", shownValue, scale.centre]];
  // The same number as `scalePosition`, worked out by MapLibre.
  const position: ExpressionSpecification = scale.log
    ? ["log10", ["max", value, scale.low]]
    : value;
  const scaled = [
    "interpolate",
    ["linear"],
    position,
    ...colourStops(scale, dark).flat(),
  ] as ExpressionSpecification;
  // ERA5 without a value (the value view) takes a plain tone that is in no scale.
  return [
    "case",
    ["all", isReanalysis, ["!", hasValue]],
    MAP_COLOURS[dark ? "dark" : "light"].reanalysisBase,
    scaled,
  ];
}

/**
 * A country's feature state in a year: `v`, the number it is coloured by, and `era5`,
 * whether it shows ERA5 then. The map holds only ERA5's anomalies, so there the
 * anomaly says whether the year has data, whatever the view.
 */
export function countryState(
  entry: MapEntry,
  field: View,
  firstYear: number,
  year: number,
): { v: number | null; era5: boolean } {
  return {
    v: valueIn(entry[field], firstYear, year),
    era5: entry.source === ERA5 && valueIn(entry.anomaly, firstYear, year) !== null,
  };
}
