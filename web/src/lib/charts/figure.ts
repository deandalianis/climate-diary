// The markup of one chart of a country page (docs/design/country-charts.md): the drawing at
// two sizes, a legend, a readout for hover and keyboard, its finding in one line, the rest
// of the text summary under "How this is made" and the same numbers as a table. One
// function for the build and for the browser, which redraws a chart against another
// reference period (docs/design/reference-period.md).
import type { Drawing } from "./draw";
import type { ChartModel } from "./model";

/** Text and attribute values escaped for HTML. */
export function escapeHtml(text: string | number): string {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** The id the chart's title and readout are named by. */
export function chartKey(id: string): string {
  return `chart-${id.replaceAll(/[^a-z0-9]+/gi, "-")}`;
}

function legend(model: ChartModel): string {
  const items = [
    `<li><span class="key key-line"></span>${escapeHtml(model.source)}</li>`,
    model.hasBand ? `<li><span class="key key-band"></span>95 % range</li>` : "",
    model.decades.length > 0 ? `<li><span class="key key-decade"></span>Decade mean</li>` : "",
    model.trend
      ? `<li><span class="key key-trend"></span>${escapeHtml(model.trend.label)}, with its 95 % interval</li>`
      : "",
    model.smooth
      ? `<li><span class="key key-smooth"></span>${escapeHtml(model.smooth.label)}</li>`
      : "",
    ...model.comparisons.map(
      (c) =>
        `<li><span class="${c.era5 ? "key key-era5" : "key key-compare"}"></span>${escapeHtml(c.label)}</li>`,
    ),
  ];
  return `<ul class="chart-legend" aria-label="Legend">${items.join("")}</ul>`;
}

function yearTable(model: ChartModel): string {
  const { columns, comparisons, rows } = model.table;
  const th = (text: string) => `<th scope="col">${escapeHtml(text)}</th>`;
  const head = [
    th("Year"),
    th(columns.value),
    columns.anomaly ? th(columns.anomaly) : "",
    columns.band ? th("95 % range") : "",
    columns.stations ? th("Stations") : "",
    ...comparisons.map(th),
  ].join("");
  const span =
    1 + Number(columns.anomaly !== null) + Number(columns.band) + Number(columns.stations);
  const td = (text: string) => `<td>${escapeHtml(text)}</td>`;
  const body = rows
    .map((row) => {
      const cells = row.note
        ? `<td class="muted" colspan="${span}">${escapeHtml(row.note)}</td>`
        : [
            td(row.value),
            columns.anomaly ? td(row.anomaly) : "",
            columns.band ? td(row.band) : "",
            columns.stations ? td(row.stations) : "",
          ].join("");
      return (
        `<tr data-year="${row.year}"><th scope="row">${row.year}</th>${cells}` +
        `${row.comparisons.map(td).join("")}</tr>`
      );
    })
    .join("");
  return (
    `<div class="table-wrap"><table><caption class="visually-hidden">` +
    `${escapeHtml(model.title)}, year by year</caption><thead><tr>${head}</tr></thead>` +
    `<tbody>${body}</tbody></table></div>`
  );
}

function decadeTable(model: ChartModel): string {
  if (model.decadeRows.length === 0) return "";
  const anomaly = model.table.columns.anomaly;
  const rows = model.decadeRows
    .map(
      (row) =>
        `<tr><th scope="row">${escapeHtml(row.period)}</th><td>${row.years}</td>` +
        `<td>${escapeHtml(row.value)}</td>` +
        (anomaly ? `<td>${escapeHtml(row.anomaly)}</td><td>${escapeHtml(row.change)}</td>` : "") +
        "</tr>",
    )
    .join("");
  return (
    `<div class="table-wrap"><table><caption>Decades with at least 7 of their 10 years shown` +
    `</caption><thead><tr><th scope="col">Decade</th><th scope="col">Years shown</th>` +
    `<th scope="col">${escapeHtml(model.table.columns.value)}</th>` +
    (anomaly
      ? `<th scope="col">${escapeHtml(anomaly)}</th><th scope="col">Against the decade before</th>`
      : "") +
    `</tr></thead><tbody>${rows}</tbody></table></div>`
  );
}

/** The inside of a chart's `<figure>`, the figure's attributes being `chartAttributes`. */
export function chartInner(model: ChartModel, wide: Drawing, narrow: Drawing): string {
  const key = chartKey(model.id);
  // The summary but its finding, which stays in view.
  const method = model.summary.filter((line) => line !== model.finding);
  const plot =
    `<div class="chart-plot" data-chart data-first="${model.first}" data-last="${model.last}" ` +
    `data-wide-x="${wide.x.join(",")}" data-wide-y="${wide.y.join(",")}" ` +
    `data-narrow-x="${narrow.x.join(",")}" data-narrow-y="${narrow.y.join(",")}">` +
    `${wide.svg}${narrow.svg}</div>`;
  return [
    `<figcaption><h4 id="${key}-title">${escapeHtml(model.title)}</h4>`,
    `<p class="chart-axis muted">${escapeHtml(model.axis)}</p></figcaption>`,
    legend(model),
    plot,
    `<p class="chart-readout" id="${key}-readout" aria-live="polite" hidden></p>`,
    `<p class="chart-finding">${escapeHtml(model.finding)}</p>`,
    method.length > 0
      ? `<details class="chart-more"><summary>How this is made</summary><div class="chart-summary">` +
        method.map((line) => `<p>${escapeHtml(line)}</p>`).join("") +
        `</div></details>`
      : "",
    `<details class="chart-table"><summary>Show as table</summary>`,
    yearTable(model),
    decadeTable(model),
    `</details>`,
  ].join("");
}

/** A chart whose series has no reference for the chosen period: its title and why. */
export function chartMissing(id: string, title: string, reason: string): string {
  const key = chartKey(id);
  return (
    `<figcaption><h4 id="${key}-title">${escapeHtml(title)}</h4></figcaption>` +
    `<p class="chart-missing muted">${escapeHtml(reason)}</p>`
  );
}
