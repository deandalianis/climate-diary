// A country page against another reference period (docs/design/reference-period.md, "What
// follows the period"). The page is built against 1991–2020; with `?ref=` in the address,
// or a period chosen in its control, this fetches the page's data file, re-bases each
// series and redraws in place: the charts (Observable Plot, loaded only then), the warming
// stripes, the latest year's tile and the "Against …" column. Going back to 1991–2020 puts
// the page's own markup back.
import { chartInner, chartMissing } from "../lib/charts/figure";
import { chartModel } from "../lib/charts/model";
import { latestTile, sourceLabel } from "../lib/country";
import { formatAnomaly } from "../lib/format";
import { moreWords, pageLang } from "../lib/i18n/client";
import { stripeColour } from "../lib/map/colour";
import { pageFilePath } from "../lib/paths";
import {
  isDefaultPeriod,
  noReference,
  noReferenceReason,
  periodFromSearch,
  periodLabel,
  rebaseEntry,
  withPeriod,
  type Period,
} from "../lib/reference";
import type { PageData } from "../lib/reference-page";
import { valueIn } from "../lib/years";
import { initChartReadouts } from "./chart-readout";
import { initReferenceControl } from "./reference-control";

/** What the build wrote and this changed, to put back for 1991–2020. */
const kept: (() => void)[] = [];
const keptInner = new WeakSet<Element>();
const keptAttributes = new WeakMap<Element, Set<string>>();

/**
 * Keeps the build's inner markup of `element` once, before it is first changed. A chart's
 * readout is taken out of the copy (its cursor line and the mark that it is set up), so
 * it is set up again on the markup put back.
 */
function keepInner(element: Element): void {
  if (keptInner.has(element)) return;
  keptInner.add(element);
  const copy = element.cloneNode(true) as Element;
  for (const cursor of copy.querySelectorAll(".c-cursor")) cursor.remove();
  for (const ready of copy.querySelectorAll("[data-ready]")) ready.removeAttribute("data-ready");
  const html = copy.innerHTML;
  kept.push(() => {
    element.innerHTML = html;
    keptInner.delete(element);
  });
}

/** Keeps an attribute of `element` as the build wrote it, once. */
function keepAttribute(element: Element, name: string): void {
  const names = keptAttributes.get(element) ?? new Set<string>();
  if (names.has(name)) return;
  names.add(name);
  keptAttributes.set(element, names);
  const value = element.getAttribute(name);
  kept.push(() => {
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
    keptAttributes.get(element)?.delete(name);
  });
}

/** Puts the build's markup back: the page against 1991–2020. */
function restore(): void {
  for (const undo of kept.splice(0).reverse()) undo();
  if (stripesUrl) URL.revokeObjectURL(stripesUrl);
  stripesUrl = null;
  initChartReadouts();
}

let data: Promise<PageData> | null = null;
function loadData(version: string, code: string): Promise<PageData> {
  data ??= fetch(pageFilePath(version, code)).then((response) => {
    if (!response.ok) throw new Error(`Page data: HTTP ${response.status}`);
    return response.json() as Promise<PageData>;
  });
  data.catch(() => (data = null));
  return data;
}

/** The labels that name the period ("1991–2020"), wherever the page writes it. */
function setLabels(period: Period): void {
  for (const label of document.querySelectorAll("[data-reference-label]")) {
    keepInner(label);
    label.textContent = periodLabel(period);
  }
  for (const note of document.querySelectorAll<HTMLElement>("[data-reference-other]")) {
    keepAttribute(note, "hidden");
    note.hidden = isDefaultPeriod(period);
  }
}

/** The page's links to the map carry the period. */
function setMapLinks(period: Period): void {
  for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-map-link]")) {
    keepAttribute(link, "href");
    const url = new URL(link.href, location.href);
    url.search = withPeriod(url.search, period);
    link.href = url.pathname + url.search;
  }
}

