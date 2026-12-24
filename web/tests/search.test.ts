import { describe, expect, it } from "vitest";
import {
  decodeCountries,
  encodeCountries,
  matchCount,
  searchCountries,
  stepOption,
  takesTyping,
} from "../src/lib/search";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const list = [
  { code: "WLD", name: "World" },
  { code: "ALA", name: "Åland" },
  { code: "CIV", name: "Côte d'Ivoire" },
  { code: "DZA", name: "Algeria" },
  { code: "GRC", name: "Greece" },
  { code: "GRL", name: "Greenland" },
  { code: "GIN", name: "Guinea" },
  { code: "GNB", name: "Guinea-Bissau" },
  { code: "PNG", name: "Papua New Guinea" },
  { code: "NER", name: "Niger" },
  { code: "NGA", name: "Nigeria" },
];
const codes = (query: string) => searchCountries(list, query).map((c) => c.code);

describe("searchCountries", () => {
  it("ignores accents and case", () => {
    expect(codes(" cote ")).toEqual(["CIV"]);
    expect(codes("ALAN")).toEqual(["ALA"]);
  });

  it("finds a code by its start", () => {
    expect(codes("dza")).toEqual(["DZA"]);
  });

  it("puts a code typed in full first, then names that start with the query", () => {
    expect(codes("ner")).toEqual(["NER"]);
    expect(codes("gin")).toEqual(["GIN"]);
    expect(codes("guinea")).toEqual(["GIN", "GNB", "PNG"]);
    expect(codes("al")).toEqual(["ALA", "DZA"]);
  });

  it("puts a word that starts with the query before the middle of a word", () => {
    expect(codes("n")).toEqual(["NER", "NGA", "PNG", "ALA", "GRL", "GIN", "GNB"]);
  });

  it("keeps the list's order among equals and finds all of it for an empty query", () => {
    expect(codes("gre")).toEqual(["GRC", "GRL"]);
    expect(codes("")).toEqual(list.map((c) => c.code));
    expect(codes("zzz")).toEqual([]);
  });
});

describe("the list a page carries", () => {
  it("comes back as it went in", () => {
    expect(decodeCountries(encodeCountries(list))).toEqual(list);
    expect(decodeCountries("")).toEqual([]);
  });
});

describe("matchCount", () => {
  it("says how many", () => {
    expect(matchCount(en, 0)).toBe("Nothing matches.");
    expect(matchCount(en, 1)).toBe("1 match.");
    expect(matchCount(en, 12)).toBe("12 matches.");
  });
});

describe("stepOption", () => {
  it("goes round the list with the arrows", () => {
    expect(stepOption(-1, 1, 3)).toBe(0);
    expect(stepOption(2, 1, 3)).toBe(0);
    expect(stepOption(-1, -1, 3)).toBe(2);
    expect(stepOption(0, -1, 3)).toBe(2);
    expect(stepOption(0, 1, 0)).toBe(-1);
  });
});

describe("takesTyping", () => {
  it("knows the fields a slash is typed into", () => {
    expect(takesTyping({ tagName: "INPUT", type: "text" })).toBe(true);
    expect(takesTyping({ tagName: "INPUT", type: "search" })).toBe(true);
    expect(takesTyping({ tagName: "TEXTAREA" })).toBe(true);
    expect(takesTyping({ tagName: "SELECT" })).toBe(true);
    expect(takesTyping({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(takesTyping({ tagName: "INPUT", type: "range" })).toBe(false);
    expect(takesTyping({ tagName: "INPUT", type: "radio" })).toBe(false);
    expect(takesTyping({ tagName: "BUTTON" })).toBe(false);
    expect(takesTyping(null)).toBe(false);
  });
});
