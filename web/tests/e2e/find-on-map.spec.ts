// Find a country on the home page (docs/design/world-map.md, "A searched country"): the globe
// takes the choice over, turns to the country and shows its card, on a desktop and a phone.
import type { Page } from "@playwright/test";
import { SPIN_REST_MS } from "../../src/lib/map/spin";
import {
  expect,
  ICELAND,
  mapCanvas,
  openControls,
  openMap,
  position,
  test,
  tooltip,
  tooltipText,
} from "./site";

/** Places on the globe around Iceland, once it has been turned to. */
const GREENLAND = { lon: -42, lat: 72 };
const SEA = { lon: -30, lat: 58 };

const box = (page: Page) => page.locator("[data-finder] [role=combobox]");
const button = (page: Page) => tooltip(page).getByRole("link", { name: "Open Iceland's diary" });
const cardName = (page: Page) => page.locator("[data-card-name]");

/** Chooses the first result for a text: with the keyboard, or tapped on a touch screen. */
async function find(page: Page, text: string, hasTouch: boolean): Promise<void> {
  if (hasTouch) await page.getByRole("button", { name: "Find a country" }).tap();
  else await page.keyboard.press("/");
  await box(page).fill(text);
  if (hasTouch) await page.getByRole("listbox").getByRole("option").first().tap();
  else await box(page).press("Enter");
}

/** How far Iceland is from the middle of the map's width. */
async function offCentre(page: Page): Promise<number> {
  const at = await position(page, ICELAND);
  const width = (await mapCanvas(page).boundingBox())!.width;
  return Math.abs(at.x - width / 2);
}

/** Where the card is placed, without the short rise it shows up with. */
async function placed(page: Page): Promise<{ x: number; y: number }> {
  const transform = await tooltip(page).evaluate((card) => (card as HTMLElement).style.transform);
  const [x, y] = (transform.match(/-?[\d.]+/g) ?? []).map(Number);
  if (x === undefined || y === undefined) throw new Error(`The card is not placed: ${transform}`);
  return { x, y };
}

/** Moves the mouse to a place, which must lie on the map itself, not on a panel over it. */
async function mouseTo(page: Page, place: { lon: number; lat: number }): Promise<void> {
  const at = await position(page, place);
  const frame = (await mapCanvas(page).boundingBox())!;
  const [x, y] = [frame.x + at.x, frame.y + at.y];
  const onMap = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.tagName, [x, y]);
  expect(onMap, `${place.lon}, ${place.lat} is on the map`).toBe("CANVAS");
  await page.mouse.move(x, y, { steps: 5 });
}

test("the globe turns to a found country and offers its page", async ({ page, hasTouch }) => {
  await openMap(page);
  // On a phone the open sheet gives way to the card.
  await openControls(page);
  const before = await offCentre(page);
  await find(page, "icel", hasTouch);

  await expect(page).toHaveURL((url) => url.pathname === "/" && url.search === "?country=isl");
  await expect(tooltipText(page)).toContainText("Iceland,");
  await expect(page.locator("[data-map-live]")).toContainText("Iceland, 2025:");
  await expect(button(page)).toBeFocused();
  await expect(box(page)).toHaveValue("");
  if (hasTouch)
    await expect(page.locator("[data-sheet-handle]")).toHaveAttribute("aria-expanded", "false");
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

test("the mouse crosses other countries to the found country's button", async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, "there is no mouse on a phone");
  await openMap(page);
  await find(page, "icel", hasTouch);
  await expect(button(page)).toBeFocused();

  // While its link has the focus, the card stays, however long the mouse rests elsewhere,
  // also after the window lost the focus and got it back (which the link is told of).
  await button(page).evaluate((link) =>
    link.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: null })),
  );
  await mouseTo(page, GREENLAND);
  await page.waitForTimeout(700);
  await expect(cardName(page)).toHaveText("Iceland");
  await expect(button(page)).toBeFocused();
  // A click on the sea puts it away.
  await mouseTo(page, SEA);
  await page.mouse.down();
  await page.mouse.up();
  await expect(tooltip(page)).toBeHidden();

  // A click on a country without a page leaves the card, and moves the focus to the map:
  // from then on the mouse names countries again, Greenland among them.
  await find(page, "icel", hasTouch);
  await mouseTo(page, GREENLAND);
  await page.mouse.down();
  await page.mouse.up();
  await expect(cardName(page)).toHaveText("Iceland");
  await page.mouse.move(1, 1, { steps: 1 });
  await mouseTo(page, GREENLAND);
  await expect(cardName(page)).toHaveText("GRL");

  // So it does once Tab has moved the focus on.
  await find(page, "icel", hasTouch);
  await expect(button(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await mouseTo(page, GREENLAND);
  await expect(cardName(page)).toHaveText("GRL");

  // From Greenland, over the sea, to the button.
  await find(page, "icel", hasTouch);
  await expect(cardName(page)).toHaveText("Iceland");
  const target = (await button(page).boundingBox())!;
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 15 });
  await expect(cardName(page)).toHaveText("Iceland");
  await button(page).click();
  await expect(page).toHaveURL(/\/country\/isl\/$/);
});

