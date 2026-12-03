import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ICO_SIZES,
  INK,
  LOGO_DIR,
  SITE_NAME as LOGO_NAME,
  WORDMARK as LOCKUP,
  logoFiles,
  markBody,
} from "../scripts/logo.mjs";
import { MARK_INK, WORDMARK, drawing, markSvg } from "../src/lib/logo";
import { SITE_NAME } from "../src/lib/seo";

const web = join(__dirname, "..");
const files = logoFiles();

describe("the logo's files", () => {
  it("are what scripts/logo.mjs writes (run `npm run logo` after changing the mark)", () => {
    for (const [path, bytes] of Object.entries(files)) {
      expect(readFileSync(join(web, ...path.split("/"))).equals(bytes), path).toBe(true);
    }
  });

  it("name the site as the pages do", () => {
    expect(LOGO_NAME).toBe(SITE_NAME);
    for (const name of ["mark.svg", "mark-mono.svg", "logo.svg", "logo-dark.svg"]) {
      expect(readFileSync(join(web, LOGO_DIR, name), "utf8")).toContain(
        `<title>${SITE_NAME}</title>`,
      );
    }
  });

  it("draw the mark's ink in one colour that the theme can change", () => {
    const mark = readFileSync(join(web, LOGO_DIR, "mark.svg"), "utf8");
    expect(mark.match(/class="ink"/g)).toHaveLength(1);
    expect(mark).toContain(`fill="${MARK_INK}"`);
    expect(markSvg('width="32"', "currentColor")).not.toContain(MARK_INK);
    expect(markSvg('width="32"', "currentColor")).toContain('fill="currentColor"');
  });

  it("are drawn as the site draws the mark inline", () => {
    expect(INK.light).toBe(MARK_INK);
    expect(drawing()).toBe(markBody());
    expect(WORDMARK).toEqual(LOCKUP);
  });

  it("carry no inline styles, which the site's CSP would block", () => {
    for (const [path, bytes] of Object.entries(files)) {
      if (path.endsWith(".svg")) expect(bytes.toString(), path).not.toMatch(/<style|style=/);
    }
  });

  it("keep the monochrome mark to one colour", () => {
    const mono = readFileSync(join(web, LOGO_DIR, "mark-mono.svg"), "utf8");
    expect(new Set(mono.match(/#[0-9a-f]{6}/gi))).toEqual(new Set([MARK_INK]));
  });

  it("hold every favicon size in the ICO", () => {
    const ico = files["public/favicon.ico"]!;
    expect(ico.readUInt16LE(2)).toBe(1);
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + 16 * i]);
    expect(sizes).toEqual(ICO_SIZES);
    for (let i = 0; i < count; i++) {
      const offset = ico.readUInt32LE(6 + 16 * i + 12);
      expect(ico.subarray(offset + 1, offset + 4).toString()).toBe("PNG");
    }
  });

  it("draw the PNG icons at their sizes", () => {
    const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect(size(files["public/icon-192.png"]!)).toEqual([192, 192]);
    expect(size(files["public/icon-512.png"]!)).toEqual([512, 512]);
    expect(size(files["public/apple-touch-icon.png"]!)).toEqual([180, 180]);
  });
});
