// The lifetime page (docs/design/lifetime.md, "Words"). `born` is a birth year; `span` and the
// like are a year or a range of years.
export default {
  title: "Weather in your lifetime",
  description:
    "Choose a country and the year you were born, and see how hot days, frost days and rain " +
    "have changed since your first ten years.",
  lead:
    "Hot days, frost days and rain in your first ten years, against the latest ten. Choose a " +
    "country and the year you were born.",
  country: "Country",
  chooseCountry: "Choose a country",
  born: "Year you were born",
  bornHint: "Four digits, {first} to {last}",
  submit: "Show the change",
  private: "The year stays in your browser: it is not sent to us, and this page has no analytics.",
  privateTown:
    "The year and the town stay in your browser: they are not sent to us, and this page has no " +
    "analytics. For a town, the page asks us for the towns of its country and for the weather " +
    "stations of the area around it, which holds at least 100 towns or all of the country's. " +
    "The address of a result holds the town and the year, so a link you share does too.",
  loading: "Loading the comparison…",
  noScript:
    "This page needs JavaScript to compare. The pages of the countries have every yearly value " +
    "without it. <a>All countries</a>",

  // The field for a town.
  town: "Town (optional)",
  townHint: "Leave it empty for the whole country",
  townList: "Towns",
  townLoading: "Loading the towns…",
  townMatches: "{found, plural, one {# match.} other {# matches.}}",
  townMatchesMore: "The first {shown} of {found} matches. Type more to narrow them.",
  townNoMatch: "No town in the list starts with this.",
  townNone:
    "No weather station can answer for a town in {place}, so the comparison is the country's.",
  townCredit: "Town names and places: <a>GeoNames</a>, <a2>CC BY 4.0</a2>",
  // What tells two towns of one name apart.
  townNear: "near {town}",

  errorTownUnknown:
    "“{typed}” is not in the list of towns. Choose one from the list, or leave the field empty.",
  errorTownSeveral:
    "Several towns are called “{typed}”. Choose one from the list, or leave the field empty.",
  errorTownGone:
    "The town in this address is not in the list. Choose one, or leave the field empty.",
  errorTowns: "The towns could not be loaded. Try again, or leave the field empty.",
  errorCountry: "Choose a country.",
  errorBorn: "Write the year you were born with four digits, from {first} to {last}.",
  errorLoad: "The comparison could not be loaded. Check your connection and try again.",

  // The result.
  result: "{place}, for someone born in {born}",
  average: "Each number is an average over the country's weather stations; your town may differ.",
  none: "{place} has no comparison for any birth year. Each measurement says why.",
  overlap:
    "Your first ten years, {firstSpan}, share years with the latest ten, {latestSpan}, so " +
    "they cannot be compared yet. A comparison needs a birth year of {limit} or earlier.",
  source: "Source: {source}",
  countryPage: "Every year and more measurements for {place}",

  // A town's result.
  townResult: "{town}, {place}, for someone born in {born}",
  oneStation:
    "Each card shows the record of one weather station near the town. It is not adjusted for " +
    "times when the station moved, got new instruments or was read at another hour.",
  notTheTown:
    "The numbers and their intervals are the station's, not the town's. The town can differ, " +
    "more so by the sea or at another height, and a neighbouring station may show no clear change.",
  differentStations: "The cards come from different stations.",
  station: "Station: {name}",
  stationAbroad: "Station: {name}, in {place}",
  distance: "{km, plural, =0 {Less than 1 km from the town} other {# km from the town}}",
  sameHeight: "At about the height of the town",
  higher: "{metres} m higher than the town",
  lower: "{metres} m lower than the town",
  record: "Record: {span}, {years, plural, one {# year} other {# years}} with a value",
  townNoStation:
    "No weather station can answer for {town}. It takes one within 75 km and 200 m of the " +
    "town's height, with 30 years of records or more that reach into the latest ten. The " +
    "stations near may be too far, too high or too low, have too few years, or have ended.",
  townNoneForThis:
    "No weather station within 75 km and 200 m of the town's height has a long enough record " +
    "of this that reaches into the latest ten years.",
  townNoneForYear:
    "No station near has a record to use for your first ten years, {span}. It takes values in " +
    "7 of them, and no gap of 10 years or more since.",
  townCountry: "The average of the weather stations of {place}, for someone born in {born}",

  // The headings, which give the answer, and what is counted. `first` and `latest` are means
  // as they are written, `firstNumber` and `latestNumber` their numbers for a plural.
  hotMore: "More hot days",
  hotFewer: "Fewer hot days",
  hotUnclear: "No clear change in hot days",
  hotRare: "Hot days are rare here",
  hotNone: "Hot days: no comparison",
  hotAbout: "A hot day reaches 32.2 °C (90 °F) or more.",
  hotChart: "Hot days in each year. The lines are the averages of the two ten-year periods.",
  hotMeans:
    "On average {first} hot days a year in your first ten years ({firstSpan}), and {latest} in " +
    "the latest ten ({latestSpan}).",
  frostMore: "More frost days",
  frostFewer: "Fewer frost days",
  frostUnclear: "No clear change in frost days",
  frostRare: "Frost days are rare here",
  frostNone: "Frost days: no comparison",
  frostAbout: "A frost day falls to 0 °C (32 °F) or less.",
  frostChart: "Frost days in each year. The lines are the averages of the two ten-year periods.",
  frostMeans:
    "On average {first} frost days a year in your first ten years ({firstSpan}), and {latest} " +
    "in the latest ten ({latestSpan}).",
  rainMore: "More rain",
  rainFewer: "Less rain",
  rainUnclear: "No clear change in rain",
  rainRare: "Rain is rare here",
  rainNone: "Rain: no comparison",
  rainAbout: "Rain includes melted snow, in millimetres a year.",
  rainChart:
    "Millimetres of rain in each year. The lines are the averages of the two ten-year periods.",
  rainMeans:
    "On average {first} mm of rain a year in your first ten years ({firstSpan}), and {latest} " +
    "mm in the latest ten ({latestSpan}).",

  // After the two means. `change`, `low` and `high` carry their sign and unit.
  changeClear:
    "That is a change of {change} a year. Allowing for the ups and downs between years, it is " +
    "between {low} and {high} (95 % interval).",
  changeUnclear:
    "The difference of {change} a year can come from the ordinary ups and downs between years: " +
    "the real change could be anywhere from {low} to {high} (95 % interval). That does not " +
    "mean that nothing changed.",
  changeRare: "With so few days a difference means little, so none is given.",

  // The years behind one side; `shown` is where its values start and end, if that is short.
  sideNone: "{span}: no year has a value",
  side: "{span}: {years} of 10 years have a value",
  sideShort: "{span}: {years} of 10 years have a value, for {shown} only",

  // Why a measurement has no number.
  missingFirst:
    "{years, plural, =0 {None of your first ten years, {span}, has a value here.} one {Only # " +
    "of your first ten years, {span}, has a value here; a comparison needs 7.} other {Only # " +
    "of your first ten years, {span}, have a value here; a comparison needs 7.}}",
  missingLatest:
    "{years, plural, =0 {None of the latest ten years, {span}, has a value here, so no birth " +
    "year can be compared.} one {Only # of the latest ten years, {span}, has a value here; a " +
    "comparison needs 7, so no birth year can be compared.} other {Only # of the latest ten " +
    "years, {span}, have a value here; a comparison needs 7, so no birth year can be compared.}}",
  comparable: "Birth years that can be compared here: {spans}.",
  noneComparable: "No birth year can be compared here.",
  tooFewYears:
    "{years, plural, =0 {No year can be shown here, for want of records; a country needs 30.} " +
    "one {Only # year can be shown here, for want of records; a country needs 30.} other {Only " +
    "# years can be shown here, for want of records; a country needs 30.}}",
  noBaseline:
    "The records here cover too little of 1991–2020, the years every country series needs.",
  neverReached:
    "{years, plural, =1 {The one year with records here has no such day.} other {None of the # " +
    "years with records here has such a day.}}",
  nearlyEveryDay:
    "Nearly every day of the year is such a day here, so the count cannot show a change.",
  absent: "The data has no usable values of this here.",

  how: "How this is worked out",
  howSides:
    "Your first ten years start with the year you were born. The latest ten are the same for " +
    "every country. Each number is the average of the years that have a value, and each side " +
    "needs at least 7 of its 10. Years without a value are left out, never filled in.",
  howInterval:
    "The interval says how far chance alone could move the difference between two sets of ten " +
    "years, allowing for neighbouring years being alike. A change is called clear only when " +
    "the whole interval lies on one side of zero.",
  howTests:
    "Three measurements are tested at once. Even if nothing had changed, up to about one page in " +
    "seven would call at least one of them clear, and trying more years or countries adds " +
    "chances.",
  howStations:
    "The interval covers chance between years only. It does not cover stations that moved, " +
    "changed instruments, opened or closed, so the stations behind the two sides can differ. " +
    "A yearly count or total can miss up to 60 days, and nothing is added for them, so it can " +
    "be low. Where one period has more gaps than the other, that alone makes a difference.",
  howTrends:
    "Twenty years of the record are used here, and all of them in the trends on the country " +
    "pages. They answer different questions, so they can differ. Neither says why something " +
    "changed.",
  // Where the set has towns.
  howTowns:
    "For a town, the page takes the nearest weather station within 75 km and 200 m of its " +
    "height that has 30 years of records or more, with enough of your first ten years and of " +
    "the latest ten. Only the record after its last gap of 10 years or more counts. It can be " +
    "another station for rain than for hot days, and another one for another birth year, so " +
    "two results can differ because their stations do. Stations near each other can share a " +
    "change of instruments or of the hour of reading, so their agreeing does not prove a " +
    "change of the weather.",
  toMethodology: "The methodology",

  // The link of a country page.
  fromCountry: "Weather in your lifetime: compare your first ten years here with the latest ten",
} as const;
