// The compare page's chart and tables as markup, from the files of the chosen places
// (docs/design/compare.md, "The compare page"). No number is worked out here.
import { escapeHtml } from "../charts/figure";
import { formatNumber, formatSigned } from "../format";
import { countryPath, DATA_PATH } from "../paths";
import { valueIn, yearAt } from "../years";
import { drawChart, type Drawing, type Line } from "./chart";
import { CHART, inText, NOTICES, RESTRICTED } from "./messages";
import { given, percent, rate } from "./numbers";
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

function missing({ kind, measurements }: PlaceData, id: string): string {
  const status = measurements[id]?.status;
  if (status === undefined) return CHART.missing.absent;
  return status === "not_applicable" ? CHART.missing.notApplicable : CHART.missing[kind];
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

function trendRow({ slot, data }: ChosenPlace, m: ComparedMeasurement): string {
  const series = shownSeries(data, m.id);
  const head =
    `<th scope="row">${swatch(slot)}${slot + 1} ` +
    `<a href="${countryPath(data.code)}">${escapeHtml(data.name)}</a></th>`;
  if (!series) return `<tr>${head}<td colspan="4">${escapeHtml(missing(data, m.id))}</td></tr>`;
  const { trend } = series;
  const numbers = given(trend);
  const digits = m.trendDecimals;
  const cells = numbers
    ? `<td class="num">${rate(numbers.rate, digits)} ${escapeHtml(m.unit)}` +
      (numbers.low <= 0 && numbers.high >= 0 ? ` <small>${CHART.noClearTrend}</small>` : "") +
      `</td><td class="num">${CHART.interval(rate(numbers.low, digits), rate(numbers.high, digits))}</td>` +
      `<td class="num">${trend!.first_year}–${trend!.last_year}</td>`
    : `<td colspan="3">${escapeHtml(CHART.noTrend(trend?.reason ?? null))}</td>`;
  const covered = land(series);
  const about = [
    series.source,
    covered && CHART.land(percent(covered.share), covered.year),
    data.most && CHART.most(data.most.name, percent(data.most.share)),
  ].filter((text): text is string => Boolean(text));
  const flag = series.restricted
    ? ` <a class="flag" href="${DATA_PATH}#licences">${RESTRICTED}</a>`
    : "";
  return (
    `<tr>${head}${cells}<td class="about">` +
    about.map((text) => `<span>${escapeHtml(text)}</span>`).join(" ") +
    `${flag}</td></tr>`
  );
}

function trendTable(places: readonly ChosenPlace[], m: ComparedMeasurement): string {
  const { columns } = CHART;
  return (
    `<h3 id="compare-trends">${CHART.trends}</h3>` +
    `<div class="table-wrap"><table class="trends" aria-labelledby="compare-trends"><thead><tr>` +
    [columns.place, columns.trend, columns.interval, columns.years, columns.about]
      .map((name) => `<th scope="col">${name}</th>`)
      .join("") +
    `</tr></thead><tbody>${places.map((place) => trendRow(place, m)).join("")}</tbody></table></div>` +
    `<p class="muted small">${CHART.untested}</p>`
  );
}

function valueTable(
  drawn: readonly { place: ChosenPlace; series: PlaceSeries }[],
  m: ComparedMeasurement,
  first: number,
  last: number,
): string {
  const text = (value: number | null) =>
    value === null
      ? "–"
      : m.ratio
        ? formatNumber(value, m.decimals)
        : formatSigned(value, m.decimals);
  const rows: string[] = [];
  for (let year = first; year <= last; year++) {
    const cells = drawn.map(
      ({ series }) =>
        `<td class="num">${text(valueIn(series.anomaly ?? [], series.first_year!, year))}</td>`,
    );
    rows.push(`<tr data-year="${year}"><th scope="row">${year}</th>${cells.join("")}</tr>`);
  }
  return (
    `<details class="chart-table"><summary>${CHART.values}</summary><div class="table-wrap"><table>` +
    `<caption>${escapeHtml(CHART.caption(m.name, m.unit))}</caption>` +
    `<thead><tr><th scope="col">${CHART.year}</th>` +
    drawn.map(({ place }) => `<th scope="col">${escapeHtml(place.data.name)}</th>`).join("") +
    `</tr></thead><tbody>${rows.join("")}</tbody></table></div></details>`
  );
}

const numbers = (pair: readonly [number, number]) => pair.join(",");
const range = (size: string, { xs, ys }: Drawing) =>
  ` data-${size}-x="${numbers(xs)}" data-${size}-y="${numbers(ys)}"`;

/** The chart of the chosen places with its tables. */
export function resultHtml(places: readonly ChosenPlace[], m: ComparedMeasurement): string {
  const drawn = places.flatMap((place) => {
    const series = shownSeries(place.data, m.id);
    return series ? [{ place, series }] : [];
  });
  const chart = drawChart(
    drawn.map(({ place, series }): Line => ({
      slot: place.slot,
      name: place.data.name,
      firstYear: series.first_year!,
      anomaly: series.anomaly ?? [],
      smooth: series.anomaly_smooth ?? [],
      smoothLine: series.smooth_line ?? [],
    })),
    m.ratio ? 100 : 0,
  );
  if (!chart) return `<p>${escapeHtml(NOTICES.none(m.name))}</p>${trendTable(places, m)}`;
  const { first, last, drawings } = chart;
  const title = `${m.name}: ${drawn.map(({ place }) => inText(place.data.code, place.data.name)).join(", ")}`;
  return [
    `<figure class="chart compare-chart"><figcaption><h2>${escapeHtml(title)}</h2>`,
    `<p class="chart-axis muted">${escapeHtml(m.ratio ? CHART.axisRatio(m.name) : CHART.axis(m.name, m.unit))}</p></figcaption>`,
    `<div class="chart-plot" data-chart data-first="${first}" data-last="${last}"`,
    `${range("wide", drawings.wide)}${range("narrow", drawings.narrow)}>`,
    `${drawings.wide.svg}${drawings.narrow.svg}</div>`,
    `<p class="chart-readout" aria-live="polite" hidden></p>`,
    `<p class="muted small">${CHART.lines}</p>`,
    valueTable(drawn, m, first, last),
    `</figure>`,
    trendTable(places, m),
  ].join("");
}
