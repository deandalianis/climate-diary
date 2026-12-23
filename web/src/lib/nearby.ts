// The countries nearest to a country (docs/design/country-pages.md, "Nearby countries"),
// measured at build time between the outlines of the map's boundary file.
import type { Position } from "geojson";
import { boundaries, largestRing } from "./locator";

/** How many countries a page names; one with more neighbours names all of them. */
export const NEARBY_COUNT = 6;

const EARTH_RADIUS_KM = 6371;

/** Outlines nearer than this touch: the file gives both sides of a border the same points. */
const TOUCHING_KM = 1;

/**
 * Parts of a country farther than this from its largest one do not count: the file draws
 * French Guiana as part of France too, which would make Brazil a country near France.
 */
const FAR_PART_KM = 5000;

/** The outline points of every country, as x, y, z on a sphere of radius 1. */
let outlines: Map<string, Float64Array> | null = null;

function spherePoints(rings: readonly Position[][]): Float64Array {
  return Float64Array.from(
    rings.flat().flatMap(([lon, lat]) => {
      const l = (lon! * Math.PI) / 180;
      const p = (lat! * Math.PI) / 180;
      return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
    }),
  );
}

function outlinesByCode(): Map<string, Float64Array> {
  outlines ??= new Map(
    boundaries().map(({ properties, geometry }) => {
      const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
      const main = spherePoints([largestRing(polygons)]);
      const parts = polygons.map(spherePoints).filter((p) => distanceKm(main, p) <= FAR_PART_KM);
      return [properties.iso3, Float64Array.from(parts.flatMap((p) => [...p]))];
    }),
  );
  return outlines;
}

/** The shortest distance between the points of two outlines, in kilometres. */
function distanceKm(a: Float64Array, b: Float64Array): number {
  let nearest = Infinity;
  for (let i = 0; i < a.length; i += 3) {
    for (let j = 0; j < b.length; j += 3) {
      const x = a[i]! - b[j]!;
      const y = a[i + 1]! - b[j + 1]!;
      const z = a[i + 2]! - b[j + 2]!;
      const squared = x * x + y * y + z * z;
      if (squared < nearest) nearest = squared;
    }
  }
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(nearest) / 2));
}

/**
 * The countries among `codes` that are nearest to `code`: all that touch it, and the
 * nearest others up to `NEARBY_COUNT`. Empty where the boundary file does not draw `code`.
 */
export function nearbyCountries(code: string, codes: readonly string[]): string[] {
  const all = outlinesByCode();
  const own = all.get(code);
  if (!own) return [];
  return codes
    .flatMap((other) => {
      const outline = other === code ? undefined : all.get(other);
      return outline ? [{ code: other, km: distanceKm(own, outline) }] : [];
    })
    .sort((a, b) => a.km - b.km)
    .filter(({ km }, i) => i < NEARBY_COUNT || km < TOUCHING_KM)
    .map((country) => country.code);
}
