// Comparing places and the ranking (docs/design/compare.md), on desktop and phone. In the
// sample set every country has a temperature series to compare, and Kenya and Chad no rain; the
// rain is GPCC's and the frost days are the stations'.
import type { Page } from "@playwright/test";
import { expect, test } from "./site";

const TEMPERATURE = "temperature.mean";
const RAIN = "precipitation.total";
const FROST = "days.min_at_most_0c";
const measurement = (page: Page) => page.getByLabel("Measurement", { exact: true });
const place = (page: Page) => page.getByLabel("Country or region", { exact: true });
const add = (page: Page) => page.getByRole("button", { name: "Add", exact: true });
const chosen = (page: Page) => page.getByRole("list", { name: "Places on the chart" });
const notice = (page: Page) => page.locator("[data-notice]");
const title = (page: Page) => page.locator("[data-result] h2");
const trends = (page: Page) => page.locator("[data-result] table.trends tbody tr");
const search = (page: Page) => page.evaluate(() => location.search);

test("from a country page to its chart, then another place and measurement", async ({
  page,
  hasTouch,
}) => {
  const press = async (target: ReturnType<typeof add>) =>
    hasTouch ? target.tap() : target.click();
  await page.goto("/country/grc/");
  const section = page.locator("#compared");
  await expect(section).toContainText("Southern Europe, ERA5");
  await expect(section).toContainText("World, ERA5");
  await press(section.getByRole("link", { name: "See them on one chart" }));
  await expect(page).toHaveURL(/\/compare\/\?m=temperature\.mean&places=grc,xue,wld$/);
  await expect(title(page)).toHaveText("Mean temperature: Greece, Southern Europe, the world");
  await expect(chosen(page).getByRole("listitem")).toHaveCount(3);
  await expect(page.locator("[data-result] svg:visible")).toHaveCount(1);

  await place(page).selectOption({ label: "Iceland" });
  await press(add(page));
  await expect(title(page)).toHaveText(/Iceland$/);
  expect(await search(page)).toBe("?m=temperature.mean&places=grc,xue,wld,isl");

  await measurement(page).selectOption(RAIN);
  await expect(title(page)).toContainText("Total precipitation: Greece");
  expect(await search(page)).toBe(`?m=${RAIN}&places=grc,xue,wld,isl`);
  await expect(trends(page).nth(1)).toContainText(
    "of its land was in grid cells with a rain gauge",
  );
  await measurement(page).selectOption(FROST);
  await expect(trends(page).nth(3)).toContainText("Not for commercial use");
  await measurement(page).selectOption(RAIN);

  // The address alone brings the same chart back.
  await page.reload();
  await expect(title(page)).toContainText("Total precipitation: Greece");
  await expect(measurement(page)).toHaveValue(RAIN);
  await expect(chosen(page).getByRole("listitem")).toHaveCount(4);
});

test("a place keeps its number and colour when another is removed", async ({ page }) => {
  await page.goto(`/compare/?m=${TEMPERATURE}&places=grc,isl,ken`);
  await expect(trends(page)).toHaveCount(3);
  await page.getByRole("button", { name: "Remove Greece" }).click();
  await expect(trends(page)).toHaveCount(2);
  await expect(trends(page).first()).toContainText("2 Iceland");
  await expect(page.getByRole("button", { name: "Remove Iceland" })).toBeFocused();
  // The free number goes to the next place.
  await place(page).selectOption({ label: "World" });
  await add(page).click();
  await expect(trends(page).nth(2)).toContainText("1 World");
  expect(await search(page)).toBe(`?m=${TEMPERATURE}&places=isl,ken,wld`);
});

test("the keyboard alone adds, reads and removes", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has no keyboard");
  await page.goto(`/compare/?m=${TEMPERATURE}&places=grc`);
  await expect(trends(page)).toHaveCount(1);
  await place(page).focus();
  await page.keyboard.type("Ken");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(trends(page)).toHaveCount(2);
  const plot = page.locator("[data-chart]");
  await plot.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".chart-readout")).toContainText("Greece");
  await expect(page.locator(".chart-readout")).toContainText("Kenya");
  await page.getByRole("button", { name: "Remove Kenya" }).focus();
  await page.keyboard.press("Enter");
  await expect(trends(page)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Remove Greece" })).toBeFocused();
});

test("says what it cannot do", async ({ page }) => {
  await page.goto(`/compare/?m=nope&places=grc,zzz,isl,ken,tcd,xue,wld`);
  await expect(trends(page)).toHaveCount(5);
  await expect(notice(page)).toContainText("no such place: zzz.");
  await expect(notice(page)).toContainText("Only the first 5 places are drawn.");
  await place(page).selectOption({ label: "World" });
  await add(page).click();
  await expect(notice(page)).toContainText("up to 5 places");
  await expect(trends(page)).toHaveCount(5);

  await page.goto(`/compare/?m=${RAIN}&places=ken`);
  await expect(page.locator("[data-result]")).toContainText("None of the chosen places");
  await page.getByRole("button", { name: "Remove Kenya" }).click();
  await expect(notice(page)).toContainText("No place is chosen");
});

test("a series that fails to load says so and is asked for again", async ({ page }) => {
  let fail = true;
  await page.route("**/compare/isl.json", async (route) =>
    fail
      ? route.fulfill({ status: 200, contentType: "application/json", body: "cut o" })
      : route.continue(),
  );
  await page.goto(`/compare/?m=${TEMPERATURE}&places=grc,isl`);
  await expect(notice(page)).toContainText("could not be loaded");
  await expect(trends(page)).toHaveCount(0);
  fail = false;
  await measurement(page).selectOption(RAIN);
  await expect(trends(page)).toHaveCount(2);
  await expect(notice(page)).toBeEmpty();
});

test("a slow answer does not replace a later choice", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/compare/isl.json", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`/compare/?m=${TEMPERATURE}&places=grc,isl`);
  await expect(notice(page)).toContainText("Loading");
  await page.getByRole("button", { name: "Remove Iceland" }).click();
  await expect(trends(page)).toHaveCount(1);
  const answered = page.waitForResponse("**/compare/isl.json");
  release();
  await (await answered).finished();
  await expect(trends(page)).toHaveCount(1);
  await expect(title(page)).toHaveText("Mean temperature: Greece");
});

test("the ranking narrows to a region without renumbering, by its address", async ({ page }) => {
  await page.goto("/ranking/");
  const rows = page.locator("[data-ranking] tbody tr:visible");
  await expect(rows).toHaveCount(4);
  const greece = rows.filter({ hasText: "Greece" });
  const place = await greece.locator("td, th").first().innerText();
  await page.getByLabel("Region", { exact: true }).selectOption({ label: "Southern Europe" });
  await expect(rows).toHaveCount(1);
  expect(await greece.locator("td, th").first().innerText()).toBe(place);
  await expect(page.locator("[data-showing]")).toContainText("Showing 1 of 4");
  expect(await search(page)).toBe("?region=xue");

  await page.goto("/ranking/?stations=1");
  await expect(page.getByLabel("Hide countries without a station trend")).toBeChecked();
  await expect(rows.filter({ hasText: "No station trend" })).toHaveCount(0);
  await expect(rows).not.toHaveCount(4);
});
