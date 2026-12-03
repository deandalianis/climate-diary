import { describe, expect, it } from "vitest";
import { describeValue, formatAnomaly, type MeasurementInfo } from "../src/lib/map/describe";

const temperature: MeasurementInfo = {
  name: "Mean temperature",
  unit: "°C",
  decimals: 2,
  anomaly_unit: "°C",
  anomaly_decimals: 2,
};

describe("formatAnomaly", () => {
  it("signs a departure from the normal", () => {
    expect(formatAnomaly(0.72, "°C", 2)).toBe("+0.72 °C");
    expect(formatAnomaly(-1.4, "°C", 1)).toBe("-1.4 °C");
    expect(formatAnomaly(0, "°C", 1)).toBe("0.0 °C");
    expect(formatAnomaly(-0.01, "°C", 1)).toBe("0.0 °C");
  });

  it("gives a share of the normal without a sign", () => {
    expect(formatAnomaly(87, "% of normal", 1)).toBe("87.0 % of normal");
  });
});

describe("describeValue", () => {
  const entry = { value: [10.5, null, 12], anomaly: [0.5, null, null] };

  it("gives the value and the anomaly of the year", () => {
    expect(describeValue(entry, 2000, 2000, temperature)).toBe(
      "10.50 °C, +0.50 °C against 1991–2020",
    );
  });

  it("leaves out an anomaly the file does not give", () => {
    expect(describeValue(entry, 2000, 2002, temperature)).toBe("12.00 °C");
  });

  it("says no data for a missing year, year outside the file or country", () => {
    expect(describeValue(entry, 2000, 2001, temperature)).toBe("No data");
    expect(describeValue(entry, 2000, 1999, temperature)).toBe("No data");
    expect(describeValue(undefined, 2000, 2000, temperature)).toBe("No data");
  });
});
