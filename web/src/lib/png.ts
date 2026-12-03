// SVG to PNG at build time (docs/design/structured-data.md, "Drawing"). Text is drawn with
// the bundled Inter files only, so every machine draws the same picture.
import { join } from "node:path";
import { Resvg, type ResvgRenderOptions } from "@resvg/resvg-js";

export const FONT_FAMILY = "Inter";

// The weights the images use: those of the site (docs/design/visual-design.md, "Type"),
// and the bold of the logo's wordmark (docs/design/logo.md).
const FACES = {
  400: "400Regular",
  600: "600SemiBold",
  700: "700Bold",
  800: "800ExtraBold",
} as const;

export type Weight = keyof typeof FACES;

function options(): ResvgRenderOptions {
  const folder = join(__WEB_ROOT__, "node_modules", "@expo-google-fonts", "inter");
  return {
    font: {
      loadSystemFonts: false,
      fontFiles: Object.values(FACES).map((face) => join(folder, face, `Inter_${face}.ttf`)),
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
export function textWidth(text: string, size: number, weight: Weight): number {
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
