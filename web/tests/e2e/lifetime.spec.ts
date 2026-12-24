// Weather in your lifetime (docs/design/lifetime.md), on desktop and phone. In the sample
// set Greece has all three measurements from 1959, Kenya hot days from 1975 only, Iceland
// no hot days, and Antarctica nothing.
import type { Page } from "@playwright/test";
import { expect, test } from "./site";

const country = (page: Page) => page.getByLabel("Country", { exact: true });
const born = (page: Page) => page.getByLabel("Year you were born");
const show = (page: Page) => page.getByRole("button", { name: "Show the change" });
const title = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });
const card = (page: Page, id: string) => page.locator(`[data-measurement="${id}"]`);
const HOT = "days.max_at_least_32.2c";
const FROST = "days.min_at_most_0c";
const RAIN = "precipitation.total";

test("from a country page to the change since birth, and back by the address", async ({
  page,
  hasTouch,
}) => {
  await page.goto("/country/grc/");
  const link = page.getByRole("link", { name: /Weather in your lifetime/ });
  if (hasTouch) await link.tap();
  else await link.click();
  await expect(page).toHaveURL(/\/lifetime\/#country=grc$/);
  await expect(country(page)).toHaveValue("GRC");

  await born(page).fill("1970");
  if (hasTouch) await show(page).tap();
  else await show(page).click();
  const heading = title(page, "Greece, for someone born in 1970");
  await expect(heading).toBeFocused();
  await expect(page).toHaveURL(/\/lifetime\/#country=grc&born=1970$/);

  const hot = card(page, HOT);
  await expect(hot.getByRole("heading")).toHaveText("More hot days");
  await expect(hot).toContainText(/On average \d+\.\d hot days a year in your first ten years/);
  await expect(hot).toContainText("(1970–1979)");
  await expect(hot).toContainText("(2016–2025)");
  await expect(hot).toContainText("95 % interval");
  await expect(hot).toContainText("32.2 °C");
  await expect(hot).toContainText("1970–1979: 10 of 10 years have a value");
  await expect(hot).toContainText("Source: Sample data");
  await expect(hot.locator("svg")).toBeVisible();
  await expect(card(page, FROST).getByRole("heading")).toHaveText("No clear change in frost days");
  await expect(card(page, FROST)).toContainText("0 °C");
  await expect(card(page, RAIN)).toContainText(/\d mm of rain a year/);

  await page.reload();
  await expect(heading).toBeVisible();
  await expect(born(page)).toHaveValue("1970");
  await expect(hot).toContainText("More hot days");
});

test("the keyboard alone makes a choice, which a link in the page does not lose", async ({
  page,
}) => {
  await page.goto("/lifetime/");
  await country(page).focus();
  await page.keyboard.type("Ice");
  await expect(country(page)).toHaveValue("ISL");
  await page.keyboard.press("Tab");
  await expect(born(page)).toBeFocused();
  await page.keyboard.type("1960");
  await page.keyboard.press("Enter");
  await expect(title(page, "Iceland, for someone born in 1960")).toBeFocused();
  await expect(card(page, FROST).getByRole("heading")).toHaveText("Fewer frost days");
  await expect(card(page, FROST)).toContainText("Not for commercial use");
  await expect(card(page, HOT)).toContainText(
    "None of the 76 years with records here has such a day.",
  );

  // A link within the page does not lose the choice.
  await page.locator("a.skip").press("Enter");
  await expect(page).toHaveURL(/#country=isl&born=1960$/);
  await expect(title(page, "Iceland, for someone born in 1960")).toBeVisible();
});

test("a thin record and a country without one say so in place of a number", async ({ page }) => {
  await page.goto("/lifetime/#country=ken&born=1970");
  await expect(card(page, HOT)).toContainText(
    "Only 5 of your first ten years, 1970–1979, have a value here; a comparison needs 7.",
  );
  await expect(card(page, HOT)).toContainText("Birth years that can be compared here: 1972–2006.");
  await expect(card(page, HOT).locator("svg")).toHaveCount(0);

  await born(page).fill("2010");
  await born(page).press("Enter");
  await expect(page.getByText(/share years with the latest ten, 2016–2025/)).toBeVisible();

  await page.goBack();
  await expect(born(page)).toHaveValue("1970");
  await expect(title(page, "Kenya, for someone born in 1970")).toBeVisible();

  await country(page).selectOption("ATA");
  await show(page).click();
  await expect(page.getByText("Antarctica has no comparison")).toBeVisible();
  await expect(page.locator("[data-result-body]")).not.toContainText("On average");
  await expect(page.locator("[data-result-body] svg")).toHaveCount(0);
});

test("a wrong year is refused in words and leaves the address alone", async ({ page }) => {
  await page.goto("/lifetime/");
  await show(page).click();
  await expect(page.getByText("Choose a country.")).toBeVisible();
  await expect(country(page)).toBeFocused();
  await country(page).selectOption("GRC");
  await born(page).fill("80");
  await born(page).press("Enter");
  await expect(
    page
      .getByRole("alert")
      .getByText("Write the year you were born with four digits, from 1900 to 2025."),
  ).toBeVisible();
  await expect(born(page)).toBeFocused();
  await expect(born(page)).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL(/\/lifetime\/$/);
});

test("the birth year is in no request, script or not", async ({ page, browser, baseURL }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(`${request.url()} ${request.postData() ?? ""}`));
  await page.goto("/lifetime/#country=grc&born=1973");
  await expect(title(page, "Greece, for someone born in 1973")).toBeVisible();
  // Playwright gives the page's own address with its fragment, which browsers do not send.
  expect(asked.map((url) => url.replace(/#.*$/, "")).filter((url) => /1973/.test(url))).toEqual([]);

  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL! });
  const plain = await context.newPage();
  await plain.goto("/lifetime/");
  await expect(plain.locator("noscript p")).toContainText("needs JavaScript");
  await expect(show(plain)).toBeHidden();
  // Nothing in the form has a name, so no browser can send it.
  await expect(plain.locator("[data-lifetime] [name]")).toHaveCount(0);
  await context.close();
});
