// The warming stripes of a country page (docs/design/warming-stripes.md).
export default {
  heading: "Warming stripes",
  missing:
    "This data version gives no anomalies for the mean temperature series of {place}, so there " +
    "are no warming stripes for it.",
  title: "Warming stripes of {place}, {first}–{last}",
  alt:
    "Warming stripes of {place}, {first}–{last}: one coloured stripe per year. The yearly " +
    "values are in the mean temperature table below.",
  caption:
    "Mean temperature of {place}, one stripe per year from <span>{first}</span> to " +
    "<span>{last}</span>: each year's difference from the <span2>{base}</span2> mean. Source: " +
    "{source}.",
  gaps:
    "Hatched, {spans}: no value, because the {years, plural, one {year does} other {years do}} " +
    "not meet the <a>coverage rule</a>.",
  gapsWhy:
    "Hatched, {spans}: no value, because the {years, plural, one {year does} other {years do}} " +
    "not meet the <a>coverage rule</a> ({reasons}).",
  downloadPng: "Download PNG",
  downloadSvg: "Download SVG",
  restricted:
    "<strong>The data file of this series includes restricted values.</strong> Its stripes, " +
    "downloaded or embedded, stay under their suppliers' terms.",
  terms: "The {count, plural, one {terms} other {# sets of terms}}",
  embed: "Embed on your site",
  embedHow: "Copy this HTML (a click or the Tab key selects it). It links back to this page.",
  embedLabel: "HTML to embed",
  credit:
    "Warming stripes are an idea of {author}, <a>showyourstripes.info</a> (<a2>CC BY 4.0</a2>). " +
    "These are drawn from this site's data, with <a3>one colour scale for every country</a3>. " +
    "When you share one, credit Climate Diary and Ed Hawkins.",
  notCommercial: "This series is <a>not for commercial use</a>.",
  author: "Professor Ed Hawkins (University of Reading)",

  // The key.
  colder: "−{degrees} °C or colder",
  warmer: "+{degrees} °C or warmer",

  // The HTML to embed on another site. It names no year.
  embedTitle: "Warming stripes of {place}",
  embedCaption:
    "<a>{title}</a>: yearly mean temperature against {base}, by Climate Diary. Data: {source}.",
  embedNotCommercial: "<a>Not for commercial use</a>.",
  embedConcept: "Concept: <a>{author}</a>, CC BY 4.0.",
  embedCredit: "Credit: {credit}. Data licences: {licences}; <a>supplier credits</a>.",
  embedRestricted: "The data file of this series includes restricted values.",
} as const;
