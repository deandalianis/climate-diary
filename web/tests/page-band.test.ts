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
  const glow = /--space-band: radial-gradient\(circle at [^,]+, (#\w+), var\(--space-edge\)/.exec(
    css,
  )?.[1];
  const behind = [
    night("--space-edge"),
    parse(glow ?? "none"),
    ...[GLOBE_COLOURS.sea, GLOBE_COLOURS.land, GLOBE_COLOURS.rim].map(parse),
  ];

  for (const name of ["--text", "--band-lead", "--link"]) {
    it(`keeps ${name} at 4.5:1 over the band and its globe`, () => {
      const ink = night(name);
      const worst = Math.min(...behind.map((colour) => contrast(ink, colour)));
      expect(worst).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("moving between pages", () => {
  it("keeps the header as a group of its own and the new page fading in over the old", () => {
    const base = readFileSync(new URL("../src/layouts/Base.astro", import.meta.url), "utf8");
    expect(base).toMatch(/\.site-header \{[^}]*view-transition-name: site-header;/);
    expect(css).toMatch(/@view-transition \{\s*navigation: auto;\s*\}/);
    expect(css).toMatch(/::view-transition-old\(root\) \{\s*animation: none;/);
    expect(css).toMatch(/::view-transition-new\(root\) \{\s*animation: [^;]*page-in;/);
  });

  it("does not move under reduced motion", () => {
    const auto = css.indexOf("navigation: auto");
    const none =
      /@media \(prefers-reduced-motion: reduce\) \{\s*@view-transition \{\s*navigation: none;/.exec(
        css,
      );
    expect(none).not.toBeNull();
    expect(none!.index).toBeGreaterThan(auto);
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

describe("the edges of controls", () => {
  /** A token's day and night colours. */
  const pair = (name: string): [Rgb, Rgb] => {
    const found = new RegExp(`${name}: light-dark\\((#\\w+), (#\\w+)\\)`).exec(css);
    if (!found) throw new Error(`No pair for ${name}`);
    return [parse(found[1]!), parse(found[2]!)];
  };

  for (const surface of ["--bg", "--surface", "--surface-2"]) {
    it(`keep --control at 3:1 on ${surface} in both themes`, () => {
      const [edge, behind] = [pair("--control"), pair(surface)];
      expect(contrast(edge[0], behind[0])).toBeGreaterThanOrEqual(3);
      expect(contrast(edge[1], behind[1])).toBeGreaterThanOrEqual(3);
    });
  }
});
