import { parseHTML } from "linkedom";
import { describe, expect, it, vi } from "vitest";
import { SAMPLE_DIR } from "../scripts/sample-set.mjs";
import { openDataSet } from "../src/lib/data/load";
import { langOf, scriptWords } from "../src/lib/i18n/server";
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
    const words = scriptWords(langOf("en"), openDataSet(SAMPLE_DIR), { namespaces: ["common"] });
    vi.stubGlobal(
      "document",
      parseHTML(`<script type="application/json" id="words">${words}</script>`).document,
    );
    expect(nameIn(wrap())).toBe("Table");
  });
});
