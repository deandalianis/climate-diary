// What the legend says about a scale (docs/design/map-controls.md, "Legend"). The unit is
// the measurement's own (review F8).
import { formatNumber, formatSigned } from "../format";
import { PERCENT_OF_NORMAL, type ColourScale } from "./colour";
import type { MeasurementInfo } from "./describe";

export interface Legend {
  title: string;
  /** The labels of the low, middle and high colour. */
  ticks: [low: string, middle: string, high: string];
  /** What the dots mean, where some country on the map shows ERA5. */
  reanalysis: string | null;
}

/** The decimals a scale's own numbers need: none for whole ones. */
function digits(x: number): number {
  return Number.isInteger(x) ? 0 : 1;
}

export function legendFor(scale: ColourScale, info: MeasurementInfo): Legend {
  const anomaly = scale.field === "anomaly" ? info.anomaly_unit : null;
  const percent = anomaly === PERCENT_OF_NORMAL;
  const unit = anomaly ?? info.unit;
  const title = percent
    ? `Share of the 1991–2020 normal (${unit})`
    : anomaly !== null
      ? `Difference from the 1991–2020 normal (${unit})`
      : `${info.name} (${unit})`;
  const label = (x: number): string =>
    anomaly !== null && !percent ? formatSigned(x, digits(x)) : formatNumber(x, digits(x));
  // Values past an end take its colour. Nothing lies below a value of 0 that is a floor.
  const floor = scale.field === "value" && scale.low === 0;
  return {
    title,
    reanalysis: !info.reanalysis
      ? null
      : scale.field === "value"
        ? "ERA5 reanalysis: only anomalies on this map"
        : "ERA5 reanalysis, a model, not stations",
    ticks: [
      floor ? label(scale.low) : `≤ ${label(scale.low)}`,
      label(scale.centre),
      `≥ ${label(scale.high)}`,
    ],
  };
}
