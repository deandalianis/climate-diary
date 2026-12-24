import { rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { comparisonTable } from "../src/lib/comparison";
import { openDataSet } from "../src/lib/data/load";
import { sampleComparison } from "./helpers/comparison";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const made: string[] = [];
function open(comparison?: unknown) {
  const files = comparison
    ? { ...sampleFiles(), "comparison-era5.json": comparison }
    : sampleFiles();
  const set = writeOutputSet({ files });
  made.push(set.dir);
  return openDataSet(set.dir);
}
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("comparisonTable", () => {
  it("is null for a set without a comparison", () => {
    expect(comparisonTable(en, open())).toBeNull();
  });

  it("formats each reference country from the set's figures", () => {
    const table = comparisonTable(en, open(sampleComparison()))!;
    expect(table.window).toBe("1971–2025");
    expect(table.rows[0]).toMatchObject({
      name: "Greece",
      href: "/country/grc/",
      years: "76 (1950–2025)",
      correlation: "0.91",
      difference: "0.23",
      station: "+0.21 (+0.14 to +0.28)",
      reanalysis: "+0.42 (+0.35 to +0.49)",
    });
    expect(table.differing.map(({ name }) => name)).toEqual(["Greece"]);
    expect(table.source).toBe("Sample data, made up for development and tests");
    expect(table.unit).toBe("°C");
  });

  it("says so where there is not enough data, and links no page the site lacks", () => {
    const comparison = sampleComparison();
    Object.assign(comparison.countries[1]!, { code: "ARG", name: "Argentina" });
    const argentina = comparisonTable(en, open(comparison))!.rows[1]!;
    expect(argentina).toMatchObject({ name: "Argentina", href: null, station: null });
  });

  it("names each row's own window where the station sources end in different years", () => {
    const comparison = sampleComparison();
    comparison.countries[1]!.trend_end_year = 2024;
    const table = comparisonTable(en, open(comparison))!;
    expect(table.window).toBeNull();
    expect(table.rows.map((row) => row.window)).toEqual(["1971–2025", "1971–2024"]);
  });

  it("carries the credits and commercial-use term of the file", () => {
    const data = open(sampleComparison());
    const table = comparisonTable(en, data)!;
    expect(table.credits.length).toBeGreaterThan(0);
    expect(table.commercialUse).toBe(true);
  });

  it("refuses a comparison that does not match its schema", () => {
    const comparison = sampleComparison() as unknown as Record<string, unknown>;
    delete comparison["countries"];
    expect(() => comparisonTable(en, open(comparison))).toThrow(
      /comparison-era5.json does not match its schema/,
    );
  });
});