type Draw = typeof import("../lib/charts/draw").drawChart;

function redrawCharts(page: PageData, period: Period, drawChart: Draw): void {
  const l = pageLang();
  for (const figure of document.querySelectorAll<HTMLElement>("figure[data-chart-id]")) {
    const id = figure.dataset.chartId ?? "";
    const series = page.series[id];
    if (!series) continue;
    keepInner(figure);
    const title = figure.querySelector("h4")?.textContent ?? series.measurement.name;
    const rebased = rebaseEntry(series.entry, period);
    if ("missing" in rebased) {
      figure.innerHTML = chartMissing(id, title, noReferenceReason(l, period));
      continue;
    }
    const model = chartModel(
      l,
      id,
      rebased.entry,
      series.measurement,
      page.sources,
      period,
      page.area,
    );
    if (!model) continue;
    for (const source of rebased.dropped) {
      model.summary.push(
        l.t("reference.lineLeftOut", {
          source: sourceLabel(l, source, page.sources),
          period: periodLabel(period),
        }),
      );
    }
    figure.innerHTML = chartInner(
      l,
      model,
      drawChart(l, model, "wide", document),
      drawChart(l, model, "narrow", document),
    );
  }
  initChartReadouts();
}

// The stripes picture as the build wrote it: fetched once from its own address (never from
// a `blob:` one, which the CSP's connect-src does not allow), then recoloured for each period.
let stripesText: Promise<string> | null = null;
function loadStripes(): Promise<string> | null {
  const source = document.querySelector("img[data-stripes-image]")?.getAttribute("src");
  if (!source || source.startsWith("blob:")) return stripesText;
  stripesText ??= fetch(source).then((response) => {
    if (!response.ok) throw new Error(`Stripes: HTTP ${response.status}`);
    return response.text();
  });
  stripesText.catch(() => (stripesText = null));
  return stripesText;
}
let stripesUrl: string | null = null;

/** The warming stripes, recoloured from the re-based mean temperature, or set aside. */
function redrawStripes(page: PageData, period: Period, text: string | null): void {
  const images = [...document.querySelectorAll<HTMLImageElement>("img[data-stripes-image]")];
  const series = page.series["temperature.mean"];
  if (images.length === 0 || !series || text === null) return;
  const rebased = rebaseEntry(series.entry, period);
  if ("missing" in rebased) {
    for (const image of images) {
      keepAttribute(image, "hidden");
      image.hidden = true;
    }
    const hero = document.querySelector(".hero.has-stripes");
    if (hero) {
      keepAttribute(hero, "class");
      hero.classList.remove("has-stripes");
    }
    const section = document.querySelector<HTMLElement>("[data-stripes-figure]");
    const missing = document.querySelector<HTMLElement>("[data-stripes-missing]");
    if (section && missing) {
      keepAttribute(section, "hidden");
      keepAttribute(missing, "hidden");
      keepInner(missing);
      section.hidden = true;
      missing.hidden = false;
      missing.textContent = noReferenceReason(pageLang(), period, true);
    }
    return;
  }
  const svg = new DOMParser().parseFromString(text, "image/svg+xml");
  const { entry } = rebased;
  for (const rect of svg.querySelectorAll("rect[data-year]")) {
    if (rect.getAttribute("fill")?.startsWith("url(")) continue;
    const anomaly = valueIn(
      entry.anomaly,
      entry.first_year,
      Number(rect.getAttribute("data-year")),
    );
    if (anomaly !== null) rect.setAttribute("fill", stripeColour(anomaly));
  }
  stripesUrl = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }),
  );
  for (const image of images) {
    keepAttribute(image, "src");
    image.src = stripesUrl;
  }
}

