// The consent banner and the home page's controls (docs/design/analytics.md, "The banner on
// the home page"), in a build with a measurement ID. Nobody accepts, and every request
// outside the test server is stopped and reported, so Google is never contacted.
import { test as anyError, type BrowserContext, type Page } from "@playwright/test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, mapReady, position, test } from "./site";

/** Small phones, upright and sideways, a common one, and four desktops. */
const SIZES = [
  { width: 320, height: 480, phone: true },
  { width: 320, height: 568, phone: true },
  { width: 390, height: 844, phone: true },
  { width: 667, height: 375, phone: true },
  { width: 1024, height: 500, phone: false },
  { width: 1366, height: 650, phone: false },
  { width: 1280, height: 720, phone: false },
  { width: 1440, height: 900, phone: false },
];

/** The focused control, if no point of it can be seen. */
async function hiddenFocus(page: Page): Promise<{ name: string; hidden: boolean } | null> {
  return page.evaluate(async () => {
    // Two frames, for scripts that scroll or move what was focused.
    for (let i = 0; i < 2; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    const element = document.activeElement;
    if (!element || element === document.body || element.hasAttribute("data-seen")) return null;
    element.setAttribute("data-seen", "");
    const { left, top, width, height } = element.getBoundingClientRect();
    // A point every few pixels: one that hits the control means some of it is in sight.
    let hidden = true;
    for (let x = left + 2; x < left + width && hidden; x += 4) {
      for (let y = top + 2; y < top + height && hidden; y += 4) {
        const hit = document.elementFromPoint(x, y);
        hidden = !(hit && element.contains(hit));
      }
    }
    const name = element.getAttribute("aria-label") ?? element.textContent ?? "";
    return { name: `${element.tagName} ${name.trim().slice(0, 40)}`, hidden };
  });
}

/** Presses Tab until the stops repeat or end; returns the names of all and of the hidden. */
async function tabThrough(page: Page): Promise<{ stops: string[]; hidden: string[] }> {
  const stops: string[] = [];
  const hidden: string[] = [];
  while (stops.length < 100) {
    await page.keyboard.press("Tab");
    const stop = await hiddenFocus(page);
    if (!stop) break;
    stops.push(stop.name);
    if (stop.hidden) hidden.push(stop.name);
  }
  return { stops, hidden };
}

const unmark = (page: Page) =>
  page.evaluate(() => {
    for (const element of document.querySelectorAll("[data-seen]"))
      element.removeAttribute("data-seen");
  });

/** Stops and lists every request that would leave the test server. */
async function stayHome(context: BrowserContext, baseURL: string): Promise<string[]> {
  const outside: string[] = [];
  await context.route(
    (url) => url.origin !== new URL(baseURL).origin,
    (route) => {
      outside.push(route.request().url());
      return route.abort();
    },
  );
  return outside;
}

/** Whether something lies over an element's middle. */
const covered = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  const hit = document.elementFromPoint(left + width / 2, top + height / 2);
  return !(hit && element.contains(hit));
};

const banner = (page: Page) => page.locator("[data-analytics-consent]");

test("the lifetime page has no analytics, even with consent given elsewhere", async ({
  page,
  context,
  baseURL,
}) => {
  const outside = await stayHome(context, baseURL!);
  await page.goto("/about/");
  const key = await banner(page).getAttribute("data-consent-key");
  await page.evaluate((name) => localStorage.setItem(name!, "granted"), key);
  await page.goto("/lifetime/#country=grc&born=1973");
  await expect(page.locator("[data-result] article")).toHaveCount(3);
  await page.getByLabel("Year you were born").fill("1974");
  await page.getByRole("button", { name: "Show the change" }).click();
  await expect(page).toHaveURL(/born=1974$/);
  await expect(banner(page)).toHaveCount(0);
  await expect(page.locator("[data-consent-settings]")).toHaveCount(0);
  expect(outside).toEqual([]);
});

