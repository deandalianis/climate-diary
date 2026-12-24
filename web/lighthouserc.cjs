// Lighthouse on the built site, on its default mobile profile (docs/design/performance.md).
// `npm run budget` collects these runs, then those of lighthouserc.map.cjs;
// scripts/check-budget.mjs judges them.
module.exports = {
  ci: {
    collect: {
      staticDistDir: "dist",
      url: [
        "http://localhost/",
        "http://localhost/country/deu/",
        "http://localhost/data/",
        // Greek is the heaviest language: two bytes a letter, and letters of its own.
        "http://localhost/el/",
        "http://localhost/el/country/deu/",
      ],
      numberOfRuns: 3,
      settings: {
        onlyCategories: ["performance"],
        // No WebGL, so no map: the limits are for the pages themselves, and the map has its
        // own cap.
        chromeFlags: "--headless=new --disable-webgl --disable-gpu",
      },
    },
  },
};
