// The weather stations on the world map (docs/design/stations.md, "On the map"). A chunk of
// its own: the map imports it when the visitor first turns the layer on.
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import type { Point } from "geojson";
import type { StationCounts, Stations, StationValues } from "../lib/data/schema";
import { STATION_COLOURS as COLOURS } from "../lib/map/colour";
import {
  groupWords,
  stationPoints,
  type CountryDetail,
  type StationPoint,
} from "../lib/map/stations";
import { pageLang } from "../lib/i18n/client";
import {
  isRestricted,
  loadStationCounts,
  loadStations,
  loadStationValues,
  runOf,
  stationValue,
  stationWords,
  valueWords,
  type StationMeasurement,
} from "../lib/stations";

const SOURCE = "stations";
const FOCUS = "station-focus";
const GROUPS = "station-groups";
const NUMBERS = "station-numbers";
const POINTS = "station-points";
const RING = "station-ring";
/** From this zoom the countries in view are split into their stations. */
const DETAIL_ZOOM = 4;
/** How far a group's circle or a point reaches from the pointer, in pixels. */
const MOUSE_REACH = 3;
/** Points closer than this many pixels are one group. */
const GROUP_PIXELS = 36;

/** A station or a group of them, as the map's card and live region tell it. */
export interface StationHit {
  /** The station's country, or that of a country's point; `null` for a group across some. */
  code: string | null;
  group: boolean;
  /** The station's index, or the group's ID while the points stay as they are. */
  index: number | null;
  cluster: number | null;
  lng: number;
  lat: number;
  /** The name of the measurement its words are of. */
  measurement: string;
  /** The year its words are of: the one before while a new year's values load. */
  year: number;
  title: string;
  figure: string;
  text: string;
}

export interface StationLayer {
  /** Draws a measurement and year; resolves once the counts are there. */
  show(measurement: string, year: number): Promise<void>;
  /** The station or group nearest a point of the map, within `reach` pixels. */
  at(point: { x: number; y: number }, reach?: number): StationHit | null;
  /** A station's hit for the year now shown; `null` for a group, whose sums have changed. */
  again(hit: StationHit): StationHit | null;
  /** Rings a station or group, or none. */
  ring(hit: StationHit | null): void;
  /** Zooms in on a group. */
  open(hit: StationHit): Promise<void>;
  remove(): void;
}

export interface StationLayerOptions {
  dataVersion: string;
  measurements: Readonly<Record<string, StationMeasurement>>;
  nameOf: (code: string) => string;
  middleOf: (code: string) => { lng: number; lat: number } | null;
  /** The countries on screen. */
  inView: () => string[];
  /** Whether the map moves without animation. */
  still: () => boolean;
  /** Called when the points have changed. */
  onDraw: () => void;
}

