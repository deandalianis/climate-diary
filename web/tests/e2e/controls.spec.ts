// The shared form controls (docs/design/visual-design.md, "Controls"): every dropdown and
// field on the site has the one look, in both themes.
import { expect, mapReady, openControls, openYearMenu, test } from "./site";

const PAGES = [
  "/",
  "/country/grc/",
  "/compare/",
  "/ranking/",
  "/lifetime/",
  "/countries/",
  "/contact/",
  "/el/lifetime/",
];

for (const path of PAGES) {
  test(`the fields on ${path} share one style`, async ({ page }) => {
    await page.goto(path);
    if (path === "/") {
      await mapReady(page);
      await openControls(page);
      await openYearMenu(page);
    }
    const fields = await page.evaluate(() =>
      // The header's search box has its edge and height on the box around it.
      [...document.querySelectorAll("select, textarea, input")]
        .filter((field) => !field.closest("[data-finder]"))
        .filter((field) => !field.matches("[type=hidden], [type=checkbox], [type=range]"))
        .filter((field) => (field as HTMLElement).offsetHeight > 0)
        .map((field) => {
          const style = getComputedStyle(field);
          const select = field.matches("select");
          return {
            name: field.id || field.getAttribute("name") || field.tagName,
            select,
            boxed: field.closest(".boxed") !== null,
            tall: field.matches("textarea"),
            height: (field as HTMLElement).offsetHeight,
            radius: style.borderTopLeftRadius,
            left: style.paddingLeft,
            right: style.paddingRight,
            appearance: style.appearance,
            arrow: style.backgroundImage.startsWith("url("),
          };
        }),
    );
    expect(fields.length, path).toBeGreaterThan(0);
    for (const field of fields) {
      const at = `${field.name} on ${path}`;
      expect(field.radius, at).toBe("10px");
      expect(field.left, at).toBe("12px");
      if (!field.boxed && !field.tall) expect(field.height, at).toBe(44);
      if (field.select) {
        // The site's own arrow, 16 px wide and 12 px from the edge, then 8 px to the words.
        expect(field.appearance, at).toBe("none");
        expect(field.arrow, at).toBe(true);
        expect(field.right, at).toBe("36px");
      }
    }
  });
}
