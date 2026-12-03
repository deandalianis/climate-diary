// The home page's glass panels float over the night map (docs/design/visual-design.md,
// "Tokens"): their text keeps 4.5:1 over the brightest colour the map can show, in both
// themes, read from the tokens of global.css.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAP_COLOURS, PALETTES } from "../src/lib/map/colour";

const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");

type Rgba = [number, number, number, number];

function parse(colour: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(colour);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [n >> 16, (n >> 8) & 255, n & 255, 1];
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/.exec(colour);
  if (!rgb) throw new Error(`Cannot read ${colour}`);
  return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4] ?? 1)];
}

/** A token's day and night colours, from its `light-dark()` pair. */
function token(name: string): { light: Rgba; dark: Rgba } {
  const match = new RegExp(
    `${name}: light-dark\\((#\\w+|rgb\\([^)]*\\)), (#\\w+|rgb\\([^)]*\\))\\)`,
  ).exec(css);
  if (!match) throw new Error(`No light-dark() pair for ${name}`);
  return { light: parse(match[1]!), dark: parse(match[2]!) };
}

const over = ([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba => [
  r * a + br * (1 - a),
  g * a + bg * (1 - a),
  b * a + bb * (1 - a),
  1,
];

function luminance([r, g, b]: Rgba): number {
  const linear = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// Every colour the night map can show under a panel.
const MAP = [
  ...Object.values(PALETTES).flatMap((palette) => palette.dark),
  MAP_COLOURS.dark.sea,
  MAP_COLOURS.dark.hatchBase,
  MAP_COLOURS.dark.reanalysisBase,
  MAP_COLOURS.dark.dot,
].map(parse);

describe("glass over the night map", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`keeps 4.5:1 for text, muted text and links (${theme} theme)`, () => {
      const glass = token("--glass")[theme];
      for (const name of ["--text", "--muted", "--link"]) {
        const ink = token(name)[theme];
        const worst = Math.min(...MAP.map((colour) => contrast(ink, over(glass, colour))));
        expect(worst, name).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it("is solid without blur or under reduced transparency", () => {
    expect(css).toMatch(
      /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\) \{\s*\.glass \{\s*background: var\(--surface\);/,
    );
    expect(css).toMatch(
      /@media \(prefers-reduced-transparency: reduce\) \{\s*\.glass \{\s*background: var\(--surface\);/,
    );
  });
});
