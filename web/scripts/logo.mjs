// Writes the logo's derived files (docs/design/logo.md) from the hand-written marks in
// src/assets/logo/: the lockups of mark and wordmark, the favicons, the web manifest and
// the icons' versioned addresses.
// `npm run logo` rewrites them; tests/logo.test.ts checks they are up to date.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const WEB = fileURLToPath(new URL("../", import.meta.url));
export const LOGO_DIR = "src/assets/logo";
export const SITE_NAME = "Climate Diary";
/** The mark's one theme-dependent colour, as the hand-written files spell it. */
export const INK = { light: "#1b2129", dark: "#e6e9ed" };
const PAPER = "#f8f6f1";

// The wordmark is Inter Bold (SIL Open Font License 1.1), drawn as outlines so the lockups
// need no font.
const FONT = join(WEB, "node_modules", "@expo-google-fonts", "inter", "700Bold");
const FONT_OPTIONS = {
  font: {
    loadSystemFonts: false,
    fontFiles: [join(FONT, "Inter_700Bold.ttf")],
    defaultFontFamily: "Inter",
  },
};

// The lockup, in the mark's units (its box is 32): the wordmark starts one spine's width
// after the cover, its capitals centred on the mark. src/lib/logo.ts has the same values
// for the preview images; tests/logo.test.ts checks they agree.
export const WORDMARK = { x: 37, size: 20, baseline: 23.3, tracking: -0.2 };
/** The cover's inset in the mark's box; the lockup keeps it on the right too. */
const INSET = 3;

export const ICO_SIZES = [16, 32, 48];
export const ICON_SIZES = [192, 512];
const APPLE_SIZE = 180;

const read = (name) => readFileSync(join(WEB, LOGO_DIR, name), "utf8");

/** The mark's drawing without its <svg> element, title and comments. */
function body(svg) {
  return svg
    .replace(/^[\s\S]*?<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replace(/<title>[\s\S]*?<\/title>/, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s*\n\s*/g, " ")
    .replace(/>\s+</g, "><")
    .trim();
}

const inked = (drawing, ink) => drawing.replaceAll(`fill="${INK.light}"`, `fill="${ink}"`);

/** The mark's drawing in an ink: "light" for light backgrounds, "dark" for dark. */
export function markBody(ink = "light", mono = false) {
  return inked(body(read(mono ? "mark-mono.svg" : "mark.svg")), INK[ink]);
}

const round = (path) => path.replace(/-?\d+\.\d+/g, (n) => String(Number(Number(n).toFixed(2))));

/** The wordmark's outlines at its place in the lockup, and the lockup's width. */
function wordmark() {
  const text =
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="32">` +
    `<text x="${WORDMARK.x}" y="${WORDMARK.baseline}" font-size="${WORDMARK.size}" ` +
    `font-weight="700" letter-spacing="${WORDMARK.tracking}">${SITE_NAME}</text></svg>`;
  const resvg = new Resvg(text, FONT_OPTIONS);
  const box = resvg.getBBox();
  if (!box) throw new Error("The wordmark font did not load");
  const paths = [...resvg.toString().matchAll(/\sd="([^"]+)"/g)].map((m) => round(m[1]));
  return { d: paths.join(" "), width: Math.ceil(box.x + box.width + INSET) };
}

function lockup(ink, mono) {
  const { d, width } = wordmark();
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 32">\n` +
    `  <title>${SITE_NAME}</title>\n` +
    `  <!-- Written by web/scripts/logo.mjs from ${mono ? "mark-mono" : "mark"}.svg; ` +
    `wordmark in Inter Bold (SIL OFL 1.1). -->\n` +
    `  ${markBody(ink, mono)}\n` +
    `  <path fill="${INK[ink]}" d="${d}" />\n` +
    `</svg>\n`
  );
}

