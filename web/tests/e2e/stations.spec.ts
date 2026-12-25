// The weather stations on the map and on a country page (docs/design/stations.md).
import type { Page } from "@playwright/test";
import {
  expect,
  KENYA,
  mapCanvas,
  openControls,
  openMap,
  pointAt,
  position,
  test,
  tooltip,
  tooltipText,
} from "./site";

const files = (page: Page): string[] => {
  const seen: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (/\/station(s|-counts)\//.test(pathname)) seen.push(pathname.replace(/^\/files\/[^/]+/, ""));
  });
  return seen;
};

const cardName = (page: Page) => page.locator("[data-card-name]");

/** Zooms in on Kenya until its first station, which lies on that place, is a point. */
async function toKenya(page: Page): Promise<void> {
  await expect(async () => {
    const at = await position(page, KENYA);
    // The mouse is on the place each time, so the wheel keeps it there.
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(0, -1000);
    await expect(cardName(page)).toHaveText("KENYA SAMPLE 1", { timeout: 1000 });
  }).toPass({ timeout: 40_000 });
}

test("the layer is off until asked for, and loads countries one by one", async ({
  page,
  isMobile,
}) => {
  const requested = files(page);
  await openMap(page);
  await openControls(page);
  const box = page.getByLabel("Weather stations");
  await expect(box).not.toBeChecked();
  await expect(page.locator("[data-legend-stations]")).toBeHidden();
  expect(requested).toEqual([]);

  await box.check();
  await expect(page).toHaveURL(/[?&]stations=1/);
  await expect(page.locator("[data-legend-stations]")).toBeVisible();
  // The "i" stays above the legend with the key in it, also where that takes three lines.
  const size = page.viewportSize()!;
  if (isMobile) await page.setViewportSize({ width: 320, height: size.height });
  const info = (await page.locator("[data-site-info] summary").boundingBox())!;
  const legend = (await page.locator("[data-legend]").boundingBox())!;
  expect(info.y + info.height).toBeLessThanOrEqual(legend.y);
  await page.setViewportSize(size);
  await expect.poll(() => requested).toEqual(["/station-counts/temperature.mean.json"]);

  if (isMobile) return;
  // From afar a country is one point that counts its stations.
  await expect(async () => {
    await page.mouse.move(5, 5);
    await pointAt(page, KENYA, false);
    await expect(tooltipText(page)).toContainText("7 stations", { timeout: 1000 });
  }).toPass();
  await expect(cardName(page)).toHaveText("Kenya");

  await toKenya(page);
  await expect(page.locator("[data-card-figure]")).toHaveText(/°C$/);
  await expect(tooltipText(page)).toHaveText(
    "Kenya. Elevation: 0 m. Years with data: 1950–2025 (76 years).",
  );
  expect(requested).toContain("/stations/KEN.json");
  expect(requested).toContain("/stations/KEN/temperature.mean/1950.json");
  expect(requested.filter((path) => path.includes("ISL"))).toEqual([]);

  // Leaving the map for a panel over it takes the card along.
  await box.hover();
  await expect(tooltip(page)).toBeHidden();

  // Off again: the country under the mouse is named as before.
  await box.uncheck();
  await expect(page).not.toHaveURL(/stations=1/);
  await page.mouse.move(5, 5);
  await pointAt(page, KENYA, false);
  await expect(tooltipText(page)).toContainText("Kenya, 2025:");
});

test("a station's card follows the measurement and the year, and opens the list", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the zoom needs a mouse wheel");
  await openMap(page, "/?stations=1&m=precipitation.total");
  await toKenya(page);
  await expect(page.locator("[data-card-caption]")).toHaveText("Total precipitation · 2025");
  await expect(page.locator("[data-card-figure]")).toHaveText(/mm$/);
  const at = await position(page, KENYA);
  await mapCanvas(page).click({ position: at });
  await expect(page).toHaveURL(/\/country\/ken\/#stations$/);
  await expect(page.locator("[data-stations-rows] tr")).not.toHaveCount(0);
  // The page grew under the link's target, which is still at the top.
  await expect(page.locator('a[href="#stations"][aria-current="location"]')).toBeVisible();
  await expect(page.locator("#stations-heading")).toBeInViewport({ ratio: 1 });
});

test("a tap shows a station's card, and a second one opens the list", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "for a touch screen");
  await openMap(page, "/?stations=1&country=ken");
  const tap = async () => {
    await mapCanvas(page).tap({ position: await position(page, KENYA) });
  };
  // Each tap on a group zooms in on it; one on a station shows its card at once.
  await expect(async () => {
    await tap();
    await expect(cardName(page)).toHaveText("KENYA SAMPLE 1", { timeout: 1500 });
  }).toPass({ timeout: 40_000 });
  await expect(tooltipText(page)).toContainText("Years with data: 1950–2025");
  await tap();
  await expect(page).toHaveURL(/\/country\/ken\/#stations$/);
});

test("the keyboard selects the station at the centre", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has no keyboard");
  await openMap(page, "/?stations=1&country=ken");
  await page.locator("[data-zoom=in]").focus();
  await mapCanvas(page).locator("canvas").focus();
  const live = page.locator("[data-map-live]");
  // Kenya's point first. Enter splits it, and what that leaves at the centre, until a station
  // is a point of its own; one Enter more would open its page.
  await expect(live).toContainText("stations, ");
  await expect(async () => {
    const before = (await live.textContent()) ?? "";
    if (!before.includes("KENYA SAMPLE")) {
      await page.keyboard.press("Enter");
      await expect(live).not.toHaveText(before);
    }
    await expect(live).toContainText("KENYA SAMPLE", { timeout: 100 });
  }).toPass({ timeout: 45_000 });
  await expect(live).toContainText("Elevation:");
  await expect(tooltip(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator("[data-card-open]")).toBeFocused();
  await expect(page.locator("[data-card-open]")).toHaveText("All stations in Kenya");
});

