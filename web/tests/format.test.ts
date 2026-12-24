import { describe, expect, it } from "vitest";
import { formatValue } from "../src/lib/format";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

describe("formatValue", () => {
  it("shows zero as a value, not as missing", () => {
    expect(formatValue(en, 0, "°C")).toBe("0.0 °C");
  });

  it("shows a dash for a missing or non-finite value", () => {
    expect(formatValue(en, null, "°C")).toBe("–");
    expect(formatValue(en, Number.POSITIVE_INFINITY, "°C")).toBe("–");
  });

  it("does not show a negative zero", () => {
    expect(formatValue(en, -0.04, "°C")).toBe("0.0 °C");
  });
});
