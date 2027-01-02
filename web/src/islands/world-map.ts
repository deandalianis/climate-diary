// The world map (docs/design/world-map.md): a night globe that fills the home page
// (docs/design/visual-design.md, "The globe"). Imported by the home page after its first
// paint, so MapLibre and this file are chunks of their own, outside the page's script.
import {
  type ErrorEvent,
  LngLat,
  type LngLatLike,
  Map as MapLibreMap,
  type MapMouseEvent,
  setWorkerUrl,
  type MapLayerMouseEvent,
  type ProjectionSpecification,
} from "maplibre-gl";
// MapLibre's styles come with the map, not in the page's head where they would hold up
// its first paint (Astro moves imported CSS of any chunk there).
import stylesUrl from "maplibre-gl/dist/maplibre-gl.css?url";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { Feature, FeatureCollection, Position } from "geojson";
import type { MapState, Projection } from "../lib/map-state";
import { SPIN_SPEED, spinRests } from "../lib/map/spin";
import { HATCH_TILE, MAP_COLOURS, scaleFor, type ColourScale } from "../lib/map/colour";
import { formatAmount, unitOf } from "../lib/format";
import { describeValue, formatAnomaly, type MeasurementInfo } from "../lib/map/describe";
import {
  loadMeasurementFiles,
  mapAgainst,
  type MeasurementFiles,
  type ShownMap,
} from "../lib/map/files";
import { countryState, fillColour, REANALYSIS_OPACITY, VALUE_OPACITY } from "../lib/map/paint";
import { pageLang, pagePlaces } from "../lib/i18n/client";
import { tooltipPosition, tooltipSide, type Side } from "../lib/map/tooltip";
import { countryPath } from "../lib/paths";
import type { StationHit, StationLayer } from "./station-layer";
import { DEFAULT_PERIOD, samePeriod, withPeriod, type Period } from "../lib/reference";
import { valueIn } from "../lib/years";

setWorkerUrl(workerUrl);

const SOURCE = "countries";
const GRATICULE = "graticule";
const HATCH = "no-records-hatch";
const DOTS = "reanalysis-dots";
/** The map is always night (visual-design.md, "Two scenes"). */
const COLOURS = MAP_COLOURS.dark;
/** The middle of the world's lands on the flat map, between 58° S and 84° N. */
const WORLD_MIDDLE = { lng: 0, lat: 30 };
/** The first view: Europe, Africa and Asia. */
const FIRST_CENTRE = { lng: 20, lat: 30 };
/** The globe's share of the window: of its height on a desktop, of its width on a phone. */
const GLOBE_SHARE = { wide: 0.85, narrow: 1.25 };
/**
 * The globe's outline on screen against the sphere's size at its zoom: the camera sees it
 * in perspective, from close enough that its edge is about a fifth inside (measured).
 */
const PERSPECTIVE = 0.8;
/** The width from which the page is laid out as a desktop (visual-design.md). */
const WIDE = "(min-width: 64rem)";
/** One turn every two minutes, in degrees of longitude per millisecond. */
const TURN_SPEED = 360 / 120_000;
/** How long the flight to a linked country takes. */
const FLIGHT_MS = 1200;
/** Past this zoom the globe has turned into the flat map; the countries need no more. */
const MAX_ZOOM = 7;
/** With the weather stations on, two more part the near ones (docs/design/stations.md). */
const STATIONS_MAX_ZOOM = 9;
/** How far from the centre the keyboard finds a station: an arrow key moves the map 100. */
const KEYBOARD_REACH = 72;
/**
 * The globe at world zoom, the flat Web Mercator map from zoom 5, as MapLibre's own
 * "globe" does at 10 to 12; countries are the finest detail here, so it turns flat sooner.
 */
const PROJECTIONS: Record<Projection, ProjectionSpecification> = {
  globe: {
    type: ["interpolate", ["linear"], ["zoom"], 3, "vertical-perspective", 5, "mercator"],
  },
  flat: { type: "mercator" },
};

export interface WorldMapOptions {
  /** The element the map fills. */
  container: HTMLElement;
  /** The boundary file, already fetched (GeoJSON with `iso3` on each feature). */
  boundaries: FeatureCollection;
  dataVersion: string;
  measurements: Readonly<Record<string, MeasurementInfo>>;
  /** The part of the container's height the card may take, in pixels from its top. */
  cardRoom: () => { top: number; bottom: number };
  /** The country card, shown on hover, focus or tap, with the parts below. */
  card: {
    box: HTMLElement;
    name: HTMLElement;
    caption: HTMLElement;
    figure: HTMLElement;
    text: HTMLElement;
    open: HTMLAnchorElement;
  };
  /** Polite live region naming the country selected with the keyboard. */
  live: HTMLElement;
  projection: Projection;
  /** Room the map leaves for controls over it, so the globe's centre is in view. */
  padding?: () => { bottom: number };
  /** Called once when the visitor first touches the map. */
  onInteraction?: () => void;
  /**
   * Called with the country the map names whenever it changes: the hovered or tapped one,
   * else the one selected with the keyboard, else the linked or found one, else null.
   */
  onCountry?: (code: string | null) => void;
  /** Called when the station layer could not be loaded; the map goes on without it. */
  onStationsFailed?: () => void;
}

