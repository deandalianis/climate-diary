// The compare page's chart and tables as markup, from the files of the chosen places
// (docs/design/compare.md, "The compare page"). No number is worked out here.
import { formatNumber, formatSigned } from "../format";
import { escapeHtml, type Lang, type MessageKey } from "../i18n/lang";
import type { SourceLabels } from "../country";
import { countryPath, DATA_PATH } from "../paths";
import { valueIn, yearAt } from "../years";
import { drawChart, type Drawing, type Line } from "./chart";
import { given, interval, percent, rateOf } from "./numbers";
import type { ComparedMeasurement, PlaceData, PlaceSeries } from "./page";

export interface ChosenPlace {
  slot: number;
  data: PlaceData;
}

/** A place's series of the measurement where it has a shown one. */
const shownSeries = (place: PlaceData, id: string): PlaceSeries | null => {
  const series = place.measurements[id];
  return series?.status === "shown" ? series : null;
};

const MISSING: Record<PlaceData["kind"], MessageKey> = {
  country: "compare.missingCountry",
  region: "compare.missingRegion",
  world: "compare.missingWorld",
};

function missing({ kind, measurements }: PlaceData, id: string): MessageKey {
  const status = measurements[id]?.status;
  if (status === undefined) return "compare.missingAbsent";
  return status === "not_applicable" ? "compare.missingNotApplicable" : MISSING[kind];
}

/** The land behind a mean of countries in its last year with a value. */
function land(series: PlaceSeries): { share: number; year: number } | null {
  const { land_share: shares, anomaly = [], first_year: first } = series;
  if (!shares || first === undefined) return null;
  for (let i = anomaly.length - 1; i >= 0; i--) {
    const share = shares[i];
    if (anomaly[i] != null && share != null) return { share, year: yearAt(first, i) };
  }
  return null;
}

const swatch = (slot: number) => `<span class="swatch slot-${slot}" aria-hidden="true"></span>`;

function trendRow(
  l: Lang,
  { slot, data }: ChosenPlace,
  m: ComparedMeasurement,
  sources: SourceLabels,
): string {
  const series = shownSeries(data, m.id);
  const head =
    `<th scope="row">${swatch(slot)}${slot + 1} ` +
    `<a href="${l.path(countryPath(data.code))}">` +
    `${escapeHtml(l.place(data.code, data.name).name)}</a></th>`;
  if (!series) {
    return `<tr>${head}<td colspan="4">${escapeHtml(l.t(missing(data, m.id)))}</td></tr>`;
  }
  const { trend } = series;
  const numbers = given(trend);
  const digits = m.trendDecimals;
  const none = trend?.reason
    ? l.t("compare.noTrendWhy", { reason: l.reason(trend.reason) })
    : l.t("compare.noTrend");
  const cells = numbers
    ? `<td class="num">${escapeHtml(rateOf(l, numbers.rate, m.unit, digits))}` +
      (numbers.low <= 0 && numbers.high >= 0
        ? ` <small>${escapeHtml(l.t("compare.noClearTrend"))}</small>`
        : "") +
      `</td><td class="num">${interval(l, numbers.low, numbers.high, digits)}</td>` +
      `<td class="num">${trend!.first_year}–${trend!.last_year}</td>`
    : `<td colspan="3">${escapeHtml(none)}</td>`;
  const covered = land(series);
  const about = [
    sources[series.source] ?? series.source,
    covered && l.t("compare.land", { share: percent(l, covered.share), year: covered.year }),
    data.most &&
      l.t("compare.most", {
        place: l.place(data.most.code, data.most.name),
        share: percent(l, data.most.share),
      }),
  ].filter((text): text is string => Boolean(text));
  const flag = series.restricted
    ? ` <a class="flag" href="${l.path(DATA_PATH)}#licences">` +
      `${escapeHtml(l.t("common.notCommercial"))}</a>`
    : "";
  return (
    `<tr>${head}${cells}<td class="about">` +
    about.map((text) => `<span>${escapeHtml(text)}</span>`).join(" ") +
    `${flag}</td></tr>`
  );
}

