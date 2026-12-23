// The locator of a country page (docs/design/country-pages.md, "The top"): a small night
// globe turned to the country, which it fills with the accent. Drawn at build time with
// Observable Plot from the map's boundary file, as an SVG file of its own, so neither Plot
// nor the boundaries reach the browser.
import * as Plot from "@observablehq/plot";
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";
import { BOUNDARIES_URL } from "./map/boundaries";
import { document } from "./charts/render";

/** The globe's size in pixels. */
export const LOCATOR_SIZE = 150;

/** The night scene's colours (visual-design.md, "Tokens"), the same in both themes. */
export const GLOBE_COLOURS = {
  sea: "#0b141e",
  rim: "#2c4763",
  land: "#2a3a4b",
  border: "#0b141e",
  country: "#ff8a5c",
} as const;

type Country = Feature<Polygon | MultiPolygon, { iso3: string }>;

const files = import.meta.glob<string>("../../public/boundaries/*.geojson", {
  query: "?raw",
  import: "default",
  eager: true,
});

let features: Country[] | null = null;

/** The countries of the map's boundary file. */
export function boundaries(): Country[] {
  if (features) return features;
  const name = BOUNDARIES_URL.split("/").at(-1)!;
  const raw = Object.entries(files).find(([path]) => path.endsWith(`/${name}`))?.[1];
  if (!raw) throw new Error(`The boundary file ${name} is not in public/boundaries`);
  const all = (JSON.parse(raw) as FeatureCollection<Polygon | MultiPolygon, { iso3: string }>)
    .features;
  // The file's rings run anticlockwise, as GeoJSON has them; Plot's projections (d3-geo)
  // take that for the rest of the sphere, so every ring is turned round.
  const turned = (rings: Position[][]) => rings.map((ring) => ring.toReversed());
  features = all.map((f) => ({
    ...f,
    geometry:
      f.geometry.type === "Polygon"
        ? { type: "Polygon", coordinates: turned(f.geometry.coordinates) }
        : { type: "MultiPolygon", coordinates: f.geometry.coordinates.map(turned) },
  }));
  return features;
}

/** Whether the boundary file draws the country of `code`. */
export function hasLocator(code: string): boolean {
  return boundaries().some((f) => f.properties.iso3 === code.toUpperCase());
}

/** The area of a ring in square degrees, for picking a country's main polygon. */
function ringArea(ring: readonly Position[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j]![0]! + ring[i]![0]!) * (ring[j]![1]! - ring[i]![1]!);
  }
  return Math.abs(sum / 2);
}

/** The outer ring of the largest of a country's polygons. */
export function largestRing(polygons: readonly Position[][][]): Position[] {
  return polygons.map((p) => p[0]!).reduce((a, b) => (ringArea(b) > ringArea(a) ? b : a));
}

/**
 * Where the globe looks: the middle of the country's largest polygon, as the mean of its
 * outline's points on the sphere, and how wide that polygon is in degrees.
 */
export function locatorCentre(feature: Country): { lon: number; lat: number; span: number } {
  const polygons =
    feature.geometry.type === "Polygon"
      ? [feature.geometry.coordinates]
      : feature.geometry.coordinates;
  const ring = largestRing(polygons);
  let [x, y, z] = [0, 0, 0];
  for (const [lon, lat] of ring) {
    const l = (lon! * Math.PI) / 180;
    const p = (lat! * Math.PI) / 180;
    x += Math.cos(p) * Math.cos(l);
    y += Math.cos(p) * Math.sin(l);
    z += Math.sin(p);
  }
  const lons = ring.map((p) => p[0]!);
  const lats = ring.map((p) => p[1]!);
  return {
    lon: (Math.atan2(y, x) * 180) / Math.PI,
    lat: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI,
    span: Math.max(Math.max(...lons) - Math.min(...lons), Math.max(...lats) - Math.min(...lats)),
  };
}

/** The points of a line that keep it within `tolerance` pixels (Douglas–Peucker). */
function simplify(points: [number, number][], tolerance: number): [number, number][] {
  if (points.length < 3) return points;
  const [a, b] = [points[0]!, points.at(-1)!];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const distance =
      length === 0
        ? Math.hypot(p[0] - a[0], p[1] - a[1])
        : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length;
    if (distance > far) [far, index] = [distance, i];
  }
  if (far <= tolerance) return [a, b];
  return [
    ...simplify(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(index), tolerance),
  ];
}

/**
 * Path data with whole pixels: at 150 px a fraction of a pixel cannot be seen. Points
 * that round onto the one before, or lie on a straight line through their neighbours, are
 * dropped, the line is simplified to within 0.75 px, and rings smaller than `minArea`
 * square pixels go, which keeps the file small.
 */