export interface WorldMap {
  /** Draws a map state; resolves once its map file is loaded and applied. */
  show(state: MapState): Promise<void>;
  setProjection(projection: Projection): void;
  zoomIn(): void;
  zoomOut(): void;
  /** Stops the globe's first slow turn for good. */
  stopTurning(): void;
  /** Keeps the globe turning, resting while the visitor uses it (spin.ts), or stops that. */
  keepTurning(on: boolean, byPress?: boolean): void;
  /**
   * Turns to a country chosen in Find a country, outlines it and shows its card, with focus
   * on the card's link. False where the map has no shape or page for the code.
   */
  find(code: string): boolean;
  /** Where a place is in the map's own box, or null where it cannot be seen. */
  project(lng: number, lat: number): { x: number; y: number } | null;
}

/** A tile of fine diagonal lines: "no records", quieter than any year with some. */
function hatch(background: string, line: string): ImageData {
  const size = HATCH_TILE.size;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No 2D canvas");
  context.fillStyle = background;
  context.fillRect(0, 0, size, size);
  context.strokeStyle = line;
  context.lineWidth = HATCH_TILE.line;
  context.beginPath();
  // One diagonal and its two wrapped halves, so tiles join seamlessly.
  for (const offset of [-size, 0, size]) {
    context.moveTo(offset, size);
    context.lineTo(offset + size, 0);
  }
  context.stroke();
  return context.getImageData(0, 0, size, size);
}

/** A 6×6 tile of one ringed dot on nothing: ERA5, over whatever colour lies under it. */
function dots(dot: string, ring: string): ImageData {
  const size = 6;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No 2D canvas");
  for (const [colour, radius] of [
    [ring, 1.9],
    [dot, 1.1],
  ] as const) {
    context.fillStyle = colour;
    context.beginPath();
    context.arc(size / 2, size / 2, radius, 0, 2 * Math.PI);
    context.fill();
  }
  return context.getImageData(0, 0, size, size);
}

/** A 10° graticule, each line in short steps so it bends with the globe. */
function graticule(): FeatureCollection {
  const line = (coordinates: Position[]): Feature => ({
    type: "Feature",
    properties: {},
    geometry: { type: "LineString", coordinates },
  });
  const steps = (from: number, to: number, by: number) =>
    Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
  return {
    type: "FeatureCollection",
    features: [
      ...steps(-180, 170, 10).map((lng) => line(steps(-80, 80, 2).map((lat) => [lng, lat]))),
      ...steps(-80, 80, 10).map((lat) => line(steps(-180, 180, 2).map((lng) => [lng, lat]))),
    ],
  };
}

/** The middle of a country's largest part (by its box), where the globe turns to show it. */
function middleOf(feature: Feature | undefined): LngLatLike | null {
  const geometry = feature?.geometry;
  if (!geometry) return null;
  const parts: Position[][][] =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  let best: { area: number; centre: [number, number] } | null = null;
  for (const [ring] of parts) {
    if (!ring) continue;
    const lngs = ring.map((p) => p[0]!);
    const lats = ring.map((p) => p[1]!);
    const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
    const [south, north] = [Math.min(...lats), Math.max(...lats)];
    const area = (east - west) * (north - south);
    if (!best || area > best.area)
      best = { area, centre: [(west + east) / 2, (south + north) / 2] };
  }
  return best?.centre ?? null;
}

/** Adds MapLibre's stylesheet to the page once; resolves when it applies. */
function loadStyles(): Promise<void> {
  const existing = document.querySelector<HTMLLinkElement>(`link[href="${stylesUrl}"]`);
  if (existing) return Promise.resolve();
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = stylesUrl;
  const loaded = new Promise<void>((resolve, reject) => {
    link.addEventListener("load", () => resolve());
    link.addEventListener("error", () => {
      link.remove();
      reject(new Error(`${stylesUrl} did not load`));
    });
  });
  document.head.append(link);
  return loaded;
}

