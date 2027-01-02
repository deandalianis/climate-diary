// The journeys a visitor takes, against the site built from the sample set
// (sample-data/, written by scripts/sample-set.mjs).
import {
  COLOURED,
  EGYPT,
  ICELAND,
  KENYA,
  chroma,
  expect,
  HATCHED,
  mapReady,
  offHatch,
  openControls,
  openFromMap,
  openMap,
  openYearMenu,
  pointAt,
  test,
  tooltip,
  tooltipText,
  view,
} from "./site";

const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

test("the home page shows a coloured map", async ({ page, hasTouch }) => {
  await openMap(page);
  await expect(page.getByRole("heading", { level: 1, name: "Climate Diary" })).toBeVisible();
  // The view a visitor gets first: Kenya is well above its normal in the sample's last year.
  await expect.poll(() => chroma(page, KENYA)).toBeGreaterThan(COLOURED);
  expect(await offHatch(page, EGYPT)).toBeLessThan(HATCHED);
  await pointAt(page, KENYA, hasTouch);
  await expect(tooltip(page)).toBeVisible();
  await expect(tooltipText(page)).toContainText(/Kenya, 2025: .*°C/);
  await expect(tooltip(page).getByRole("link", { name: "Open Kenya's diary" })).toHaveAttribute(
    "href",
    "/country/ken/",
  );
});

test("the timeline shows the stripes of the country the map names", async ({ page, hasTouch }) => {
  await openMap(page);
  const track = page.locator("[data-track]");
  const name = page.locator("[data-track-name]");
  // The sample has no world series of mean temperature: the plain track.
  await expect(track).not.toHaveAttribute("data-striped");
  await pointAt(page, KENYA, hasTouch);
  await expect(track).toHaveAttribute("data-striped");
  await expect(name).toHaveText("Kenya");
  // The stripes are for the eye; the slider still says its year.
  await expect(page.locator("[data-stripes]")).toHaveAttribute("aria-hidden", "true");
  await expect(page.getByRole("slider", { name: "Year" })).toHaveAttribute(
    "aria-valuetext",
    "2025, Mean temperature",
  );
  // Out on the Atlantic, west of Africa, no country is named.
  await pointAt(page, { lon: -15, lat: 0 }, hasTouch);
  await expect(track).not.toHaveAttribute("data-striped");
  await expect(name).toHaveText("");
});