export function wholePixels(d: string, minArea = 1): string {
  return d.replace(/M[^M]*/g, (part) => {
    const closed = part.endsWith("Z");
    const rounded = [...part.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(
      (m): [number, number] => [Math.round(Number(m[1])), Math.round(Number(m[2]))],
    );
    const points: [number, number][] = [];
    for (const p of rounded) {
      const last = points.at(-1);
      if (last && last[0] === p[0] && last[1] === p[1]) continue;
      const before = points.at(-2);
      // On the line from the point before last through the last one: the last is not needed.
      if (
        before &&
        last &&
        (last[0] - before[0]) * (p[1] - last[1]) === (last[1] - before[1]) * (p[0] - last[0]) &&
        (last[0] - before[0]) * (p[0] - last[0]) + (last[1] - before[1]) * (p[1] - last[1]) > 0
      ) {
        points[points.length - 1] = p;
        continue;
      }
      points.push(p);
    }
    const line = simplify(points, 0.75);
    points.splice(0, points.length, ...line);
    if (closed) {
      let area = 0;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        area += (points[j]![0] + points[i]![0]) * (points[j]![1] - points[i]![1]);
      }
      // A ring that shrank to a line or a speck draws nothing.
      if (points.length < 3 || Math.abs(area / 2) < minArea) return "";
    }
    return `M${points.map((p) => p.join(",")).join("L")}${closed ? "Z" : ""}`;
  });
}

/** The locator globe of `code` as an SVG file, or `null` where the map does not draw it. */
export function locatorSvg(code: string): string | null {
  const all = boundaries();
  const country = all.find((f) => f.properties.iso3 === code.toUpperCase());
  if (!country) return null;
  const { lon, lat, span } = locatorCentre(country);
  const others = all.filter((f) => f !== country);
  const marks: Plot.Markish[] = [
    Plot.sphere({ fill: GLOBE_COLOURS.sea, stroke: GLOBE_COLOURS.rim, strokeWidth: 2 }),
    Plot.geo(others, { fill: GLOBE_COLOURS.land, stroke: GLOBE_COLOURS.border, strokeWidth: 0.5 }),
    Plot.geo([country], { fill: GLOBE_COLOURS.country }),
  ];
  // A country too small to see at this size, under 6° (about 8 px in the middle of the
  // globe), gets a ring around it.
  if (span < 6) {
    marks.push(
      Plot.dot([[lon, lat]], {
        x: (d: number[]) => d[0],
        y: (d: number[]) => d[1],
        r: 9,
        stroke: GLOBE_COLOURS.country,
        strokeWidth: 2,
        fill: "none",
      }),
    );
  }
  return globeSvg(LOCATOR_SIZE, lon, lat, marks);
}

/** The band globe's size in pixels: drawn for the band's height on a desktop. */
export const BAND_GLOBE_SIZE = 560;

/**
 * The globe of the night band at the top of the content pages (visual-design.md, "One
 * site"): the same night globe as the locator, with no country picked out, turned to
 * Europe, Africa and Asia as the home's globe first is.
 */
export function bandGlobeSvg(): string {
  const marks: Plot.Markish[] = [
    Plot.sphere({ fill: GLOBE_COLOURS.sea, stroke: GLOBE_COLOURS.rim, strokeWidth: 2 }),
    Plot.geo(boundaries(), {
      fill: GLOBE_COLOURS.land,
      stroke: GLOBE_COLOURS.border,
      strokeWidth: 0.75,
    }),
  ];
  // FIRST_CENTRE of islands/world-map.ts, which this build-time file does not import.
  return globeSvg(BAND_GLOBE_SIZE, 20, 30, marks);
}

/** `marks` on an orthographic globe of `size` pixels turned to `lon`, `lat`, as SVG. */
function globeSvg(size: number, lon: number, lat: number, marks: Plot.Markish[]): string {
  const plot = Plot.plot({
    width: size,
    height: size,
    margin: 0,
    inset: 2,
    projection: { type: "orthographic", rotate: [-lon, -lat] },
    marks,
    document: document(),
  }) as Element;
  plot.querySelector("style")?.remove();
  for (const attribute of ["class", "font-family", "font-size", "text-anchor"]) {
    plot.removeAttribute(attribute);
  }
  plot.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  for (const labelled of plot.querySelectorAll("[aria-label]")) {
    labelled.removeAttribute("aria-label");
  }
  for (const path of plot.querySelectorAll("path")) {
    const d = path.getAttribute("d");
    if (!d) {
      path.remove();
      continue;
    }
    // Only lines and moves are rounded; anything else (an arc) stays as Plot drew it.
    if (/[^MLZ\d.,-]/.test(d)) continue;
    // The country keeps every ring that is still a shape at whole pixels; a country with
    // none left has its ring to show where it is.
    const own = path.closest(`[fill="${GLOBE_COLOURS.country}"]`) !== null;
    const whole = wholePixels(d, own ? 0 : 1);
    if (whole === "") path.remove();
    else path.setAttribute("d", whole);
  }
  return `${plot.outerHTML}\n`;
}
