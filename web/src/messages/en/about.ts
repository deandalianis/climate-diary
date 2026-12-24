// The About page, but for the credits (credits.ts).
export default {
  title: "About",
  heading: "About Climate Diary",
  description: "What Climate Diary is, who makes it, how to contribute and whose data it uses.",
  lead:
    "Climate Diary turns public climate records into yearly values and trends for countries, for " +
    "anyone to read and check.",
  what:
    "Its country values come from weather station records and from a reanalysis, a " +
    "reconstruction of past weather made by a weather model fed with observations. It also reads " +
    "global atmospheric carbon dioxide, sea ice extent and each country's fossil CO2 emissions. " +
    "A program, the pipeline, turns these into yearly series. The site shows only what the " +
    "pipeline wrote; it works out no climate number itself. The <a>methodology</a> says how the " +
    "numbers are made and where they are weak, and the <a2>data page</a2> says which data this " +
    "site was built from.",
  whoTitle: "Who makes it, and why",
  who:
    "Climate Diary was started in 2023 by Dean Dalianis as an open-source project, to make " +
    "public climate records easy to look at. It is being rebuilt so that every value can be " +
    "traced back to its source file and to the code that made it. It is not a product of any of " +
    "the organisations whose data it uses, and none of them endorses it.",
  checkTitle: "Check it and contribute",
  check:
    "The code, the method and the notes behind each decision are on <a>GitHub</a>. If a number " +
    "looks wrong, or something is unclear, please <a2>open an issue</a2>. Before changing code, " +
    "read the <a3>contributing guide</a3> and the <a4>code of conduct</a4>. Security problems go " +
    "through the <a5>security policy</a5>.",
  privacyTitle: "Your privacy",
  privacy:
    "<a>Privacy and cookies</a> says what this site stores on your device and what, if " +
    "anything, it measures.",
  sourcesTitle: "Data sources and credits",
  sources:
    "The code is under the MIT licence. The data is not: each source keeps its own terms, and " +
    "some values may not be used commercially or passed on. Check the terms before you reuse " +
    "anything.",
  suppliersTitle: "Suppliers of station values",
  suppliers:
    "NOAA's two station collections, GSOY and GHCN-Monthly, merge values from many suppliers. " +
    "Some allow their values for non-commercial use only: ECA&D, HadISD, HISTALP and SACA&D, and " +
    "NOAA's notice on synoptic summaries from outside the United States says that they, and " +
    "products derived from them, are not to be passed on to others. The <a>data page</a> marks " +
    "each file that may not be used commercially. What was read of each supplier's terms is in " +
    "the research on <a2>GSOY's suppliers</a2> and on <a3>GHCN-Monthly's</a3>.",
  unsettled:
    "No terms of their own were found for the following suppliers of GSOY. Their values are used " +
    "on NOAA's statement that there are no restrictions on its collection of daily station data.",
  unsettledMonthly:
    "No terms of their own were found for the following suppliers of GHCN-Monthly either (the " +
    "Australian ones are probably open). Their values are published on NOAA NCEI's distribution " +
    "of GHCN-Monthly, which is a weaker basis, since NOAA's statement is about its daily data.",
  softwareTitle: "Software",
  software:
    "The site is built with <a>Astro</a>, and the pipeline is written in Python. {count, plural, " +
    "=0 {The pages load no third-party library in your browser.} other {The libraries behind the " +
    "code that runs in your browser, with the packages they depend on, are listed here under " +
    "their own licences:}}",
} as const;