test("the map fills the window, and the Globe/Flat switch is kept in the address", async ({
  page,
  hasTouch,
}) => {
  await openMap(page);
  const size = page.viewportSize()!;
  // The legend stands clear of what lies under it: the timeline, or on a phone the sheet.
  const under = page.locator(hasTouch ? "[data-sheet-handle]" : "[data-track]").locator("..");
  const legend = (await page.locator("[data-legend]").boundingBox())!;
  expect((await under.boundingBox())!.y - (legend.y + legend.height)).toBeGreaterThan(6);
  // So do the desktop's large year and its year menu.
  if (!hasTouch) {
    const timeline = (await under.boundingBox())!;
    const year = (await page.locator(".big-year").boundingBox())!;
    expect(year.y + year.height).toBeLessThanOrEqual(timeline.y);
    await openYearMenu(page);
    const menu = (await page.locator("#year-menu").boundingBox())!;
    expect(menu.y + menu.height).toBeLessThanOrEqual(timeline.y);
    await page.keyboard.press("Escape");
  }
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(size.height);
  const box = await page.locator("[data-map-canvas]").boundingBox();
  expect(box).toMatchObject({ x: 0, y: 0, width: size.width, height: size.height });
  await expect(page.locator("footer")).toHaveCount(0);

  await page.getByRole("button", { name: "Flat", exact: true }).click();
  await expect(page.getByRole("button", { name: "Flat", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect.poll(() => params(page.url())).toEqual({ proj: "flat" });
  await page.getByRole("button", { name: "Globe", exact: true }).click();
  await expect.poll(() => params(page.url())).toEqual({});
});

test("changing the measurement and the year changes the address", async ({ page }) => {
  await openMap(page);
  expect(params(page.url())).toEqual({});
  const form = page.locator("[data-map-controls]");

  await openControls(page);
  await form.locator("[name=m]").selectOption("precipitation.total");
  await expect.poll(() => params(page.url())).toEqual({ m: "precipitation.total" });

  await openYearMenu(page);
  await form.getByRole("button", { name: "Previous year" }).click();
  await expect.poll(() => params(page.url())).toEqual({ m: "precipitation.total", year: "2024" });
  await page.keyboard.press("Escape");

  await form.locator("[name=year]").fill("2000");
  await expect.poll(() => params(page.url())).toEqual({ m: "precipitation.total", year: "2000" });
});

test("CO2 emissions hide the controls of what they do not have", async ({ page, hasTouch }) => {
  await openMap(page, "/?view=value&stations=1&ref=1961-1990");
  const form = page.locator("[data-map-controls]");
  const against = form.locator("[data-against]");
  await openControls(page);
  await expect(against).toHaveCount(3);
  for (const control of await against.all()) await expect(control).toBeVisible();

  await form.locator("[name=m]").selectOption("co2.emissions.fossil");
  for (const control of await against.all()) await expect(control).toBeHidden();
  await expect(page.locator("[data-legend-title]")).toHaveText(
    "Fossil CO2 emissions (million tonnes, logarithmic scale)",
  );
  await expect(page.locator("[data-legend-stations]")).toBeHidden();
  await expect(page.locator("[data-sentence]")).toBeHidden();
  await expect.poll(() => chroma(page, ICELAND)).toBeGreaterThan(COLOURED);

  // What the visitor chose comes back with a measurement that has it.
  await form.locator("[name=m]").selectOption("temperature.mean");
  for (const control of await against.all()) await expect(control).toBeVisible();
  await expect(form.locator("[name=view][value=value]")).toBeChecked();
  await expect(form.locator("[name=stations]")).toBeChecked();
  await expect
    .poll(() => params(page.url()))
    .toEqual({ view: "value", stations: "1", ref: "1961-1990" });

  await openMap(page, "/?m=co2.emissions.fossil");
  await pointAt(page, ICELAND, hasTouch);
  await expect(tooltip(page)).toBeVisible();
  await expect(tooltip(page).locator("[data-card-figure]")).toHaveText(/^\d\.\d{3}$/);
  await expect(tooltipText(page)).toContainText("million tonnes");
});

test("the share of the land that burned is a map of values with its limits", async ({
  page,
  hasTouch,
}) => {
  await openMap(page, "/?view=value&stations=1&ref=1961-1990");
  const form = page.locator("[data-map-controls]");
  const note = page.locator("[data-about='fires.burned_share']");
  await openControls(page);
  await expect(note).toBeHidden();
  await expect(form.locator("optgroup[label=Fires] option:enabled")).toHaveText(
    "Share of land burned by fires",
  );
  await form.locator("[name=m]").selectOption("fires.burned_share");
  for (const control of await form.locator("[data-against]").all())
    await expect(control).toBeHidden();
  await expect(page.locator("[data-legend-title]")).toHaveText(
    "Share of land burned by fires (% of land, logarithmic scale)",
  );
  await expect(page.locator("[data-legend-tick]")).toHaveText(["≤ 0.01", "1", "100"]);
  await expect(form.locator("[name=year]")).toHaveAttribute("min", "2002");
  await expect(note).toBeVisible();
  await expect(note).toContainText("since 2002");
  await expect(note).toContainText("many small fires");
  await expect(note).toContainText("farmland");
  await expect(
    note.getByRole("link", { name: "Global Wildfire Information System" }),
  ).toBeVisible();

  // In the sample Iceland is watched and nothing burned, and Kenya has no data.
  await openMap(page, "/?m=fires.burned_share");
  await expect.poll(() => offHatch(page, ICELAND)).toBeGreaterThan(HATCHED);
  expect(await offHatch(page, KENYA)).toBeLessThan(HATCHED);
  await pointAt(page, ICELAND, hasTouch);
  await expect(tooltip(page).locator("[data-card-figure]")).toHaveText("0");
  await expect(tooltipText(page)).toHaveText("% of land");
  await pointAt(page, KENYA, hasTouch);
  await expect(tooltip(page).locator("[data-card-figure]")).toBeHidden();
  await expect(tooltipText(page)).toContainText("No data");
});

test("a shared address opens the same view", async ({ page, context, hasTouch }) => {
  await openMap(page);
  const form = page.locator("[data-map-controls]");
  await openControls(page);
  await form.locator("[name=m]").selectOption("precipitation.total");
  await form.locator("[name=view][value=value]").check();
  await openYearMenu(page);
  await form.locator("[name=from]").selectOption("1980");
  await form.locator("[name=to]").selectOption("2010");
  await page.keyboard.press("Escape");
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
  expect(await offHatch(other, KENYA)).toBeLessThan(HATCHED);
  // The map itself, not only its controls, is at the shared year.
  await pointAt(other, ICELAND, hasTouch);
  await expect(tooltip(other)).toBeVisible();
  await expect(tooltipText(other)).toContainText(/Iceland, 1990: .*mm/);
});

test("from the map to a country page and back", async ({ page, hasTouch }) => {
  await openMap(page, "/?year=2000");
  await openFromMap(page, KENYA, "Kenya", "/country/ken/", hasTouch);
  await expect(page.getByRole("heading", { level: 1, name: "Kenya" })).toBeVisible();

  await page.goBack();
  await mapReady(page);
  await expect(page.locator("[data-map-controls] [name=year]")).toHaveValue("2000");
  expect(params(page.url())).toEqual({ year: "2000" });

  await openFromMap(page, KENYA, "Kenya", "/country/ken/", hasTouch);
  await page.getByRole("link", { name: /Show Kenya on the map/ }).click();
  await mapReady(page);
  await expect.poll(() => params(page.url())).toMatchObject({ country: "ken" });
});

test("a country with no data says so", async ({ page, hasTouch }) => {
  // On the map: a country the set has nothing for, and one without enough records.
  await openMap(page, "/?m=precipitation.total&view=value");
  // Drawn once a country with data has its colour.
  await expect.poll(() => chroma(page, ICELAND)).toBeGreaterThan(COLOURED);
  expect(await offHatch(page, EGYPT)).toBeLessThan(HATCHED);
  expect(await offHatch(page, KENYA)).toBeLessThan(HATCHED);
  await pointAt(page, EGYPT, hasTouch);
  await expect(tooltip(page)).toBeVisible();
  await expect(tooltipText(page)).toContainText("No data");
  await pointAt(page, KENYA, hasTouch);
  await expect(tooltip(page)).toBeVisible();
  await expect(tooltipText(page)).toHaveText("Kenya, 2025: No data");

  // Its own page: Antarctica has stations and no series.
  await page.goto("/countries/");
  await page.getByRole("link", { name: "Antarctica" }).click();
  await expect(page).toHaveURL(/\/country\/ata\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Antarctica" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Not enough data" })).toBeVisible();
});

test.describe("an address with no page", () => {
  test.use({ missing: "/country/zzz/" });

  test("gets the 404 page, which leads back to the map", async ({ page }) => {
    const response = await page.goto("/country/zzz/");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "map" }).click();
    await mapReady(page);
  });
});

