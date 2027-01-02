import { describe, expect, it } from "vitest";
import type { MapState } from "../src/lib/map-state";
import { broadStart, nextPlayState, playStart, stepYear } from "../src/lib/map/playback";

const state = (year: number): MapState => ({
  measurement: "temperature.mean",
  year,
  from: 2000,
  to: 2005,
});

describe("stepYear", () => {
  it("moves one year and stays within the range", () => {
    expect(stepYear(state(2003), 1).year).toBe(2004);
    expect(stepYear(state(2003), -1).year).toBe(2002);
    expect(stepYear(state(2005), 1).year).toBe(2005);
    expect(stepYear(state(2000), -1).year).toBe(2000);
  });
});

describe("playStart", () => {
  it("starts from the first year when the last is shown", () => {
    expect(playStart(state(2005)).year).toBe(2000);
    expect(playStart(state(2002)).year).toBe(2002);
  });
});

describe("playStart with broad coverage", () => {
  it("skips the sparse years, unless the visitor set the start or goes on from earlier", () => {
    expect(playStart(state(2005), 2000, 2003).year).toBe(2003);
    expect(playStart(state(2001), 2000, 2003).year).toBe(2001);
    expect(playStart(state(2005), 1990, 2003).year).toBe(2000);
    expect(playStart(state(2005), 2000, 2005).year).toBe(2000);
    expect(playStart(state(2005), 2000, null).year).toBe(2000);
  });
});

describe("broadStart", () => {
  const country = (years: (number | null)[]) => ({ anomaly: years, value: years });

  it("is the first year with half as many countries as the best one", () => {
    const countries = {
      a: country([1, 1, 1, 1]),
      b: country([null, null, 1, 1]),
      c: country([null, null, 1, 1]),
      d: country([null, null, null, 1]),
    };
    expect(broadStart({ anomaly_unit: "°C", first_year: 1900, countries })).toBe(1902);
  });

  it("counts values where there are no anomalies, and is null without any", () => {
    const countries = { a: { anomaly: [null, null], value: [null, 2] } };
    expect(broadStart({ anomaly_unit: null, first_year: 1900, countries })).toBe(1901);
    expect(broadStart({ anomaly_unit: "°C", first_year: 1900, countries })).toBe(null);
  });
});

describe("nextPlayState", () => {
  it("advances one year at a time and stops at the end of the range", () => {
    const years: number[] = [];
    for (let s: MapState | null = state(2002); s; s = nextPlayState(s)) years.push(s.year);
    expect(years).toEqual([2002, 2003, 2004, 2005]);
  });

  it("keeps the measurement and the range", () => {
    expect(nextPlayState(state(2001))).toEqual({ ...state(2002) });
  });
});