for (const { width, height, phone } of SIZES) {
  test.describe(`the banner at ${width} by ${height} px`, () => {
    test.use({ viewport: { width, height }, hasTouch: phone, isMobile: phone });

    let outside: string[];
    test.beforeEach(async ({ context, baseURL, page }) => {
      outside = await stayHome(context, baseURL!);
      await page.goto("/");
      await mapReady(page);
      await expect(banner(page)).toBeVisible();
    });
    test.afterEach(() => {
      expect(outside).toEqual([]);
    });

    test("leaves every control the keyboard reaches in sight", async ({ page }) => {
      const { stops, hidden } = await tabThrough(page);
      expect(hidden).toEqual([]);
      expect(stops).toContain("BUTTON Play");
      expect(stops).toContain("BUTTON Reject");

      // The year menu leaves its button in sight.
      const years = page.getByRole("button", { name: "Years: step and range" });
      await years.press("Enter");
      await expect(page.locator("#year-menu")).toBeVisible();
      await unmark(page);
      expect(await hiddenFocus(page)).toMatchObject({ hidden: false });
      await page.keyboard.press("Escape");

      // Behind the "i".
      await unmark(page);
      await page.locator("[data-site-info] summary").press("Enter");
      const info = await tabThrough(page);
      expect(info.hidden).toEqual([]);
      expect(info.stops).toContain("BUTTON Cookie settings");
      await page.keyboard.press("Escape");

      // Both answers lie whole within the banner.
      const clipped = await banner(page).evaluate((box) => {
        const edge = box.getBoundingClientRect();
        return [...box.querySelectorAll("button")]
          .filter((button) => {
            const { left, right } = button.getBoundingClientRect();
            return left < edge.left || right > edge.right;
          })
          .map((button) => button.textContent!.trim());
      });
      expect(clipped).toEqual([]);

      // The card of a country found with the keyboard, which takes the focus to its link.
      await unmark(page);
      await page.keyboard.press("/");
      await page.keyboard.type("Greece");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(page.locator("[data-card-open]")).toBeFocused();
      expect(await hiddenFocus(page)).toMatchObject({ hidden: false });
      // The card stays while the keyboard goes on from its link: what it lies over must
      // still come up.
      await unmark(page);
      const under = await tabThrough(page);
      expect(under.hidden).toEqual([]);
      expect(under.stops).toContain("BUTTON Flat");
      await page.locator("[data-card-open]").focus();
      await page.keyboard.press("Escape");

      // In the phone's opened sheet: from the handle, through it to the banner.
      if (phone) {
        await unmark(page);
        const handle = page.locator("[data-sheet-handle]");
        await handle.press("Enter");
        await expect(handle).toHaveAttribute("aria-expanded", "true");
        const sheet = await tabThrough(page);
        expect(sheet.hidden).toEqual([]);
        expect(sheet.stops).toContain("BUTTON Accept");
        await handle.press("Enter");
      }

      // An answer gives the controls their place back, at the foot of the window.
      await page.getByRole("button", { name: "Reject" }).press("Enter");
      await expect(banner(page)).toBeHidden();
      const play = page.getByRole("button", { name: "Play", exact: true });
      await expect.poll(async () => height - (await play.boundingBox())!.y).toBeLessThan(130);
      expect((await play.boundingBox())!.x).toBeLessThan(60);
    });

    test("keeps the legend under the header with the stations on", async ({ page }) => {
      test.skip(!phone, "the desktop's legend has a column of its own");
      // The tallest legend: the station key and a restricted map's note.
      await page.goto("/?stations=1&m=precipitation.total");
      await mapReady(page);
      await expect(page.locator("[data-restricted]:not([hidden])")).toBeVisible();
      const header = (await page.locator(".site-header").boundingBox())!;
      const legend = (await page.locator("[data-legend]").boundingBox())!;
      expect(legend.y).toBeGreaterThanOrEqual(header.y + header.height);
    });
  });
}