/** The latest year's tile and the "Against …" column of the latest values. */
function redrawLatest(page: PageData, period: Period): void {
  const l = pageLang();
  for (const row of document.querySelectorAll<HTMLElement>("tr[data-latest]")) {
    const series = page.series[row.dataset.latest ?? ""];
    const cell = row.querySelector("[data-latest-anomaly]");
    if (!series || !cell || series.entry.anomaly_unit === null) continue;
    keepInner(cell);
    const rebased = rebaseEntry(series.entry, period);
    if ("missing" in rebased) {
      cell.textContent = noReference(l, period);
      continue;
    }
    const { entry, measurement } = { entry: rebased.entry, measurement: series.measurement };
    const anomaly = valueIn(entry.anomaly, entry.first_year, Number(row.dataset.year));
    cell.textContent = formatAnomaly(
      l,
      anomaly,
      entry.anomaly_unit!,
      entry.unit,
      measurement.anomaly_decimals ?? measurement.decimals,
    );
  }

  const tile = document.querySelector<HTMLElement>(".tile-latest");
  const series = page.series["temperature.mean"];
  if (!tile || !series) return;
  const figure = tile.querySelector<HTMLElement>(".figure");
  const note = tile.querySelector<HTMLElement>(".note");
  if (!figure) return;
  keepInner(tile);
  const rebased = rebaseEntry(series.entry, period);
  // The tile's label is its year ("2025", or "2025, ERA5").
  const year = Number.parseInt(tile.querySelector(".label")?.textContent ?? "", 10);
  const made =
    "entry" in rebased ? latestTile(l, rebased.entry, series.measurement, year, period) : null;
  figure.classList.remove("tone-rise", "tone-fall");
  if (!made) {
    figure.textContent = "–";
    if (note) note.textContent = noReference(l, period);
    return;
  }
  figure.textContent = made.figure;
  if (made.tone) figure.classList.add(`tone-${made.tone}`);
  if (note) note.textContent = made.note ?? "";
}

let drawn = 0;

/**
 * Draws the page against `period`. Everything it needs is fetched first; then, unless a
 * later choice has started meanwhile, the page goes back to the build's markup and is
 * written in one go, so no earlier, slower redraw can land over a later one and a failed
 * one leaves the page as it was.
 */
async function apply(root: HTMLElement, period: Period): Promise<void> {
  const turn = ++drawn;
  const l = pageLang();
  const words = { period: periodLabel(period) };
  const status = root.querySelector<HTMLElement>("[data-reference-status]");
  if (isDefaultPeriod(period)) {
    restore();
    if (status) status.textContent = "";
    return;
  }
  if (status) status.textContent = l.t("reference.redrawing", words);
  try {
    const [page, draw, stripes] = await Promise.all([
      loadData(root.dataset.version ?? "", root.dataset.code ?? ""),
      import("../lib/charts/draw"),
      loadStripes(),
      moreWords(),
    ]);
    if (turn !== drawn) return;
    restore();
    setLabels(period);
    setMapLinks(period);
    redrawLatest(page, period);
    redrawCharts(page, period, draw.drawChart);
    redrawStripes(page, period, stripes);
    if (status) status.textContent = l.t("reference.redrawn", words);
  } catch (error) {
    console.error(error);
    if (turn === drawn && status) status.textContent = l.t("reference.failed", words);
  }
}

export function initReferencePage(): void {
  const root = document.querySelector<HTMLElement>("[data-reference-page]");
  const control = root?.querySelector<HTMLElement>("[data-reference]");
  if (!root || !control) return;
  const latest = Number(control.dataset.latest);
  const initial = periodFromSearch(location.search, latest);
  // An address with a period that breaks a rule, or names the default, is cleaned up.
  const clean = (period: Period) =>
    history.replaceState(
      history.state,
      "",
      location.pathname + withPeriod(location.search, period) + location.hash,
    );
  clean(initial);
  initReferenceControl(control, initial, (period) => {
    clean(period);
    void apply(root, period);
  });
  if (!isDefaultPeriod(initial)) void apply(root, initial);
}