function trendTable(
  l: Lang,
  places: readonly ChosenPlace[],
  m: ComparedMeasurement,
  sources: SourceLabels,
): string {
  const columns: MessageKey[] = [
    "compare.columnPlace",
    "compare.columnTrend",
    "compare.columnInterval",
    "compare.columnYears",
    "compare.columnAbout",
  ];
  return (
    `<h3 id="compare-trends">${escapeHtml(l.t("compare.trends"))}</h3>` +
    `<div class="table-wrap"><table class="trends" aria-labelledby="compare-trends"><thead><tr>` +
    columns.map((key) => `<th scope="col">${escapeHtml(l.t(key))}</th>`).join("") +
    `</tr></thead><tbody>${places.map((place) => trendRow(l, place, m, sources)).join("")}` +
    `</tbody></table></div>` +
    `<p class="muted small">${escapeHtml(l.t("compare.untested"))}</p>`
  );
}

function valueTable(
  l: Lang,
  drawn: readonly { place: ChosenPlace; series: PlaceSeries }[],
  m: ComparedMeasurement,
  first: number,
  last: number,
): string {
  const text = (value: number | null) =>
    value === null
      ? "–"
      : m.ratio
        ? formatNumber(l, value, m.decimals)
        : formatSigned(l, value, m.decimals);
  const rows: string[] = [];
  for (let year = first; year <= last; year++) {
    const cells = drawn.map(
      ({ series }) =>
        `<td class="num">${text(valueIn(series.anomaly ?? [], series.first_year!, year))}</td>`,
    );
    rows.push(`<tr data-year="${year}"><th scope="row">${year}</th>${cells.join("")}</tr>`);
  }
  return (
    `<details class="chart-table"><summary>${escapeHtml(l.t("compare.values"))}</summary><div class="table-wrap"><table>` +
    `<caption>${escapeHtml(l.t("compare.caption", { name: m.name, unit: l.unit(m.unit) }))}</caption>` +
    `<thead><tr><th scope="col">${escapeHtml(l.t("compare.year"))}</th>` +
    drawn
      .map(
        ({ place }) =>
          `<th scope="col">${escapeHtml(l.place(place.data.code, place.data.name).name)}</th>`,
      )
      .join("") +
    `</tr></thead><tbody>${rows.join("")}</tbody></table></div></details>`
  );
}

const numbers = (pair: readonly [number, number]) => pair.join(",");
const range = (size: string, { xs, ys }: Drawing) =>
  ` data-${size}-x="${numbers(xs)}" data-${size}-y="${numbers(ys)}"`;

/** The chart of the chosen places with its tables. */
export function resultHtml(
  l: Lang,
  places: readonly ChosenPlace[],
  m: ComparedMeasurement,
  sources: SourceLabels,
): string {
  const drawn = places.flatMap((place) => {
    const series = shownSeries(place.data, m.id);
    return series ? [{ place, series }] : [];
  });
  const chart = drawChart(
    l,
    drawn.map(({ place, series }): Line => ({
      slot: place.slot,
      name: l.place(place.data.code, place.data.name).name,
      firstYear: series.first_year!,
      anomaly: series.anomaly ?? [],
      smooth: series.anomaly_smooth ?? [],
      smoothLine: series.smooth_line ?? [],
    })),
    m.ratio ? 100 : 0,
  );
  const trends = trendTable(l, places, m, sources);
  if (!chart) {
    return `<p>${escapeHtml(l.t("compare.noticeNone", { name: m.name }))}</p>${trends}`;
  }
  const { first, last, drawings } = chart;
  const title = l.t("compare.figure", {
    name: m.name,
    places: drawn
      .map(({ place }) =>
        l.t("compare.figurePlace", { place: l.place(place.data.code, place.data.name) }),
      )
      .join(", "),
  });
  const axis = l.t(m.ratio ? "compare.axisRatio" : "compare.axis", {
    name: m.name,
    unit: l.unit(m.unit),
  });
  return [
    `<figure class="chart compare-chart"><figcaption><h2>${escapeHtml(title)}</h2>`,
    `<p class="chart-axis muted">${escapeHtml(axis)}</p></figcaption>`,
    `<div class="chart-plot" data-chart data-first="${first}" data-last="${last}"`,
    `${range("wide", drawings.wide)}${range("narrow", drawings.narrow)}>`,
    `${drawings.wide.svg}${drawings.narrow.svg}</div>`,
    `<p class="chart-readout" aria-live="polite" hidden></p>`,
    `<p class="muted small">${escapeHtml(l.t("compare.lines"))}</p>`,
    valueTable(l, drawn, m, first, last),
    `</figure>`,
    trends,
  ].join("");
}
