import { describe, expect, it } from "vitest";
import { tooltipPosition, tooltipSide } from "../src/lib/map/tooltip";

const frame = { width: 360, height: 240 };
const tip = { width: 200, height: 60 };

describe("tooltipPosition", () => {
  it("sits below and to the right of a point in the left half", () => {
    expect(tooltipPosition({ x: 50, y: 40 }, tip, frame)).toEqual({ x: 62, y: 52 });
  });

  it("sits to the left of a point in the right half", () => {
    expect(tooltipPosition({ x: 300, y: 40 }, tip, frame)).toEqual({ x: 88, y: 52 });
  });

  it("stays inside a narrow frame when neither side has room", () => {
    expect(tooltipPosition({ x: 190, y: 40 }, { width: 288, height: 60 }, frame).x).toBe(0);
    expect(tooltipPosition({ x: 170, y: 40 }, { width: 288, height: 60 }, frame).x).toBe(72);
  });

  it("goes above a point near the bottom edge", () => {
    expect(tooltipPosition({ x: 50, y: 220 }, tip, frame).y).toBe(148);
  });

  it("keeps a side it was given near the middle, and faces the middle elsewhere", () => {
    expect(tooltipSide(180.0001, 360)).toBe("left");
    expect(tooltipSide(180.0001, 360, "right")).toBe("right");
    expect(tooltipSide(175, 360, "left")).toBe("left");
    expect(tooltipSide(160, 360, "left")).toBe("right");
    expect(tooltipPosition({ x: 180, y: 40 }, tip, frame, "left").x).toBe(0);
  });

  it("never reaches below the frame, from a point under it", () => {
    expect(tooltipPosition({ x: 50, y: 300 }, tip, frame).y).toBe(180);
  });

  it("rests on the bottom edge when it fits neither below nor above the point", () => {
    const tall = { width: 200, height: 150 };
    expect(tooltipPosition({ x: 50, y: 120 }, tall, frame).y).toBe(90);
    expect(tooltipPosition({ x: 50, y: 120 }, tall, { ...frame, top: 40 }).y).toBe(90);
  });

  it("does not go above a point where it would reach over the frame's top", () => {
    // Above the point it would start at 80, over a top of 100: it rests on the bottom edge.
    const tall = { width: 200, height: 70 };
    expect(tooltipPosition({ x: 50, y: 162 }, tall, { ...frame, height: 230 }).y).toBe(80);
    expect(tooltipPosition({ x: 50, y: 162 }, tall, { ...frame, height: 230, top: 100 }).y).toBe(
      160,
    );
  });

  it("never starts above the frame, or above its top", () => {
    expect(tooltipPosition({ x: 50, y: 40 }, { width: 200, height: 250 }, frame).y).toBe(0);
    expect(
      tooltipPosition({ x: 50, y: 40 }, { width: 200, height: 230 }, { ...frame, top: 30 }).y,
    ).toBe(30);
  });
});