test("the credits and the small print open from the map's i, and close again", async ({
  page,
  hasTouch,
}) => {
  await openMap(page);
  const sources = page.getByRole("link", { name: "Sources and licences" });
  await expect(sources).toBeHidden();
  // The "i" sits above the legend, clear of it: on a phone's widths and a tablet's too.
  const size = page.viewportSize()!;
  for (const width of hasTouch ? [320, 390, 768] : [size.width]) {
    await page.setViewportSize({ width, height: size.height });
    const info = (await page.locator("[data-site-info] summary").boundingBox())!;
    const legend = (await page.locator("[data-legend]").boundingBox())!;
    expect(info.y + info.height, `${width} px`).toBeLessThan(legend.y);
  }
  await page.setViewportSize(size);
  await page.locator("[data-site-info] summary").focus();
  await page.keyboard.press("Enter");
  await expect(sources).toBeVisible();
  await expect(page.getByRole("link", { name: "Privacy" })).toBeVisible();
  await expect(page.locator("[data-site-info]")).toContainText("Made up by a formula", {
    ignoreCase: true,
  });
  await expect(page.locator("[data-site-info]")).toContainText("Made with Natural Earth");
  await page.keyboard.press("Escape");
  await expect(sources).toBeHidden();
  await expect(page.locator("[data-site-info] summary")).toBeFocused();
  // A click or tap anywhere else closes it too.
  await page.locator("[data-site-info] summary").click();
  await expect(sources).toBeVisible();
  await page.mouse.click(4, 200);
  await expect(sources).toBeHidden();
});

test("the map says when the measurement shown may not be used commercially", async ({ page }) => {
  await openMap(page);
  const notice = page.locator("[data-legend]").getByText("Not for commercial use.");
  await expect(notice).toBeHidden();

  // In the sample only precipitation's map is restricted.
  await openControls(page);
  await page.locator("[data-map-controls] [name=m]").selectOption("precipitation.total");
  await expect(notice).toBeVisible();
  // The phone's open sheet lies over the legend.
  const handle = page.locator("[data-sheet-handle]");
  if (await handle.isVisible()) await handle.click();
  // The "i" stays above the taller legend.
  const info = (await page.locator("[data-site-info] summary").boundingBox())!;
  const legend = (await page.locator("[data-legend]").boundingBox())!;
  expect(info.y + info.height).toBeLessThan(legend.y);

  await page.locator("[data-legend]").getByRole("button", { name: "Licences" }).click();
  const terms = page.locator("[id='terms-precipitation.total']");
  await expect(terms).toContainText("may not be used commercially");
  await expect(terms.getByRole("link", { name: "Data page" })).toBeVisible();
  await terms.getByRole("button", { name: "Close" }).click();
  await expect(terms).toBeHidden();

  await openControls(page);
  await page.locator("[data-map-controls] [name=m]").selectOption("temperature.mean");
  await expect(notice).toBeHidden();
});
