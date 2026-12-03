// SVG to PNG at build time (docs/design/structured-data.md, "Drawing"). Text is drawn with
// the bundled Inter files only, so every machine draws the same picture.
import { join } from "node:path";
import { Resvg, type ResvgRenderOptions } from "@resvg/resvg-js";

export const FONT_FAMILY = "Inter";

function options(): ResvgRenderOptions {
  const folder = join(__WEB_ROOT__, "node_modules", "@expo-google-fonts", "inter");
  return {
    font: {
      loadSystemFonts: false,
      fontFiles: ["400Regular", "700Bold"].map((face) => join(folder, face, `Inter_${face}.ttf`)),
      defaultFontFamily: FONT_FAMILY,
    },
  };
}

/** A string as XML text or attribute content. */
export function xml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** The picture of an SVG document, at its own size. */
export function svgToPng(svg: string): Buffer {
  return new Resvg(svg, options()).render().asPng();
}

// Each measurement loads the fonts again, and many images share their sentences.
const widths = new Map<string, number>();

/** The width a line of text takes at a size and weight, in pixels. */
export function textWidth(text: string, size: number, weight: 400 | 700): number {
  const key = `${size} ${weight} ${text}`;
  let width = widths.get(key);
  if (width === undefined) {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="8000" height="400">` +
      `<text x="0" y="200" font-family="${FONT_FAMILY}" font-size="${size}" ` +
      `font-weight="${weight}">${xml(text)}</text></svg>`;
    width = new Resvg(svg, options()).getBBox()?.width ?? 0;
    widths.set(key, width);
  }
  return width;
}
