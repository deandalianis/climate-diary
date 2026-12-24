import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { moveNotFoundPages } from "../scripts/not-found-pages.mjs";

let dist = "";
afterEach(() => rmSync(dist, { recursive: true, force: true }));

it("puts the 404 page of each language where the host looks for it", async () => {
  dist = mkdtempSync(join(tmpdir(), "cd-not-found-"));
  for (const folder of ["404", "fr/404", "fr/about", "about"]) {
    mkdirSync(join(dist, folder), { recursive: true });
    writeFileSync(join(dist, folder, "index.html"), folder);
  }
  writeFileSync(join(dist, "robots.txt"), "");
  expect(await moveNotFoundPages(dist)).toEqual(["404.html", "fr/404.html"]);
  expect(readFileSync(join(dist, "404.html"), "utf8")).toBe("404");
  expect(readFileSync(join(dist, "fr/404.html"), "utf8")).toBe("fr/404");
  expect(existsSync(join(dist, "fr/404"))).toBe(false);
  expect(existsSync(join(dist, "fr/about/index.html"))).toBe(true);
});
