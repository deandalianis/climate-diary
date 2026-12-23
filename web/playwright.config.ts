// The end-to-end tests of the main journeys (tests/e2e/): the site is built from the
// committed sample set, served with `astro preview` and visited in Chromium, on a desktop
// and on a phone-sized viewport. `npm run test:e2e` runs them.
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const web = fileURLToPath(new URL(".", import.meta.url));
// Beside the dev server's port, and its own for each checkout, so worktrees can run the
// tests at the same time.
const port = 4400 + ([...web].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 100_003, 0) % 500);
const url = `http://127.0.0.1:${port}`;
// A folder of its own, so a build of real data in dist/ is left alone. Under web/, not the
// temporary folder: Astro moves files there, which fails across drives.
const outDir = "node_modules/.cache/e2e-site";
const astro = "node node_modules/astro/bin/astro.mjs";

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
  // Stops a hung run (docs/design/end-to-end-tests.md, "Time limits").
  globalTimeout: 720_000,
  use: {
    baseURL: url,
    trace: "retain-on-failure",
    // The globe stays still, so a place is where the map last said it was.
    reducedMotion: "reduce",
    // WebGL in software, the same on a developer's machine and in CI.
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `${astro} build --outDir ${outDir} && ${astro} preview --ignore-lock --outDir ${outDir} --host 127.0.0.1 --port ${port}`,
    url,
    // A developer's own `npm run preview` holds Astro's preview lock; this one need not wait.
    reuseExistingServer: false,
    timeout: 90_000,
    // The sample set whatever the developer's DATA_DIR or .data/ names, no analytics, and
    // the contact form with a made-up key, which nothing is sent with.
    env: {
      ASTRO_TELEMETRY_DISABLED: "1",
      DATA_DIR: "sample-data",
      NODE_ENV: "production",
      PUBLIC_GA_MEASUREMENT_ID: "",
      PUBLIC_GOOGLE_SITE_VERIFICATION: "",
      PUBLIC_BING_SITE_VERIFICATION: "",
      PUBLIC_WEB3FORMS_ACCESS_KEY: "test-access-key-0000",
      SITE_URL: "",
    },
  },
});
