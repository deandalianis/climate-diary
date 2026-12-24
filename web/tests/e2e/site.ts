// What the end-to-end tests share: a test that fails on script errors, and the map, found
// by the data attributes its own script uses.
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { HATCH_TILE, MAP_COLOURS } from "../../src/lib/map/colour";

export { expect };

export const test = base.extend<{ missing: string; noErrors: void }>({
  /** The path of a page a test expects to be missing, which the browser reports. */
  missing: ["", { option: true }],
  noErrors: [
    async ({ context, missing }, use) => {
      const errors: string[] = [];
      context.on("weberror", (error) => errors.push(error.error().message));
      context.on("console", (message) => {
        const { url } = message.location();
        const expected = missing !== "" && url.endsWith(missing);
        if (message.type() === "error" && !expected) errors.push(`${message.text()} ${url}`);
      });
      await use();
      expect(errors, "errors in the browser").toEqual([]);
    },
    { auto: true },
  ],
});

/** Places well inside a country, as longitude and latitude. */
export const KENYA = { lon: 37.9, lat: 0.5 };
/** A country the sample set has no page for. */
export const GREENLAND = { lon: -42, lat: 72 };
export const ICELAND = { lon: -18.5, lat: 64.9 };
/** Egypt is not in the sample set; it lies near the middle of the globe's first view. */
export const EGYPT = { lon: 29, lat: 26.5 };

export const mapFrame = (page: Page): Locator => page.locator("[data-map-frame]");
export const mapCanvas = (page: Page): Locator => page.locator("[data-map-canvas]");
/** The country card, shown on hover, focus or tap. */
export const tooltip = (page: Page): Locator => page.locator("[data-map-tooltip]");
/** The card's words, the same as the tooltip's were. */
export const tooltipText = (page: Page): Locator => page.locator("[data-card-text]");

export async function mapReady(page: Page): Promise<void> {
  await expect(mapFrame(page)).toHaveAttribute("data-ready", "", { timeout: 30_000 });
}

export async function openMap(page: Page, path = "/"): Promise<void> {
  await page.goto(path);
  await mapReady(page);
}

/**
 * Where a place is on the map, from the map itself: the page puts the map's own
 * projection on its frame for such checks (the globe does not turn in these tests, as
 * they ask for reduced motion).
 */
export async function position(page: Page, place: { lon: number; lat: number }) {
  const at = await mapFrame(page).evaluate(
    (frame, { lon, lat }) =>
      (
        frame as HTMLElement & { project(lng: number, lat: number): { x: number; y: number } }
      ).project(lon, lat),
    place,
  );
  if (!at) throw new Error(`${place.lon}, ${place.lat} is not on the map`);
  return at;
}

/** Everything that floats over the map, hidden while its colours are read. */
const OVERLAYS =
  ".site-header, .sample-banner, .big-year, .zoom, .legend, .controls, [data-map-tooltip], .maplibregl-control-container { visibility: hidden !important; }";

/**
 * Opens the controls: on a phone the measurement and the view are in the bottom sheet, which
 * starts closed.
 */
export async function openControls(page: Page): Promise<void> {
  const handle = page.locator("[data-sheet-handle]");
  if ((await handle.isVisible()) && (await handle.getAttribute("aria-expanded")) !== "true")
    await handle.click();
}

/** Opens the timeline's menu, which holds the step buttons and the year range. */
export async function openYearMenu(page: Page): Promise<void> {
  if (!(await page.locator("#year-menu").isVisible()))
    await page.getByRole("button", { name: "Years: step and range" }).click();
}

/** Hovers over a place with the mouse, or taps it on a touch screen. */
export async function pointAt(
  page: Page,
  place: { lon: number; lat: number },
  hasTouch: boolean,
): Promise<void> {
  const at = await position(page, place);
  if (hasTouch) await mapCanvas(page).tap({ position: at });
  else await mapCanvas(page).hover({ position: at });
}

/**
 * Opens a country's page from the map: a click, or on a touch screen two taps, the first of
 * which only names the country and stays on the map (docs/design/world-map.md, "Using it").
 */
export async function openFromMap(
  page: Page,
  place: { lon: number; lat: number },
  name: string,
  path: string,
  hasTouch: boolean,
): Promise<void> {
  const at = await position(page, place);
  if (hasTouch) {
    const map = page.url();
    await mapCanvas(page).tap({ position: at });
    await expect(tooltip(page)).toBeVisible();
    await expect(tooltipText(page)).toContainText(`${name},`);
    expect(page.url()).toBe(map);
    await mapCanvas(page).tap({ position: at });
  } else {
    await mapCanvas(page).click({ position: at });
  }
  await expect(page).toHaveURL((url) => url.pathname === path);
}

/** The mean colour of a square of the map's pixels around a place. */
async function colourAt(
  page: Page,
  place: { lon: number; lat: number },
  size: number,
): Promise<number[]> {
  const at = await position(page, place);
  const image = await mapCanvas(page).screenshot({ scale: "css", style: OVERLAYS });
  return page.evaluate(
    async ({ base64, x, y, size }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      const half = Math.floor(size / 2);
      const { data } = context.getImageData(Math.round(x) - half, Math.round(y) - half, size, size);
      return [0, 1, 2].map((channel) => {
        let sum = 0;
        for (let i = channel; i < data.length; i += 4) sum += data[i]!;
        return sum / (data.length / 4);
      });
    },
    { base64: image.toString("base64"), x: at.x, y: at.y, size },
  );
}

/** How colourful the map is at a place: the spread of its red, green and blue. */
export async function chroma(page: Page, place: { lon: number; lat: number }): Promise<number> {
  const rgb = await colourAt(page, place, 3);
  return Math.max(...rgb) - Math.min(...rgb);
}

/** Above this a place has a colour of a scale. */
export const COLOURED = 30;

/** The mean colour of a tile of the "no records" hatch on the map, which is always night. */
const HATCH_TONE = (() => {
  const { hatchBase, hatchLine } = MAP_COLOURS.dark;
  const share = HATCH_TILE.line / (HATCH_TILE.size / Math.SQRT2);
  const channel = (colour: string, i: number) => parseInt(colour.slice(1 + 2 * i, 3 + 2 * i), 16);
  return [0, 1, 2].map((i) => channel(hatchBase, i) * (1 - share) + channel(hatchLine, i) * share);
})();

/**
 * How far a place is from the "no records" hatch: the largest difference in red, green or
 * blue between one tile's worth of pixels there and the tile's own mean. The sea, which
 * is quiet too, is more than 15 away.
 */
export async function offHatch(page: Page, place: { lon: number; lat: number }): Promise<number> {
  const rgb = await colourAt(page, place, HATCH_TILE.size);
  return Math.max(...rgb.map((value, i) => Math.abs(value - HATCH_TONE[i]!)));
}

/** Below this a place is hatched. */
export const HATCHED = 8;

/** The view as the controls and the legend show it. */
export async function view(page: Page) {
  const form = page.locator("[data-map-controls]");
  return {
    measurement: await form.locator("[name=m]").inputValue(),
    view: await form.locator("[name=view]:checked").inputValue(),
    year: await form.locator("[name=year]").inputValue(),
    from: await form.locator("[name=from]").inputValue(),
    to: await form.locator("[name=to]").inputValue(),
    legend: await page.locator("[data-legend-title]").innerText(),
    ticks: await page.locator("[data-legend-tick]").allInnerTexts(),
  };
}
