// Accessibility and small screens (docs/design/end-to-end-tests.md): axe in both themes,
// no sideways scrolling, and what the keyboard reaches.
import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, mapReady, test } from "./site";

// With the weather stations on the map and in the country's list.
const LIFETIME = "/lifetime/#country=grc&born=1970";
const COMPARE = "/compare/?m=temperature.mean&places=grc,xue,wld,ken,isl";
const SCANNED = [
  "/?stations=1",
  "/country/grc/#stations",
  LIFETIME,
  COMPARE,
  "/ranking/",
  "/country/xue/",
  // Fires: values (Greece above), none recorded, and no data. Iceland also has glaciers.
  "/country/isl/",
  "/country/ken/",
  "/glacier/9001/",
  "/about/",
  "/data/",
  "/use-with-ai/",
  "/contact/",
  // The same parts in longer words.
  "/el/country/grc/",
];
const EVERY = [
  ...SCANNED,
  "/countries/",
  "/country/wld/",
  "/country/ata/",
  "/country/niu/",
  "/country/tcd/",
  "/glacier/9002/",
  "/methodology/",
  "/privacy/",
  "/contact/sent/",
  "/404.html",
  ...["/fr", "/el"].flatMap((language) =>
    [
      "/",
      "/countries/",
      "/country/isl/",
      "/methodology/",
      "/compare/",
      "/lifetime/",
      "/use-with-ai/",
    ].map((path) => language + path),
  ),
];
const WIDTHS = [320, 390, 768, 1024, 1440];

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  if (path === "/" || path.startsWith("/?")) await mapReady(page);
  if (path.endsWith("#stations"))
    await expect(page.locator("[data-stations-rows] tr")).not.toHaveCount(0);
  if (path === LIFETIME) await expect(page.locator("[data-result] article")).toHaveCount(3);
  if (path === COMPARE) await expect(page.locator("[data-result] figure")).toHaveCount(1);
}

