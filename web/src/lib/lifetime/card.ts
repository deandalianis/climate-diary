// The result of the lifetime page as markup (docs/design/lifetime.md, "Where it sits"): it
// picks the pipeline's row of the birth year and puts it into words. No
// number is worked out here.
import type { SourceLabels } from "../country";
import { formatNumber, formatSigned, unitOf } from "../format";
import { escapeHtml, type Lang, type MessageKey } from "../i18n/lang";
import { countryPath } from "../paths";
import { spanText, type YearRange } from "../years";
import { writeChoice } from "./address";
import { chartSvg } from "./chart";
import type {
  Birth,
  LifetimeData,
  LifetimeEntry,
  LifetimeMeasurement,
  ShownMeasurement,
} from "./page";
import type { Town, TownEntry, TownStation } from "./towns";

const SIDE_YEARS = 10;

/** The words of a measurement: its headings, which give the answer, and what is counted. */
const WORDS = {
  "days.max_at_least_32.2c": {
    more: "lifetime.hotMore",
    fewer: "lifetime.hotFewer",
    unclear: "lifetime.hotUnclear",
    rare: "lifetime.hotRare",
    none: "lifetime.hotNone",
    about: "lifetime.hotAbout",
    chart: "lifetime.hotChart",
    means: "lifetime.hotMeans",
  },
  "days.min_at_most_0c": {
    more: "lifetime.frostMore",
    fewer: "lifetime.frostFewer",
    unclear: "lifetime.frostUnclear",
    rare: "lifetime.frostRare",
    none: "lifetime.frostNone",
    about: "lifetime.frostAbout",
    chart: "lifetime.frostChart",
    means: "lifetime.frostMeans",
  },
  "precipitation.total": {
    more: "lifetime.rainMore",
    fewer: "lifetime.rainFewer",
    unclear: "lifetime.rainUnclear",
    rare: "lifetime.rainRare",
    none: "lifetime.rainNone",
    about: "lifetime.rainAbout",
    chart: "lifetime.rainChart",
    means: "lifetime.rainMeans",
  },
} as const satisfies Record<LifetimeMeasurement, Record<string, MessageKey>>;

const firstTen = (born: number): YearRange => ({ first: born, last: born + SIDE_YEARS - 1 });

const latestTen = ({ comparison: { latest } }: ShownMeasurement): YearRange => ({
  first: latest.first_year,
  last: latest.last_year,
});

const overlaps = (entry: ShownMeasurement, born: number) =>
  firstTen(born).last >= latestTen(entry).first;

/** Where the values of a side start and end, or null where they reach both of its ends. */
function cutShort(
  side: YearRange,
  shown: { first_shown: number | null; last_shown: number | null },
): YearRange | null {
  const { first_shown: first, last_shown: last } = shown;
  if (first === null || last === null) return null;
  return first === side.first && last === side.last ? null : { first, last };
}

/** Whether a row compares: its result is not that one side is short of years. */
const compared = (birth: Birth) =>
  birth.result !== "few_first_years" && birth.result !== "few_latest_years";

/** Years in order, as runs. */
function runsOf(years: readonly number[]): YearRange[] {
  const runs: YearRange[] = [];
  for (const year of years) {
    const run = runs.at(-1);
    if (run && run.last === year - 1) run.last = year;
    else runs.push({ first: year, last: year });
  }
  return runs;
}

/** The birth years that can be compared, as runs of years. */
export const comparableBirths = (births: readonly Birth[]): YearRange[] =>
  runsOf(births.filter(compared).map((birth) => birth.birth_year));

const paragraph = (text: string, name = "") =>
  `<p${name && ` class="${name}"`}>${escapeHtml(text)}</p>`;

const overlapText = (l: Lang, first: YearRange, latest: YearRange): string =>
  l.t("lifetime.overlap", {
    firstSpan: spanText(first),
    latestSpan: spanText(latest),
    limit: latest.first - SIDE_YEARS,
  });

const comparableText = (l: Lang, runs: readonly YearRange[]): string =>
  l.t("lifetime.comparable", { spans: runs.map(spanText).join(", ") });

/** The years behind one side; `shown` is where its values start and end, if that is short. */
function sideText(l: Lang, side: YearRange, years: number, shown: YearRange | null): string {
  const span = spanText(side);
  if (years === 0) return l.t("lifetime.sideNone", { span });
  return shown
    ? l.t("lifetime.sideShort", { span, years, shown: spanText(shown) })
    : l.t("lifetime.side", { span, years });
}

