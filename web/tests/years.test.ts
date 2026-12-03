// A visitor in UTC−8 must see the same years as everyone else (review F6). This file runs
// with the time zone of Los Angeles; vitest gives each test file its own process.
process.env["TZ"] = "America/Los_Angeles";

import { describe, expect, it } from "vitest";
import { readMapState } from "../src/lib/map-state";
import { clampYear, parseYear, utcDay, valueIn, yearAt, yearsFrom } from "../src/lib/years";

describe("years for a visitor in UTC−8", () => {
  it("runs in UTC−8, where the 2023 site's Date-based year was a year early", () => {
    expect(new Date("2020-01-01T00:00:00Z").getTimezoneOffset()).toBe(480);
    // What the 2023 frontend did: a year string as a Date, read back in local time.
    expect(new Date("2020").getFullYear()).toBe(2019);
  });

  it("parses a year as a plain number", () => {
    expect(parseYear("2020")).toBe(2020);
    expect(parseYear(" 1901 ")).toBe(1901);
  });

  it("gives each array entry its year without a date", () => {
    expect(yearAt(1959, 0)).toBe(1959);
    expect(yearsFrom(2019, 3)).toEqual([2019, 2020, 2021]);
  });

  it("reads the year of a map link as written", () => {
    const state = readMapState("?year=2020", {
      spans: { "temperature.mean": { first: 1900, last: 2025 } },
      defaultMeasurement: "temperature.mean",
    });
    expect(state.year).toBe(2020);
  });

  it("takes the day of a UTC timestamp from its text, not from local time", () => {
    // 03:00 UTC on 1 January is still 31 December in Los Angeles.
    expect(utcDay("2020-01-01T03:00:00Z")).toBe("2020-01-01");
  });
});

describe("parseYear", () => {
  it("refuses anything but four digits", () => {
    for (const text of [null, undefined, "", "20", "2020.5", "2020-01", "1e3", "abcd", "-2020"]) {
      expect(parseYear(text)).toBeNull();
    }
  });
});

describe("valueIn", () => {
  const values = [1, null, 3];

  it("finds a year's value, null for a missing year or one outside the array", () => {
    expect(valueIn(values, 2019, 2019)).toBe(1);
    expect(valueIn(values, 2019, 2020)).toBeNull();
    expect(valueIn(values, 2019, 2021)).toBe(3);
    expect(valueIn(values, 2019, 2018)).toBeNull();
    expect(valueIn(values, 2019, 2022)).toBeNull();
  });
});

describe("clampYear and utcDay", () => {
  it("keeps a year within its range", () => {
    expect(clampYear(1850, 1900, 2000)).toBe(1900);
    expect(clampYear(2050, 1900, 2000)).toBe(2000);
    expect(clampYear(1950, 1900, 2000)).toBe(1950);
  });

  it("refuses text that is not a UTC timestamp", () => {
    expect(() => utcDay("3 December 2026")).toThrow();
  });
});
