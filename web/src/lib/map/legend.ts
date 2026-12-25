// What the legend says about a scale (docs/design/map-controls.md, "Legend"). The unit is
// the measurement's own (review F8).
import { formatNumber, formatSigned, SHARE_OF_LAND } from "../format";
import type { Lang } from "../i18n/lang";
import { PALETTES, PERCENT_OF_NORMAL, type ColourScale, type PaletteName } from "./colour";
import type { MeasurementInfo } from "./describe";
import { DEFAULT_PERIOD, periodLabel, type Period } from "../reference";

export interface Legend {
  title: string;
  /** The labels of the low, middle and high colour. */
  ticks: [low: string, middle: string, high: string];
  /** What the dots mean, where some country on the map shows ERA5. */
  reanalysis: string | null;
}

/** The decimals a scale's own numbers need, at most two: none for whole ones. */
function digits(x: number): number {
  return [0, 1].find((n) => Number(x.toFixed(n)) === x) ?? 2;
}

export function legendFor(
  l: Lang,
  scale: ColourScale,
  info: MeasurementInfo,
  period: Period = DEFAULT_PERIOD,
): Legend {
  const anomaly = scale.field === "anomaly" ? info.anomaly_unit : null;
  const percent = anomaly === PERCENT_OF_NORMAL;
  const words = {
    name: info.name,
    unit: l.unit(anomaly ?? info.unit),
    period: periodLabel(period),
  };
  const title = percent
    ? l.t("map.legendShare", words)
    : anomaly !== null
      ? l.t("map.legendDifference", words)
      : l.t(scale.log ? "map.legendValueLog" : "map.legendValue", words);
  const label = (x: number): string =>
    anomaly !== null && !percent ? formatSigned(l, x, digits(x)) : formatNumber(l, x, digits(x));
  // Values past an end take its colour. Nothing lies below a value of 0 that is a floor, nor
  // above all of the land.
  const floor = scale.field === "value" && scale.low === 0;
  const ceiling = info.unit === SHARE_OF_LAND && scale.high === 100;
  return {
    title,
    reanalysis: !info.reanalysis
      ? null
      : l.t(scale.field === "value" ? "map.legendEra5Value" : "map.legendEra5"),
    ticks: [
      floor ? label(scale.low) : `≤ ${label(scale.low)}`,
      label(scale.centre),
      ceiling ? label(scale.high) : `≥ ${label(scale.high)}`,
    ],
  };
}

/**
 * The colour bar of a palette as a CSS gradient: the ramp's stops, evenly spaced as the
 * map's, in `light-dark()` pairs so the bar follows the theme, or the night ramp alone for
 * the home page's map, which is always night.
 */
export function rampGradient(palette: PaletteName, scene: "theme" | "night" = "theme"): string {
  const { light, dark } = PALETTES[palette];
  const stops =
    scene === "night" ? dark : light.map((colour, i) => `light-dark(${colour}, ${dark[i]})`);
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}
