// Choosing the reference period (docs/design/reference-period.md), on the map and on a
// country page. In the sample set Kenya's series starts in 1975, so it has no reference for
// 1961–1990; Iceland's runs from 1950.
import {
  COLOURED,
  ICELAND,
  KENYA,
  chroma,
  expect,
  HATCHED,
  offHatch,
  openControls,
  openMap,
  pointAt,
  test,
  tooltipText,
} from "./site";

const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

test("a preset period redraws the map and is kept in the address", async ({ page, hasTouch }) => {
  await openMap(page);
  await openControls(page);
  const period = page.getByLabel("Compared with");
  await expect(period).toHaveValue("1991-2020");
  await period.selectOption("1961-1990");
  await expect(page.locator("[data-legend-title]")).toHaveText(
    "Difference from the 1961–1990 normal (°C)",
  );
  await expect(page.locator("[data-sentence]")).toContainText("their 1961–1990 normal");
  await expect.poll(() => params(page.url())).toEqual({ ref: "1961-1990" });
  // Kenya has values in too few of those years: hatched, and its card says why.
  await expect.poll(() => offHatch(page, KENYA)).toBeLessThan(HATCHED);
  // On a phone the open sheet covers the map: closed with its handle.
  const handle = page.locator("[data-sheet-handle]");
  if ((await handle.getAttribute("aria-expanded")) === "true") await handle.click();
  await expect.poll(() => chroma(page, ICELAND)).toBeGreaterThan(COLOURED);
  await pointAt(page, KENYA, hasTouch);
  await expect(tooltipText(page)).toHaveText("Kenya, 2025: No reference for 1961–1990");
  // Back to the default: the address is the plain one again.
  await openControls(page);
  await period.selectOption("1991-2020");
  await expect.poll(() => page.url()).toMatch(/\/$/);
  await expect.poll(() => chroma(page, KENYA)).toBeGreaterThan(COLOURED);
});

test("a custom period needs 20 years and survives a reload", async ({ page }) => {
  await openMap(page);
  await openControls(page);
  await page.getByLabel("Compared with").selectOption("custom");
  const from = page.getByRole("spinbutton", { name: "From" });
  const to = page.getByRole("spinbutton", { name: "To" });
  await from.fill("1990");
  await to.fill("2004");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Choose at least 20 years: 15 years are too short for a stable reference.",
  );
  expect(params(page.url())).toEqual({});
  // Both years are marked as what is wrong, until they are right.
  await expect(from).toHaveAttribute("aria-invalid", "true");
  await expect(to).toHaveAttribute("aria-invalid", "true");

  await from.fill("1981");
  await to.fill("2010");
  await to.press("Enter");
  await expect(page.locator("[data-reference-error]")).toBeEmpty();
  await expect(from).not.toHaveAttribute("aria-invalid");
  await expect(to).not.toHaveAttribute("aria-invalid");
  await expect.poll(() => params(page.url())).toEqual({ ref: "1981-2010" });
  await expect(page.locator("[data-legend-title]")).toHaveText(
    "Difference from the 1981–2010 normal (°C)",
  );

  await page.reload();
  await openControls(page);
  await expect(page.getByLabel("Compared with")).toHaveValue("custom");
  await expect(from).toHaveValue("1981");
  await expect(to).toHaveValue("2010");
  await expect(page.locator("[data-legend-title]")).toHaveText(
    "Difference from the 1981–2010 normal (°C)",
  );
});

test("a country page follows the period in its address", async ({ page }) => {
  await page.goto("/country/grc/?ref=1961-1990");
  const chart = page.locator('figure[data-chart-id="temperature.mean"]');
  await expect(chart.locator(".chart-axis")).toHaveText("°C against 1961–1990");
  await expect(chart.locator("svg.chart-svg")).toHaveCount(2);
  await expect(page.getByRole("columnheader", { name: "Against 1961–1990" }).first()).toBeVisible();
  await expect(page.locator(".tile-latest .note")).toContainText("the 1961–1990 normal");
  await expect(page.locator("a[data-map-link]").first()).toHaveAttribute("href", /ref=1961-1990/);

  // Back to 1991–2020: the page as built, and the plain address.
  await page.getByRole("combobox", { name: "Compared with" }).selectOption("1991-2020");
  await expect(chart.locator(".chart-axis")).toHaveText("°C against 1991–2020");
  await expect.poll(() => new URL(page.url()).search).toBe("");
  await expect(page.locator("a[data-map-link]").first()).not.toHaveAttribute("href", /ref=/);
});

test("a country page says when a series has no reference, and recovers", async ({ page }) => {
  await page.goto("/country/ken/?ref=1961-1990");
  await expect(page.locator(".chart-missing").first()).toHaveText(
    "No reference for 1961–1990: fewer than 21 of its 30 years have values.",
  );
  const stripes = page.locator("[data-stripes-figure] img");
  await expect(stripes).toBeHidden();
  await expect(page.locator("[data-stripes-missing]")).toContainText("No reference for 1961–1990");

  // A period Kenya has values in: the charts and the stripes are back.
  await page.getByRole("combobox", { name: "Compared with" }).selectOption("custom");
  await page.getByRole("spinbutton", { name: "From" }).fill("1981");
  await page.getByRole("spinbutton", { name: "To" }).fill("2010");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.locator(".chart-missing")).toHaveCount(0);
  await expect(stripes).toBeVisible();
  await expect(stripes).toHaveAttribute("src", /^blob:/);
  await expect(page.locator("[data-stripes-missing]")).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "1981–2010" })).toHaveText(
    "The page is drawn against 1981–2010.",
  );
});
