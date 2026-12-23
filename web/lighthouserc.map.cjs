// The home page again with its map drawn, in software, for the size of the map's scripts
// (docs/design/performance.md). The query only tells these runs from those without it.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config for lhci
const { ci } = require("./lighthouserc.cjs");

module.exports = {
  ci: {
    collect: {
      ...ci.collect,
      url: ["http://localhost/?map"],
      // Sizes do not vary from run to run.
      numberOfRuns: 1,
      settings: {
        ...ci.collect.settings,
        chromeFlags: "--headless=new --use-angle=swiftshader --enable-unsafe-swiftshader",
      },
    },
  },
};
