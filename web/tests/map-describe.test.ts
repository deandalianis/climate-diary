import { describe, expect, it } from "vitest";
import {
  describeSupport,
  describeValue,
  formatAnomaly,
  type MeasurementInfo,
} from "../src/lib/map/describe";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const temperature: MeasurementInfo = {
  name: "Mean temperature",
  unit: "°C",
  decimals: 2,
  anomaly_unit: "°C",
  anomaly_decimals: 2,
};

describe("formatAnomaly", () => {
  it("signs a departure from the normal", () => {
    expect(formatAnomaly(en, 0.72, "°C", 2)).toBe("+0.72 °C");
    expect(formatAnomaly(en, -1.4, "°C", 1)).toBe("−1.4 °C");
    expect(formatAnomaly(en, 0, "°C", 1)).toBe("0.0 °C");
    expect(formatAnomaly(en, -0.01, "°C", 1)).toBe("0.0 °C");
  });

  it("gives a share of the normal without a sign", () => {
    expect(formatAnomaly(en, 87, "% of normal", 1)).toBe("87.0 % of normal");
  });
});

describe("describeValue", () => {
  const entry = { value: [10.5, null, 12], anomaly: [0.5, null, null] };

  it("gives the value and the anomaly of the year", () => {
    expect(describeValue(en, entry, undefined, 2000, 2000, temperature, "anomaly")).toBe(
      "10.50 °C, +0.50 °C against 1991–2020",
    );
  });

  it("agrees with the hatching: no anomaly is no data when the map colours anomalies", () => {
    expect(describeValue(en, entry, undefined, 2000, 2002, temperature, "anomaly")).toBe("No data");
    expect(describeValue(en, entry, undefined, 2000, 2002, temperature, "value")).toBe("12.00 °C");
  });

  it("says no data for a missing year, year outside the file or country", () => {
    expect(describeValue(en, entry, undefined, 2000, 2001, temperature, "value")).toBe("No data");
    expect(describeValue(en, entry, undefined, 2000, 1999, temperature, "anomaly")).toBe("No data");
    expect(describeValue(en, undefined, undefined, 2000, 2000, temperature, "anomaly")).toBe(
      "No data",
    );
  });
});

describe("stations behind a value", () => {
  const entry = { value: [10.5, 11], anomaly: [0.5, 1] };
  const support = { stations: [12, 1], boxes: [5, 1] };

  it("ends the description with the stations and grid boxes of the year", () => {
    expect(describeValue(en, entry, support, 2000, 2000, temperature, "anomaly")).toBe(
      "10.50 °C, +0.50 °C against 1991–2020, 12 stations in 5 grid boxes",
    );
    expect(describeValue(en, entry, support, 2000, 2001, temperature, "value")).toBe(
      "11.00 °C, +1.00 °C against 1991–2020, 1 station in 1 grid box",
    );
  });

  it("says nothing of stations where the set counts none", () => {
    expect(describeSupport(en, undefined, 2000, 2000)).toBe("");
    expect(describeSupport(en, support, 2000, 1999)).toBe("");
    expect(describeSupport(en, { stations: [3], boxes: [null] }, 2000, 2000)).toBe("3 stations");
  });
});
