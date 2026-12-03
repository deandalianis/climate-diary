// The world map (docs/design/world-map.md). Imported by the home page after its first
// paint, so MapLibre and this file are chunks of their own, outside the page's script.
import {
  AttributionControl,
  type ErrorEvent,
  Map as MapLibreMap,
  setWorkerUrl,
  type MapLayerMouseEvent,
} from "maplibre-gl";
// MapLibre's styles come with the map, not in the page's head where they would hold up
// its first paint (Astro moves imported CSS of any chunk there).
import stylesUrl from "maplibre-gl/dist/maplibre-gl.css?url";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { FeatureCollection } from "geojson";
import type { MapState } from "../lib/map-state";
import { MAP_COLOURS, scaleFor, type ColourScale } from "../lib/map/colour";
import { describeValue, type MeasurementInfo } from "../lib/map/describe";
import { BOUNDARIES_CREDIT } from "../lib/map/boundaries";
import { loadMeasurementFiles, type MeasurementFiles } from "../lib/map/files";
import { countryState, fillColour, REANALYSIS_OPACITY, VALUE_OPACITY } from "../lib/map/paint";
import { countryPath } from "../lib/paths";

setWorkerUrl(workerUrl);

const SOURCE = "countries";
const HATCH = "no-data-hatch";
const DOTS = "reanalysis-dots";
/** The world, less the empty south of Antarctica's coast and the Arctic Ocean. */
const WORLD: [[number, number], [number, number]] = [
  [-180, -58],
  [180, 84],
];

export interface WorldMapOptions {
  /** The element the map fills. */
  container: HTMLElement;
  /** The boundary file, already fetched (GeoJSON with `iso3` on each feature). */
  boundaries: FeatureCollection;
  dataVersion: string;
  measurements: Readonly<Record<string, MeasurementInfo>>;
  /** Name of every code that has a page, from countries.json. */
  countryNames: Readonly<Record<string, string>>;
  /** Text shown on hover. */
  tooltip: HTMLElement;
  /** Polite live region naming the country selected with the keyboard. */
  live: HTMLElement;
}

export interface WorldMap {
  /** Draws a map state; resolves once its map file is loaded and applied. */
  show(state: MapState): Promise<void>;
}

