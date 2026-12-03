// What the map says about one country in one year, for its tooltip and for the live region
// that names the selected country to keyboard and screen-reader users. Numbers are the
// set's, formatted with the decimals of measurements.json.
import type { Support } from "../data/support";
import { formatSigned, formatValue } from "../format";
import { valueIn } from "../years";
import { PERCENT_OF_NORMAL, type View } from "./colour";

/** What the browser needs of a measurement to describe its values. */
export interface MeasurementInfo {
  name: string;
  unit: string;
  decimals: number;
  anomaly_unit: string | null;
  anomaly_decimals: number | null;
}

/** One country's arrays from a map file. */
export interface MapEntry {
  value: readonly (number | null)[];
  anomaly: readonly (number | null)[];
}

/** An anomaly as text: signed (`+0.8 °C`), or as a share of the normal (`87.0 % of normal`). */
export function formatAnomaly(anomaly: number, unit: string, digits: number): string {
  if (unit === PERCENT_OF_NORMAL) return formatValue(anomaly, unit, digits);
  return `${formatSigned(anomaly, digits)} ${unit}`;
}

const counted = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** `12 stations in 5 grid boxes`, or `""` where the year has no station count. */
export function describeSupport(
  support: Support | undefined,
  firstYear: number,
  year: number,
): string {
  const stations = support ? valueIn(support.stations, firstYear, year) : null;
  if (stations === null) return "";
  const boxes = support ? valueIn(support.boxes, firstYear, year) : null;
  const text = counted(stations, "station", "stations");
  return boxes === null ? text : `${text} in ${counted(boxes, "grid box", "grid boxes")}`;
}

/**
 * The value and anomaly of a country in a year and the stations behind them
 * (`8.1 °C, +1.4 °C against 1991–2020, 12 stations in 5 grid boxes`), or `No data` when
 * the array the map colours by (`field`) has nothing for it, so the text and the hatching
 * agree.
 */
export function describeValue(
  entry: MapEntry | undefined,
  support: Support | undefined,
  firstYear: number,
  year: number,
  info: MeasurementInfo,
  field: View,
): string {
  const value = entry ? valueIn(entry.value, firstYear, year) : null;
  const anomaly = entry ? valueIn(entry.anomaly, firstYear, year) : null;
  if ((field === "anomaly" ? anomaly : value) === null) return "No data";
  const parts = value === null ? [] : [formatValue(value, info.unit, info.decimals)];
  if (anomaly !== null && info.anomaly_unit !== null)
    parts.push(
      `${formatAnomaly(anomaly, info.anomaly_unit, info.anomaly_decimals ?? info.decimals)} against 1991–2020`,
    );
  const behind = describeSupport(support, firstYear, year);
  if (behind) parts.push(behind);
  return parts.join(", ");
}
