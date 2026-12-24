// "How the stations and ERA5 compare" on the Methodology page.
export default {
  heading: "How the stations and ERA5 compare",
  lead:
    "The countries the method was tested on, with each country's station series beside ERA5, as " +
    "this data version has them.",
  sameSource: "The station series of each is: {source}.",
  columnCountry: "Country",
  columnSource: "Station series",
  columnYears: "Years compared",
  columnCorrelation: "Correlation",
  columnDifference: "RMS difference ({unit})",
  columnStations: "Trend {years}, stations ({unit} per decade)",
  columnEra5: "Trend {years}, ERA5 ({unit} per decade)",
  since: "since {first}",
  years: "{years} ({first}–{last})",
  trend: "{rate} ({low} to {high})",
  trendYears: "{trend} ({years})",
  notEnough: "not enough data",
  aboutYears:
    "<strong>Years compared</strong> are those where both series have a value, whether or not " +
    "the station year is shown.",
  aboutCorrelation:
    "The <strong>correlation</strong> says how closely the two rise and fall together; 1 is " +
    "perfectly in step.",
  aboutDifference:
    "The <strong>RMS difference</strong> is the typical gap between the two in a year, after " +
    "each has its own mean over the compared years taken away, so a constant offset does not " +
    "count.",
  aboutTrend:
    "A <strong>trend</strong> is the change per decade, with its 95 % interval in brackets.",
  differ:
    "In {places} the gap between the two is larger than their two 95 % margins of error added " +
    "together.",
  noneDiffers:
    "Where both are given, the gap between the two is no larger than their two 95 % margins of " +
    "error added together.",
  data: "Data:",
  restricted: "These figures are not for commercial use; the <a>data page</a> gives the terms.",
} as const;
