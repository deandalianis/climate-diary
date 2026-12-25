// The shared form controls (docs/design/visual-design.md, "Controls"): every dropdown and
// field a page shows has the one look, in both themes.
import type { Page } from "@playwright/test";
import { expect, mapReady, openControls, openYearMenu, test } from "./site";

const PAGES = [
  "/",
  "/country/grc/",
  "/compare/",
  "/ranking/",
  "/lifetime/",
  "/countries/",
  "/contact/",
  "/fr/lifetime/",
  "/el/lifetime/",
];

/** The visible fields but the header's search box, whose edge is on the box around it. */
const fieldsOf = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "var(--control)";
    document.body.append(probe);
    const edge = getComputedStyle(probe).color;
    probe.remove();
    const OTHER = "[type=hidden], [type=checkbox], [type=radio], [type=range]";
    return [...document.querySelectorAll<HTMLElement>("select, textarea, input")]
      .filter((field) => !field.matches(OTHER) && !field.closest("[data-finder]"))
      .filter((field) => field.checkVisibility() && field.offsetHeight > 1)
      .map((field) => {
        const style = getComputedStyle(field);
        return {
          name: field.id || field.getAttribute("name") || field.outerHTML.slice(0, 60),
          select: field.matches("select"),
          free: field.matches("textarea, .boxed select"),
          height: field.offsetHeight,
          look: {
            radius: style.borderTopLeftRadius,
            width: style.borderTopWidth,
            edge: style.borderTopColor === edge,
            left: style.paddingLeft,
          },
          arrow: {
            appearance: style.appearance,
            drawn: style.backgroundImage.startsWith("url("),
            room: style.paddingRight,
          },
        };
      });
  });

for (const path of PAGES) {
  test(`the fields on ${path} share one style`, async ({ page }) => {
    await page.goto(path);
    if (path === "/") {
      await mapReady(page);
      await openControls(page);
      await openYearMenu(page);
    }
    if (path.startsWith("/country/")) {
      await page.locator("[data-stations-open]").click();
      await expect(page.locator("[data-stations-filter]")).toBeVisible();
    }
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const fields = await fieldsOf(page);
      expect(fields.length, path).toBeGreaterThan(0);
      for (const field of fields) {
        const at = `${field.name} on ${path}, ${colorScheme}`;
        expect(field.look, at).toEqual({ radius: "10px", width: "1px", edge: true, left: "12px" });
        if (!field.free) expect(field.height, at).toBe(44);
        // The site's own arrow, 16 px wide and 12 px from the edge, then 8 px to the words.
        if (field.select)
          expect(field.arrow, at).toEqual({ appearance: "none", drawn: true, room: "36px" });
      }
    }
  });
}

test("the lifetime fields and button stand in line in every language", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "sets its own width");
  await page.setViewportSize({ width: 1024, height: 800 });
  for (const path of ["/lifetime/", "/fr/lifetime/", "/el/lifetime/"]) {
    await page.goto(`${path}#country=grc&born=1970`);
    await expect(page.locator(".lifetime .town input")).toBeVisible();
    const tops = await page
      .locator(".lifetime .row :is(select, input, .button)")
      .evaluateAll((all) =>
        all
          .filter((part) => part.checkVisibility())
          .map((part) => Math.round(part.getBoundingClientRect().top)),
      );
    expect(tops.length, path).toBe(4);
    expect(new Set(tops).size, `${path}: ${tops.join(", ")}`).toBe(1);
  }
});

test("the map's large year keeps its width from year to year", async ({ page }) => {
  await page.goto("/");
  await mapReady(page);
  const widths = await page.locator("[data-big-year]").evaluate((figure) =>
    ["2000", "2011"].map((year) => {
      figure.textContent = year;
      return figure.getBoundingClientRect().width;
    }),
  );
  expect(widths[0]).toBeGreaterThan(0);
  expect(widths[1]).toBeCloseTo(widths[0]!, 1);
});

test("the section bar fades its links and never its background", async ({ page, isMobile }) => {
  test.skip(isMobile, "sets its own width");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/country/grc/");
  const list = page.locator("[data-section-list]");
  await expect(list).toHaveAttribute("data-more", "after");
  await expect(list).not.toHaveCSS("mask-image", "none");
  await expect(page.locator("[data-section-bar]")).toHaveCSS("mask-image", "none");
});
