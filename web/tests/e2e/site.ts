// What the end-to-end tests share: a test that fails on script errors, and the map, found
// by the data attributes its own script uses.
import { test as base, expect, type Locator, type Page } from "@playwright/test";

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
export const ICELAND = { lon: -18.5, lat: 64.9 };
/** Brazil is not in the sample set. */
export const BRAZIL = { lon: -53, lat: -10 };

export const mapFrame = (page: Page): Locator => page.locator("[data-map-frame]");
export const mapCanvas = (page: Page): Locator => page.locator("[data-map-canvas]");
export const tooltip = (page: Page): Locator => page.locator("[data-map-tooltip]");

export async function mapReady(page: Page): Promise<void> {
  await expect(mapFrame(page)).toHaveAttribute("data-ready", "", { timeout: 30_000 });
}

export async function openMap(page: Page, path = "/"): Promise<void> {
  await page.goto(path);
  await mapReady(page);
}

/** Web Mercator's northing of a latitude. */
const northing = (lat: number): number => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/**
 * Where a place is on the map before it is moved: the world from 58° S to 84° N fills the
 * map's element (docs/design/world-map.md).
 */
async function position(page: Page, place: { lon: number; lat: number }) {
  const box = await mapCanvas(page).boundingBox();
  if (!box) throw new Error("The map has no box");
  const top = northing(84);
  return {
    x: ((place.lon + 180) / 360) * box.width,
    y: ((top - northing(place.lat)) / (top - northing(-58))) * box.height,
  };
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
    await expect(tooltip(page)).toContainText(`${name},`);
    expect(page.url()).toBe(map);
    await mapCanvas(page).tap({ position: at });
  } else {
    await mapCanvas(page).click({ position: at });
  }
  await expect(page).toHaveURL((url) => url.pathname === path);
}

/**
 * How colourful the map is at a place: the spread of its red, green and blue, averaged
 * over a few pixels. The quiet hatch of "no records" has little.
 */
export async function chroma(page: Page, place: { lon: number; lat: number }): Promise<number> {
  const at = await position(page, place);
  const image = await mapCanvas(page).screenshot({ scale: "css" });
  return page.evaluate(
    async ({ base64, x, y }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const rgb = [data[i]!, data[i + 1]!, data[i + 2]!];
        sum += Math.max(...rgb) - Math.min(...rgb);
      }
      return sum / (data.length / 4);
    },
    { base64: image.toString("base64"), x: at.x, y: at.y },
  );
}

/**
 * Below QUIET a place has no colour of a scale: neither tone of the "no records" hatch
 * spreads further than 25 on a light page (MAP_COLOURS). Above COLOURED it has one.
 */
export const COLOURED = 30;
export const QUIET = 26;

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
