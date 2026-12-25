// The end-to-end tests of the main journeys (tests/e2e/): the site is built from the
// committed sample set, served with `astro preview` and visited in Chromium, on a desktop
// and on a phone-sized viewport. `npm run test:e2e` runs them.
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const web = fileURLToPath(new URL(".", import.meta.url));
// Beside the dev server's port, and its own for each checkout, so worktrees can run the
// tests at the same time.
const port = 4400 + ([...web].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 100_003, 0) % 250);
const url = `http://127.0.0.1:${port}`;
// A folder of its own, so a build of real data in dist/ is left alone. Under web/, not the
// temporary folder: Astro moves files there, which fails across drives.
const outDir = "node_modules/.cache/e2e-site";
const astro = "node node_modules/astro/bin/astro.mjs";
// A second build with a measurement ID, for the consent banner (consent.spec.ts); nothing
// is sent to Google, as nobody accepts there. Its ports end below 4900: Chromium refuses some
// above (5060, 5061).
const consentUrl = `http://127.0.0.1:${port + 250}`;
const CONSENT = /consent\.spec\.ts/;

/** Builds the sample set, whatever the developer's DATA_DIR or .data/ names, and serves it. */
const server = (dir: string, at: string, measurementId: string) => ({
  command: `${astro} build --outDir ${dir} && ${astro} preview --ignore-lock --outDir ${dir} --host 127.0.0.1 --port ${new URL(at).port}`,
  url: at,
  // A developer's own `npm run preview` holds Astro's preview lock; this one need not wait.
  reuseExistingServer: false,
  // The build counts as part of the start, and on a busy computer has taken more than 90 s
  // (docs/design/end-to-end-tests.md, "Time limits").
  timeout: 300_000,
  // The sample set whatever the developer's DATA_DIR or .data/ names, and the contact form
  // with a made-up key, which nothing is sent with.
  env: {
    ASTRO_TELEMETRY_DISABLED: "1",
    DATA_DIR: "sample-data",
    NODE_ENV: "production",
    PUBLIC_GA_MEASUREMENT_ID: measurementId,
    PUBLIC_GOOGLE_SITE_VERIFICATION: "",
    PUBLIC_BING_SITE_VERIFICATION: "",
    PUBLIC_WEB3FORMS_ACCESS_KEY: "test-access-key-0000",
    SITE_URL: "",
  },
});

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: !!process.env["CI"],
  fullyParallel: true,
  // Each page draws the map in software on every processor it gets. On the four of a CI
  // runner two pages at once each take twice as long, so below eight they run one at a time.
  workers: availableParallelism() < 8 ? 1 : 2,
  reporter: "list",
  // The map is drawn without a graphics card, which is slow on a small CI machine.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // Stops a hung run (docs/design/end-to-end-tests.md, "Time limits"): a part of one on GitHub,
  // the whole of it on a developer's machine, which may be busy with other work.
  globalTimeout: process.env["GITHUB_ACTIONS"] ? 720_000 : 1_800_000,
  use: {
    baseURL: url,
    trace: "retain-on-failure",
    // The globe stays still, so a place is where the map last said it was.
    reducedMotion: "reduce",
    // WebGL in software, the same on a developer's machine and in CI. Without Skia Graphite,
    // whose wait for the software GPU has stalled a page for 30 s (end-to-end-tests.md).
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-skia-graphite"],
    },
  },
  projects: [
    { name: "desktop", testIgnore: CONSENT, use: { ...devices["Desktop Chrome"] } },
    { name: "phone", testIgnore: CONSENT, use: { ...devices["Pixel 7"] } },
    // Sets its own window sizes.
    {
      name: "consent",
      testMatch: CONSENT,
      use: { ...devices["Desktop Chrome"], baseURL: consentUrl },
    },
  ],
  // One after the other, so the two builds do not run at once.
  webServer: [
    server(outDir, url, ""),
    server("node_modules/.cache/e2e-consent-site", consentUrl, "G-TEST000000"),
  ],
});