export async function mountWorldMap(options: WorldMapOptions): Promise<WorldMap> {
  const { container, card, live } = options;
  const l = pageLang();
  const places = pagePlaces();
  await loadStyles();
  const stillness = matchMedia("(prefers-reduced-motion: reduce)");
  const wide = matchMedia(WIDE);
  let projection = options.projection;

  const map = new MapLibreMap({
    container,
    center: FIRST_CENTRE,
    zoom: 1.5,
    maxZoom: MAX_ZOOM,
    renderWorldCopies: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false,
    // The map is the page, with nothing under it to scroll, so one finger moves it
    // (visual-design.md, "Phone and narrow windows").
    cooperativeGestures: false,
    // No fonts or tiles: the map is the country layer on the night sea, in space.
    style: {
      version: 8,
      projection: PROJECTIONS[projection],
      // The soft blue ring of air around the globe, gone once it has turned flat.
      sky: {
        "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.9, 3, 0.9, 5, 0],
      },
      sources: {
        [SOURCE]: {
          type: "geojson",
          data: options.boundaries,
          promoteId: "iso3",
        },
        [GRATICULE]: { type: "geojson", data: graticule() },
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": COLOURS.sea } },
        {
          id: "graticule",
          type: "line",
          source: GRATICULE,
          paint: { "line-color": COLOURS.graticule, "line-width": 0.6 },
        },
        // Every country, hatched; the value layer covers the ones with a value.
        { id: "no-data", type: "fill", source: SOURCE, paint: { "fill-pattern": HATCH } },
        {
          id: "values",
          type: "fill",
          source: SOURCE,
          paint: {
            "fill-color": "#888888",
            "fill-opacity": VALUE_OPACITY,
            // Playing fades each country to its new colour (visual-design.md, "Motion").
            "fill-color-transition": { duration: stillness.matches ? 0 : 250 },
          },
        },
        {
          id: "reanalysis",
          type: "fill",
          source: SOURCE,
          paint: { "fill-pattern": DOTS, "fill-opacity": REANALYSIS_OPACITY },
        },
        {
          id: "borders",
          type: "line",
          source: SOURCE,
          paint: { "line-color": COLOURS.border, "line-width": 0.6 },
        },
        {
          id: "highlight",
          type: "line",
          source: SOURCE,
          paint: {
            "line-color": COLOURS.outline,
            "line-width": 2,
            "line-opacity": [
              "case",
              [
                "any",
                ["boolean", ["feature-state", "hover"], false],
                ["boolean", ["feature-state", "selected"], false],
                ["boolean", ["feature-state", "pointed"], false],
              ],
              1,
              0,
            ],
          },
        },
      ],
    },
  });
  map.touchZoomRotate.disableRotation();
  // A second tap opens a country, so a quick one must not zoom (and swallow the click);
  // tap-then-drag zoom starts with such a tap. MapLibre has no public switch for it.
  map.touchZoomRotate._tapDragZoom.disable();
  map.doubleClickZoom.disable();
  map.keyboard.disableRotation();
  map.addImage(HATCH, hatch(COLOURS.hatchBase, COLOURS.hatchLine));
  map.addImage(DOTS, dots(COLOURS.dot, COLOURS.dotRing));

  await new Promise<void>((resolve, reject) => {
    const failed = (event: ErrorEvent) => reject(event.error);
    map.on("error", failed);
    map.once("load", () => {
      map.off("error", failed);
      resolve();
    });
  });
  // With a listener, MapLibre no longer logs errors itself.
  map.on("error", (event) => console.error(event.error));

  // The camera. Until the visitor moves the map, a new window size (or the map's styles
  // arriving after it was created) frames the world again; MapLibre itself only redraws.
  let moved = false;
  // The zoom of the globe's first view, past which it no longer keeps turning.
  let restZoom = map.getZoom();
  const firstView = () => {
    map.setPadding({ top: 0, left: 0, right: 0, bottom: options.padding?.().bottom ?? 0 });
    if (projection === "flat") {
      // Without world copies the flat map is never narrower than the window: the world
      // across its width, centred on the lands between 58° S and 84° N.
      const zoom = Math.log2(container.clientWidth / 512);
      map.setMinZoom(zoom);
      if (!moved) map.jumpTo({ center: WORLD_MIDDLE, zoom });
      return;
    }
    // The globe's diameter on screen is 512·2^z / (π·cos(latitude)) at zoom z.
    const width = container.clientWidth;
    const height = container.clientHeight - (options.padding?.().bottom ?? 0);
    // A narrow window taller than a phone (a tablet held upright) keeps the globe's height.
    const share = wide.matches
      ? height * GLOBE_SHARE.wide
      : Math.min(width * GLOBE_SHARE.narrow, height * GLOBE_SHARE.wide);
    const diameter = share / PERSPECTIVE;
    const zoomFor = (size: number) =>
      Math.log2((size * Math.PI * Math.cos((map.getCenter().lat * Math.PI) / 180)) / 512);
    // Zooming out stops at a globe half the window's smaller side.
    map.setMinZoom(Math.max(0, zoomFor(Math.min(width, height) * 0.5)));
    restZoom = zoomFor(diameter);
    if (!moved) map.jumpTo({ zoom: restZoom });
  };
  // The map starts flat until its style applies, and the flat map keeps the world across
  // the window, which moves the centre; the globe is turned back to it here.
  map.jumpTo({ center: FIRST_CENTRE });
  firstView();
  map.on("resize", firstView);

  // The first slow turn (visual-design.md, "The globe"): east at one turn every two
  // minutes until the visitor touches the map or a control, paused while the tab is
  // hidden, and never under reduced motion.
  let turning = !stillness.matches && projection === "globe";
  // "Keep turning" (world-map.md): the visitor's choice, which rests rather than stops.
  let keeping = false;
  let framing = false;
  let pressed = false;
  let actedAt = -Infinity;
  let frame = 0;
  let last = 0;
  // A globe turning under a resting mouse sends no event: the country there is looked up
  // a few times a second.
  let mouse: { x: number; y: number } | null = null;
  let underMouse = false;
  let lookedAt = 0;
  const lookUnderMouse = (time: number) => {
    if (time - lookedAt < 250) return;
    lookedAt = time;
    underMouse = mouse !== null && countryAt(mouse) !== null;
  };
  const rests = (time: number): boolean =>
    spinRests({
      globe: projection === "globe",
      framing,
      pressed,
      easing: map.isMoving(),
      named: hovered !== null || selected !== null || station !== null || underMouse,
      keyboard: container.querySelector(":focus-visible") !== null,
      zoom: map.getZoom(),
      restZoom,
      idleMs: time - actedAt,
    });
  const turn = (time: number) => {
    if (keeping) lookUnderMouse(time);
    const speed = turning ? TURN_SPEED : keeping && !rests(time) ? SPIN_SPEED : 0;
    // A long gap (the tab was hidden, or a slow frame) moves it no more than 0.1 s would.
    const step = last ? Math.min(time - last, 100) : 0;
    last = time;
    container.dataset["turning"] = String(speed > 0);
    if (speed > 0) {
      const centre = map.getCenter();
      map.jumpTo({ center: [centre.lng + step * speed, centre.lat] });
    }
    frame = requestAnimationFrame(turn);
  };
  const halt = () => {
    cancelAnimationFrame(frame);
    container.dataset["turning"] = "false";
  };
  const resumeTurning = () => {
    if (!(turning || keeping) || document.hidden) return;
    last = 0;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(turn);
  };
  const stopTurning = () => {
    if (!turning) return;
    turning = false;
    if (!keeping) halt();
  };
  const keepTurning = (on: boolean, byPress = false) => {
    keeping = on;
    // The choice takes over from the first turn; off, as stored, leaves that turn be.
    if (on || byPress) turning = false;
    // Pressing the button is not a use of the map: it turns at once.
    if (byPress) actedAt = -Infinity;
    if (on) resumeTurning();
    else if (!turning) halt();
  };
  resumeTurning();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(frame);
    else resumeTurning();
  });
  stillness.addEventListener("change", () => {
    if (stillness.matches) stopTurning();
  });
  container.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const box = container.getBoundingClientRect();
    mouse = { x: event.clientX - box.left, y: event.clientY - box.top };
  });
  container.addEventListener("pointerleave", () => {
    mouse = null;
  });
  const acted = () => {
    actedAt = performance.now();
  };
  container.addEventListener(
    "pointerdown",
    () => {
      pressed = true;
    },
    { capture: true, passive: true },
  );
  // The press may end outside the map.
  for (const type of ["pointerup", "pointercancel"] as const)
    addEventListener(
      type,
      () => {
        if (!pressed) return;
        pressed = false;
        acted();
      },
      { capture: true, passive: true },
    );
  let touched = false;
  const interacted = () => {
    acted();
    stopTurning();
    if (touched) return;
    touched = true;
    options.onInteraction?.();
  };
  // Focus counts too: a keyboard reaching the map by Tab would otherwise hear the country
  // at the centre change as the globe turns.
  for (const type of ["pointerdown", "wheel", "keydown", "focusin"] as const)
    container.addEventListener(type, interacted, { capture: true, passive: true });
  map.on("movestart", (event) => {
    if (event.originalEvent) moved = true;
  });

  // The files as fetched, and as shown: the map file re-based on the reference period.
  let fetched: MeasurementFiles | null = null;
  let files: { map: ShownMap; support: MeasurementFiles["support"] } | null = null;
  const periodOf = (s: MapState | null): Period => s?.reference ?? DEFAULT_PERIOD;
  // A country's page against the period the map shows.
  const pageOf = (code: string): string =>
    l.path(countryPath(code)) + withPeriod("", periodOf(state));
  const stationsPageOf = (code: string): string => `${pageOf(code)}#stations`;
  let scale: ColourScale | null = null;
  let state: MapState | null = null;
  // The country under the mouse, or the one a finger tapped.
  let hovered: string | null = null;
  // Where it was tapped; null while a mouse hovers.
  let tapped: LngLat | null = null;
  let selected: string | null = null;
  // The country a country page linked with or Find a country chose (`country` in the URL),
  // kept outlined.
  let pointed: string | null = null;
  // Set while the card is a found country's. While it also holds the focus, the mouse
  // passing over other countries on its way to its link leaves it alone. The focus itself
  // decides, not its events: a window that loses and regains focus keeps it on the link.
  let found = false;
  const held = () => found && card.box.contains(document.activeElement);
  const release = () => {
    found = false;
  };
  // The weather stations, while they are on, and the station or group the card is of.
  let stations: StationLayer | null = null;
  let station: StationHit | null = null;
  let request = 0;
  // The country last told to onCountry; undefined before the first.
  let told: string | null | undefined;
  const tell = () => {
    const named = hovered ?? selected ?? pointed;
    if (named === told) return;
    told = named;
    options.onCountry?.(named);
  };

  const info = (): MeasurementInfo | undefined =>
    state ? options.measurements[state.measurement] : undefined;
  const hasPage = (code: string) => Object.hasOwn(places, code);
  const nameOf = (code: string) => places[code]?.name ?? code;
  const formsOf = (code: string) => places[code] ?? { name: code };

  /** Words with the note on a country's value after them, where there is one. */
  const withNote = (text: string, code: string): string => {
    const note = info()?.notes?.[code];
    return note ? `${text}. ${note}` : text;
  };

  /** The tooltip's words: `Kenya, 2025: 21.3 °C, +0.8 °C against 1991–2020, 12 stations`. */
  const describe = (code: string): string => {
    const measurement = info();
    const first = files?.map.first_year;
    if (!state || !files || !scale || first == null || !measurement) return nameOf(code);
    const text = describeValue(
      l,
      files.map.countries[code],
      files.support.countries[code],
      first,
      state.year,
      measurement,
      scale.field,
      periodOf(state),
    );
    const said = l.t("map.placeYear", { place: nameOf(code), year: state.year, text });
    return valueIn(files.map.countries[code]?.[scale.field] ?? [], first, state.year) === null
      ? said
      : withNote(said, code);
  };

  const setState = (code: string, values: Record<string, unknown>) =>
    map.setFeatureState({ source: SOURCE, id: code }, values);

  const paint = () => {
    if (scale) map.setPaintProperty("values", "fill-color", fillColour(scale, true));
  };

  // The country card: its name, the measurement and year, the anomaly in large type, the
  // tooltip's words, and a link to the country's page.
  let cardPoint = { x: 0, y: 0 };
  // The side of its place the card is on, kept near the middle while it stays put.
  let side: Side | undefined;
  const fillCard = (code: string) => {
    const measurement = info();
    const first = files?.map.first_year;
    const anomaly =
      files && first != null && state
        ? valueIn(files.map.countries[code]?.anomaly ?? [], first, state.year)
        : null;
    const value =
      files && first != null && state && measurement?.anomaly_unit === null
        ? valueIn(files.map.countries[code]?.value ?? [], first, state.year)
        : null;
    card.name.textContent = nameOf(code);
    card.caption.textContent = measurement && state ? `${measurement.name} · ${state.year}` : "";
    card.figure.textContent =
      anomaly !== null && measurement?.anomaly_unit
        ? formatAnomaly(
            l,
            anomaly,
            measurement.anomaly_unit,
            measurement.anomaly_decimals ?? measurement.decimals,
          )
        : value !== null && measurement
          ? formatAmount(l, value, measurement.unit, measurement.decimals)
          : "";
    card.figure.hidden = card.figure.textContent === "";
    // A value is all there is to say of a measurement without anomalies: only its unit is
    // left, and what it takes in or leaves out.
    card.text.textContent =
      value !== null && measurement
        ? withNote(unitOf(l, value, measurement.unit, measurement.decimals), code)
        : describe(code);
    card.open.hidden = !hasPage(code);
    card.open.href = hasPage(code) ? pageOf(code) : "";
    card.open.textContent = hasPage(code) ? l.t("map.openPlace", { place: formsOf(code) }) : "";
  };
  const fillStationCard = (hit: StationHit) => {
    card.name.textContent = hit.title;
    card.caption.textContent = `${hit.measurement} · ${hit.year}`;
    card.figure.textContent = hit.figure;
    card.figure.hidden = hit.figure === "";
    card.text.textContent = hit.text;
    const code = hit.code;
    card.open.hidden = code === null || !hasPage(code);
    card.open.href = code !== null && hasPage(code) ? stationsPageOf(code) : "";
    card.open.textContent =
      code !== null && hasPage(code) ? l.t("map.allStations", { place: formsOf(code) }) : "";
  };
  const showCard = (
    subject: string | StationHit,
    point: { x: number; y: number },
    pinned: boolean,
  ) => {
    cardPoint = point;
    if (typeof subject === "string") fillCard(subject);
    else fillStationCard(subject);
    card.box.hidden = false;
    // Its link takes clicks only when the card stays put: a tap or the keyboard.
    card.box.toggleAttribute("data-pinned", pinned);
    if (!wide.matches) {
      // On a phone the card sits under the header (the page's styles).
      card.box.style.transform = "";
      return;
    }
    // The card is fixed to the window, which the map fills.
    side = tooltipSide(point.x, container.clientWidth, pinned ? side : undefined);
    const room = options.cardRoom();
    // Rounded up: `offsetHeight` may round down, and the card then reaches past its room.
    const size = card.box.getBoundingClientRect();
    const { x, y } = tooltipPosition(
      point,
      { width: Math.ceil(size.width), height: Math.ceil(size.height) },
      { width: container.clientWidth, height: room.bottom, top: room.top },
      side,
    );
    card.box.style.transform = `translate(${x}px, ${y}px)`;
  };

  const applyYear = () => {
    const first = files?.map.first_year;
    if (!files || !scale || !state || first == null) return;
    for (const [code, entry] of Object.entries(files.map.countries))
      setState(code, countryState(entry, scale.field, first, state.year));
    // A station's card follows once the layer has drawn the year (`stationsDrawn`).
    if (station) return;
    if (selected) live.textContent = describe(selected);
    // A card still over the map follows the year, even when the mouse rests.
    const named = hovered ?? selected;
    if (named && !card.box.hidden) showCard(named, cardPoint, card.box.hasAttribute("data-pinned"));
  };

  // Whether a point of the map's own box is on the earth: off the globe, in space,
  // MapLibre still finds the country at the nearest place of its edge.
  const onEarth = (point: { x: number; y: number }) => {
    const back = map.project(map.unproject([point.x, point.y]));
    return Math.hypot(back.x - point.x, back.y - point.y) < 1;
  };
  // The country at a point of the map's own box.
  const countryAt = (point: { x: number; y: number }) => {
    if (!onEarth(point)) return null;
    const code = map.queryRenderedFeatures([point.x, point.y], { layers: ["no-data"] })[0]?.id;
    return typeof code === "string" ? code : null;
  };

  // Mouse and touch. The last pointer tells them apart: a tap also sends the mouse events
  // a browser makes up for it, after its own pointer events. With a mouse a double click
  // zooms in, as ever; a finger's quick second tap opens the country instead.
  let touching = false;
  const pointer = (event: PointerEvent) => {
    touching = event.pointerType === "touch";
    if (touching) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
  };
  for (const type of ["pointerover", "pointerdown", "pointermove"] as const)
    container.addEventListener(type, pointer, { capture: true });

  const hover = (code: string) => {
    if (code === hovered) return;
    if (hovered) setState(hovered, { hover: false });
    hovered = code;
    setState(code, { hover: true });
    tell();
  };
  const setStation = (hit: StationHit | null) => {
    if (!hit && !station) return;
    station = hit;
    stations?.ring(hit);
  };
  const hideCard = () => {
    release();
    setStation(null);
    if (hovered) setState(hovered, { hover: false });
    hovered = null;
    tapped = null;
    card.box.hidden = true;
    map.getCanvas().style.cursor = "";
    tell();
  };
  const name = (code: string, point: { x: number; y: number }) => {
    release();
    tapped = null;
    hover(code);
    showCard(code, point, false);
  };
  // Stations lie over the countries, and some off their coasts, so they are asked first.
  map.on("mousemove", (event: MapMouseEvent) => {
    if (touching || !stations || (held() && !card.box.hidden)) return;
    const hit = onEarth(event.point) ? stations.at(event.point) : null;
    if (!hit) {
      if (station) hideCard();
      return;
    }
    release();
    tapped = null;
    if (hit.code) hover(hit.code);
    setStation(hit);
    map.getCanvas().style.cursor = "pointer";
    showCard(hit, event.point, false);
  });
  map.on("mousemove", "no-data", (event: MapLayerMouseEvent) => {
    if (touching || station) return;
    const found = onEarth(event.point) ? event.features?.[0]?.id : undefined;
    const code = typeof found === "string" ? found : null;
    map.getCanvas().style.cursor = code && hasPage(code) ? "pointer" : "";
    if (held() && !card.box.hidden) return;
    if (!code) return hideCard();
    name(code, event.point);
  });
  map.on("mouseleave", "no-data", () => {
    if (touching || station) return;
    if (!held()) return hideCard();
    map.getCanvas().style.cursor = "";
  });
  // From a station the mouse may leave the map without crossing a country's edge.
  map.on("mouseout", () => {
    if (!touching && station && !card.box.hasAttribute("data-pinned")) hideCard();
  });
  const sameStation = (a: StationHit | null, b: StationHit) =>
    a !== null && !b.group && a.code === b.code && a.index === b.index;
  // A station opens its country's list, on a touch screen at the second tap; a group zooms in.
  const openStation = (hit: StationHit, point: { x: number; y: number }) => {
    if (hit.group) {
      hideCard();
      stopTurning();
      moved = true;
      if (touching) live.textContent = `${hit.title}${l.colon}${hit.text}`;
      void stations?.open(hit);
      return;
    }
    const again = tapped !== null && sameStation(station, hit) && !card.box.hidden;
    if (!touching || again) {
      if (hit.code && hasPage(hit.code)) location.assign(stationsPageOf(hit.code));
      return;
    }
    unselect();
    hideCard();
    if (hit.code) hover(hit.code);
    setStation(hit);
    tapped = LngLat.convert([hit.lng, hit.lat]);
    side = undefined;
    showCard(hit, point, true);
    live.textContent = stationWordsOf(hit);
  };
  // A click opens the country's page. A first tap only shows its card and outlines it, as
  // the mouse does on its way to a click; a second tap on the country so named opens it.
  map.on("click", (event: MapMouseEvent) => {
    const hit = onEarth(event.point) ? stations?.at(event.point, touching ? 12 : undefined) : null;
    if (hit) return openStation(hit, event.point);
    if (station) hideCard();
    const code = countryAt(event.point);
    if (!touching) {
      if (code && hasPage(code)) location.assign(pageOf(code));
      // A click on the sea or in space puts a card that stays (tapped or found) away.
      else if (!code) hideCard();
      return;
    }
    release();
    const again = code === hovered && tapped !== null && !card.box.hidden;
    if (code && again) {
      if (hasPage(code)) location.assign(pageOf(code));
      return;
    }
    unselect();
    if (!code) return hideCard();
    hover(code);
    tapped = event.lngLat;
    side = undefined;
    showCard(code, event.point, true);
    live.textContent = describe(code);
  });
  // The card of a tap stays on its place while the map moves under it.
  map.on("move", () => {
    // A card put away by a loading or error message stays away.
    if (!tapped || !hovered || card.box.hidden) return;
    const point = map.project(tapped);
    const inside =
      point.x >= 0 &&
      point.y >= 0 &&
      point.x <= container.clientWidth &&
      point.y <= container.clientHeight;
    if (inside) showCard(station ?? hovered, point, true);
    // A card holding the focus stays, rather than let the focus fall to the page.
    else if (!held()) hideCard();
  });

  // Keyboard: arrows turn the globe (or pan the flat map), + and - zoom; the country under
  // the centre is selected, and Enter opens its page.
  const canvas = map.getCanvas();
  const labelCanvas = () =>
    canvas.setAttribute(
      "aria-label",
      l.t(stations ? "map.canvasStations" : "map.canvas", { projection }),
    );
  labelCanvas();
  const centrePoint = () => map.project(map.getCenter());
  const select = () => {
    if (tapped || found) hideCard();
    const centre = centrePoint();
    const hit = stations?.at(centre, KEYBOARD_REACH) ?? null;
    setStation(hit);
    const next = countryAt(centre);
    // A newly selected country's card picks its own side; the same one keeps it.
    if (next !== selected) side = undefined;
    if (selected && selected !== next) setState(selected, { selected: false });
    selected = next;
    if (hit) {
      if (selected) setState(selected, { selected: true });
      showCard(hit, map.project([hit.lng, hit.lat]), true);
    } else if (selected) {
      setState(selected, { selected: true });
      // The same words as the mouse gets, for a sighted keyboard user.
      showCard(selected, centre, true);
    } else {
      card.box.hidden = true;
    }
    const text = hit ? stationWordsOf(hit) : selected ? describe(selected) : l.t("map.noCountry");
    if (live.textContent !== text) live.textContent = text;
    tell();
  };
  const unselect = () => {
    if (selected) setState(selected, { selected: false });
    selected = null;
    if (!hovered) {
      setStation(null);
      card.box.hidden = true;
    }
    tell();
  };
  canvas.addEventListener("focus", () => {
    if (canvas.matches(":focus-visible")) select();
  });
  // Tab from the map goes to the card's link, and Shift+Tab from the link back to the map,
  // keeping the selection; the card sits elsewhere in the page, after MapLibre's controls.
  const linkShown = () => !card.box.hidden && !card.open.hidden;
  canvas.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || event.shiftKey || !(selected || station) || !linkShown()) return;
    event.preventDefault();
    card.open.focus();
  });
  card.open.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || !event.shiftKey || !(selected || station)) return;
    event.preventDefault();
    canvas.focus();
  });
  const leaves = (event: FocusEvent) => {
    const next = event.relatedTarget as Node | null;
    if (next !== canvas && !card.box.contains(next)) unselect();
  };
  canvas.addEventListener("blur", leaves);
  card.box.addEventListener("focusout", leaves);
  map.on("moveend", () => {
    if (document.activeElement === canvas && canvas.matches(":focus-visible")) select();
  });
  canvas.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    if (station?.group) return void stations?.open(station);
    if (station) {
      if (station.code && hasPage(station.code)) location.assign(stationsPageOf(station.code));
      return;
    }
    // Opens only a country already named to the visitor; after a mouse click on the map
    // nothing is selected yet, so the first Enter selects and names it.
    if (!selected) return select();
    if (hasPage(selected)) location.assign(pageOf(selected));
  });

  // A linked country: the globe turns to it, in 1.2 s or at once under reduced motion.
  const features = new Map(
    options.boundaries.features.map((feature) => [String(feature.properties?.["iso3"]), feature]),
  );
  const flyTo = (code: string) => {
    const centre = middleOf(features.get(code));
    if (!centre) return;
    stopTurning();
    acted();
    // A new window size keeps the country in view.
    moved = true;
    if (stillness.matches) map.jumpTo({ center: centre });
    else map.flyTo({ center: centre, duration: FLIGHT_MS, essential: false });
  };

  // The weather stations (docs/design/stations.md), whose code loads when they are first on.
  const stationWordsOf = (hit: StationHit) =>
    `${hit.title}, ${hit.year}${l.colon}${hit.figure ? `${hit.figure}. ` : ""}${hit.text}`;
  /** The card goes on with what now stands where its station or group was. */
  const followStation = (next: StationHit) => {
    if (card.box.hidden) return;
    const pinned = card.box.hasAttribute("data-pinned");
    // A group across countries has no link: the focus on it goes back to the map.
    if (card.box.contains(document.activeElement) && !(next.code && hasPage(next.code)))
      canvas.focus({ preventScroll: true });
    setStation(next);
    showCard(next, cardPoint, pinned);
    const words = stationWordsOf(next);
    if (pinned && live.textContent !== words) live.textContent = words;
  };
  const stationsSettled = () => {
    if (!stations) return;
    if (station && !stations.again(station)) {
      // A group has new sums, or new parts, once the points are on screen.
      const pinned = card.box.hasAttribute("data-pinned");
      const next = pinned
        ? stations.at(map.project([station.lng, station.lat]), KEYBOARD_REACH / 2)
        : stations.at(cardPoint);
      if (next) followStation(next);
      else {
        const focused = card.box.contains(document.activeElement);
        hideCard();
        if (focused) canvas.focus({ preventScroll: true });
      }
    }
    // The keyboard's place too: a map that got the focus before the points has none yet.
    const waiting = document.activeElement === canvas && canvas.matches(":focus-visible");
    if (waiting && !tapped && (!station || station.group)) select();
  };
  // One wait at a time: a turning globe ends a move every frame and is never idle.
  let settling = false;
  const settleWhenIdle = () => {
    if (settling) return;
    settling = true;
    void map.once("idle", () => {
      settling = false;
      stationsSettled();
    });
  };
  const stationsDrawn = () => {
    const next = station && stations?.again(station);
    if (next) followStation(next);
    settleWhenIdle();
  };
  // The points of a new zoom are on screen only after its move has ended.
  map.on("moveend", () => {
    if (stations && document.activeElement === canvas) settleWhenIdle();
  });
  let stationsWanted = false;
  const showStations = async (next: MapState) => {
    stationsWanted = next.stations === true;
    const ticket = request;
    if (!stationsWanted) {
      if (!stations) return;
      if (station) hideCard();
      stations.remove();
      stations = null;
      labelCanvas();
      map.setMaxZoom(MAX_ZOOM);
      return;
    }
    try {
      if (!stations) {
        const { addStationLayer } = await import("./station-layer");
        // Turned off, or on twice, while its code was loading.
        if (!stationsWanted) return;
        stations ??= addStationLayer(map, {
          dataVersion: options.dataVersion,
          measurements: Object.fromEntries(
            Object.entries(options.measurements).map(([id, m]) => [id, { ...m, id }]),
          ),
          nameOf,
          middleOf: (code) => {
            const middle = middleOf(features.get(code));
            return middle && LngLat.convert(middle);
          },
          inView: () => [
            ...new Set(
              map
                .queryRenderedFeatures({ layers: ["no-data"] })
                .map((feature) => String(feature.id)),
            ),
          ],
          still: () => stillness.matches,
          onDraw: stationsDrawn,
        });
        labelCanvas();
        map.setMaxZoom(STATIONS_MAX_ZOOM);
      }
      // The year may have moved on while the code was loading.
      if (state) await stations.show(state.measurement, state.year);
    } catch (error) {
      console.error(error);
      // A later choice loads its own files and speaks for itself.
      if (stationsWanted && ticket === request) options.onStationsFailed?.();
    }
  };

  return {
    async show(next) {
      const ticket = ++request;
      const changed = next.measurement !== state?.measurement;
      if (changed) {
        // A failed load throws to the caller and leaves the map on what it showed.
        const loaded = await loadMeasurementFiles(options.dataVersion, next.measurement);
        // A later call has already moved on; it draws its own state.
        if (ticket !== request) return;
        map.removeFeatureState({ source: SOURCE });
        release();
        setStation(null);
        hovered = selected = null;
        tapped = null;
        card.box.hidden = true;
        fetched = loaded;
      }
      if (fetched && (changed || !samePeriod(periodOf(next), periodOf(state)))) {
        files = { map: mapAgainst(fetched.map, periodOf(next)), support: fetched.support };
      }
      const rescaled = changed || next.view !== state?.view;
      state = next;
      const measurement = info();
      if (rescaled && measurement) {
        scale = scaleFor(next.measurement, measurement.anomaly_unit, next.view ?? "anomaly");
        paint();
      }
      const country = next.country ?? null;
      if (changed || country !== pointed) {
        if (pointed && !changed) setState(pointed, { pointed: false });
        const arrived = country !== pointed;
        pointed = country;
        if (pointed) setState(pointed, { pointed: true });
        if (pointed && arrived) flyTo(pointed);
      }
      tell();
      applyYear();
      void showStations(next);
    },
    setProjection(next) {
      if (next === projection) return;
      projection = next;
      stopTurning();
      map.setProjection(PROJECTIONS[next]);
      labelCanvas();
      moved = false;
      // Framed once the change has settled, as the camera then follows the new projection.
      // The map would never be idle while it turns.
      framing = true;
      map.once("idle", () => {
        framing = false;
        firstView();
      });
    },
    zoomIn: () => {
      moved = true;
      acted();
      map.zoomIn();
    },
    zoomOut: () => {
      moved = true;
      acted();
      map.zoomOut();
    },
    stopTurning,
    keepTurning,
    find(code) {
      const middle = middleOf(features.get(code));
      if (!middle || !hasPage(code)) return false;
      const place = LngLat.convert(middle);
      unselect();
      hideCard();
      if (pointed && pointed !== code) setState(pointed, { pointed: false });
      pointed = code;
      setState(code, { pointed: true });
      // Flies even when the country is already the outlined one: the map may have moved.
      flyTo(code);
      hover(code);
      found = true;
      // The card waits in the middle of the view, where the country is coming to.
      side = undefined;
      showCard(code, centrePoint(), true);
      live.textContent = describe(code);
      card.open.focus();
      // Once there, it keeps to the country, as a tapped card does. A flight cut short
      // (by zooming, say) may leave the country out of sight: the card then stays put.
      const arrive = () => {
        if (hovered !== code || card.box.hidden) return;
        const point = map.project(place);
        const seen = map.unproject(point);
        const inView =
          point.x >= 0 &&
          point.y >= 0 &&
          point.x <= container.clientWidth &&
          point.y <= container.clientHeight &&
          Math.abs(seen.lng - place.lng) < 0.01 &&
          Math.abs(seen.lat - place.lat) < 0.01;
        if (!inView) return;
        // The country's middle lands on the line where the card changes sides; the card
        // keeps the side it waited on (tooltipSide).
        tapped = place;
        showCard(code, point, true);
      };
      if (map.isMoving()) map.once("moveend", arrive);
      else arrive();
      return true;
    },
    project(lng, lat) {
      const point = map.project([lng, lat]);
      return Number.isFinite(point.x) && Number.isFinite(point.y)
        ? { x: point.x, y: point.y }
        : null;
    },
  };
}