/** Short windows: a small laptop, a smaller one, a phone on its side and a small phone. */
const SHORT = [
  [1366, 650],
  [1024, 500],
  [667, 375],
  [320, 480],
] as const;

/**
 * The pairs of the page's floating parts that lie over each other, and the buttons among
 * them that reach past the window's sides or cannot be clicked.
 */
function clashes(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    // Two frames, for the banner's height to reach the layout.
    for (let i = 0; i < 2; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    const phone = innerWidth < 1024;
    const parts = Object.entries({
      "zoom switch": ".zoom",
      legend: "[data-legend]",
      "the i": "[data-site-info] summary",
      "large year": ".big-year",
      header: ".site-header",
      foot: phone ? ".controls" : ".timeline",
      ...(phone ? {} : { panel: ".panel" }),
    }).map(([name, selector]) => {
      const element = document.querySelector(selector)!;
      return { name, element, box: element.getBoundingClientRect() };
    });
    const found = parts.flatMap((a, i) =>
      parts
        .slice(i + 1)
        .filter(
          (b) =>
            a.box.left < b.box.right &&
            b.box.left < a.box.right &&
            a.box.top < b.box.bottom &&
            b.box.top < a.box.bottom,
        )
        .map((b) => `${a.name} over ${b.name}`),
    );
    for (const control of document.querySelectorAll(
      ".zoom button, [data-site-info] summary, [data-restricted]:not([hidden]) button",
    )) {
      const { left, right, top, width, height } = control.getBoundingClientRect();
      // The desktop's zoom buttons are not shown on a phone.
      if (!width) continue;
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      if (left < 0 || right > innerWidth || !hit || !control.contains(hit))
        found.push(`${control.getAttribute("aria-label") ?? control.textContent!.trim()} unusable`);
    }
    return found;
  });
}

// One page, resized and switched from state to state, so the map loads once.
test("nothing on the home page's map lies over anything else in a short window", async ({
  context,
  baseURL,
  page,
}) => {
  // Each new size draws the map again, in software.
  test.slow();
  const outside = await stayHome(context, baseURL!);
  await page.goto("/");
  await mapReady(page);
  const found: string[] = [];
  for (const answered of [false, true]) {
    if (answered) await page.getByRole("button", { name: "Reject" }).click();
    for (const restricted of [false, true]) {
      // In the sample only precipitation's map is restricted.
      await page.locator("[data-map-controls] [name=m]").evaluate(
        (select, value) => {
          (select as HTMLSelectElement).value = value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        },
        restricted ? "precipitation.total" : "temperature.mean",
      );
      await expect(page.locator("[data-restricted]:not([hidden])")).toHaveCount(restricted ? 1 : 0);
      for (const stations of [false, true]) {
        // The phone's sheet, which holds the switch, is closed.
        const box = page.locator("[data-map-controls] [name=stations]");
        if ((await box.isChecked()) !== stations)
          await box.evaluate((input) => (input as HTMLInputElement).click());
        await expect(page.locator("[data-legend-stations]:not([hidden])")).toHaveCount(
          stations ? 1 : 0,
        );
        for (const [width, height] of SHORT) {
          await page.setViewportSize({ width, height });
          const state = `${width}x${height}, banner ${answered ? "answered" : "up"}${
            restricted ? ", restricted" : ""
          }${stations ? ", stations" : ""}`;
          found.push(...(await clashes(page)).map((clash) => `${state}: ${clash}`));
        }
      }
    }
  }
  expect(found).toEqual([]);
  expect(outside).toEqual([]);
});

