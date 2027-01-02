import { describe, expect, it } from "vitest";
import {
  readSpin,
  SPIN_KEY,
  SPIN_REST_MS,
  spinRests,
  writeSpin,
  type SpinConditions,
} from "../src/lib/map/spin";

function memory() {
  const items = new Map<string, string>();
  return {
    items,
    storage: () => ({
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    }),
  };
}

const blocked = (): never => {
  throw new Error("SecurityError");
};

describe("the stored choice", () => {
  it("is off until turned on, and leaves nothing behind when off", () => {
    const { items, storage } = memory();
    expect(readSpin(storage)).toBe(false);
    writeSpin(storage, true);
    expect(readSpin(storage)).toBe(true);
    writeSpin(storage, false);
    expect(items.has(SPIN_KEY)).toBe(false);
  });

  it("is off, without an error, where storage is blocked", () => {
    expect(readSpin(blocked)).toBe(false);
    expect(() => writeSpin(blocked, true)).not.toThrow();
  });
});

describe("spinRests", () => {
  const turning: SpinConditions = {
    globe: true,
    framing: false,
    pressed: false,
    easing: false,
    named: false,
    keyboard: false,
    zoom: 1.5,
    restZoom: 1.5,
    idleMs: SPIN_REST_MS,
  };

  it("turns an idle globe at its first view", () => {
    expect(spinRests(turning)).toBe(false);
    expect(spinRests({ ...turning, zoom: 1 })).toBe(false);
  });

  it.each<[string, Partial<SpinConditions>]>([
    ["the flat map", { globe: false }],
    ["a change of projection", { framing: true }],
    ["a press", { pressed: true }],
    ["an easing camera", { easing: true }],
    ["a named country", { named: true }],
    ["keyboard focus", { keyboard: true }],
    ["a zoomed in map", { zoom: 2.5 }],
    ["a recent action", { idleMs: SPIN_REST_MS - 1 }],
  ])("rests for %s", (_, change) => {
    expect(spinRests({ ...turning, ...change })).toBe(true);
  });
});
