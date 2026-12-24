// The compare page's choices and chart (docs/design/compare.md, "The compare page"). The
// choice is kept in the address. An address that could not be followed in full stays as written,
// with a notice, until the next choice.
import {
  MOST_PLACES,
  readChoice,
  writeChoice,
  type Choice,
  type Dropped,
} from "../lib/compare/address";
import type { ComparedMeasurement, PlaceData } from "../lib/compare/page";
import { resultHtml } from "../lib/compare/result";
import type { SourceLabels } from "../lib/country";
import { pageLang } from "../lib/i18n/client";
import type { Lang } from "../lib/i18n/lang";
import { compareFilePath } from "../lib/paths";
import { initChartReadouts } from "./chart-readout";

/** What of the address was not followed, in words. */
export function droppedWords(l: Lang, dropped: Dropped): string {
  return [
    dropped.measurement && l.t("compare.noticeMeasurement"),
    dropped.unknown.length > 0 &&
      l.t("compare.noticeUnknown", { places: dropped.unknown.join(", ") }),
    dropped.repeated && l.t("compare.noticeRepeated"),
    dropped.extra && l.t("compare.noticeExtra", { most: MOST_PLACES }),
  ]
    .filter(Boolean)
    .join(" ");
}

/** The first of the five colours no chosen place has; a place keeps its own while it stays. */
export function freeSlot(taken: Iterable<number>): number {
  const used = new Set(taken);
  let slot = 0;
  while (used.has(slot)) slot++;
  return slot;
}

export function initCompare(): void {
  const root = document.querySelector<HTMLElement>("[data-compare]");
  if (!root) return;
  const l = pageLang();
  const find = <T extends Element>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const form = find<HTMLFormElement>("form");
  const measurement = find<HTMLSelectElement>("measurement");
  const place = find<HTMLSelectElement>("place");
  const chosen = find<HTMLElement>("chosen");
  const notice = find<HTMLElement>("notice");
  const result = find<HTMLElement>("result");
  const version = root.dataset["version"]!;
  const measurements = JSON.parse(root.dataset["measurements"]!) as ComparedMeasurement[];
  const sources = JSON.parse(root.dataset["sources"]!) as SourceLabels;
  const names = new Map(
    [...place.options].filter((o) => o.value).map((o) => [o.value, o.textContent?.trim() ?? ""]),
  );
  const options = {
    measurements: measurements.map(({ id }) => id),
    places: [...names.keys()],
    defaultMeasurement: root.dataset["defaultMeasurement"]!,
    defaultPlaces: root.dataset["defaultPlaces"]!.split(",").filter(Boolean),
  };

  const loaded = new Map<string, Promise<PlaceData>>();
  function load(code: string): Promise<PlaceData> {
    let data = loaded.get(code);
    if (!data) {
      data = fetch(compareFilePath(version, code)).then((response) => {
        if (!response.ok) throw new Error(`${response.status} for ${response.url}`);
        return response.json() as Promise<PlaceData>;
      });
      loaded.set(code, data);
      data.catch(() => loaded.delete(code)); // so that the next try asks again
    }
    return data;
  }

  let choice: Choice = { measurement: options.defaultMeasurement, places: [] };
  const slots = new Map<string, number>();

  function drawChosen(): void {
    chosen.replaceChildren(
      ...choice.places.map((code) => {
        const item = document.createElement("li");
        const swatch = document.createElement("span");
        swatch.className = `swatch slot-${slots.get(code)}`;
        swatch.setAttribute("aria-hidden", "true");
        const button = document.createElement("button");
        button.type = "button";
        button.dataset["remove"] = code;
        button.textContent = "×";
        button.setAttribute("aria-label", l.t("compare.remove", { place: names.get(code)! }));
        item.append(swatch, `${slots.get(code)! + 1} ${names.get(code)}`, button);
        return item;
      }),
    );
  }

  let latest = 0;
  /** Shows the choice; `words` say what the reader has to know about it. */
  async function show(words = ""): Promise<void> {
    const request = ++latest;
    for (const code of slots.keys()) if (!choice.places.includes(code)) slots.delete(code);
    for (const code of choice.places) {
      if (!slots.has(code)) slots.set(code, freeSlot(slots.values()));
    }
    measurement.value = choice.measurement;
    drawChosen();
    if (choice.places.length === 0) {
      result.replaceChildren();
      notice.textContent = [words, l.t("compare.noticeEmpty")].filter(Boolean).join(" ");
      return;
    }
    notice.textContent = words || l.t("compare.loading");
    try {
      const places = await Promise.all(choice.places.map(load));
      if (request !== latest) return; // a later choice is on its way
      result.innerHTML = resultHtml(
        l,
        places.map((data) => ({ slot: slots.get(data.code)!, data })),
        measurements.find(({ id }) => id === choice.measurement)!,
        sources,
      );
      initChartReadouts();
      notice.textContent = words;
    } catch {
      if (request !== latest) return;
      result.replaceChildren();
      notice.textContent = l.t("compare.noticeLoad");
    }
  }

  function change(next: Partial<Choice>): void {
    choice = { ...choice, ...next };
    history.replaceState(history.state, "", writeChoice(choice));
    void show();
  }

  measurement.addEventListener("change", () => change({ measurement: measurement.value }));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = place.value;
    const problem = !code
      ? l.t("compare.noticeChoose")
      : choice.places.includes(code)
        ? l.t("compare.noticeAlready", { place: names.get(code)! })
        : choice.places.length >= MOST_PLACES
          ? l.t("compare.noticeFull", { most: MOST_PLACES })
          : "";
    if (problem) {
      notice.textContent = problem;
      place.focus();
      return;
    }
    change({ places: [...choice.places, code] });
    place.value = "";
  });
  chosen.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("[data-remove]");
    if (!button) return;
    const at = choice.places.indexOf(button.dataset["remove"]!);
    change({ places: choice.places.filter((_, i) => i !== at) });
    // The button is gone: the focus goes to the next one, or to the list of places.
    const left = chosen.querySelectorAll<HTMLElement>("[data-remove]");
    (left[Math.min(at, left.length - 1)] ?? place).focus();
  });

  function follow(): void {
    const { dropped, ...read } = readChoice(location.search, options);
    choice = read;
    void show(droppedWords(l, dropped));
  }
  // A browser that comes back to the page, or restores its fields, shows the address again.
  window.addEventListener("popstate", follow);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) follow();
  });
  follow();
}
