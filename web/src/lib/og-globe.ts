// The globe of the home page's preview image (docs/design/structured-data.md, "Preview
// images"): the boundary file seen from space, each country in the map's night colour of its
// value. Only places on the page are computed here; the values are the set's.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { geoOrthographic, geoPath, type GeoProjection } from "d3-geo";
import type { MultiPolygon, Polygon, Position } from "geojson";
import { BOUNDARIES_URL } from "./map/boundaries";
import { HATCH_TILE, MAP_COLOURS } from "./map/colour";

/** The point of the earth the globe is turned to: Europe, Africa and Asia in view. */
export const GLOBE_CENTRE = { lon: 20, lat: 30 } as const;

const COLOURS = MAP_COLOURS.dark;
/** The tile and the radii of the ERA5 dots. */
const DOTS = { tile: 10, ring: 2, dot: 1.1 } as const;
const ATMOSPHERE = "#74b3f0";

export interface GlobeFill {
  /** The map's colour of the country's value, or `null` where it has none. */
  colour: string | null;
  /** The value is ERA5's, so the country carries the map's dots. */
  reanalysis: boolean;
}

export interface Disc {
  x: number;
  y: number;
  r: number;
}

/** The view of the earth on a disc: orthographic, cut at the horizon. */
export function projectionOnto({ x, y, r }: Disc): GeoProjection {
  return geoOrthographic()
    .rotate([-GLOBE_CENTRE.lon, -GLOBE_CENTRE.lat])
    .translate([x, y])
    .scale(r)
    .clipAngle(90);
}

/**
 * A boundary with every ring turned round: the file's rings run anticlockwise, as GeoJSON
 * has them, which d3-geo takes for the rest of the sphere.
 */
export function turned(geometry: Polygon | MultiPolygon): Polygon | MultiPolygon {
  const rings = (polygon: Position[][]) => polygon.map((ring) => ring.toReversed());
  return geometry.type === "Polygon"
    ? { type: "Polygon", coordinates: rings(geometry.coordinates) }
    : { type: "MultiPolygon", coordinates: geometry.coordinates.map(rings) };
}

interface Boundary {
  properties: { iso3: string };
  geometry: Polygon | MultiPolygon;
}

let boundaries: Boundary[] | undefined;

/** The countries of the map's boundary file, which ships with every build. */
function countries(): Boundary[] {
  boundaries ??= (
    JSON.parse(readFileSync(join(__WEB_ROOT__, "public", BOUNDARIES_URL), "utf8")) as {
      features: Boundary[];
    }
  ).features.map((f) => ({ ...f, geometry: turned(f.geometry) }));
  return boundaries;
}

/**
 * The globe with its air around it. A country without an entry in `fills`, or without a
 * colour there, is hatched as "no records".
 */
export function globeSvg(fills: Readonly<Record<string, GlobeFill>>, disc: Disc): string {
  const { x, y, r } = disc;
  const air = r * 1.1;
  const { size, line } = HATCH_TILE;
  const half = DOTS.tile / 2;
  const defs =
    `<defs>` +
    `<radialGradient id="air" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${air}">` +
    `<stop offset="${(r / air).toFixed(3)}" stop-color="${ATMOSPHERE}" stop-opacity="0.45"/>` +
    `<stop offset="1" stop-color="${ATMOSPHERE}" stop-opacity="0"/></radialGradient>` +
    `<pattern id="none" width="${size}" height="${size}" patternUnits="userSpaceOnUse" ` +
    `patternTransform="rotate(45)"><rect width="${size}" height="${size}" fill="${COLOURS.hatchBase}"/>` +
    `<rect width="${line}" height="${size}" fill="${COLOURS.hatchLine}"/></pattern>` +
    `<pattern id="era5" width="${DOTS.tile}" height="${DOTS.tile}" patternUnits="userSpaceOnUse">` +
    `<circle cx="${half}" cy="${half}" r="${DOTS.ring}" fill="${COLOURS.dotRing}"/>` +
    `<circle cx="${half}" cy="${half}" r="${DOTS.dot}" fill="${COLOURS.dot}"/></pattern>` +
    `</defs>`;
  const draw = geoPath(projectionOnto(disc)).digits(1);
  const land = countries().map(({ properties: { iso3 }, geometry }) => {
    // Nothing is left of a country on the far side.
    const d = draw(geometry);
    if (!d) return "";
    const fill = Object.hasOwn(fills, iso3) ? fills[iso3] : undefined;
    const path = (paint: string, extra: string) =>
      `<path ${extra}d="${d}" fill="${paint}" fill-rule="evenodd" ` +
      `stroke="${COLOURS.border}" stroke-width="0.6" stroke-linejoin="round"/>`;
    return (
      path(fill?.colour ?? "url(#none)", `data-iso="${iso3}" `) +
      (fill?.reanalysis && fill.colour ? path("url(#era5)", "") : "")
    );
  });
  return (
    defs +
    `<circle cx="${x}" cy="${y}" r="${air}" fill="url(#air)"/>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${COLOURS.sea}"/>` +
    land.join("")
  );
}
