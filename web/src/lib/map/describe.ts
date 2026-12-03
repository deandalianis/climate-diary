// What the map says about one country in one year, for its tooltip and for the live region
// that names the selected country to keyboard and screen-reader users. Numbers are the map
// file's, formatted with the decimals of measurements.json.
import { formatValue } from "../format";
import { valueIn } from "../years";
import { PERCENT_OF_NORMAL } from "./colour";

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
  const text = formatValue(anomaly, unit, digits);
  return Number(anomaly.toFixed(digits)) > 0 ? `+${text}` : text;
}

/**
 * The value and anomaly of a country in a year (`8.1 °C, +1.4 °C against 1991–2020`), or
 * `No data` when the array the map colours by (`field`) has nothing for it, so the text
 * and the hatching agree.
 */
export function describeValue(
  entry: MapEntry | undefined,
  firstYear: number,
  year: number,
  info: MeasurementInfo,
  field: "anomaly" | "value",
): string {
  const value = entry ? valueIn(entry.value, firstYear, year) : null;
  const anomaly = entry ? valueIn(entry.anomaly, firstYear, year) : null;
  if ((field === "anomaly" ? anomaly : value) === null) return "No data";
  const parts = value === null ? [] : [formatValue(value, info.unit, info.decimals)];
  if (anomaly !== null && info.anomaly_unit !== null)
    parts.push(
      `${formatAnomaly(anomaly, info.anomaly_unit, info.anomaly_decimals ?? info.decimals)} against 1991–2020`,
    );
  return parts.join(", ");
}
