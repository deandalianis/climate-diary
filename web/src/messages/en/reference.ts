// The reference period a reader compares against (docs/design/reference-period.md).
export default {
  comparedWith: "Compared with",
  presetWmo: "{period} · WMO standard",
  custom: "Custom period…",
  from: "From",
  to: "To",
  apply: "Apply",
  note: "At least 20 years. Each country is compared with its own mean over these years.",
  enterYears: "Enter a start year and an end year, such as 1971 and 2000.",
  chooseYears: "Choose years from {first} to {latest}.",
  tooShort:
    "Choose at least {least} years: {years, plural, one {# year is} other {# years are}} too " +
    "short for a stable reference.",

  none: "No reference for {period}",
  noneWhy: "No reference for {period}: fewer than {least} of its {years} years have values.",
  noStripes:
    "No reference for {period}: fewer than {least} of its {years} years have values, so there " +
    "are no warming stripes against these years.",
  lineLeftOut: "{source} has no reference for {period}, so its line is left out.",
  redrawing: "Redrawing against {period}…",
  redrawn: "The page is drawn against {period}.",
  failed: "The page could not be drawn against {period}. Try again.",
} as const;
