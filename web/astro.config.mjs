import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import securityHeaders from "./scripts/security-headers.mjs";
import { siteSettings } from "./scripts/site-settings.mjs";

// Analytics and verification tags, off unless the build sets them (docs/design/analytics.md).
const { gaMeasurementId, verification } = siteSettings(process.env);

export default defineConfig({
  // The address canonical URLs and the sitemap use (docs/design/seo.md, "Site address").
  site: process.env.SITE_URL || "https://climate-diary.pages.dev",
  // URLs are lower case and end in a slash, one index.html per folder
  // (docs/design/site-shell.md, "URLs").
  trailingSlash: "always",
  // Every stylesheet and script in a file of its own, so the CSP needs no 'unsafe-inline';
  // dist/_headers is written after the build (docs/design/deploy.md).
  build: { format: "directory", inlineStylesheets: "never" },
  integrations: [securityHeaders({ analytics: gaMeasurementId !== "" })],
  vite: {
    // The data loader finds data-version.txt and .data/ from here, whatever the working
    // folder of the command that runs Astro.
    define: {
      __WEB_ROOT__: JSON.stringify(fileURLToPath(new URL(".", import.meta.url))),
      __GA_MEASUREMENT_ID__: JSON.stringify(gaMeasurementId),
      __SITE_VERIFICATION__: JSON.stringify(verification),
    },
    build: {
      assetsInlineLimit: 0,
      // The map's chunk is MapLibre, about 1.1 MB, loaded after the first paint
      // (docs/design/world-map.md); a page script near this size would be a regression.
      chunkSizeWarningLimit: 1200,
    },
  },
});
