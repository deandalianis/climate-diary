// The map's view in the query string (docs/design/site-shell.md, "Map state in the URL"):
// `m` (measurement), `view`, `year`, `from`/`to` (the time slider's range), `country`,
// `proj` (the flat map instead of the globe), `stations` (the station layer) and `ref` (the reference period,
// docs/design/reference-period.md). Pure functions,
// so the map item (CLIMATEDIARY-20) wires them to its controls and tests cover them here.
import { codeFromSlug, countrySlug } from "./paths";
import {
  isDefaultPeriod,
  parsePeriod,
  REFERENCE_PARAM,
  writePeriod,
  type Period,
} from "./reference";
import { clampYear, parseYear, yearsFrom } from "./years";

/** The years a measurement's map file covers, from its `first_year` and `last_year`. */
export interface YearSpan {
  first: number;
  last: number;
}

export interface MapStateOptions {
  /** Map years of every measurement that has a map file, keyed by measurement ID. */
  spans: Readonly<Record<string, YearSpan>>;
  /** The measurement shown when the URL names none or one without a map. */
  defaultMeasurement: string;
}

/** How the world is drawn: a globe that turns flat as it zooms in, or the flat map. */
export type Projection = "globe" | "flat";

export interface MapState {
  measurement: string;
  year: number;
  from: number;
  to: number;
  /** Set when the map shows values; without it, the difference from the normal. */
  view?: "value";
  /** The code of a country to point out (`GRC`), as a country page links to the map. */
  country?: string;
  /** Set when the visitor chose the flat map; without it, the globe. */
  projection?: "flat";
  /** Set when the weather stations are shown (docs/design/stations.md). */
  stations?: true;
  /** Set when the visitor chose a reference period other than 1991–2020. */
  reference?: Period;
}

/** The last year of any map: a reference period may not end after it. */
export function latestYear(options: MapStateOptions): number {
  return Math.max(...Object.values(options.spans).map((s) => s.last));
}

/** The state of a measurement with nothing in the URL: its last year, over all its years. */
export function defaultState(measurement: string, span: YearSpan): MapState {
  return { measurement, year: span.last, from: span.first, to: span.last };
}

function spanOf(measurement: string, options: MapStateOptions): YearSpan {
  const span = Object.hasOwn(options.spans, measurement) ? options.spans[measurement] : undefined;
  if (!span) throw new Error(`No map years for ${measurement}`);
  return span;
}

/**
 * Reads the map state from a query string. Anything missing or out of place falls back:
 * an unknown measurement to the default one, years to the measurement's map years, a
 * reversed range is put in order, and the year is kept within the range.
 */
export function readMapState(search: string | URLSearchParams, options: MapStateOptions): MapState {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const asked = params.get("m");
  const measurement =
    asked !== null && Object.hasOwn(options.spans, asked) ? asked : options.defaultMeasurement;
  const span = spanOf(measurement, options);

  const yearIn = (key: string, fallback: number): number => {
    const year = parseYear(params.get(key));
    return year === null ? fallback : clampYear(year, span.first, span.last);
  };
  let from = yearIn("from", span.first);
  let to = yearIn("to", span.last);
  if (from > to) [from, to] = [to, from];
  const year = clampYear(yearIn("year", to), from, to);
  const country = codeFromSlug(params.get("country") ?? "");
  const view = params.get("view") === "value" ? "value" : undefined;
  const projection = params.get("proj") === "flat" ? "flat" : undefined;
  const stations = params.get("stations") === "1";
  const askedPeriod = parsePeriod(params.get(REFERENCE_PARAM), latestYear(options));
  const reference = askedPeriod && !isDefaultPeriod(askedPeriod) ? askedPeriod : undefined;
  return {
    measurement,
    year,
    from,
    to,
    ...(view && { view }),
    ...(country && { country }),
    ...(projection && { projection }),
    ...(stations && { stations }),
    ...(reference && { reference }),
  };
}

/**
 * The query string of a map state (`?m=…&year=…`), or `""` for the default view. Values
 * equal to their default are left out, so the plain address stays the default view and a
 * link names only what differs.
 */
export function writeMapState(state: MapState, options: MapStateOptions): string {
  const span = spanOf(state.measurement, options);
  const params = new URLSearchParams();
  if (state.measurement !== options.defaultMeasurement) params.set("m", state.measurement);
  if (state.view) params.set("view", state.view);
  if (state.year !== state.to) params.set("year", String(state.year));
  if (state.from !== span.first) params.set("from", String(state.from));
  if (state.to !== span.last) params.set("to", String(state.to));
  if (state.country) params.set("country", countrySlug(state.country));
  if (state.projection) params.set("proj", state.projection);
  if (state.stations) params.set("stations", "1");
  if (state.reference && !isDefaultPeriod(state.reference)) {
    params.set(REFERENCE_PARAM, writePeriod(state.reference));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

/**
 * The years the range's two lists offer: "from" none after the range's end and "to" none
 * before its start, so a range cannot be set backwards (review F18).
 */
export function rangeChoices(
  span: YearSpan,
  from: number,
  to: number,
): { from: number[]; to: number[] } {
  return {
    from: yearsFrom(span.first, to - span.first + 1),
    to: yearsFrom(from, span.last - from + 1),
  };
}
