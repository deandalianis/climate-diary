// The nearby countries of a country page (docs/design/country-pages.md).
import { describe, expect, it } from "vitest";
import { boundaries } from "../src/lib/locator";
import { NEARBY_COUNT, nearbyCountries } from "../src/lib/nearby";

const codes = boundaries().map((f) => f.properties.iso3);

describe("nearbyCountries", () => {
  it("starts with the countries that share a border", () => {
    const greece = nearbyCountries("GRC", codes);
    expect(greece).toHaveLength(NEARBY_COUNT);
    expect(greece.slice(0, 4).sort()).toEqual(["ALB", "BGR", "MKD", "TUR"]);
  });

  it("names every bordering country, however many there are", () => {
    const germany = nearbyCountries("DEU", codes);
    expect(germany.sort()).toEqual(["AUT", "BEL", "CHE", "CZE", "DNK", "FRA", "LUX", "NLD", "POL"]);
  });

  it("leaves out what is near only a far part of a country", () => {
    const france = nearbyCountries("FRA", codes);
    expect(france).toContain("ESP");
    for (const code of ["BRA", "SUR", "GUF"]) expect(france).not.toContain(code);
    expect(nearbyCountries("GUF", codes)).toEqual(expect.arrayContaining(["BRA", "SUR"]));
    expect(nearbyCountries("BRA", codes)).not.toContain("FRA");
  });

  it("gives an island the nearest countries, across the date line too", () => {
    expect(nearbyCountries("ISL", codes)[0]).toBe("GRL");
    expect(nearbyCountries("FJI", codes)).toContain("TON");
  });

  it("names only the countries it is given, never the country itself", () => {
    expect(nearbyCountries("GRC", ["GRC", "ISL", "TUR", "WLD"])).toEqual(["TUR", "ISL"]);
  });

  it("is empty for a region, which has no outline", () => {
    expect(nearbyCountries("WLD", codes)).toEqual([]);
  });

  it("gives every country at least the full number", () => {
    for (const code of codes) {
      expect(nearbyCountries(code, codes).length, code).toBeGreaterThanOrEqual(NEARBY_COUNT);
    }
  });
});
