// Find a country in the header (docs/design/site-shell.md, "Find a country"), on a desktop
// and on a phone.
import type { Page } from "@playwright/test";
import { expect, test } from "./site";

const box = (page: Page) => page.getByRole("combobox", { name: "Find a country" });
const options = (page: Page) => page.getByRole("listbox").getByRole("option");
const said = (page: Page) => page.locator("[data-finder] [role=status]");

/** Opens the search as a visitor without a keyboard shortcut does. */
async function openSearch(page: Page, hasTouch: boolean): Promise<void> {
  if (hasTouch) await page.getByRole("button", { name: "Find a country" }).tap();
  else await box(page).click();
  await expect(box(page)).toBeFocused();
}

test("finds a country with the keyboard and opens its page", async ({ page }) => {
  await page.goto("/about/");
  await expect(page.locator("[data-finder][data-ready]")).toHaveCount(1);
  await page.keyboard.press("/");
  await expect(box(page)).toBeFocused();
  await expect(box(page)).toHaveValue("");

  await page.keyboard.type("ke");
  await expect(box(page)).toHaveAttribute("aria-expanded", "true");
  await expect(options(page).first()).toHaveText("Kenya KEN");
  await expect(options(page).first()).toHaveAttribute("aria-selected", "true");
  await expect(said(page)).toHaveText(/^\d+ match(es)?\.$/);

  // A slash in the box is only a slash.
  await page.keyboard.type("/");
  await expect(box(page)).toHaveValue("ke/");
  await expect(said(page)).toHaveText("Nothing matches.");
  await expect(box(page)).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Backspace");

  // Escape closes the list, then empties the box.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(box(page)).toHaveValue("ke");
  await page.keyboard.press("Escape");
  await expect(box(page)).toHaveValue("");

  // The arrows move through the list, round at the ends.
  await page.keyboard.press("ArrowDown");
  const active = () => box(page).getAttribute("aria-activedescendant");
  expect(await active()).toBe(await options(page).first().getAttribute("id"));
  await page.keyboard.press("ArrowUp");
  expect(await active()).toBe(await options(page).last().getAttribute("id"));

  await box(page).fill("kenya");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/country\/ken\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Kenya" })).toBeVisible();
});

test("a result is chosen with a press, and a page may take the choice over", async ({
  page,
  hasTouch,
}) => {
  await page.goto("/about/");
  await page.evaluate(() =>
    document.addEventListener("climate-diary:find-country", (event) => {
      event.preventDefault();
      document.body.dataset["found"] = (event as CustomEvent<{ code: string }>).detail.code;
    }),
  );
  await openSearch(page, hasTouch);
  await box(page).fill("icel");
  await options(page).first().click();
  await expect(page.locator("body")).toHaveAttribute("data-found", "ISL");
  await expect(page.getByRole("listbox")).toBeHidden();
  expect(new URL(page.url()).pathname).toBe("/about/");

  await page.reload();
  await openSearch(page, hasTouch);
  await box(page).fill("icel");
  await options(page).first().click();
  await expect(page).toHaveURL(/\/country\/isl\/$/);
});

test.describe("on a phone", () => {
  test.skip(({ hasTouch }) => !hasTouch, "the opener shows below 1024 px");

  test("the button opens the search over the header, and closing gives focus back", async ({
    page,
  }) => {
    await page.goto("/about/");
    const opener = page.getByRole("button", { name: "Find a country" });
    await expect(box(page)).toBeHidden();
    await opener.tap();
    await expect(box(page)).toBeFocused();
    const width = page.viewportSize()!.width;
    const header = await page.locator("[data-finder] [role=search]").boundingBox();
    expect(header).toMatchObject({ x: 0, y: 0, width });
    await box(page).fill("gr");
    const list = (await page.getByRole("listbox").boundingBox())!;
    expect(list.x).toBeGreaterThanOrEqual(0);
    expect(list.x + list.width).toBeLessThanOrEqual(width);

    await page.getByRole("button", { name: "Close search" }).tap();
    await expect(box(page)).toBeHidden();
    await expect(opener).toBeFocused();

    // A tap elsewhere closes it too.
    await opener.tap();
    await page.getByRole("heading", { level: 1 }).tap();
    await expect(box(page)).toBeHidden();
  });
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("Find a country is a link to the Countries page", async ({ page }) => {
    await page.goto("/about/");
    await page.getByRole("link", { name: "Find a country" }).click();
    await expect(page).toHaveURL(/\/countries\/$/);
  });
});

test("the third Escape closes the search and lets go of the keyboard", async ({
  page,
  hasTouch,
}) => {
  await page.goto("/about/");
  await expect(page.locator("[data-finder][data-ready]")).toHaveCount(1);
  // With nothing focused before, the box must not keep the focus.
  await page.keyboard.press("/");
  await expect(box(page)).toBeFocused();
  await page.keyboard.press("Escape");
  if (hasTouch) await expect(page.getByRole("button", { name: "Find a country" })).toBeFocused();
  else await expect(box(page)).not.toBeFocused();

  // From a link, Escape goes back to it.
  const link = page.getByRole("main").getByRole("link").first();
  await link.focus();
  await page.keyboard.press("/");
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
});

test("Tab leaves an open list that scrolls, which takes no focus", async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 260 });
  await page.goto("/about/");
  await expect(page.locator("[data-finder][data-ready]")).toHaveCount(1);
  await page.keyboard.press("/");
  await page.keyboard.press("ArrowDown");
  // By id: a closed list is no longer in the accessibility tree.
  const list = page.locator("#find-list");
  expect(await list.evaluate((ul) => ul.scrollHeight > ul.clientHeight)).toBe(true);
  await page.keyboard.press("Tab");
  await expect(list).not.toBeFocused();
  // On a phone the close button comes next, still inside the search; then out.
  if (await page.getByRole("button", { name: "Close search" }).isVisible())
    await page.keyboard.press("Tab");
  await expect(list).toBeHidden();
});
