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

describe("a share of the land", () => {
  const share = (value: number | null) => formatValue(en, value, "% of land", 6);

  it("keeps a burned pixel of a large country apart from nothing burned", () => {
    expect(share(0)).toBe("0 % of land");
    expect(share(0.000001)).toBe("< 0.01 % of land");
    expect(share(0.009999)).toBe("< 0.01 % of land");
    expect(share(0.01)).toBe("0.01 % of land");
    expect(share(null)).toBe("–");
  });

  it("is shown to two decimals, as the language writes them", () => {
    expect(share(12.345678)).toBe("12.35 % of land");
    expect(formatValue(langOf("fr"), 12.345678, "% of land", 6)).toMatch(/^12,35\s% des terres$/);
    expect(formatValue(langOf("el"), 0.000001, "% of land", 6)).toMatch(/^< 0,01\s?% της ξηράς$/);
  });
});