export function addStationLayer(map: MapLibreMap, options: StationLayerOptions): StationLayer {
  const l = pageLang();
  const empty = { type: "FeatureCollection" as const, features: [] };
  map.addSource(SOURCE, {
    type: "geojson",
    data: empty,
    cluster: true,
    clusterRadius: GROUP_PIXELS,
    // At the map's last zoom every station is a point of its own.
    clusterMaxZoom: 8,
    clusterProperties: {
      n: ["+", ["get", "n"]],
      r: ["+", ["get", "r"]],
      s: ["max", ["coalesce", ["get", "s"], 0]],
    },
  });
  map.addSource(FOCUS, { type: "geojson", data: empty });
  const share = ["/", ["get", "r"], ["max", 1, ["get", "n"]]] as const;
  const radius = ["interpolate", ["linear"], ["ln", ["get", "n"]], 0, 8, 11, 26] as const;
  map.addLayer({
    id: GROUPS,
    type: "circle",
    source: SOURCE,
    filter: ["!", ["has", "i"]],
    paint: {
      "circle-radius": radius as never,
      "circle-color": [
        "interpolate",
        ["linear"],
        share as never,
        0,
        COLOURS.none,
        1,
        COLOURS.reported,
      ],
      "circle-stroke-color": COLOURS.edge,
      "circle-stroke-width": 1.5,
    },
  });
  map.addLayer({
    id: NUMBERS,
    type: "symbol",
    source: SOURCE,
    filter: ["!", ["has", "i"]],
    layout: {
      "text-field": ["number-format", ["get", "n"], { locale: l.tag }],
      // Drawn by the browser: the style names no font files.
      "text-font": ["Inter", "sans-serif"],
      "text-size": 11,
      "text-allow-overlap": true,
    },
    paint: {
      // Black and white are as clear as each other at this share: at least 4.5:1 on any group.
      "text-color": ["case", [">", share as never, 0.41], "#000", "#fff"],
    },
  });
  map.addLayer({
    id: POINTS,
    type: "circle",
    source: SOURCE,
    filter: ["has", "i"],
    paint: {
      "circle-radius": 5,
      "circle-color": ["case", ["==", ["get", "r"], 1], COLOURS.reported, COLOURS.none],
      "circle-stroke-color": ["case", ["==", ["get", "r"], 1], COLOURS.none, COLOURS.edge],
      "circle-stroke-width": 1.5,
    },
  });
  map.addLayer({
    id: RING,
    type: "circle",
    source: FOCUS,
    paint: {
      "circle-radius": ["+", ["get", "radius"], 4],
      "circle-color": "rgba(0, 0, 0, 0)",
      "circle-stroke-color": COLOURS.reported,
      "circle-stroke-width": 2.5,
    },
  });
  const source = map.getSource<GeoJSONSource>(SOURCE)!;
  const focus = map.getSource<GeoJSONSource>(FOCUS)!;

  let shown: { measurement: string; year: number; counts: StationCounts } | null = null;
  let request = 0;
  let removed = false;
  /** The countries drawn station by station, with the year their points show. */
  let details = new Map<string, CountryDetail>();
  /** Every file loaded for the measurement, so a year already here is drawn at once. */
  let lists = new Map<string, Stations>();
  let runs = new Map<string, StationValues>();
  let loading = new Set<string>();
  const failed = new Set<string>();

  const draw = () => {
    if (!shown || removed) return;
    source.setData(stationPoints(shown.counts, shown.year, details, options.middleOf));
    options.onDraw();
  };

  /** What the loaded files say of a country in the year shown; `undefined` when one is missing. */
  const detailOf = (code: string): CountryDetail | undefined => {
    const stations = lists.get(code);
    if (!stations || !shown) return undefined;
    const { measurement, year } = shown;
    const run = runOf(stations, measurement, year);
    if (run === null) return { stations, values: null, year };
    const values = runs.get(`${code}/${run}`);
    return values && { stations, values, year };
  };

  /** Loads what a country lacks for the year shown, then draws it. */
  const load = async (code: string) => {
    if (!shown || loading.has(code)) return;
    const mine = loading;
    const { measurement, year } = shown;
    mine.add(code);
    try {
      const stations = await loadStations(options.dataVersion, code);
      const run = runOf(stations, measurement, year);
      const values =
        run === null ? null : await loadStationValues(options.dataVersion, code, measurement, run);
      if (mine !== loading) return;
      lists.set(code, stations);
      if (values) runs.set(`${code}/${run}`, values);
      failed.delete(code);
    } catch (error) {
      if (mine !== loading) return;
      console.error(error);
      failed.add(code);
      // One point again, whose count is of the right year.
      details.delete(code);
      draw();
      return;
    } finally {
      mine.delete(code);
    }
    // The year may have moved on to another run meanwhile.
    refresh();
  };

  /** The countries in view that have stations, once the map is near enough to split them. */
  const toSplit = (): Set<string> => {
    const countries = shown?.counts.countries ?? {};
    return new Set(
      map.getZoom() >= DETAIL_ZOOM
        ? options.inView().filter((code) => Object.hasOwn(countries, code))
        : [],
    );
  };
  const refresh = () => {
    if (!shown || removed) return;
    const view = toSplit();
    // Those split before stay so while the map is near; from afar each is one point again.
    const split = map.getZoom() >= DETAIL_ZOOM ? details.keys() : [];
    const next = new Map<string, CountryDetail>();
    for (const code of new Set([...split, ...view])) {
      const detail = detailOf(code);
      if (detail) next.set(code, detail);
      else if (view.has(code)) {
        // The points of the year before stay until the new year's values are here.
        const before = details.get(code);
        if (before) next.set(code, before);
        void load(code);
      }
    }
    details = next;
    draw();
  };
  const moved = () => {
    // Only a country in view not yet split, or split ones seen from afar, need new points.
    const outdated =
      map.getZoom() >= DETAIL_ZOOM
        ? [...toSplit()].some((code) => !details.has(code))
        : details.size > 0;
    if (outdated) refresh();
  };
  map.on("moveend", moved);

  const stationHit = (code: string, index: number, lng: number, lat: number): StationHit | null => {
    const detail = details.get(code);
    const m = shown && options.measurements[shown.measurement];
    if (!detail || !m) return null;
    const words = stationWords(l, detail.stations, index);
    const value = stationValue(detail.values, index, detail.year);
    const restricted = value !== null && isRestricted(detail.values, index);
    return {
      code,
      group: false,
      index,
      cluster: null,
      lng,
      lat,
      measurement: m.name,
      year: detail.year,
      title: words.name,
      figure: valueWords(l, value, m),
      text: l.t(restricted ? "map.stationTextRestricted" : "map.stationText", {
        place: options.nameOf(code),
        elevation: words.elevation,
        years: words.years,
      }),
    };
  };

  return {
    async show(measurement, year) {
      const ticket = ++request;
      if (shown?.measurement !== measurement) {
        // The points of another measurement never stand under this one's name.
        shown = null;
        source.setData(empty);
        details = new Map();
        lists = new Map();
        runs = new Map();
        loading = new Set();
        failed.clear();
      }
      let counts: StationCounts;
      try {
        counts = await loadStationCounts(options.dataVersion, measurement);
      } catch (error) {
        // A choice the visitor has left may fail unnoticed.
        if (ticket !== request || removed) return;
        throw error;
      }
      if (ticket !== request || removed) return;
      shown = { measurement, year, counts };
      refresh();
    },
    at(at, reach = MOUSE_REACH) {
      if (!shown) return null;
      let best: { distance: number; hit: () => StationHit | null } | null = null;
      const found = map.queryRenderedFeatures(
        [
          [at.x - reach, at.y - reach],
          [at.x + reach, at.y + reach],
        ],
        { layers: [GROUPS, POINTS] },
      );
      for (const feature of found) {
        const [lng, lat] = (feature.geometry as Point).coordinates as [number, number];
        const place = map.project([lng, lat]);
        const distance = Math.hypot(place.x - at.x, place.y - at.y);
        if (best && best.distance <= distance) continue;
        const {
          n,
          r,
          c,
          i,
          s: stale,
          cluster_id: cluster,
        } = feature.properties as Partial<StationPoint> & {
          n: number;
          r: number;
          cluster_id?: number;
        };
        const { year, measurement } = shown;
        best = {
          distance,
          hit: () => {
            if (c !== undefined && i !== undefined) return stationHit(c, i, lng, lat);
            const code = c ?? null;
            const words = groupWords(l, n, stale ? null : r, year);
            const missing = code !== null && failed.has(code);
            return {
              code,
              group: true,
              index: null,
              cluster: cluster ?? null,
              lng,
              lat,
              measurement: options.measurements[measurement]?.name ?? "",
              year,
              title: code ? options.nameOf(code) : l.t("map.stations"),
              figure: "",
              text: `${words} ${l.t(missing ? "map.groupFailed" : "map.groupZoom")}`,
            };
          },
        };
      }
      return best?.hit() ?? null;
    },
    again: (hit) =>
      hit.code !== null && hit.index !== null
        ? stationHit(hit.code, hit.index, hit.lng, hit.lat)
        : null,
    ring(hit) {
      focus.setData(
        hit
          ? {
              type: "Feature",
              properties: { radius: hit.group ? 14 : 5 },
              geometry: { type: "Point", coordinates: [hit.lng, hit.lat] },
            }
          : empty,
      );
    },
    async open(hit) {
      const nearer = Math.max(DETAIL_ZOOM + 0.5, map.getZoom() + 1);
      const zoom =
        hit.cluster === null
          ? nearer
          : // The group may have gone with a redraw just before the click.
            await source.getClusterExpansionZoom(hit.cluster).catch(() => nearer);
      if (removed) return;
      const camera = { center: { lng: hit.lng, lat: hit.lat }, zoom };
      if (options.still()) map.jumpTo(camera);
      else map.easeTo(camera);
    },
    remove() {
      removed = true;
      map.off("moveend", moved);
      for (const id of [RING, POINTS, NUMBERS, GROUPS]) map.removeLayer(id);
      map.removeSource(FOCUS);
      map.removeSource(SOURCE);
    },
  };
}
