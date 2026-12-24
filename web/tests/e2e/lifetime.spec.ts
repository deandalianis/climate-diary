// Weather in your lifetime (docs/design/lifetime.md), on desktop and phone. In the sample
// set Greece has all three measurements from 1959, Kenya hot days from 1975 only, Iceland
// no hot days, and Antarctica nothing. Only Greece has towns (townFiles in
// scripts/sample-set.mjs).
import type { Page } from "@playwright/test";
import { expect, test } from "./site";

const country = (page: Page) => page.getByLabel("Country", { exact: true });
const born = (page: Page) => page.getByLabel("Year you were born");
const show = (page: Page) => page.getByRole("button", { name: "Show the change" });
const title = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });
const card = (page: Page, id: string) => page.locator(`[data-measurement="${id}"]`);
const town = (page: Page) => page.getByRole("combobox", { name: "Town (optional)" });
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

test("a town has the record of its nearest station, and the country's is a link away", async ({
  page,
  hasTouch,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await page.goto("/lifetime/");
  await expect(town(page)).toBeHidden();
  await country(page).selectOption("GRC");

  // By another of its names, in another script and without its accent.
  await town(page).fill("δειγματ");
  const option = page.getByRole("option", { name: "Δειγματόπολη Sampleton, North Sample" });
  await expect(option).toHaveAttribute("aria-selected", "true");
  if (hasTouch) await option.tap();
  else await option.click();
  await expect(town(page)).toHaveValue("Sampleton, North Sample");
  await expect(page.getByRole("listbox", { name: "Towns" })).toBeHidden();
  expect(asked.filter((path) => path.includes("/town-stations/"))).toEqual([]);

  await born(page).fill("1983");
  if (hasTouch) await show(page).tap();
  else await show(page).click();
  await expect(title(page, "Sampleton, Greece, for someone born in 1983")).toBeFocused();
  await expect(page).toHaveURL(/#country=grc&town=101&born=1983$/);
  const body = page.locator("[data-result-body]");
  await expect(body).toContainText("one weather station near the town");
  await expect(body).toContainText("The cards come from different stations.");
  const hot = card(page, HOT);
  await expect(hot).toContainText("Station: SAMPLETON AIRPORT");
  await expect(hot).toContainText("4 km from the town");
  await expect(hot).toContainText("Record: 1975–2025, 51 years with a value");
  await expect(hot).not.toContainText("Not for commercial use");
  await expect(card(page, RAIN)).toContainText("Station: BORDER SAMPLE, in Chad");
  await expect(card(page, RAIN)).toContainText("Not for commercial use");

  // Only the country's files, from this site, and neither the town nor the year in a request.
  const data = asked.filter((path) => path.startsWith("/files/") || /town/.test(path));
  expect(data.every((path) => /\/(lifetime\/|towns\/|town-stations\/)grc/i.test(path))).toBe(true);
  expect(asked.filter((path) => /101|1983|sampleton/i.test(path))).toEqual([]);

  await page.reload();
  await expect(town(page)).toHaveValue("Sampleton, North Sample");
  await expect(hot).toContainText("SAMPLETON AIRPORT");
  await body.getByRole("link", { name: /average of the weather stations of Greece/ }).click();
  await expect(title(page, "Greece, for someone born in 1983")).toBeFocused();
  await expect(town(page)).toHaveValue("");
});

test("a town without a station says so, and an unclear name is not guessed", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await page.goto("/lifetime/#country=grc&town=105&born=1980");
  // The same file as for a town with a station, so the host cannot tell which it was.
  await expect.poll(() => asked.filter((path) => path.endsWith("/GRC/1.json"))).toHaveLength(1);
  await expect(title(page, "Farbury, Greece, for someone born in 1980")).toBeVisible();
  await expect(page.getByText(/^No weather station can answer for Farbury\./)).toBeVisible();
  await expect(page.locator("[data-result-body] article")).toHaveCount(0);

  await town(page).fill("Twinham");
  await expect(page.locator("[data-town-popup]").getByRole("option")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await show(page).click();
  await expect(page.getByText("Several towns are called “Twinham”.")).toBeVisible();
  await expect(town(page)).toBeFocused();

  // The keyboard alone: the second Twinham, then its year.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(town(page)).toHaveValue("Twinham, South Sample, near Port Example");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(title(page, "Twinham, Greece, for someone born in 1980")).toBeFocused();
  await expect(page).toHaveURL(/town=104/);

  await town(page).fill("Nowhere");
  await expect(page.locator("[data-town-popup]")).toContainText("No town in the list");
  await show(page).click();
  await expect(page.getByText("“Nowhere” is not in the list of towns.")).toBeVisible();

  await country(page).selectOption("KEN");
  await expect(town(page)).toBeHidden();
  await expect(page.getByText(/No weather station can answer for a town in Kenya/)).toBeVisible();

  await page.goto("/lifetime/#country=grc&town=999&born=1980");
  await expect(page.getByText("The town in this address is not in the list.")).toBeVisible();
});

/** Holds the list of Greece's towns until the function it gives is called. */
async function holdTowns(page: Page): Promise<() => void> {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/towns/GRC.json", async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

test("a slow list of towns fills no field that has changed since", async ({ page }) => {
  const release = await holdTowns(page);
  await page.goto("/lifetime/");
  await country(page).selectOption("GRC");
  await born(page).fill("1983");
  await town(page).fill("Sampleton");
  const popup = page.locator("[data-town-popup]");
  await expect(popup).toContainText("Loading the towns");
  await town(page).press("Enter"); // waits for the list
  await country(page).selectOption("KEN");
  await country(page).selectOption("GRC");
  await town(page).fill("Port");
  const list = page.waitForResponse("**/towns/GRC.json");
  release();
  await list;
  await expect(popup.getByRole("option")).toHaveText(["Port Example South Sample"]);
  await expect(town(page)).toHaveValue("Port");
  await expect(page.locator("[data-result]")).toBeHidden();
  await expect(page).toHaveURL(/\/lifetime\/$/);
});

test("a slow list of towns does not undo what was typed over an address", async ({ page }) => {
  const release = await holdTowns(page);
  await page.goto("/lifetime/#country=grc&town=101&born=1983");
  await town(page).fill("Port");
  const list = page.waitForResponse("**/towns/GRC.json");
  release();
  await list;
  await expect(page.locator("[data-town-popup]").getByRole("option")).toHaveCount(1);
  await expect(town(page)).toHaveValue("Port");
  await expect(page.locator("[data-result]")).toBeHidden();
});

test("leaving the field while the towns load leaves no list open", async ({ page }) => {
  await holdTowns(page);
  await page.goto("/lifetime/");
  await country(page).selectOption("GRC");
  await town(page).fill("Sampleton");
  await born(page).focus();
  await page.waitForTimeout(400); // past the delay after which the list says it is loading
  await expect(page.locator("[data-town-popup]")).toBeHidden();
});

test("a list of towns that fails says so, and the country still answers", async ({ page }) => {
  await page.route("**/towns/GRC.json", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "cut o" }),
  );
  await page.goto("/lifetime/");
  await country(page).selectOption("GRC");
  await town(page).fill("Sampleton");
  await expect(page.getByText("The towns could not be loaded.")).toBeVisible();
  await expect(page.locator("[data-town-popup]")).toBeHidden();
  await town(page).fill("");
  await born(page).fill("1983");
  await born(page).press("Enter");
  await expect(title(page, "Greece, for someone born in 1983")).toBeFocused();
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