/** What a measurement's card says: its heading and the sentences under it. */
export function cardWords(
  l: Lang,
  entry: LifetimeEntry,
  born: number,
): { heading: string; sentences: string[]; birth: Birth | null } {
  const words = WORDS[entry.id];
  const without = (...sentences: string[]) => ({
    heading: l.t(words.none),
    sentences,
    birth: null,
  });
  if (entry.status !== "shown") {
    if (entry.status === "not_applicable") {
      return without(
        // The other reason a count does not apply (docs/design/country-yearly-series.md)
        entry.neverReached === 0
          ? l.t("lifetime.nearlyEveryDay")
          : l.t("lifetime.neverReached", { years: entry.neverReached }),
      );
    }
    if (entry.status === "absent") return without(l.t("lifetime.absent"));
    if (entry.noBaseline) return without(l.t("lifetime.noBaseline"));
    return without(l.t("lifetime.tooFewYears", { years: entry.shownYears }));
  }

  const { latest, births } = entry.comparison;
  const [first, last] = [firstTen(born), latestTen(entry)];
  if (latest.value === null) {
    return without(l.t("lifetime.missingLatest", { years: latest.years, span: spanText(last) }));
  }
  if (overlaps(entry, born)) return without(overlapText(l, first, last));
  const birth = births.find((row) => row.birth_year === born);
  if (!birth || birth.value === null) {
    const runs = comparableBirths(births);
    return without(
      l.t("lifetime.missingFirst", { years: birth?.years ?? 0, span: spanText(first) }),
      runs.length > 0 ? comparableText(l, runs) : l.t("lifetime.noneComparable"),
    );
  }

  const plain = (value: number) => formatNumber(l, value, entry.decimals);
  const signed = (value: number) =>
    l.amount(formatSigned(l, value, entry.decimals), unitOf(l, value, entry.unit, entry.decimals));
  const means = l.t(words.means, {
    first: plain(birth.value),
    firstNumber: Number(birth.value.toFixed(entry.decimals)),
    firstSpan: spanText(first),
    latest: plain(latest.value),
    latestNumber: Number(latest.value.toFixed(entry.decimals)),
    latestSpan: spanText(last),
  });
  const { change, change_low: low, change_high: high, result } = birth;
  if (change === null || low === null || high === null) {
    return { heading: l.t(words.rare), sentences: [means, l.t("lifetime.changeRare")], birth };
  }
  const clear = result === "more" || result === "fewer";
  return {
    heading: l.t(clear ? words[result] : words.unclear),
    sentences: [
      means,
      l.t(clear ? "lifetime.changeClear" : "lifetime.changeUnclear", {
        change: signed(change),
        low: signed(low),
        high: signed(high),
      }),
    ],
    birth,
  };
}

/** A card; `of` is what it says of the station behind it, for a town. */
function card(l: Lang, entry: LifetimeEntry, born: number, sources: SourceLabels, of = ""): string {
  const { heading, sentences, birth } = cardWords(l, entry, born);
  const words = WORDS[entry.id];
  const parts = [
    `<h3>${escapeHtml(heading)}</h3>`,
    ...sentences.map((text) => paragraph(text)),
    of,
  ];
  if (entry.status === "shown") {
    const { latest } = entry.comparison;
    const [first, last] = [firstTen(born), latestTen(entry)];
    if (birth) {
      const svg = chartSvg(l, {
        firstYear: entry.firstYear,
        values: entry.values,
        sides: [
          { ...first, mean: birth.value },
          { ...last, mean: latest.value },
        ],
      });
      parts.push(
        `<figure>${svg ?? ""}<figcaption>${escapeHtml(l.t(words.chart))}</figcaption></figure>`,
        `<ul class="years"><li>${escapeHtml(sideText(l, first, birth.years, cutShort(first, birth)))}</li>` +
          `<li>${escapeHtml(sideText(l, last, latest.years, cutShort(last, latest)))}</li></ul>`,
      );
    }
    const flag = entry.restricted
      ? ` <strong class="flag">${escapeHtml(l.t("common.notCommercial"))}</strong>`
      : "";
    parts.push(
      paragraph(l.t(words.about), "about"),
      `<p class="source">${escapeHtml(l.t("lifetime.source", { source: sources[entry.source] ?? entry.source }))}${flag}</p>`,
    );
  } else {
    parts.push(paragraph(l.t(words.about), "about"));
  }
  return `<article class="card" data-measurement="${entry.id}">${parts.join("")}</article>`;
}

