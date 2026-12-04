// The reference period (docs/design/reference-period.md, "Tests"). The fixture is
// American Samoa's series file of data version 2026.12.03.1 as the pipeline wrote it,
// without its ERA5 comparison line: every series in it has the pipeline's own 1961–1990
// normal entry, the mean of its anomalies over those years.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SeriesEntry } from "../src/lib/country";
import {
  DEFAULT_PERIOD,
  IDENTITY,
  checkPeriod,
  parsePeriod,
  periodFromSearch,
  periodLabel,
  periodMean,
  rebaseEntry,
  rebaseFor,
  rebaseMapEntry,
  requiredYears,
  withPeriod,
  type Period,
} from "../src/lib/reference";
import { valueIn } from "../src/lib/years";

const file = JSON.parse(
  readFileSync(new URL("./fixtures/series-asm.json", import.meta.url), "utf8"),
) as { measurements: Record<string, SeriesEntry> };
const entries = Object.entries(file.measurements);
const OLD: Period = { first: 1961, last: 1990 };

/** Half the last digit of a number as published: the most rounding can move it. */
function halfDigit(x: number): number {
  const decimals = (String(x).split(".")[1] ?? "").length;
  return 0.5 * 10 ** -decimals;
}

describe("periods", () => {
  it("names a period with an en dash and writes it with a hyphen", () => {
    expect(periodLabel({ first: 1971, last: 2000 })).toBe("1971–2000");
    expect(withPeriod("?m=x", { first: 1971, last: 2000 })).toBe("?m=x&ref=1971-2000");
  });

  it("leaves the default out of the address", () => {
    expect(withPeriod("?ref=1961-1990&m=x", DEFAULT_PERIOD)).toBe("?m=x");
    expect(withPeriod("", DEFAULT_PERIOD)).toBe("");
  });

  it("refuses a period under 20 years, in words", () => {
    const checked = checkPeriod(1981, 1999, 2025);
    expect(checked).toEqual({
      error: "Choose at least 20 years: 19 years are too short for a stable reference.",
    });
    expect(checkPeriod(1981, 2000, 2025)).toEqual({ period: { first: 1981, last: 2000 } });
  });

  it("puts reversed years in order and keeps years within bounds", () => {
    expect(checkPeriod(2000, 1971, 2025)).toEqual({ period: { first: 1971, last: 2000 } });
    expect(checkPeriod(1800, 1900, 2025)).toHaveProperty("error");
    expect(checkPeriod(2000, 2030, 2025)).toHaveProperty("error");
    expect(checkPeriod(Number.NaN, 2000, 2025)).toHaveProperty("error");
  });

  it("opens the default for a period in the address that breaks a rule", () => {
    expect(parsePeriod("1961-1990", 2025)).toEqual(OLD);
    expect(parsePeriod("1990-1995", 2025)).toBeNull();
    expect(parsePeriod("1961", 2025)).toBeNull();
    expect(periodFromSearch("?ref=1990-1995", 2025)).toEqual(DEFAULT_PERIOD);
    expect(periodFromSearch("?ref=1951-1980", 2025)).toEqual({ first: 1951, last: 1980 });
  });

  it("needs values in 70 % of the years, rounded up", () => {
    expect(requiredYears(OLD)).toBe(21);
    expect(requiredYears({ first: 1981, last: 2000 })).toBe(14);
    expect(requiredYears({ first: 1950, last: 2024 })).toBe(53);
  });
});