/**
 * Keeps the map loading another measurement for as long as the test takes: its file is never
 * answered, so however slow the machine, a choice made now finds the map without it.
 */
async function chooseWhatNeverArrives(page: Page): Promise<void> {
  await page.route("**/map/precipitation.total.json", () => {});
  await openControls(page);
  await page.locator("[data-map-controls] [name=m]").selectOption("precipitation.total");
}

/** The message that covers the map while it loads, or when it could not. */
const mapMessage = (page: Page) => page.locator("[data-map-error]");

test("a choice the map cannot show opens its page", async ({ page, hasTouch }) => {
  await openMap(page);
  await find(page, "world", hasTouch);
  await expect(page).toHaveURL(/\/country\/wld\/$/);

  // Nor under the message that it loads another measurement.
  await openMap(page);
  await chooseWhatNeverArrives(page);
  await expect(mapMessage(page)).toContainText("Total precipitation");
  await find(page, "icel", hasTouch);
  await expect(page).toHaveURL(/\/country\/isl\/$/);
});

test("so does one made before the loading message is up", async ({ page, hasTouch }) => {
  await openMap(page);
  // The message waits a moment, as a kept file is drawn at once. The test holds the page's
  // clock, so that the moment does not pass however slow the machine. Only once the map is
  // ready: the fake clock also empties the list of paints, which the page reads to know
  // when to load the map.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await chooseWhatNeverArrives(page);
  await expect(mapMessage(page)).toBeHidden();
  await find(page, "icel", hasTouch);
  await expect(page).toHaveURL(/\/country\/isl\/$/);
});

test("without a drawn map a found country opens its page", async ({ page, hasTouch }) => {
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await page.goto("/");
  await expect(page.locator("[data-map-status]")).toContainText("needs WebGL");
  await find(page, "icel", hasTouch);
  await expect(page).toHaveURL(/\/country\/isl\/$/);
});

/**
 * Waits until the map has drawn itself still: two frames in a row in which it asked for no
 * other. A frame asked for before a fake clock is installed comes when the browser draws,
 * not when that clock moves, and the map asks for no other while it waits for it.
 */
async function drawnStill(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const frame = window.requestAnimationFrame.bind(window);
        let asked = true;
        let quiet = 0;
        window.requestAnimationFrame = (callback) => {
          asked = true;
          return frame(callback);
        };
        const look = (): void => {
          quiet = asked ? 0 : quiet + 1;
          asked = false;
          if (quiet < 2) frame(look);
          else resolve();
        };
        frame(look);
      }),
  );
}

