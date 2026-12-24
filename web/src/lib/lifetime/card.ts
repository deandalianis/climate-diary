// The result of the lifetime page as markup (docs/design/lifetime.md, "Where it sits"): it
// picks the pipeline's row of the birth year and puts it into the words of messages.ts. No
// number is worked out here.
import { escapeHtml } from "../charts/figure";
import { formatNumber, formatSigned } from "../format";
import { countryPath } from "../paths";
import { chartSvg } from "./chart";
import { CHANGE, MEASUREMENTS, MISSING, RESULT, sideYears, type Years } from "./messages";
import type { Birth, LifetimeData, LifetimeEntry, ShownMeasurement } from "./page";

const SIDE_YEARS = 10;

const firstTen = (born: number): Years => ({ first: born, last: born + SIDE_YEARS - 1 });

const latestTen = ({ comparison: { latest } }: ShownMeasurement): Years => ({
  first: latest.first_year,
  last: latest.last_year,
});

const overlaps = (entry: ShownMeasurement, born: number) =>
  firstTen(born).last >= latestTen(entry).first;

/** Where the values of a side start and end, or null where they reach both of its ends. */
function cutShort(
  side: Years,
  shown: { first_shown: number | null; last_shown: number | null },
): Years | null {
  const { first_shown: first, last_shown: last } = shown;
  if (first === null || last === null) return null;
  return first === side.first && last === side.last ? null : { first, last };
}

/** Whether a row compares: its result is not that one side is short of years. */
const compared = (birth: Birth) =>
  birth.result !== "few_first_years" && birth.result !== "few_latest_years";

/** The birth years that can be compared, as runs of years. */
export function comparableBirths(births: readonly Birth[]): Years[] {
  const runs: Years[] = [];
  for (const { birth_year: year } of births.filter(compared)) {
    const run = runs.at(-1);
    if (run && run.last === year - 1) run.last = year;
    else runs.push({ first: year, last: year });
  }
  return runs;
}

const paragraph = (text: string, name = "") =>
  `<p${name && ` class="${name}"`}>${escapeHtml(text)}</p>`;

/** What a measurement's card says: its heading and the sentences under it. */
export function cardWords(
  entry: LifetimeEntry,
  born: number,
): { heading: string; sentences: string[]; birth: Birth | null } {
  const words = MEASUREMENTS[entry.id];
  const without = (...sentences: string[]) => ({
    heading: words.noComparison,
    sentences,
    birth: null,
  });
  if (entry.status !== "shown") {
    if (entry.status === "not_applicable") return without(MISSING.neverReached(entry.neverReached));
    if (entry.status === "absent") return without(MISSING.absent);
    if (entry.noBaseline) return without(MISSING.noBaseline);
    return without(MISSING.tooFewYears(entry.shownYears));
  }

  const { latest, births } = entry.comparison;
  const [first, last] = [firstTen(born), latestTen(entry)];
  if (latest.value === null) return without(MISSING.latestYears(last, latest.years));
  if (overlaps(entry, born)) return without(RESULT.overlap(first, last));
  const birth = births.find((row) => row.birth_year === born);
  if (!birth || birth.value === null) {
    const runs = comparableBirths(births);
    return without(
      MISSING.firstYears(first, birth?.years ?? 0),
      runs.length > 0 ? MISSING.comparable(runs) : MISSING.noneComparable,
    );
  }

  const plain = (value: number) => formatNumber(value, entry.decimals);
  const signed = (value: number) => `${formatSigned(value, entry.decimals)} ${entry.unit}`;
  const means = words.means(plain(birth.value), first, plain(latest.value), last);
  const { change, change_low: low, change_high: high, result } = birth;
  if (change === null || low === null || high === null) {
    return { heading: words.rare, sentences: [means, CHANGE.rare], birth };
  }
  const clear = result === "more" || result === "fewer";
  return {
    heading: clear ? words[result] : words.unclear,
    sentences: [
      means,
      CHANGE[clear ? "clear" : "unclear"](signed(change), signed(low), signed(high)),
    ],
    birth,
  };
}

function card(entry: LifetimeEntry, born: number): string {
  const { heading, sentences, birth } = cardWords(entry, born);
  const words = MEASUREMENTS[entry.id];
  const parts = [`<h3>${escapeHtml(heading)}</h3>`, ...sentences.map((text) => paragraph(text))];
  if (entry.status === "shown") {
    const { latest } = entry.comparison;
    const [first, last] = [firstTen(born), latestTen(entry)];
    if (birth) {
      const svg = chartSvg({
        firstYear: entry.firstYear,
        values: entry.values,
        sides: [
          { ...first, mean: birth.value },
          { ...last, mean: latest.value },
        ],
      });
      parts.push(
        `<figure>${svg ?? ""}<figcaption>${escapeHtml(words.chart)}</figcaption></figure>`,
        `<ul class="years"><li>${escapeHtml(sideYears(first, birth.years, cutShort(first, birth)))}</li>` +
          `<li>${escapeHtml(sideYears(last, latest.years, cutShort(last, latest)))}</li></ul>`,
      );
    }
    const flag = entry.restricted ? ` <strong class="flag">${RESULT.restricted}</strong>` : "";
    parts.push(
      paragraph(words.about, "about"),
      `<p class="source">${escapeHtml(RESULT.source(entry.source))}${flag}</p>`,
    );
  } else {
    parts.push(paragraph(words.about, "about"));
  }
  return `<article class="card" data-measurement="${entry.id}">${parts.join("")}</article>`;
}

/** The whole result for a country and a birth year, but for its heading. */
export function resultHtml(data: LifetimeData, born: number): string {
  const usable = data.measurements.filter(
    (entry) => entry.status === "shown" && comparableBirths(entry.comparison.births).length > 0,
  ) as ShownMeasurement[];
  const link = `<p><a href="${countryPath(data.code)}">${escapeHtml(RESULT.countryPage(data.name))}</a></p>`;
  // Said once where it holds for all there is to compare, rather than on every card.
  const [one] = usable;
  const sameYears = usable.every((entry) => latestTen(entry).first === latestTen(one!).first);
  if (one && sameYears && overlaps(one, born)) {
    return paragraph(RESULT.overlap(firstTen(born), latestTen(one)), "notice") + link;
  }
  const numbers = data.measurements.some((entry) => cardWords(entry, born).birth !== null);
  const notice = one ? (numbers ? RESULT.average : "") : RESULT.none(data.name);
  const cards = data.measurements.map((entry) => card(entry, born)).join("");
  return (notice && paragraph(notice, "notice")) + `<div class="cards">${cards}</div>${link}`;
}
