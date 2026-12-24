// The words a country page fetches when its scripts need them (lib/i18n/client.ts).
import { rmSync } from "node:fs";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { laterWords, langOf, scriptWords } from "../src/lib/i18n/server";
import { openDataSet } from "../src/lib/data/load";
import { writeOutputSet } from "./helpers/output-set";

const { dir } = writeOutputSet();
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const data = openDataSet(dir);
const el = langOf("el");
const later = laterWords(el, data);

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("document", {
    getElementById: () => ({
      textContent: scriptWords(el, data, { namespaces: ["page"], later: true }),
    }),
  });
});
afterEach(() => vi.unstubAllGlobals());

it("fetches them once, and again after a failure", async () => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    return asked.length === 1 ? new Response("", { status: 503 }) : new Response(later.body);
  });
  const { moreWords, pageLang } = await import("../src/lib/i18n/client");
  expect(pageLang().t("page.stationsAgain")).toBe(el.t("page.stationsAgain"));
  expect(() => pageLang().t("stations.heading")).toThrow();

  await expect(moreWords()).rejects.toThrow("503");
  expect(() => pageLang().t("stations.heading")).toThrow();

  await Promise.all([moreWords(), moreWords()]);
  await moreWords();
  expect(asked).toEqual([later.path, later.path]);
  expect(pageLang().t("stations.heading")).toBe(el.t("stations.heading"));
  expect(pageLang().t("page.stationsAgain")).toBe(el.t("page.stationsAgain"));
  const heat = ["temperature.mean", undefined] as const;
  expect(pageLang().measurement(...heat)).toEqual(el.measurement(...heat));
  expect(pageLang().unit("days")).toBe(el.unit("days"));
});
