// Lighthouse on the built site, on its default mobile profile (docs/design/performance.md).
// `npm run budget` collects these runs; scripts/check-budget.mjs judges them.
module.exports = {
  ci: {
    collect: {
      staticDistDir: "dist",
      url: ["http://localhost/", "http://localhost/country/deu/", "http://localhost/data/"],
      numberOfRuns: 3,
      settings: {
        onlyCategories: ["performance"],
        // Without software WebGL a headless browser has none, and the home page would be
        // measured without its map.
        chromeFlags: "--headless=new --use-angle=swiftshader --enable-unsafe-swiftshader",
      },
    },
  },
};
