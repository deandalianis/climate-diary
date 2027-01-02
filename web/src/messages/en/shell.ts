// The header, the footer and what every page shares (docs/design/site-shell.md).
export default {
  skip: "Skip to content",
  mainNavigation: "Main",
  menu: "Menu",
  theme: "Theme",
  language: "Language",
  // The button of the language switch: the code it shows, and the language's own name.
  languageNow: "{code}, language: {language}",
  map: "Map",
  countries: "Countries",
  compare: "Compare",
  lifetime: "Lifetime",
  methodology: "Methodology",
  data: "Data",
  ai: "Use with AI",
  about: "About",
  sampleBanner: "This build shows made-up sample data, not climate records.",

  findCountry: "Find a country",
  closeSearch: "Close search",
  countriesAndRegions: "Countries and regions",
  nothingMatches: "Nothing matches.",

  dataVersion: "Data <a>{version}</a>, last refreshed <time>{day}</time>",
  dataSample: "Data <span>{version}</span>, last refreshed <time>{day}</time>",
  sourcesAndLicences: "Sources and licences",
  privacy: "Privacy",
  contact: "Contact",
  cookieSettings: "Cookie settings",
  code: "<a>Code on GitHub</a> (MIT)",
  credits: "Credits: {sources}.",
} as const;
