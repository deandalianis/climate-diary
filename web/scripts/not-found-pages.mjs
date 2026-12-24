// An Astro integration that puts the 404 page of each language where Cloudflare Pages
// looks for it: 404.html in the folder of the language (docs/design/translations.md,
// "Addresses"). Astro writes the page of a route with parameters as 404/index.html.
import { readdir, rename, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Moves `404/index.html` to `404.html` in `dist` and its folders; returns those moved. */
export async function moveNotFoundPages(dist) {
  const entries = await readdir(dist, { withFileTypes: true });
  const folders = ["", ...entries.filter((e) => e.isDirectory()).map((e) => e.name)];
  const moved = [];
  for (const folder of folders) {
    const from = join(dist, folder, "404");
    try {
      await rename(join(from, "index.html"), join(dist, folder, "404.html"));
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") continue;
      throw error;
    }
    await rmdir(from);
    moved.push(folder === "" ? "404.html" : `${folder}/404.html`);
  }
  return moved;
}

/** @returns {import("astro").AstroIntegration} */
export default function notFoundPages() {
  return {
    name: "climate-diary:not-found-pages",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const moved = await moveNotFoundPages(fileURLToPath(dir));
        logger.info(`wrote ${moved.join(", ")}`);
      },
    },
  };
}