/** Whether the page is in its dark theme, from the lightness of its resolved background. */
function isDark(container: HTMLElement): boolean {
  const probe = document.createElement("span");
  probe.style.color = "var(--bg)";
  probe.hidden = true;
  container.append(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  const [r = 255, g = 255, b = 255] = (colour.match(/[\d.]+/g) ?? []).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

/** A 6×6 tile of fine diagonal lines: "no data", unlike any colour of a scale. */
function hatch(background: string, line: string): ImageData {
  const size = 6;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No 2D canvas");
  context.fillStyle = background;
  context.fillRect(0, 0, size, size);
  context.strokeStyle = line;
  context.lineWidth = 1.5;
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
  const { container, tooltip, live } = options;
  await loadStyles();
  let dark = isDark(container);
  let colours = MAP_COLOURS[dark ? "dark" : "light"];
  // The frame around the map's 3:2 box is the sea too.
  const frame = container.parentElement;
  if (frame) frame.style.background = colours.sea;

  const map = new MapLibreMap({
    container,
    bounds: WORLD,
    renderWorldCopies: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false,
    // No fonts or tiles: the map is the country layer on a plain background.
    style: {
      version: 8,
      sources: {
        [SOURCE]: {
          type: "geojson",
          data: options.boundaries,
          promoteId: "iso3",
          attribution: BOUNDARIES_CREDIT,
        },
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": colours.sea } },
        // Every country, hatched; the value layer covers the ones with a value.
        { id: "no-data", type: "fill", source: SOURCE, paint: { "fill-pattern": HATCH } },
        {
          id: "values",
          type: "fill",
          source: SOURCE,
          paint: { "fill-color": "#888888", "fill-opacity": VALUE_OPACITY },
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
          paint: { "line-color": colours.border, "line-width": 0.6 },
        },
        {
          id: "highlight",
          type: "line",
          source: SOURCE,
          paint: {
            "line-color": colours.outline,
            "line-width": 1.75,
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
  map.keyboard.disableRotation();
  map.addControl(new AttributionControl({ compact: true }), "bottom-right");
  map.addImage(HATCH, hatch(colours.hatchBase, colours.hatchLine));
  map.addImage(DOTS, dots(colours.dot, colours.dotRing));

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
  // The whole world fits the frame, and zooming out further would only show empty space.
  // Until the visitor moves the map, a new frame size (the window, or the map's styles
  // arriving after it was created) fits the world again; MapLibre itself only redraws.
  let moved = false;
  map.on("movestart", (event) => {
    if (event.originalEvent) moved = true;
  });
  const fitWorld = () => {
    const camera = map.cameraForBounds(WORLD);
    if (camera?.zoom === undefined) return;
    map.setMinZoom(camera.zoom);
    if (!moved) map.jumpTo(camera);
  };
  fitWorld();
  map.on("resize", fitWorld);

  let files: MeasurementFiles | null = null;
  let scale: ColourScale | null = null;
  let state: MapState | null = null;
  let hovered: string | null = null;
  let selected: string | null = null;
  // The country a country page linked with (`country` in the URL), kept outlined.
  let pointed: string | null = null;
  let request = 0;

  const info = (): MeasurementInfo | undefined =>
    state ? options.measurements[state.measurement] : undefined;

  const describe = (code: string): string => {
    const name = options.countryNames[code] ?? code;
    const measurement = info();
    const first = files?.map.first_year;
    if (!state || !files || !scale || first == null || !measurement) return name;
    const text = describeValue(
      files.map.countries[code],
      files.support.countries[code],
      first,
      state.year,
      measurement,
      scale.field,
    );
    return `${name}, ${state.year}: ${text}`;
  };

  const setState = (code: string, values: Record<string, unknown>) =>
    map.setFeatureState({ source: SOURCE, id: code }, values);

  const paint = () => {
    if (scale) map.setPaintProperty("values", "fill-color", fillColour(scale, dark));
  };

  const applyYear = () => {
    const first = files?.map.first_year;
    if (!files || !scale || !state || first == null) return;
    for (const [code, entry] of Object.entries(files.map.countries))
      setState(code, countryState(entry, scale.field, first, state.year));
    if (selected) live.textContent = describe(selected);
    // A tooltip still over the map follows the year, even when the mouse rests.
    const named = hovered ?? selected;
    if (named && !tooltip.hidden) tooltip.textContent = describe(named);
  };

  // The tooltip, beside a point of the map's own box.
  const showTooltip = (code: string, point: { x: number; y: number }) => {
    tooltip.textContent = describe(code);
    tooltip.hidden = false;
    // The tooltip sits beside the map in its frame.
    const box = container.getBoundingClientRect();
    const frame = (tooltip.offsetParent ?? container).getBoundingClientRect();
    const x = point.x + box.left - frame.left;
    const y = point.y + box.top - frame.top;
    const flip = point.x > container.clientWidth / 2;
    tooltip.style.transform = `translate(${flip ? `calc(${x - 12}px - 100%)` : `${x + 12}px`}, ${y + 12}px)`;
  };

  // Hover and click.
  const hideTooltip = () => {
    if (hovered) setState(hovered, { hover: false });
    hovered = null;
    tooltip.hidden = true;
    map.getCanvas().style.cursor = "";
  };
  map.on("mousemove", "no-data", (event: MapLayerMouseEvent) => {
    const code = event.features?.[0]?.id;
    if (typeof code !== "string") return hideTooltip();
    if (code !== hovered) {
      if (hovered) setState(hovered, { hover: false });
      hovered = code;
      setState(code, { hover: true });
    }
    showTooltip(code, event.point);
    map.getCanvas().style.cursor = Object.hasOwn(options.countryNames, code) ? "pointer" : "";
  });
  map.on("mouseleave", "no-data", hideTooltip);
  map.on("click", "no-data", (event: MapLayerMouseEvent) => {
    const code = event.features?.[0]?.id;
    if (typeof code === "string" && Object.hasOwn(options.countryNames, code))
      location.assign(countryPath(code));
  });

  // Keyboard: the country under the centre is selected; Enter opens its page.
  const canvas = map.getCanvas();
  canvas.setAttribute(
    "aria-label",
    "World map. Arrow keys move the map, plus and minus zoom. The country at the centre is selected; Enter opens its page.",
  );
  const select = () => {
    const center = map.project(map.getCenter());
    const code = map.queryRenderedFeatures(center, { layers: ["no-data"] })[0]?.id;
    const next = typeof code === "string" ? code : null;
    if (selected && selected !== next) setState(selected, { selected: false });
    selected = next;
    if (selected) {
      setState(selected, { selected: true });
      // The same words as the mouse gets, for a sighted keyboard user.
      showTooltip(selected, center);
    } else {
      tooltip.hidden = true;
    }
    const text = selected ? describe(selected) : "No country at the centre of the map.";
    if (live.textContent !== text) live.textContent = text;
  };
  const unselect = () => {
    if (selected) setState(selected, { selected: false });
    selected = null;
    if (!hovered) tooltip.hidden = true;
  };
  canvas.addEventListener("focus", () => {
    if (canvas.matches(":focus-visible")) select();
  });
  canvas.addEventListener("blur", unselect);
  map.on("moveend", () => {
    if (document.activeElement === canvas && canvas.matches(":focus-visible")) select();
  });
  canvas.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    // Opens only a country already named to the visitor; after a mouse click on the map
    // nothing is selected yet, so the first Enter selects and names it.
    if (!selected) return select();
    if (Object.hasOwn(options.countryNames, selected)) location.assign(countryPath(selected));
  });

  // Theme: switch colour sets when the toggle or the system setting changes.
  const retheme = () => {
    dark = isDark(container);
    colours = MAP_COLOURS[dark ? "dark" : "light"];
    if (frame) frame.style.background = colours.sea;
    map.setPaintProperty("background", "background-color", colours.sea);
    map.setPaintProperty("borders", "line-color", colours.border);
    map.setPaintProperty("highlight", "line-color", colours.outline);
    map.updateImage(HATCH, hatch(colours.hatchBase, colours.hatchLine));
    map.updateImage(DOTS, dots(colours.dot, colours.dotRing));
    paint();
  };
  new MutationObserver(retheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", retheme);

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
        hovered = selected = null;
        tooltip.hidden = true;
        files = loaded;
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
        pointed = country;
        if (pointed) setState(pointed, { pointed: true });
      }
      applyYear();
    },
  };
}
