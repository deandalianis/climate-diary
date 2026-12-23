import { parseHTML } from "linkedom";
import { describe, expect, it } from "vitest";
import { tableName } from "../src/islands/scroll-tables";

const nameIn = (html: string) =>
  tableName(parseHTML(`<main>${html}</main>`).document.querySelector(".table-wrap")!);
const wrap = (caption = "") => `<div class="table-wrap"><table>${caption}</table></div>`;

describe("the name of a scrolling table", () => {
  it("is its caption", () => {
    expect(nameIn(`<h2>Data</h2>${wrap("<caption>Rain,\n  by year</caption>")}`)).toBe(
      "Rain, by year",
    );
  });

  it("is else the nearest heading or summary before it", () => {
    expect(nameIn(`<h2>Data</h2><h3>Measurements</h3><p>All.</p>${wrap()}`)).toBe("Measurements");
    expect(nameIn(`<h3>CSV</h3><details><summary>Files</summary>${wrap()}</details>`)).toBe(
      "Files",
    );
    expect(nameIn(`<h2>Data</h2><div><p>All.</p>${wrap()}</div>`)).toBe("Data");
  });

  it("is a plain word where nothing names it", () => {
    expect(nameIn(wrap())).toBe("Table");
  });
});
