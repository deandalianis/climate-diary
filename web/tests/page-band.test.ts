// The night tops of the content pages (docs/design/visual-design.md, "One site"): the night
// band and the country hero keep their text at 4.5:1 or more in both themes, since both
// are night whatever the theme.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GLOBE_COLOURS } from "../src/lib/locator";

const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");

type Rgb = [number, number, number];

function parse(colour: string): Rgb {
  const hex = /^#([0-9a-f]{6})$/i.exec(colour);
  if (!hex) throw new Error(`Cannot read ${colour}`);
  const n = parseInt(hex[1]!, 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/** A token's night colour: the second of its `light-dark()` pair, or its one value. */
function night(name: string): Rgb {
  const pair = new RegExp(`${name}: light-dark\\(#\\w+, (#\\w+)\\)`).exec(css);
  const plain = new RegExp(`${name}: (#\\w+);`).exec(css);
  const colour = pair?.[1] ?? plain?.[1];
  if (!colour) throw new Error(`No colour for ${name}`);
  return parse(colour);
}

function luminance([r, g, b]: Rgb): number {
  const linear = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const mix = (a: Rgb, b: Rgb, share: number): Rgb =>
  a.map((c, i) => c * share + b[i]! * (1 - share)) as Rgb;

describe("the night band", () => {
  // The band's background runs from the space edge to the glow behind the globe, and the
  // globe's sea, land and rim can sit under the words on a phone.
  const behind = [
    night("--space-edge"),
    parse("#13243a"),
    ...[GLOBE_COLOURS.sea, GLOBE_COLOURS.land, GLOBE_COLOURS.rim].map(parse),
  ];

  for (const name of ["--text", "--band-lead", "--link"]) {
    it(`keeps ${name} at 4.5:1 over the band and its globe`, () => {
      const ink = night(name);
      const worst = Math.min(...behind.map((colour) => contrast(ink, colour)));
      expect(worst).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("draws its globe's glow from the same space as the band", () => {
    expect(css).toMatch(
      /--space-band: radial-gradient\(circle at 85% 110%, #13243a, var\(--space-edge\) 70%\);/,
    );
  });
});

describe("the country hero", () => {
  // Where the words start, the night covers at least 88 % of the stripes; the brightest
  // stripe there is no lighter than white.
  const worst = mix(night("--bg"), [255, 255, 255], 0.88);

  for (const name of ["--text", "--link"]) {
    it(`keeps ${name} at 4.5:1 over the faded stripes`, () => {
      expect(contrast(night(name), worst)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
