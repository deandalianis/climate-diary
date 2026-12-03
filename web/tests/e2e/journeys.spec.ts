// The journeys a visitor takes, against the site built from the sample set
// (sample-data/, written by scripts/sample-set.mjs).
import {
  BRAZIL,
  COLOURED,
  GREY,
  ICELAND,
  KENYA,
  chroma,
  expect,
  mapReady,
  openFromMap,
  openMap,
  pointAt,
  test,
  tooltip,
  view,
} from "./site";

const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

test("the home page shows a coloured map", async ({ page, hasTouch }) => {
  await openMap(page);
  await expect(page.getByRole("heading", { level: 1, name: "Climate Diary" })).toBeVisible();
  // The value view's ramp has no grey, so a country with data is certainly coloured.
  await page.locator("[data-map-controls] [name=view][value=value]").check();
  await expect.poll(() => chroma(page, KENYA)).toBeGreaterThan(COLOURED);
  expect(await chroma(page, BRAZIL)).toBeLessThan(GREY);
  if (!hasTouch) {
    await pointAt(page, KENYA, hasTouch);
    await expect(tooltip(page)).toContainText("Kenya, 2025:");
  }
});

test("changing the measurement and the year changes the address", async ({ page }) => {
  await openMap(page);
  expect(params(page.url())).toEqual({});
  const form = page.locator("[data-map-controls]");

  await form.locator("[name=m]").selectOption("precipitation.total");
  await expect.poll(() => params(page.url())).toEqual({ m: "precipitation.total" });

  await form.getByRole("button", { name: "Previous year" }).click();
  await expect.poll(() => params(page.url())).toEqual({ m: "precipitation.total", year: "2024" });

  await form.locator("[name=year]").fill("2000");
  await expect.poll(() => params(page.url())).toEqual({ m: "precipitation.total", year: "2000" });
});

test("a shared address opens the same view", async ({ page, context }) => {
  await openMap(page);
  const form = page.locator("[data-map-controls]");
  await form.locator("[name=m]").selectOption("precipitation.total");
  await form.locator("[name=view][value=value]").check();
  await form.locator("[name=from]").selectOption("1980");
  await form.locator("[name=to]").selectOption("2010");
  await form.locator("[name=year]").fill("1990");
  const chosen = {
    m: "precipitation.total",
    view: "value",
    year: "1990",
    from: "1980",
    to: "2010",
  };
  await expect.poll(() => params(page.url())).toEqual(chosen);
  const sent = await view(page);

  const other = await context.newPage();
  await openMap(other, page.url());
  expect(await view(other)).toEqual(sent);
  expect(sent).toMatchObject({
    measurement: chosen.m,
    view: chosen.view,
    year: chosen.year,
    from: chosen.from,
    to: chosen.to,
  });
  expect(params(other.url())).toEqual(chosen);
  // In the sample Iceland's precipitation is shown and Kenya's is not enough.
  await expect.poll(() => chroma(other, ICELAND)).toBeGreaterThan(COLOURED);
  expect(await chroma(other, KENYA)).toBeLessThan(GREY);
});

test("from the map to a country page and back", async ({ page, hasTouch }) => {
  await openMap(page, "/?year=2000");
  await openFromMap(page, KENYA, "/country/ken/", hasTouch);
  await expect(page.getByRole("heading", { level: 1, name: "Kenya" })).toBeVisible();

  await page.goBack();
  await mapReady(page);
  await expect(page.locator("[data-map-controls] [name=year]")).toHaveValue("2000");
  expect(params(page.url())).toEqual({ year: "2000" });

  await openFromMap(page, KENYA, "/country/ken/", hasTouch);
  await page.getByRole("link", { name: /Show Kenya on the map/ }).click();
  await mapReady(page);
  await expect.poll(() => params(page.url())).toMatchObject({ country: "ken" });
});

test("a country with no data says so", async ({ page, hasTouch }) => {
  // On the map: a country the set has nothing for, and one without enough records.
  await openMap(page, "/?m=precipitation.total&view=value");
  // Drawn once a country with data has its colour.
  await expect.poll(() => chroma(page, ICELAND)).toBeGreaterThan(COLOURED);
  expect(await chroma(page, BRAZIL)).toBeLessThan(GREY);
  expect(await chroma(page, KENYA)).toBeLessThan(GREY);
  await pointAt(page, BRAZIL, hasTouch);
  await expect(tooltip(page)).toContainText("No data");
  // A tap on a country with a page may open it, so only the mouse names Kenya.
  if (!hasTouch) {
    await pointAt(page, KENYA, hasTouch);
    await expect(tooltip(page)).toHaveText("Kenya, 2025: No data");
  }

  // Its own page: Antarctica has stations and no series.
  await page.goto("/countries/");
  await page.getByRole("link", { name: "Antarctica" }).click();
  await expect(page).toHaveURL(/\/country\/ata\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Antarctica" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Not enough data" })).toBeVisible();
});

test.describe("an address with no page", () => {
  test.use({ allowedErrors: [/status of 404/] });

  test("gets the 404 page, which leads back to the map", async ({ page }) => {
    const response = await page.goto("/country/zzz/");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "map" }).click();
    await mapReady(page);
  });
});