// The plain test: the aborted requests are errors in the browser, as they are meant to be.
for (const [width, height] of [
  [320, 568],
  [1366, 650],
  // The smallest window where the banner floats.
  [1280, 720],
] as const) {
  anyError(`the map's errors are in sight at ${width} px`, async ({ context, baseURL, page }) => {
    await page.setViewportSize({ width, height });
    const outside = await stayHome(context, baseURL!);
    // The map does not start.
    await page.route("**/boundaries/**", (route) => route.abort());
    await page.goto("/");
    const retry = page.locator("[data-map-retry]");
    await expect(retry).toBeVisible({ timeout: 30_000 });
    await expect(banner(page)).toBeVisible();
    await retry.focus();
    await unmark(page);
    expect(await hiddenFocus(page)).toMatchObject({ hidden: false });
    // Focus leaves the rest of the page as it was.
    await expect(banner(page)).toBeInViewport();
    expect(await retry.evaluate(covered)).toBe(false);
    expect(await page.getByRole("button", { name: "Accept" }).evaluate(covered)).toBe(false);
    expect(outside).toEqual([]);
  });
}

// Shown only once the page's scripts have run, the banner would push the page's controls up
// (layout shift, docs/design/performance.md).
for (const [width, height, floats] of [
  [1366, 650, false],
  [1920, 1080, true],
] as const) {
  anyError(
    `the banner has its place before the scripts run at ${width} px`,
    async ({ context, baseURL, page }) => {
      await page.setViewportSize({ width, height });
      const outside = await stayHome(context, baseURL!);
      await page.route("**/_astro/*.js", (route) => route.abort());
      await page.goto("/");
      await expect(banner(page)).toBeVisible();
      const main = (await page.locator("main").boundingBox())!;
      const asked = (await banner(page).boundingBox())!;
      expect(main.y + main.height > asked.y).toBe(floats);
      expect(outside).toEqual([]);
    },
  );
}

/**
 * Serves the test site, but sends the home page only up to `mark` until `rest` is called: a
 * browser on a slow line paints what it has of a page before the rest arrives.
 */
