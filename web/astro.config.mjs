import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";

export default defineConfig({
  // URLs are lower case and end in a slash, one index.html per folder
  // (docs/design/site-shell.md, "URLs").
  trailingSlash: "always",
  build: { format: "directory" },
  vite: {
    // The data loader finds data-version.txt and .data/ from here, whatever the working
    // folder of the command that runs Astro.
    define: { __WEB_ROOT__: JSON.stringify(fileURLToPath(new URL(".", import.meta.url))) },
  },
});