describe("re-basing", () => {
  it("is the identity for 1991–2020", () => {
    expect(rebaseFor([1, 2, 3], 2000, "°C", DEFAULT_PERIOD)).toBe(IDENTITY);
    for (const [, entry] of entries) {
      const rebased = rebaseEntry(entry, DEFAULT_PERIOD);
      expect(rebased).toEqual({ entry, dropped: [] });
    }
  });

  it("re-bases every series on the pipeline's 1961–1990 mean, within its rounding", () => {
    expect(entries.length).toBeGreaterThan(5);
    for (const [id, entry] of entries) {
      const normal = entry.normals.find((n) => n.first_year === 1961);
      expect(normal?.anomaly, id).toBeTypeOf("number");
      const mean = periodMean(entry.anomaly, entry.first_year, OLD)!;
      expect(Math.abs(mean - normal!.anomaly!), id).toBeLessThanOrEqual(
        halfDigit(normal!.anomaly!) + 0.005,
      );
    }
  });

  it("puts the new period's mean at 0 for a difference, and moves every year alike", () => {
    const entry = file.measurements["temperature.mean"]!;
    const result = rebaseEntry(entry, OLD);
    if (!("entry" in result)) throw new Error(result.missing);
    const moved = result.entry;
    expect(periodMean(moved.anomaly, moved.first_year, OLD)).toBeCloseTo(0, 10);
    const shift = periodMean(entry.anomaly, entry.first_year, OLD)!;
    entry.anomaly.forEach((a, i) => {
      if (a === null) expect(moved.anomaly[i]).toBeNull();
      else expect(moved.anomaly[i]).toBeCloseTo(a - shift, 10);
    });
    // Values, trends of a difference and changes between decades do not move.
    expect(moved.value).toEqual(entry.value);
    expect(moved.trends).toEqual(entry.trends);
    expect(moved.decades.map((d) => d.change)).toEqual(entry.decades.map((d) => d.change));
    // The 1961–1990 normal entry is now about 0, as 1991–2020's was.
    const old = moved.normals.find((n) => n.first_year === 1961)!;
    expect(Math.abs(old.anomaly!)).toBeLessThanOrEqual(halfDigit(0.01) + 0.005);
  });

  it("re-bases each comparison line on its own mean", () => {
    const entry = file.measurements["temperature.mean"]!;
    expect(entry.comparison?.length).toBeGreaterThan(0);
    const result = rebaseEntry(entry, OLD);
    if (!("entry" in result)) throw new Error(result.missing);
    for (const line of result.entry.comparison ?? []) {
      expect(periodMean(line.anomaly, line.first_year, OLD), line.source).toBeCloseTo(0, 10);
    }
  });

  it("scales a share of the normal so the new period's mean is 100", () => {
    const entry = file.measurements["precipitation.total"]!;
    expect(entry.anomaly_unit).toBe("% of normal");
    const result = rebaseEntry(entry, OLD);
    if (!("entry" in result)) throw new Error(result.missing);
    const moved = result.entry;
    expect(periodMean(moved.anomaly, moved.first_year, OLD)).toBeCloseTo(100, 10);
    const mean = periodMean(entry.anomaly, entry.first_year, OLD)!;
    const year = 2020;
    expect(valueIn(moved.anomaly, moved.first_year, year)).toBeCloseTo(
      (valueIn(entry.anomaly, entry.first_year, year)! * 100) / mean,
      10,
    );
    // A trend in % of normal per decade scales with the shares.
    const trend = entry.trends.find((t) => t.rate !== null)!;
    const scaled = moved.trends.find((t) => t.period === trend.period)!;
    expect(scaled.rate).toBeCloseTo((trend.rate! * 100) / mean, 10);
  });

  it("finds no reference with values in fewer than 70 % of the years", () => {
    const anomalies = Array.from({ length: 30 }, (_, i) => (i < 20 ? 0.5 : null));
    expect(rebaseFor(anomalies, 1961, "°C", OLD)).toBeNull();
    anomalies[20] = 0.5;
    expect(rebaseFor(anomalies, 1961, "°C", OLD)?.mean).toBe(0.5);
    const entry = { ...file.measurements["temperature.mean"]!, first_year: 2000 };
    expect(rebaseEntry(entry, OLD)).toEqual({
      missing: "No reference for 1961–1990: fewer than 21 of its 30 years have values.",
    });
  });

  it("re-bases a map entry, or marks it as without a reference", () => {
    const entry = { value: [10, 11, 12], anomaly: [0.5, 1, 1.5] };
    const period = { first: 2000, last: 2002 };
    expect(rebaseMapEntry(entry, 2000, "°C", period).anomaly).toEqual([-0.5, 0, 0.5]);
    expect(rebaseMapEntry(entry, 2000, "% of normal", period).anomaly).toEqual([50, 100, 150]);
    const none = rebaseMapEntry(entry, 1990, "°C", period);
    expect(none).toEqual({ value: entry.value, anomaly: [null, null, null], noReference: true });
    expect(rebaseMapEntry(entry, 2000, "°C", DEFAULT_PERIOD)).toBe(entry);
  });
});
