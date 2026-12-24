// The page of a region, and what a region is made of (docs/design/compare.md, "Regions").
export default {
  own: "Region with series of its own",
  continent: "Continent, with its regions",
  regionOf: "Region of {place}",
  regions: "Regions",
  worldAndPoles: "The world and the polar regions",
  notShown:
    "A measurement needs a 1991–2020 baseline and at least 30 years in which the countries " +
    "with records cover half of the region's land.",
  countries: "Countries",
  countriesOf: "Countries of {place:the}",
  regionsOf: "Regions of {place:the}",
  share: "{share} of the land",
  most: "{place} is {share} of the land, so the mean is mostly that country's.",
  m49:
    "The grouping is the United Nations' M49 standard, made for statistics. It implies no view " +
    "on the political affiliation of any country or territory.",
  toChart: "Compare this region with others",
  toRanking: "Its countries ranked by warming",
} as const;
