// Accessibility and small screens (docs/design/end-to-end-tests.md): axe in both themes,
// no sideways scrolling, and what the keyboard reaches.
import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, mapReady, test } from "./site";

const SCANNED = ["/", "/country/grc/", "/about/", "/data/"];
const EVERY = [
  ...SCANNED,
  "/countries/",
  "/country/wld/",
  "/country/ata/",
  "/methodology/",
  "/privacy/",
  "/404.html",
];
const WIDTHS = [320, 390, 768, 1440];

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  if (path === "/") await mapReady(page);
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

test("no page scrolls sideways, from 320 px up", async ({ page, isMobile }) => {
  test.skip(isMobile, "sets its own widths");
  for (const path of EVERY) {
    await page.setViewportSize({ width: WIDTHS[0]!, height: 800 });
    await page.goto(path);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      const content = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(content, `${path} at ${width} px`).toBeLessThanOrEqual(width);
    }
  }
});

/** Presses Tab through the page; returns the stops with no focus ring or out of sight. */
async function badStops(page: Page): Promise<{ count: number; bad: string[] }> {
  const bad: string[] = [];
  let count = 0;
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
    if (!stop.ringed) bad.push(`${stop.name}: no focus ring`);
    if (!stop.seen) bad.push(`${stop.name}: out of sight`);
  }
  return { count, bad };
}

for (const path of ["/", "/country/grc/", "/data/"]) {
  test(`every Tab stop on ${path} is in sight with a focus ring`, async ({ page }) => {
    await open(page, path);
    const { count, bad } = await badStops(page);
    expect(bad).toEqual([]);
    expect(count).toBeGreaterThan(8);
    expect(count, "the walk came to the page's end").toBeLessThan(150);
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

test("playing steps through the years without animation under reduced motion", async ({ page }) => {
  await open(page, "/?year=2000");
  const year = page.locator("input[name=year]");
  await page.getByRole("button", { name: "Play", exact: true }).press("Enter");
  await expect.poll(async () => Number(await year.inputValue())).toBeGreaterThan(2001);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