test.describe("with motion", () => {
  // At 1280 px rounding happens to keep the old card on its side; at 1366 it did not.
  test.use({ viewport: { width: 1366, height: 720 } });

  test("the globe flies to a found country, and the card waits for it", async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, "the card has its own place on a phone");
    // The globe loads still, as in the other tests; motion is allowed for the search.
    await openMap(page);
    await drawnStill(page);
    // The test holds the page's clock, so that a slow machine cannot let the flight land
    // before the test has looked. Only once the map is ready, as above: the page might not
    // load it under a fake clock.
    await page.clock.install();
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const before = await offCentre(page);
    await find(page, "icel", hasTouch);
    await expect(button(page)).toBeFocused();
    const waiting = await placed(page);
    // The flight takes time: Iceland is not there yet, nor after a quarter of a second.
    expect(await offCentre(page)).toBeGreaterThan(before - 1);
    await page.clock.runFor(250);
    const flying = await offCentre(page);
    expect(flying).toBeGreaterThan(20);
    expect(flying).toBeLessThan(before - 1);
    // Past the flight's end in one step, then the clock runs on its own again.
    await page.clock.fastForward(2_000);
    await page.clock.resume();
    await expect.poll(() => offCentre(page), { timeout: 10_000 }).toBeLessThan(2);
    await page.waitForTimeout(300);
    // Landed, the card is where it waited, on the same side of the country.
    const landed = await placed(page);
    expect(Math.abs(landed.x - waiting.x)).toBeLessThan(4);
    expect(Math.abs(landed.y - waiting.y)).toBeLessThan(4);
    await expect(button(page)).toBeFocused();
    // Nor does the next move of the map send it to the other side.
    const frame = (await mapCanvas(page).boundingBox())!;
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
    await page.mouse.wheel(0, -40);
    await page.waitForTimeout(600);
    const zoomed = await placed(page);
    expect(Math.abs(zoomed.x - waiting.x)).toBeLessThan(20);
  });

  test("finding a country stops the globe's first turn", async ({ page, hasTouch }) => {
    test.skip(hasTouch, "one screen size is enough");
    // Loads turning, as on a first visit, and on the real clock.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openMap(page);
    await find(page, "icel", hasTouch);
    await expect.poll(() => offCentre(page), { timeout: 10_000 }).toBeLessThan(2);
    // A globe still turning would have carried it off again.
    await page.waitForTimeout(1_500);
    expect(await offCentre(page)).toBeLessThan(2);
  });
});

test("the globe keeps turning when asked to, and remembers it", async ({ page }) => {
  await openMap(page);
  const spin = page.getByRole("button", { name: "Keep the globe turning" });
  const turning = page.locator("[data-turning=true]");
  await expect(spin).toHaveAttribute("aria-pressed", "false");
  await spin.click();
  await expect(spin).toHaveAttribute("aria-pressed", "true");
  await expect(turning).toHaveCount(1);
  await page.getByRole("button", { name: "Flat", exact: true }).click();
  await expect(spin).toBeHidden();
  await expect(turning).toHaveCount(0);
  await page.getByRole("button", { name: "Globe", exact: true }).click();
  await expect(turning).toHaveCount(1);
  await spin.click();
  await expect(turning).toHaveCount(0);
});

test.describe("the first turn and keeping on", () => {
  test.use({ reducedMotion: "no-preference" });

  test("the globe turns on arrival, and a kept choice survives a reload", async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, "one screen size is enough");
    test.slow();
    const spin = page.getByRole("button", { name: "Keep the globe turning" });
    const turning = page.locator("[data-turning=true]");
    await openMap(page);
    await expect(spin).toHaveAttribute("aria-pressed", "false");
    await expect(turning).toHaveCount(1);
    // By keyboard, as any button; focus outside the map does not rest the globe.
    await spin.press("Enter");
    await expect(spin).toHaveAttribute("aria-pressed", "true");
    await openMap(page);
    await expect(spin).toHaveAttribute("aria-pressed", "true");
    await expect(turning).toHaveCount(1);
    // A drag rests it, and it turns again a while later.
    const frame = (await mapCanvas(page).boundingBox())!;
    const [x, y] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y, { steps: 5 });
    await expect(turning).toHaveCount(0);
    await page.mouse.up();
    // Off the map, so no country under the mouse holds it.
    await page.mouse.move(1, 1);
    await expect(turning).toHaveCount(1);
    // Zooming in past the first view rests it.
    for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Zoom in" }).click();
    // Still resting once the rest after the press is over: it is the zoom that holds it.
    await page.waitForTimeout(SPIN_REST_MS + 1000);
    await expect(turning).toHaveCount(0);
  });
});
