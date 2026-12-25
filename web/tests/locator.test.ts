// The locator globe of a country page (docs/design/country-pages.md, "The top").
import { parseHTML } from "linkedom";
import { describe, expect, it } from "vitest";
import { hasLocator, LOCATOR_SIZE, locatorSvg, wholePixels } from "../src/lib/locator";
import { locatorPath } from "../src/lib/paths";
import { arrowStep, currentSection, hiddenSides } from "../src/islands/section-bar";

const svg = (code: string) => {
  const text = locatorSvg(code);
  if (!text) throw new Error(`no locator for ${code}`);
  return { text, root: parseHTML(text).document.querySelector("svg")! };
};

describe("the locator globe", () => {
  it("is a standalone 150 px SVG with the country in the accent", () => {
    const { text, root } = svg("GRC");
    expect(root.getAttribute("xmlns")).toBe("http://www.w3.org/2000/svg");
    expect(root.getAttribute("width")).toBe(`${LOCATOR_SIZE}`);
    expect(root.getAttribute("viewBox")).toBe("0 0 150 150");
    const own = root.querySelector('[fill="#ff8a5c"] path');
    expect(own?.getAttribute("d")).toMatch(/^M\d+,\d+L/);
    // No styles (the CSP has none) and small enough for every country page.
    expect(text).not.toMatch(/<style|style="/);
    expect(text.length).toBeLessThan(30_000);
  });

  it("turns to the country: Greece lies near the middle of its globe", () => {
    const d = svg("GRC").root.querySelector('[fill="#ff8a5c"] path')!.getAttribute("d")!;
    const xs = [...d.matchAll(/(\d+),(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    for (const [x, y] of xs) {
      expect(Math.abs(x! - 75)).toBeLessThan(15);
      expect(Math.abs(y! - 75)).toBeLessThan(15);
    }
  });

  it("draws only the near side, not the countries behind the globe", () => {
    // Every ring of a country on the far side is clipped away, so few paths remain.
    expect(svg("GRC").root.querySelectorAll("path").length).toBeLessThan(160);
  });

  it("rings a country too small to see", () => {
    expect(svg("SGP").root.querySelector('[stroke="#ff8a5c"] circle')).not.toBeNull();
    expect(svg("BEL").root.querySelector('[stroke="#ff8a5c"] circle')).not.toBeNull();
    expect(svg("GRC").root.querySelector('[stroke="#ff8a5c"] circle')).toBeNull();
  });

  it("has none for a code the boundary file does not draw", () => {
    expect(hasLocator("WLD")).toBe(false);
    expect(locatorSvg("WLD")).toBeNull();
    expect(hasLocator("grc")).toBe(true);
    expect(locatorPath("GRC")).toBe("/locator/grc.svg");
  });

  it("rounds paths to whole pixels and drops what cannot be seen", () => {
    expect(wholePixels("M0.4,0.4L10.2,0L10,10.4L0,10Z")).toBe("M0,0L10,0L10,10L0,10Z");
    // A point on the straight line between its neighbours goes.
    expect(wholePixels("M0,0L5,0L10,0L10,10L0,10Z")).toBe("M0,0L10,0L10,10L0,10Z");
    // A ring smaller than the given area goes; one that shrank to a line always does.
    const square = "M0,0L2,0L2,2L0,2Z";
    expect(wholePixels(square)).toBe(square);
    expect(wholePixels(square, 5)).toBe("");
    expect(wholePixels("M0,0L0.2,0.1L0.1,0.3Z", 0)).toBe("");
  });
});

describe("the section bar", () => {
  it("marks the last section whose top has passed the bar", () => {
    expect(currentSection([100, 600, 1200], 120)).toBe(0);
    expect(currentSection([-500, 110, 900], 120)).toBe(1);
    expect(currentSection([-900, -400, -10], 120)).toBe(2);
  });

  it("knows on which sides more sections lie", () => {
    expect(hiddenSides(0, 300, 300)).toBe("");
    expect(hiddenSides(0, 300, 900)).toBe("after");
    expect(hiddenSides(200, 300, 900)).toBe("before after");
    expect(hiddenSides(600, 300, 900)).toBe("before");
    // Scrolled places are fractions of a pixel on some screens.
    expect(hiddenSides(599.5, 300, 900)).toBe("before");
  });

  it("scrolls by what the arrows leave in view", () => {
    expect(arrowStep(1100, 64)).toBe(972);
    // On a very narrow bar a step still moves it.
    expect(arrowStep(160, 64)).toBe(80);
  });
});