/** The serious and critical issues axe finds, in a form that reads well in a failure. */
async function issues(page: Page, rules?: string[]): Promise<string[]> {
  const axe = new AxeBuilder({ page });
  const { violations } = await (rules ? axe.withRules(rules) : axe).analyze();
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

for (const path of SCANNED) {
  test(`axe finds no serious issue on ${path}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, path);
    // What is folded away counts too: tables, terms, the embed snippet.
    await page.evaluate(async () => {
      for (const details of document.querySelectorAll("details")) details.open = true;
      // The page marks the tables that scroll once they have a size, two frames on.
      for (let i = 0; i < 4; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(await issues(page), "day theme").toEqual([]);
    await page.emulateMedia({ colorScheme: "dark" });
    // The themes differ in colour alone.
    expect(await issues(page, ["color-contrast"]), "night theme").toEqual([]);
  });
}

for (const path of EVERY) {
  test(`${path} does not scroll sideways, from 320 px up`, async ({ page, isMobile }) => {
    test.skip(isMobile, "sets its own widths");
    await page.setViewportSize({ width: WIDTHS[0]!, height: 800 });
    // With what a page fills in later, such as the list of stations.
    await open(page, path);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      const content = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(content, `${path} at ${width} px`).toBeLessThanOrEqual(width);
    }
  });
}

test("the hidden words of a wide table do not widen the page", async ({ page, isMobile }) => {
  test.skip(isMobile, "sets its own width");
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/country/isl/");
  await page.locator("[data-stations-open]").click();
  await page.locator("[data-stations-measurement]").selectOption("precipitation.total");
  // They say that a value is restricted, in the column that starts out of sight.
  await expect(page.locator("[data-stations-rows] .visually-hidden")).not.toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("the header holds all its parts, either side of its breakpoints", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "sets its own widths");
  for (const path of ["/", "/countries/", "/methodology/", "/fr/countries/", "/el/countries/"]) {
    await open(page, path);
    await page.evaluate(() => document.fonts.ready);
    // The widest header is the one with every page a set can have.
    await expect(page.locator(".nav-wide li")).toHaveCount(8);
    for (const width of [1023, 1024, 1025, 1151, 1152, 1153, 1280, 1440]) {
      await page.setViewportSize({ width, height: 500 });
      const parts = await page.evaluate(() =>
        [".brand", ".nav-wide", ".tools", ".theme-wide button", ".menu-button"].flatMap((part) => {
          const box = document.querySelector(`.site-header ${part}`)!.getBoundingClientRect();
          return box.width > 0 ? [{ part, left: box.left, right: box.right }] : [];
        }),
      );
      const at = `${path} at ${width} px`;
      const names = parts.map(({ part }) => part);
      expect(names, at).toEqual(
        width < 1152
          ? [".brand", ".tools", ".menu-button"]
          : [".brand", ".nav-wide", ".tools", ".theme-wide button"],
      );
      for (const { part, right } of parts) {
        expect(right, `${part} on ${at}`).toBeLessThanOrEqual(width);
      }
      // Room to spare beside the pages: fonts are not as wide everywhere, and a scrollbar,
      // which this browser does not show, takes 17 px on Windows.
      if (width >= 1152) {
        const [, nav, tools] = parts;
        expect(tools!.left - nav!.right, at).toBeGreaterThanOrEqual(32);
      }
    }
  }
});

/** Presses Tab through the page; returns the stops with no focus ring or out of sight. */
async function badStops(page: Page): Promise<{ count: number; last: string; bad: string[] }> {
  const bad: string[] = [];
  let count = 0;
  let last = "";
  for (; count < 150; count++) {
    await page.keyboard.press("Tab");
    // One frame, for scripts that scroll what was focused into view.
    const stop = await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const element = document.activeElement;
      if (!element || element === document.body || element.hasAttribute("data-seen")) return null;
      element.setAttribute("data-seen", "");
      // A field's ring may be drawn by the box around it.
      let ringed = false;
      for (let e: Element | null = element, up = 0; e && up < 3; e = e.parentElement, up++) {
        const { outlineStyle, outlineWidth } = getComputedStyle(e);
        ringed ||= outlineStyle !== "none" && parseFloat(outlineWidth) >= 2;
      }
      const { left, top, width, height } = element.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      const seen = !!hit && (element.contains(hit) || hit.contains(element));
      const name = element.getAttribute("aria-label") ?? element.textContent ?? "";
      return { ringed, seen, name: `${element.tagName} ${name.trim().slice(0, 40)}` };
    });
    if (!stop) break;
    last = stop.name;
    if (!stop.ringed) bad.push(`${stop.name}: no focus ring`);
    if (!stop.seen) bad.push(`${stop.name}: out of sight`);
  }
  return { count, last, bad };
}

for (const path of ["/", "/country/grc/", LIFETIME, "/data/", "/contact/"]) {
  test(`every Tab stop on ${path} is in sight with a focus ring`, async ({ page }) => {
    await open(page, path);
    const { count, last, bad } = await badStops(page);
    expect(bad).toEqual([]);
    expect(count).toBeGreaterThan(8);
    // The footer's last link: no stop before it held the keyboard. The home has no footer.
    if (path !== "/") expect(last).toBe("A Code on GitHub");
  });
}

test("a table is a Tab stop only while it scrolls", async ({ page, isMobile }) => {
  await page.goto("/country/grc/");
  const latest = page.locator("#latest .table-wrap");
  if (!isMobile) {
    await expect(latest).not.toHaveAttribute("tabindex");
    await page.setViewportSize({ width: 390, height: 800 });
  }
  const table = page.getByRole("group", { name: "Latest values" });
  await expect(table).toHaveAttribute("tabindex", "0");
  await table.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => table.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
});

test("the embed snippet is selected when the keyboard reaches it", async ({ page }) => {
  await page.goto("/country/grc/");
  await page.getByText("Embed on your site").press("Enter");
  await page.keyboard.press("Tab");
  const snippet = page.getByRole("group", { name: "HTML to embed" });
  await expect(snippet).toBeFocused();
  const selected = await page.evaluate(() => getSelection()?.toString().trim());
  expect(selected).toBe((await snippet.textContent())?.trim());
});

test("playing steps through the years without animation under reduced motion", async ({ page }) => {
  await open(page, "/?year=2000");
  const year = page.locator("input[name=year]");
  await page.getByRole("button", { name: "Play", exact: true }).press("Enter");
  await expect.poll(async () => Number(await year.inputValue())).toBeGreaterThan(2001);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
