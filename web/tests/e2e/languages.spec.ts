// A journey in French and one in Greek (docs/design/translations.md), for the texts that only
// scripts write: the map's card, a comparison, a country page's readout and its new period.
import type { Page } from "@playwright/test";
import { expect, KENYA, openMap, pointAt, test, tooltip, tooltipText } from "./site";

/** In the middle of the map, and a country the sample set has no page for. */
const CONGO = { lon: 24, lat: -3 };

const WORDS = {
  fr: {
    kenya: /^Kenya, 2025\u00a0: .*\d,\d/,
    places: "Pays ou région",
    add: "Ajouter",
    comparison: "Température moyenne\u00a0: Grèce, Kenya",
    greece: "Grèce",
    against: "Par rapport à",
    axis: "°C par rapport à 1961–1990",
    stations: /^Stations ayant mesuré .*, dont \d+ avec une valeur en \d{4}/,
    redrawn: "La page est tracée par rapport à 1961–1990.",
    readout: /^\d{4}\u00a0: .*\d,\d/,
  },
  el: {
    kenya: /^Κένυα, 2025: .*\d,\d/,
    places: "Χώρα ή περιοχή",
    add: "Προσθήκη",
    comparison: "Μέση θερμοκρασία: Ελλάδα, Κένυα",
    greece: "Ελλάδα",
    against: "Σε σχέση με",
    axis: "°C σε σχέση με 1961–1990",
    stations: /^Από τους \d+ σταθμούς που έχουν μετρήσει/,
    redrawn: "Η σελίδα σχεδιάστηκε σε σχέση με 1961–1990.",
    readout: /^\d{4}: .*\d,\d/,
  },
} as const;

/** What went wrong in the page's scripts: a missing message throws. */
function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

for (const locale of ["fr", "el"] as const) {
  const words = WORDS[locale];

  test(`the map, a comparison and a country page in ${locale}`, async ({ page, hasTouch }) => {
    const errors = errorsOf(page);
    const press = (target: ReturnType<Page["locator"]>) =>
      hasTouch ? target.tap() : target.click();

    await openMap(page, `/${locale}/`);
    await pointAt(page, KENYA, hasTouch);
    await expect(tooltipText(page)).toHaveText(words.kenya);
    await expect(tooltip(page).getByRole("link")).toHaveAttribute(
      "href",
      `/${locale}/country/ken/`,
    );

    // A country without a page has no name in what the page carries.
    if (!hasTouch) {
      await pointAt(page, CONGO, hasTouch);
      await expect(page.locator("[data-card-name]")).toHaveText("COD");
    }

    await page.goto(`/${locale}/compare/?m=temperature.mean&places=grc`);
    await page.getByLabel(words.places, { exact: true }).selectOption("KEN");
    await press(page.getByRole("button", { name: words.add, exact: true }));
    await expect(page.locator("[data-result] h2")).toHaveText(words.comparison);

    await page.goto(`/${locale}/country/grc/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(words.greece);
    const chart = page.locator('figure[data-chart-id="temperature.mean"]');
    await chart.scrollIntoViewIfNeeded();
    const drawing = chart.locator("svg:visible").first();
    if (hasTouch) await drawing.tap();
    else await drawing.hover();
    await expect(chart.locator(".chart-readout")).toHaveText(words.readout);
    await page.getByRole("combobox", { name: words.against }).selectOption("1961-1990");
    await expect(chart.locator(".chart-axis")).toHaveText(words.axis);
    await expect(page.getByRole("status").filter({ hasText: "1961–1990" })).toHaveText(
      words.redrawn,
    );

    // Its list of stations, whose words the page fetches only now.
    const wordFiles: string[] = [];
    page.on("request", (request) => {
      if (/\/words\//.test(request.url())) wordFiles.push(request.url());
    });
    await page.goto(`/${locale}/country/ken/`);
    expect(wordFiles).toEqual([]);
    await press(page.locator("[data-stations-open]"));
    await expect(page.locator("[data-stations-status]")).toHaveText(words.stations);
    expect(wordFiles).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test(`the language switch keeps the page and its choice, from ${locale}`, async ({
    page,
    hasTouch,
  }) => {
    const press = (target: ReturnType<Page["locator"]>) =>
      hasTouch ? target.tap() : target.click();
    await page.goto(`/${locale}/country/grc/?ref=1961-1990`);
    // On a phone the languages are written out in the menu.
    await press(
      page.locator("[popovertarget=site-menu]:visible, [data-languages] summary:visible"),
    );
    const link = page.locator('a[hreflang="en"]:visible');
    await expect(link).toHaveText("English");
    await press(link);
    await expect(page).toHaveURL(/\/\/[^/]+\/country\/grc\/\?ref=1961-1990$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Greece");
  });
}

test("a chart's readout names the year and its values in English", async ({ page, hasTouch }) => {
  const errors = errorsOf(page);
  await page.goto("/country/grc/");
  const chart = page.locator('figure[data-chart-id="temperature.mean"]');
  await chart.scrollIntoViewIfNeeded();
  const drawing = chart.locator("svg:visible").first();
  if (hasTouch) await drawing.tap();
  else await drawing.hover();
  await expect(chart.locator(".chart-readout")).toHaveText(/^\d{4}: .*\d\.\d/);
  expect(errors).toEqual([]);
});
