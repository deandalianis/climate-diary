// The logo's mark drawn inline (docs/design/logo.md): in the header, where its ink follows
// the theme, and in the preview images. scripts/logo.mjs draws the files from the same mark.
import mark from "../assets/logo/mark.svg?raw";

/** The ink the hand-written mark is drawn in: the light theme's text colour. */
export const MARK_INK = "#1b2129";

/** The share of the mark's box of 32 its cover leaves clear on each side. */
export const MARK_INSET = 3 / 32;

/** The mark's drawing, without its <svg> element, title and comments, in `ink`. */
function drawing(ink: string): string {
  return mark
    .replace(/^[\s\S]*?<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replace(/<title>[\s\S]*?<\/title>/, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s*\n\s*/g, " ")
    .replace(/>\s+</g, "><")
    .trim()
    .replaceAll(`fill="${MARK_INK}"`, `fill="${ink}"`);
}

/** The mark as an <svg> element with `attributes` (such as its size), in `ink`. */
export function markSvg(attributes: string, ink: string = MARK_INK): string {
  return `<svg ${attributes} viewBox="0 0 32 32">${drawing(ink)}</svg>`;
}