test("a country page lists its stations when asked", async ({ page }) => {
  const requested = files(page);
  await page.goto("/country/grc/");
  const section = page.locator("#stations");
  await expect(section).toContainText("32 weather stations in Greece");
  expect(requested).toEqual([]);

  await section.getByRole("button", { name: "Show the stations" }).click();
  await expect(section.getByRole("status")).toHaveText(
    /^\d+ of the 16 stations that have measured mean temperature have a value in 2025\.$/,
  );
  expect(requested).toEqual(["/stations/GRC.json", "/stations/GRC/temperature.mean/1950.json"]);
  const rows = section.locator("tbody tr");
  await expect(rows).toHaveCount(16);
  await expect(rows.first()).toContainText("GREECE SAMPLE 1");
  await expect(rows.first()).toContainText("1950–2025 (76 years)");
  await expect(rows.first()).toContainText("°C");

  await section.getByLabel("Measurement").selectOption("precipitation.total");
  await expect(rows).toHaveCount(32);
  await expect(section.locator("[data-stations-column]")).toHaveText("Total precipitation, 2025");
  await section.getByLabel("Year").selectOption("1950");
  await expect(section.getByRole("status")).toContainText("have a value in 1950");
  await section.getByLabel("Station name").fill("sample 12");
  await expect(rows).toHaveCount(1);
});

test("a country without enough data for a series still lists its stations", async ({ page }) => {
  await page.goto("/country/ken/");
  const missing = page.locator("#not-shown li", { hasText: "Total precipitation" });
  await expect(missing).toContainText("Not enough data");

  const section = page.locator("#stations");
  await section.getByRole("button", { name: "Show the stations" }).click();
  await section.getByLabel("Measurement").selectOption("precipitation.total");
  await expect(section.locator("[data-stations-column]")).toHaveText("Total precipitation, 2025");
  await expect(section.locator("tbody tr")).toHaveCount(14);
  const first = section.locator("tbody tr").filter({
    has: page.getByRole("rowheader", { name: "KENYA SAMPLE 1", exact: true }),
  });
  await expect(first).toContainText("1950–2025 (76 years)");
});

test("a country with no station series still lists its stations", async ({ page }) => {
  await page.goto("/country/tcd/");
  const section = page.locator("#stations");
  await expect(section).toContainText("4 weather stations in Chad");
  await section.getByRole("button", { name: "Show the stations" }).click();
  await section.getByLabel("Measurement").selectOption("precipitation.total");
  await expect(section.locator("tbody tr")).toHaveCount(4);
  const first = section.locator("tbody tr").filter({
    has: page.getByRole("rowheader", { name: "CHAD SAMPLE 1", exact: true }),
  });
  await expect(first).toContainText("1950–2025 (76 years)");
});

test("a list that fails to load can be tried again", async ({ page, context }) => {
  test.info().annotations.push({ type: "note", description: "the browser reports the failure" });
  let broken = true;
  await context.route("**/stations/ISL.json", (route) =>
    broken ? route.fulfill({ status: 200, body: "" }) : route.continue(),
  );
  await page.addInitScript(() => (console.error = () => {}));
  await page.goto("/country/isl/#stations");
  const section = page.locator("#stations");
  await expect(section.getByRole("status")).toHaveText("The stations could not be loaded.");
  broken = false;
  await section.getByRole("button", { name: "Try again" }).click();
  await expect(section.locator("tbody tr").first()).toBeVisible();
});

test("a list still loading keeps the values under their own measurement", async ({
  page,
  context,
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await context.route("**/stations/GRC/precipitation.total/*.json", async (route) => {
    await held;
    const response = await route.fetch();
    // One value whose supplier forbids commercial use; the sample set has none.
    const values = (await response.json()) as { stations: number[]; restricted: number[] };
    values.restricted = values.stations.slice(0, 1);
    await route.fulfill({ response, json: values });
  });
  await page.goto("/country/grc/#stations");
  const section = page.locator("#stations");
  const column = section.locator("[data-stations-column]");
  await expect(column).toHaveText("Mean temperature, 2025");

  await section.getByLabel("Measurement").selectOption("precipitation.total");
  await section.getByLabel("Station name").fill("sample 1");
  await expect(column).toHaveText("Mean temperature, 2025");
  await expect(section.locator("tbody tr").first()).toContainText("°C");
  await expect(section.getByRole("status")).toHaveText("Loading the stations…");

  release();
  await expect(column).toHaveText("Total precipitation, 2025");
  await expect(section.locator("tbody tr").first()).toContainText("mm †");
  await expect(section.locator("[data-stations-terms]")).toBeVisible();
});

test("the layer follows the choice, whatever becomes of the one before", async ({
  page,
  context,
}) => {
  let fail = () => {};
  const held = new Promise<void>((resolve) => (fail = resolve));
  await context.route("**/station-counts/precipitation.total.json", async (route) => {
    await held;
    await route.fulfill({ status: 200, body: "" });
  });
  await openMap(page, "/?stations=1");
  await openControls(page);
  const measurement = page.getByLabel("Measurement").first();
  const waiting = page.waitForRequest("**/station-counts/precipitation.total.json");
  await measurement.selectOption("precipitation.total");
  await waiting;
  await measurement.selectOption("temperature.mean");
  await expect(page).not.toHaveURL(/precipitation/);
  fail();
  await page.waitForTimeout(500);
  await expect(page.getByLabel("Weather stations")).toBeChecked();
});