// The icons' mark sits on a rim of paper, which also shows through the binding holes, so
// the dark spine stands out on a dark tab bar or launcher too. An inline <style> could
// switch the ink instead, but the site's CSP (no 'unsafe-inline' styles) also covers
// favicon.svg.
const ICON_RIM = `<rect x="1.5" y="1.5" width="29" height="29" rx="6.5" fill="${PAPER}"/>`;
const iconBody = () => ICON_RIM + markBody();

/** The favicon: the mark on its rim. */
function faviconSvg() {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
    `<title>${SITE_NAME}</title>${iconBody()}</svg>\n`
  );
}

/** The mark as a PNG of `size` pixels, on `background` with the mark `scale` of the box. */
function png(size, { background, scale = 1 } = {}) {
  const at = (size * (1 - scale)) / 2;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
    (background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : "") +
    `<svg x="${at}" y="${at}" width="${size * scale}" height="${size * scale}" ` +
    `viewBox="0 0 32 32">${background ? markBody() : iconBody()}</svg></svg>`;
  return Buffer.from(new Resvg(svg, { font: { loadSystemFonts: false } }).render().asPng());
}

/** An ICO file holding a PNG of each size. */
function ico(sizes) {
  const images = sizes.map((size) => png(size));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((image, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(sizes[i] % 256, entry);
    header.writeUInt8(sizes[i] % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(image.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  });
  return Buffer.concat([header, ...images]);
}

function webManifest(address) {
  const manifest = {
    name: SITE_NAME,
    short_name: SITE_NAME,
    start_url: "/",
    display: "browser",
    background_color: PAPER,
    theme_color: PAPER,
    icons: ICON_SIZES.map((size) => ({
      src: address(`icon-${size}.png`),
      sizes: `${size}x${size}`,
      type: "image/png",
    })),
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/**
 * The addresses the pages link the icons by, and the web manifest. Browsers keep a
 * favicon whatever its headers say, so each address carries a version of its file's bytes.
 * @param {Record<string, Buffer>} icons the icon files of public/, by name
 */
export function iconAddresses(icons) {
  const versioned = (name, bytes) =>
    `/${name}?v=${createHash("sha256").update(bytes).digest("hex").slice(0, 8)}`;
  const address = (name) => versioned(name, icons[name]);
  const manifest = webManifest(address);
  const addresses = {
    "favicon.ico": address("favicon.ico"),
    "favicon.svg": address("favicon.svg"),
    "apple-touch-icon.png": address("apple-touch-icon.png"),
    "site.webmanifest": versioned("site.webmanifest", manifest),
  };
  return { addresses, manifest };
}

/**
 * Every file this script writes, by its path in web/.
 * @returns {Record<string, Buffer>}
 */
export function logoFiles() {
  const icons = {
    "favicon.svg": Buffer.from(faviconSvg()),
    "favicon.ico": ico(ICO_SIZES),
    ...Object.fromEntries(ICON_SIZES.map((size) => [`icon-${size}.png`, png(size)])),
    // iOS draws no transparency and rounds the corners itself.
    "apple-touch-icon.png": png(APPLE_SIZE, { background: PAPER, scale: 0.84 }),
  };
  const { addresses, manifest } = iconAddresses(icons);
  return {
    [`${LOGO_DIR}/logo.svg`]: Buffer.from(lockup("light", false)),
    [`${LOGO_DIR}/logo-dark.svg`]: Buffer.from(lockup("dark", false)),
    [`${LOGO_DIR}/logo-mono.svg`]: Buffer.from(lockup("light", true)),
    [`${LOGO_DIR}/icon-addresses.json`]: Buffer.from(`${JSON.stringify(addresses, null, 2)}\n`),
    ...Object.fromEntries(Object.entries(icons).map(([name, bytes]) => [`public/${name}`, bytes])),
    "public/site.webmanifest": Buffer.from(manifest),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, bytes] of Object.entries(logoFiles())) {
    await writeFile(join(WEB, ...path.split("/")), bytes);
    console.log(`Wrote ${path}`);
  }
}
