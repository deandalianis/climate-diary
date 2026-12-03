// Find a country on the home page (docs/design/world-map.md, "A searched country"): the globe
// takes the choice over, turns to the country and shows its card, on a desktop and a phone.
import type { Page } from "@playwright/test";
import { expect, ICELAND, mapCanvas, openMap, position, test, tooltip, tooltipText } from "./site";

const box = (page: Page) => page.getByRole("combobox", { name: "Find a country" });
const button = (page: Page) => tooltip(page).getByRole("link", { name: "Open Iceland's diary" });

/** Chooses the first result for a text: with the keyboard, or tapped on a touch screen. */
async function find(page: Page, text: string, hasTouch: boolean): Promise<void> {
  if (hasTouch) await page.getByRole("button", { name: "Find a country" }).tap();
  else await page.keyboard.press("/");
  await box(page).fill(text);
  if (hasTouch) await page.getByRole("listbox").getByRole("option").first().tap();
  else await box(page).press("Enter");
}

/** How far Iceland is from the middle of the map's width; null where it cannot be seen. */
async function offCentre(page: Page): Promise<number> {
  const at = await position(page, ICELAND);
  const width = (await mapCanvas(page).boundingBox())!.width;
  return Math.abs(at.x - width / 2);
}

test("the globe turns to a found country and offers its page", async ({ page, hasTouch }) => {
  await openMap(page);
  const before = await offCentre(page);
  await find(page, "icel", hasTouch);

  await expect(page).toHaveURL((url) => url.pathname === "/" && url.search === "?country=isl");
  await expect(tooltipText(page)).toContainText("Iceland,");
  await expect(button(page)).toBeFocused();
  await expect(page.locator("#find-input, [data-finder] [role=combobox]")).toHaveValue("");
  // The country's middle, not the point asked about, comes to the centre.
  const found = await offCentre(page);
  expect(found).toBeLessThan(before / 3);

  // Moved away with the arrows, the same choice turns back to it.
  await mapCanvas(page).locator("canvas").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await expect.poll(() => offCentre(page)).toBeGreaterThan(found + 50);
  await find(page, "icel", hasTouch);
  await expect(button(page)).toBeFocused();
  await expect.poll(() => offCentre(page)).toBeLessThan(found + 5);

  if (hasTouch) await button(page).tap();
  else await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/country\/isl\/$/);
});

test("a mouse crosses the map to the found country's button", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "there is no mouse on a phone");
  await openMap(page);
  await page.getByRole("combobox", { name: "Find a country" }).click();
  await box(page).fill("icel");
  await page.getByRole("listbox").getByRole("option").first().click();
  await expect(button(page)).toBeVisible();
  // From the far corner, over other countries and the sea, in small steps.
  await page.mouse.move(1100, 650);
  const target = (await button(page).boundingBox())!;
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 15 });
  await expect(tooltipText(page)).toContainText("Iceland,");
  await button(page).click();
  await expect(page).toHaveURL(/\/country\/isl\/$/);
});

test("a choice the map cannot show opens its page", async ({ page, hasTouch }) => {
  await openMap(page);
  await find(page, "world", hasTouch);
  await expect(page).toHaveURL(/\/country\/wld\/$/);
});

test("without a drawn map a found country opens its page", async ({ page, hasTouch }) => {
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await page.goto("/");
  await expect(page.locator("[data-map-status]")).toContainText("needs WebGL");
  await find(page, "icel", hasTouch);
  await expect(page).toHaveURL(/\/country\/isl\/$/);
});
