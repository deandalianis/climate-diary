import { describe, expect, it } from "vitest";
import type { MapState } from "../src/lib/map-state";
import { nextPlayState, playStart, stepYear } from "../src/lib/map/playback";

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