/** The whole result for a country and a birth year, but for its heading. */
export function resultHtml(
  l: Lang,
  data: LifetimeData,
  born: number,
  sources: SourceLabels,
): string {
  const place = l.place(data.code, data.name);
  const usable = data.measurements.filter(
    (entry) => entry.status === "shown" && comparableBirths(entry.comparison.births).length > 0,
  ) as ShownMeasurement[];
  const link =
    `<p><a href="${l.path(countryPath(data.code))}">` +
    `${escapeHtml(l.t("lifetime.countryPage", { place }))}</a></p>`;
  // Said once where it holds for all there is to compare, rather than on every card.
  const [one] = usable;
  const sameYears = usable.every((entry) => latestTen(entry).first === latestTen(one!).first);
  if (one && sameYears && overlaps(one, born)) {
    return paragraph(overlapText(l, firstTen(born), latestTen(one)), "notice") + link;
  }
  const numbers = data.measurements.some((entry) => cardWords(l, entry, born).birth !== null);
  const notice = one ? (numbers ? l.t("lifetime.average") : "") : l.t("lifetime.none", { place });
  const cards = data.measurements.map((entry) => card(l, entry, born, sources)).join("");
  return (notice && paragraph(notice, "notice")) + `<div class="cards">${cards}</div>${link}`;
}

/** Whether a country has a number to show for a birth year. */
export const hasNumbers = (l: Lang, data: LifetimeData, born: number): boolean =>
  data.measurements.some((entry) => cardWords(l, entry, born).birth !== null);

/** Where the station of a card lies and what it has. */
function stationHtml(l: Lang, station: TownStation): string {
  const { name, abroad, km, higher, record, years } = station;
  const lines = [
    abroad === null
      ? l.t("lifetime.station", { name })
      : l.t("lifetime.stationAbroad", { name, place: l.place(abroad, undefined) }),
    // `km` is a whole number, 0 for less than half a kilometre.
    l.t("lifetime.distance", { km }),
    higher === 0
      ? l.t("lifetime.sameHeight")
      : l.t(higher > 0 ? "lifetime.higher" : "lifetime.lower", { metres: Math.abs(higher) }),
    l.t("lifetime.record", { span: spanText(record), years }),
  ];
  return `<ul class="station">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`;
}

export interface TownResult {
  town: Town;
  /** The country's own comparisons, for the link to them. */
  country: LifetimeData;
  entries: readonly TownEntry[];
  /** The latest ten years, or null where no station can answer for the town. */
  latest: YearRange | null;
}

/** The whole result for a town and a birth year, but for its heading. */
export function townResultHtml(
  l: Lang,
  result: TownResult,
  born: number,
  sources: SourceLabels,
): string {
  const { town, country, entries, latest } = result;
  const place = l.place(country.code, country.name);
  const link = hasNumbers(l, country, born)
    ? `<p><a href="${escapeHtml(writeChoice(country.code, born))}">${escapeHtml(l.t("lifetime.townCountry", { place, born }))}</a></p>`
    : "";
  if (!latest)
    return paragraph(l.t("lifetime.townNoStation", { town: town.name }), "notice") + link;
  const first = firstTen(born);
  if (first.last >= latest.first) {
    return paragraph(overlapText(l, first, latest), "notice");
  }

  const cards = entries.map((entry) => {
    if (entry.status === "station")
      return card(l, entry.shown, born, sources, stationHtml(l, entry.station));
    const words = WORDS[entry.id];
    const why =
      entry.births.length > 0
        ? [
            l.t("lifetime.townNoneForYear", { span: spanText(first) }),
            comparableText(l, runsOf(entry.births)),
          ]
        : [l.t("lifetime.townNoneForThis")];
    return (
      `<article class="card" data-measurement="${entry.id}"><h3>${escapeHtml(l.t(words.none))}</h3>` +
      `${why.map((text) => paragraph(text)).join("")}${paragraph(l.t(words.about), "about")}</article>`
    );
  });
  const stations = entries.flatMap((e) => (e.status === "station" ? [e.station.id] : []));
  const notice =
    stations.length > 0
      ? paragraph(l.t("lifetime.oneStation"), "notice") +
        paragraph(l.t("lifetime.notTheTown"), "notice") +
        (new Set(stations).size > 1 ? paragraph(l.t("lifetime.differentStations"), "notice") : "")
      : "";
  return `${notice}<div class="cards">${cards.join("")}</div>${link}`;
}
