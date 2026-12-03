import { describe, expect, it } from "vitest";
import { formatValue } from "../src/lib/format";

describe("formatValue", () => {
  it("shows zero as a value, not as missing", () => {
    expect(formatValue(0, "°C")).toBe("0.0 °C");
  });

  it("shows a dash for a missing or non-finite value", () => {
    expect(formatValue(null, "°C")).toBe("–");
    expect(formatValue(Number.POSITIVE_INFINITY, "°C")).toBe("–");
  });

  it("does not show a negative zero", () => {
    expect(formatValue(-0.04, "°C")).toBe("0.0 °C");
  });
});