async function inTwoParts(site: string, mark: string) {
  let rest = () => {};
  const server = createServer((request, response) => {
    void (async () => {
      const from = await fetch(new URL(request.url!, site));
      response.writeHead(from.status, { "content-type": from.headers.get("content-type") ?? "" });
      if (request.url !== "/") {
        response.end(Buffer.from(await from.arrayBuffer()));
        return;
      }
      const html = await from.text();
      const cut = html.indexOf(mark);
      if (cut < 0) throw new Error(`the home page has no ${mark}`);
      response.write(html.slice(0, cut));
      rest = () => response.end(html.slice(cut));
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    rest: () => rest(),
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

// The performance budget's layout shift (CLIMATEDIARY-140), with the two things that are
// late on a slow line: the end of the page, the banner with it, and the heavier fonts.
for (const [width, height] of [
  [320, 568],
  [412, 823],
  // A phone on its side.
  [667, 375],
] as const) {
  anyError(
    `the home page does not jump while it and its fonts arrive at ${width} px`,
    async ({ context, baseURL, page }) => {
      await page.setViewportSize({ width, height });
      const site = await inTwoParts(baseURL!, "</main>");
      try {
        const outside = await stayHome(context, site.url);
        let fonts = () => {};
        let heldFonts = 0;
        const held = new Promise<void>((resolve) => (fonts = resolve));
        await page.route(/inter-[a-z-]+-(600|800)-normal/, async (route) => {
          heldFonts++;
          await held;
          await route.continue();
        });
        // The map never starts, so its placeholder stays, as without WebGL.
        await page.route("**/boundaries/**", () => {});
        await page.addInitScript(() => {
          const shifts: number[] = [];
          Object.assign(window, { shifts });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              shifts.push((entry as PerformanceEntry & { value: number }).value);
          }).observe({ type: "layout-shift", buffered: true });
        });
        /** Where the map's placeholder is, after two more frames. */
        const placeholder = () =>
          page.evaluate(async () => {
            for (let i = 0; i < 2; i++)
              await new Promise((resolve) => requestAnimationFrame(resolve));
            const box = document.querySelector("[data-map-placeholder]")!.getBoundingClientRect();
            return [box.x, box.y, box.width, box.height].map(Math.round).join(" ");
          });

        await page.goto(`${site.url}/`, { waitUntil: "commit" });
        // A frame is painted with what has arrived.
        await page.waitForFunction(
          () => performance.getEntriesByName("first-contentful-paint").length > 0,
        );
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));

        site.rest();
        await page.waitForLoadState("domcontentloaded");
        await expect(banner(page)).toBeVisible();
        await expect(page.locator("[data-map-placeholder]")).toBeVisible();
        const before = await placeholder();
        expect(heldFonts, "fonts held back").toBeGreaterThan(0);
        fonts();
        await page.evaluate(() => document.fonts.ready);
        expect(await placeholder()).toBe(before);
        const shift = await page.evaluate(() =>
          (window as unknown as { shifts: number[] }).shifts.reduce((sum, value) => sum + value, 0),
        );
        expect(shift).toBeLessThan(0.02);
        expect(outside).toEqual([]);
      } finally {
        site.close();
      }
    },
  );
}

/** Large windows, where the banner floats over the map and moves nothing. */
const LARGE = [
  [1280, 720],
  [1440, 900],
  [1920, 1080],
] as const;

/** Where the page and its parts are, in whole pixels: what the banner must not move. */
function places(page: Page): Promise<Record<string, string>> {
  return page.evaluate(async () => {
    // Two frames, for the banner's height to reach the layout.
    for (let i = 0; i < 2; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    const parts = [
      "main",
      ".panel",
      ".zoom",
      "[data-legend]",
      "[data-site-info] summary",
      ".big-year",
      ".timeline",
      ".years-button",
    ];
    return Object.fromEntries(
      parts.map((selector) => {
        const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect();
        return [selector, [x, y, width, height].map(Math.round).join(" ")];
      }),
    );
  });
}

/** The parts the floating banner lies over. */
function underBanner(page: Page, parts: string[]): Promise<string[]> {
  return banner(page).evaluate(
    (box, parts) =>
      parts.filter((selector) => {
        const a = box.getBoundingClientRect();
        const b = document.querySelector(selector)!.getBoundingClientRect();
        return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      }),
    parts,
  );
}

test("the floating banner moves nothing and lies over no control in large windows", async ({
  context,
  baseURL,
  page,
}) => {
  test.slow();
  const outside = await stayHome(context, baseURL!);
  await page.goto("/");
  await mapReady(page);
  const reject = page.getByRole("button", { name: "Reject" });
  const info = page.locator("[data-site-info] summary");
  const found: string[] = [];
  for (const [restricted, stations] of [
    [false, false],
    [true, true],
  ]) {
    await page
      .locator("[data-map-controls] [name=m]")
      .selectOption(restricted ? "precipitation.total" : "temperature.mean");
    await page.locator("[data-map-controls] [name=stations]").setChecked(stations!);
    await expect(page.locator("[data-legend-stations]:not([hidden])")).toHaveCount(
      stations ? 1 : 0,
    );
    for (const [width, height] of LARGE) {
      await page.setViewportSize({ width, height });
      const state = `${width}x${height}${restricted ? ", restricted, stations" : ""}`;
      await expect(banner(page)).toBeVisible();
      // The longest name a measurement has, over the year.
      await page
        .locator("[data-year-name]")
        .evaluate(
          (label) => (label.textContent = "Sea ice extent in the highest month of the year"),
        );
      const up = await places(page);
      // Nor does the keyboard scroll the panel any further for the banner's sake.
      expect(
        await page
          .locator("[data-map-controls] [name=m]")
          .evaluate((select) => getComputedStyle(select).scrollMarginBottom),
        state,
      ).toBe("0px");
      const floor = (await page.locator(".timeline").boundingBox())!.y;
      const asked = (await banner(page).boundingBox())!;
      expect(asked.y + asked.height, state).toBeLessThanOrEqual(floor);
      found.push(
        ...(
          await underBanner(page, [
            ".panel",
            ".zoom",
            "[data-legend]",
            "[data-site-info] summary",
            ".big-year",
            ".timeline",
            ".years-button",
          ])
        ).map((part) => `${state}: ${part}`),
      );
      // Behind the "i", and in the year menu.
      await info.click();
      found.push(
        ...(await underBanner(page, [".site-info-body"])).map((part) => `${state}: ${part}`),
      );
      await info.click();
      await page.locator(".years-button").click();
      found.push(...(await underBanner(page, ["#year-menu"])).map((part) => `${state}: ${part}`));
      await page.keyboard.press("Escape");
      await reject.click();
      await expect(banner(page)).toBeHidden();
      expect(await places(page), `${state}, answered`).toEqual(up);
      await info.click();
      await page.getByRole("button", { name: "Cookie settings" }).click();
      await expect(banner(page)).toBeVisible();
      await info.click();
      expect(await places(page), `${state}, reopened`).toEqual(up);
    }
  }
  expect(found).toEqual([]);
  expect(outside).toEqual([]);
});

test("the floating banner and the country card keep clear of each other", async ({
  context,
  baseURL,
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 1280, height: 720 });
  const outside = await stayHome(context, baseURL!);
  await page.goto("/");
  await mapReady(page);
  // A card left open comes over the banner while it has the keyboard.
  await page.keyboard.press("/");
  await page.keyboard.type("Greece");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  const link = page.locator("[data-card-open]");
  await expect(link).toBeFocused();
  await expect(page.locator("[data-map-tooltip]")).toHaveCSS("z-index", "21");
  // A fresh first view: the search has put the country in the address.
  await page.goto("/");
  await mapReady(page);
  // A full card in the middle of the window fits neither below its country nor above it
  // clear of the header.
  const header = (await page.locator(".site-header").boundingBox())!;
  const greece = await position(page, { lon: 22, lat: 39 });
  await page.locator("[data-map-frame]").hover({ position: greece });
  await expect(page.locator("[data-card-name]")).toHaveText("Greece");
  const tall = (await page.locator("[data-map-tooltip]").boundingBox())!;
  const floor = (await banner(page).boundingBox())!.y;
  // Or the two checks after these would hold without the card having been moved.
  expect(greece.y + 12 + tall.height).toBeGreaterThan(floor);
  expect(greece.y - 12 - tall.height).toBeLessThan(header.y + header.height);
  expect(tall.y).toBeGreaterThanOrEqual(header.y + header.height);
  expect(tall.y + tall.height).toBeLessThanOrEqual(floor);
  // Mali lies just above the banner on the globe, where its card would reach down over it.
  const at = await position(page, { lon: -2, lat: 17 });
  const asked = (await banner(page).boundingBox())!;
  expect(at.y).toBeLessThan(asked.y);
  await page.locator("[data-map-frame]").click({ position: at });
  await expect(page.locator("[data-card-name]")).toHaveText("MLI");
  const card = (await page.locator("[data-map-tooltip]").boundingBox())!;
  expect(card.y + card.height).toBeLessThanOrEqual(asked.y);
  expect(outside).toEqual([]);
});

test("the banner floats only where the window is large enough", async ({
  context,
  baseURL,
  page,
}) => {
  test.slow();
  const outside = await stayHome(context, baseURL!);
  await page.goto("/");
  await mapReady(page);
  for (const [width, height, floats] of [
    [1280, 720, true],
    [1279, 720, false],
    [1280, 719, false],
    [1024, 900, false],
  ] as const) {
    await page.setViewportSize({ width, height });
    await places(page);
    const main = (await page.locator("main").boundingBox())!;
    const asked = (await banner(page).boundingBox())!;
    expect(main.y + main.height > asked.y, `${width}x${height}`).toBe(floats);
  }
  expect(outside).toEqual([]);
});
