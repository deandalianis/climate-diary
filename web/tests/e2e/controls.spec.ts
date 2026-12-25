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

const ARROWS: Record<string, [string, string]> = {
  "/country/grc/": ["Scroll the sections left", "Scroll the sections right"],
  "/fr/country/grc/": [
    "Faire défiler les rubriques vers la gauche",
    "Faire défiler les rubriques vers la droite",
  ],
  "/el/country/grc/": ["Κύλιση των ενοτήτων προς τα αριστερά", "Κύλιση των ενοτήτων προς τα δεξιά"],
};

for (const [path, [before, after]] of Object.entries(ARROWS)) {
  test(`the section bar of ${path} scrolls with its arrows`, async ({ page }) => {
    await page.goto(path);
    const list = page.locator("[data-section-list]");
    const left = page.getByRole("button", { name: before });
    const right = page.getByRole("button", { name: after });
    await expect(right).toBeVisible();
    await expect(left).toBeHidden();
    // One step of its own, and nothing more: what is shown less 4rem at both sides.
    const step = await list.evaluate((el) =>
      Math.min(Math.max(el.clientWidth - 128, el.clientWidth / 2), el.scrollWidth - el.clientWidth),
    );
    await right.click();
    await expect(left).toBeVisible();
    const moved = await list.evaluate((el) => el.scrollLeft);
    expect(Math.abs(moved - step)).toBeLessThan(2);
    // To the far end, where only the arrow back is left.
    while (await right.isVisible()) {
      const from = await list.evaluate((el) => el.scrollLeft);
      await right.click();
      await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBeGreaterThan(from);
      // The arrows follow with the scroll event, in the next frame.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
    }
    await expect(list).toHaveAttribute("data-more", "before");
    await expect(list.locator("a").last()).toBeInViewport({ ratio: 0.99 });
    await left.click();
    await expect(right).toBeVisible();
    const widths = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    expect(widths[0]).toBe(widths[1]);
  });
}

test("the section bar brings a link the keyboard reaches clear of its arrows", async ({ page }) => {
  await page.goto("/country/grc/");
  const list = page.locator("[data-section-list]");
  await expect(page.locator("[data-section-arrow='after']")).toBeVisible();
  const links = list.locator("a");
  await links.first().focus();
  const count = await links.count();
  for (let i = 1; i < count; i++) {
    await page.keyboard.press("Tab");
    await expect(links.nth(i)).toBeFocused();
    const room = await links.nth(i).evaluate((link) => {
      const box = link.closest("ul")!.getBoundingClientRect();
      const own = link.getBoundingClientRect();
      return { start: own.left - box.left, end: box.right - own.right };
    });
    // Clear of the arrow, 2.5rem wide, at the start, and at the end while there is more.
    expect(room.start).toBeGreaterThanOrEqual(39);
    if (i < count - 1) expect(room.end).toBeGreaterThanOrEqual(39);
  }
});

test("the section bar has no arrows when all its links fit", async ({ page, isMobile }) => {
  test.skip(isMobile, "sets its own width");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/country/grc/");
  const arrows = page.locator("[data-section-arrow]");
  await expect(arrows.last()).toBeVisible();
  // The sample's list is too long for any window: keep two of its links.
  await page.locator("[data-section-list] li:nth-child(n + 3)").evaluateAll((items) => {
    for (const item of items) item.remove();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(arrows.first()).toBeHidden();
  await expect(arrows.last()).toBeHidden();
  await expect(page.locator("[data-section-list]")).not.toHaveAttribute("data-more");
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the section bar scrolls and has no arrows", async ({ page }) => {
    await page.goto("/country/grc/");
    await expect(page.locator("[data-section-arrow]").first()).toBeHidden();
    await expect(page.locator("[data-section-arrow]").last()).toBeHidden();
    const list = page.locator("[data-section-list]");
    await expect(list).toHaveCSS("overflow-x", "auto");
    await expect(list).toHaveCSS("scrollbar-width", "thin");
    await list.scrollIntoViewIfNeeded();
    await list.evaluate((el) => (el.scrollLeft = el.scrollWidth));
    await expect(list.locator("a").last()).toBeInViewport({ ratio: 0.99 });
  });
});
