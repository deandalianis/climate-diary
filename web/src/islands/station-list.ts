// The station list of a country page (docs/design/stations.md, "On the country page"). It
// loads the country's stations, and the values of one measurement at a time, when the
// reader asks for them.
import type { Stations, StationValues } from "../lib/data/schema";
import { attempts, type LoadingView } from "../lib/map/loading";
import { listStations } from "../lib/station-table";
import {
  loadStations,
  loadStationValues,
  NOT_COMMERCIAL,
  runOf,
  type StationMeasurement,
} from "../lib/stations";
import { yearsFrom } from "../lib/years";

interface Choice extends StationMeasurement {
  id: string;
  first: number;
  last: number;
}

const PAGE = 50;

export function initStationList(): void {
  const root = document.querySelector<HTMLElement>("[data-stations]");
  if (!root) return;
  const part = <T extends HTMLElement>(name: string): T => {
    const element = root.querySelector<T>(`[data-stations-${name}]`);
    if (!element) throw new Error(`The station list's ${name} is missing`);
    return element;
  };
  const choices = JSON.parse(root.dataset["stations"] ?? "[]") as Choice[];
  const { version = "", code = "" } = root.dataset;
  const open = part<HTMLButtonElement>("open");
  const status = part("status");
  const body = part("body");
  const select = part<HTMLSelectElement>("measurement");
  const year = part<HTMLSelectElement>("year");
  const filter = part<HTMLInputElement>("filter");
  const column = part("column");
  const tableRows = part("rows");
  const terms = part("terms");
  const more = part<HTMLButtonElement>("more");

  let shown: { stations: Stations; values: StationValues | null } | null = null;
  let limit = PAGE;

  const measurement = (): Choice => choices.find((m) => m.id === select.value) ?? choices[0]!;
  /** The years of the measurement, latest first; the chosen one stays where it can. */
  const offerYears = () => {
    const { first, last } = measurement();
    const before = Number(year.value) || last;
    year.replaceChildren(
      ...yearsFrom(first, last - first + 1)
        .reverse()
        .map((y) => new Option(String(y))),
    );
    year.value = String(Math.min(last, Math.max(first, before)));
  };

  const cell = (tag: "th" | "td", text: string, name = ""): HTMLTableCellElement => {
    const element = document.createElement(tag);
    element.textContent = text;
    if (tag === "th") element.scope = "row";
    if (name) element.className = name;
    return element;
  };

  const draw = () => {
    if (!shown) return;
    const m = measurement();
    const list = listStations(shown.stations, shown.values, m, Number(year.value), filter.value);
    column.textContent = `${m.name}, ${year.value}`;
    tableRows.replaceChildren(
      ...list.rows.slice(0, limit).map((row) => {
        const line = document.createElement("tr");
        const value = cell("td", row.value, "num");
        if (row.restricted) {
          const mark = document.createElement("span");
          mark.textContent = " †";
          mark.setAttribute("aria-hidden", "true");
          const words = document.createElement("span");
          words.className = "visually-hidden";
          words.textContent = `, ${NOT_COMMERCIAL.toLowerCase()}`;
          value.append(mark, words);
        }
        line.append(
          cell("th", row.name),
          cell("td", row.elevation, "num"),
          cell("td", row.years, "num"),
          value,
        );
        return line;
      }),
    );
    terms.hidden = !list.rows.slice(0, limit).some((row) => row.restricted);
    more.hidden = list.rows.length <= limit;
    status.textContent = list.summary;
  };

  let retry: (() => void) | null = null;
  const view: LoadingView = {
    loading() {
      status.textContent = "Loading the stations…";
      retry = null;
    },
    done() {
      const waiting = document.activeElement === open;
      open.hidden = true;
      body.hidden = false;
      if (waiting) select.focus();
    },
    failed(error, again) {
      console.error(error);
      status.textContent = "The stations could not be loaded.";
      open.textContent = "Try again";
      open.hidden = false;
      retry = again;
      // The list no longer fits what is chosen above it.
      body.hidden = true;
    },
  };
  const run = attempts(view);
  const load = () =>
    run(
      async () => {
        const stations = await loadStations(version, code);
        const { id } = measurement();
        const first = runOf(stations, id, Number(year.value));
        const values = first === null ? null : await loadStationValues(version, code, id, first);
        return { stations, values };
      },
      (loaded) => {
        shown = loaded;
        draw();
      },
    );

  offerYears();
  open.addEventListener("click", () => {
    if (retry) retry();
    else void load();
  });
  select.addEventListener("change", () => {
    limit = PAGE;
    offerYears();
    void load();
  });
  year.addEventListener("change", () => {
    limit = PAGE;
    void load();
  });
  filter.addEventListener("input", () => {
    limit = PAGE;
    draw();
  });
  more.addEventListener("click", () => {
    const next = limit;
    limit += PAGE;
    draw();
    // The button may be gone: the focus goes on to the first new station.
    const row = tableRows.children[next]?.querySelector("th");
    if (row) {
      row.tabIndex = -1;
      row.focus({ preventScroll: true });
    }
  });
  // The map links a station to this list. The page was too short to bring the section to
  // the top before the list was in it, so that is done again, unless the reader moved on.
  const linked = async () => {
    if (location.hash !== "#stations" || shown) return;
    await load();
    const section = root.closest("section") ?? root;
    const { top } = section.getBoundingClientRect();
    if (shown && top > 0 && top < innerHeight) section.scrollIntoView();
  };
  addEventListener("hashchange", () => void linked());
  void linked();
}
