// The world map (docs/design/world-map.md). Imported by the home page after its first
// paint, so MapLibre and this file are chunks of their own, outside the page's script.
import {
  AttributionControl,
  type ErrorEvent,
  Map as MapLibreMap,
  setWorkerUrl,
  type ExpressionSpecification,
  type MapLayerMouseEvent,
} from "maplibre-gl";
// MapLibre's styles come with the map, not in the page's head where they would hold up
// its first paint (Astro moves imported CSS of any chunk there).
import stylesUrl from "maplibre-gl/dist/maplibre-gl.css?url";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { FeatureCollection } from "geojson";
import type { MapFile } from "../lib/data/schema";
import type { MapState } from "../lib/map-state";
import { colourStops, MAP_COLOURS, scaleFor, type ColourScale } from "../lib/map/colour";
import { describeValue, type MeasurementInfo } from "../lib/map/describe";
import { BOUNDARIES_CREDIT } from "../lib/map/boundaries";
import { loadMapFile } from "../lib/map/files";
import { countryPath } from "../lib/paths";
import { valueIn } from "../lib/years";

setWorkerUrl(workerUrl);

const SOURCE = "countries";
const HATCH = "no-data-hatch";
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

const shownValue: ExpressionSpecification = ["feature-state", "v"];
const hasValue: ExpressionSpecification = ["==", ["typeof", shownValue], "number"];

function fillColour(scale: ColourScale, dark: boolean): ExpressionSpecification | string {
  const stops = colourStops(scale, dark);
  if (stops.length < 2) return stops[0]?.[1] ?? "#888888";
  return [
    "interpolate",
    ["linear"],
    ["to-number", ["coalesce", shownValue, scale.centre]],
    ...stops.flat(),
  ] as ExpressionSpecification;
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
    link.addEventListener("error", () => reject(new Error(`${stylesUrl} did not load`)));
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
          paint: { "fill-color": "#888888", "fill-opacity": ["case", hasValue, 1, 0] },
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

  let file: MapFile | null = null;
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
    if (!state || !file || !scale || file.first_year === null || !measurement) return name;
    const text = describeValue(
      file.countries[code],
      file.first_year,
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
    if (!file || !scale || !state || file.first_year === null) return;
    for (const [code, entry] of Object.entries(file.countries))
      setState(code, { v: valueIn(entry[scale.field], file.first_year, state.year) });
    if (selected) live.textContent = describe(selected);
    // A tooltip still over the map follows the year, even when the mouse rests.
    if (hovered && !tooltip.hidden) tooltip.textContent = describe(hovered);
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
    tooltip.textContent = describe(code);
    tooltip.hidden = false;
    // The tooltip sits beside the map in its frame; the point is in the map's own box.
    const box = container.getBoundingClientRect();
    const frame = (tooltip.offsetParent ?? container).getBoundingClientRect();
    const x = event.point.x + box.left - frame.left;
    const y = event.point.y + box.top - frame.top;
    const flip = event.point.x > container.clientWidth / 2;
    tooltip.style.transform = `translate(${flip ? `calc(${x - 12}px - 100%)` : `${x + 12}px`}, ${y + 12}px)`;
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
    if (next === selected) return;
    if (selected) setState(selected, { selected: false });
    selected = next;
    if (selected) setState(selected, { selected: true });
    live.textContent = selected ? describe(selected) : "No country at the centre of the map.";
  };
  const unselect = () => {
    if (selected) setState(selected, { selected: false });
    selected = null;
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
        const loaded = await loadMapFile(options.dataVersion, next.measurement);
        // A later call has already moved on; it draws its own state.
        if (ticket !== request) return;
        map.removeFeatureState({ source: SOURCE });
        hovered = selected = null;
        tooltip.hidden = true;
        file = loaded;
        scale = scaleFor(loaded);
        paint();
      }
      state = next;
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
