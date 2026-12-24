// The warming stripes as a PNG file (docs/design/warming-stripes.md, "Files"): the SVG's
// picture, written with Node's zlib, so it needs no image library.
import { crc32, deflateSync } from "node:zlib";
import type { Lang } from "../i18n/lang";
import { MAP_COLOURS, stripeColour } from "../map/colour";
import { stripesTitle, type Stripes } from "./model";
import { HATCH, HEIGHT, stripeEdges, WIDTH } from "./svg";
import { stripesDescription } from "./words";

const rgb = (colour: string) => Buffer.from(colour.slice(1), "hex");

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, check]);
}

/** An uncompressed international text chunk (UTF-8). */
function text(keyword: string, value: string): Buffer {
  return chunk(
    "iTXt",
    Buffer.concat([Buffer.from(`${keyword}\0\0\0\0\0`, "latin1"), Buffer.from(value, "utf8")]),
  );
}

export function stripesPng(l: Lang, s: Stripes): Uint8Array<ArrayBuffer> {
  const edges = stripeEdges(s.values.length);
  const base = rgb(MAP_COLOURS.light.hatchBase);
  const line = rgb(MAP_COLOURS.light.hatchLine);
  // The SVG's lines run at 45°, so along a row they are √2 times as far apart and as wide.
  const period = Math.round(HATCH.period * Math.SQRT2);
  const width = Math.round(HATCH.line * Math.SQRT2);
  const colours = s.values.map((value) => (value === null ? null : rgb(stripeColour(value))));

  // Each row: a filter byte (0, none) and three bytes a pixel.
  const stride = 1 + WIDTH * 3;
  const pixels = Buffer.alloc(HEIGHT * stride);
  colours.forEach((colour, i) => {
    for (let x = edges[i]!; x < edges[i + 1]!; x++) {
      for (let y = 0; y < HEIGHT; y++) {
        const paint = colour ?? ((x + y) % period < width ? line : base);
        paint.copy(pixels, y * stride + 1 + x * 3);
      }
    }
  });

  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB, deflate, no filter set, not interlaced
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      text("Title", stripesTitle(l, s)),
      text("Description", stripesDescription(l, s)),
      chunk("IDAT", deflateSync(pixels, { level: 9 })),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}
