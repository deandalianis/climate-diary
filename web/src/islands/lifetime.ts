// The lifetime page's form and result (docs/design/lifetime.md, "Where it sits"). The choice
// is kept after the # of the address, so the birth year never leaves the browser.
import type { SourceLabels } from "../lib/country";
import { pageLang } from "../lib/i18n/client";
import { birthYear, readChoice, writeChoice, type BirthYears } from "../lib/lifetime/address";
import { resultHtml, townResultHtml } from "../lib/lifetime/card";
import { LIFETIME_MEASUREMENTS, type LifetimeData } from "../lib/lifetime/page";
import { readTowns, townEntry, type Town, type TownSettings } from "../lib/lifetime/towns";
import type { TownStations, Towns } from "../lib/data/schema";
import { kept } from "../lib/map/files";
import { lifetimeFilePath, townsPath, townStationsPath } from "../lib/paths";
import { mountTownField } from "./town-field";

/** What the form asks for; `town` is null for the whole country. */
interface Choice {
  code: string;
  town: Town | null;
  year: number;
}

export function initLifetime(): void {
  const root = document.querySelector<HTMLElement>("[data-lifetime]");
  if (!root) return;
  const l = pageLang();
  const find = <T extends Element>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const form = find<HTMLFormElement>("form");
  const country = find<HTMLSelectElement>("country");
  const born = find<HTMLInputElement>("born");
  const errors = { country: find("country-error"), born: find("born-error") };
  const status = find("status");
  const result = find<HTMLElement>("result");
  const heading = find<HTMLElement>("result-heading");
  const body = find<HTMLElement>("result-body");
  const version = root.dataset["version"]!;
  const allowed: BirthYears = {
    first: Number(root.dataset["first"]),
    last: Number(root.dataset["last"]),
  };

  // Null for a set made before the towns were added.
  const settings = JSON.parse(root.dataset["towns"] ?? "null") as TownSettings | null;
  const sources = JSON.parse(root.dataset["sources"]!) as SourceLabels;
  const field = root.querySelector<HTMLElement>("[data-town-field]");
  const note = find("country-note");
  const towns =
    settings && field
      ? mountTownField(field, async (code) =>
          readTowns(await kept<Towns>(townsPath(version, code))),
        )
      : null;

  const load = (code: string) => kept<LifetimeData>(lifetimeFilePath(version, code));
  /** The town field for the chosen country, emptied. */
  function offerTowns(): void {
    if (!settings || !towns) return;
    const code = country.value;
    const has = settings.countries.includes(code);
    towns.offer(has ? code : null);
    note.textContent =
      code && !has ? l.t("lifetime.townNone", { place: l.place(code, undefined) }) : "";
  }

  function say(field: HTMLElement, place: Element, message: string): void {
    place.textContent = message;
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }

  /** The choice in the form, or what to go to after saying what is wrong with it. */
  async function checked(): Promise<Choice | { wrong: { focus(): void } }> {
    const code = country.value;
    const year = birthYear(born.value, allowed);
    say(country, errors.country, code ? "" : l.t("lifetime.errorCountry"));
    say(born, errors.born, year === null ? l.t("lifetime.errorBorn", { ...allowed }) : "");
    const town = towns ? await towns.chosen() : null;
    if (town === "changed") return { wrong: { focus() {} } }; // the reader is busy elsewhere
    if (!code) return { wrong: country };
    if (town === undefined) return { wrong: towns! };
    return year === null ? { wrong: born } : { code, town, year };
  }

  /** The heading and the body of a result. */
  async function resultOf({ code, town, year }: Choice): Promise<[string, string]> {
    // Together: the country's file has its name and whether it has a result to link to.
    const [data, file] = await Promise.all([
      load(code),
      !town ? null : kept<TownStations>(townStationsPath(version, code, town.part)),
    ]);
    const place = l.place(code, data.name);
    if (!town || !settings) {
      return [l.t("lifetime.result", { place, born: year }), resultHtml(l, data, year, sources)];
    }
    const answered = file && String(town.id) in file.towns ? file : null;
    const latest = answered && Object.values(answered.measurements)[0]!;
    return [
      l.t("lifetime.townResult", { town: town.name, place, born: year }),
      townResultHtml(
        l,
        {
          town,
          country: data,
          entries: answered
            ? LIFETIME_MEASUREMENTS.map((id) => townEntry(answered, town, id, year, settings))
            : [],
          latest: latest && { first: latest.first_year, last: latest.last_year },
        },
        year,
        sources,
      ),
    ];
  }

  /** The address of what is shown, put back when a link such as "Skip to content" changes it. */
  let shownAddress = "";
  let latest = 0;
  function clear(): void {
    latest++;
    shownAddress = "";
    status.textContent = "";
    result.hidden = true;
  }

  const addressOf = ({ code, town, year }: Choice) => writeChoice(code, year, town?.id);

  async function show(choice: Choice, focus: boolean): Promise<void> {
    const request = ++latest;
    shownAddress = addressOf(choice);
    status.textContent = l.t("lifetime.loading");
    try {
      const [title, html] = await resultOf(choice);
      if (request !== latest) return; // a later choice is on its way
      heading.textContent = title;
      body.innerHTML = html;
      status.textContent = "";
      result.hidden = false;
      if (focus) heading.focus();
    } catch {
      if (request !== latest) return;
      result.hidden = true;
      status.textContent = l.t("lifetime.errorLoad");
    }
  }

  /** Fills the form from the address and shows its result where it has a whole choice. */
  async function follow(focus = false): Promise<void> {
    const choice = readChoice(location.hash);
    if (!choice) {
      if (location.hash.length > 1 && shownAddress) history.replaceState(null, "", shownAddress);
      else if (location.hash.length <= 1) clear();
      return;
    }
    const known = [...country.options].some((option) => option.value === choice.code);
    country.value = known ? choice.code! : "";
    born.value = choice.born;
    say(country, errors.country, "");
    say(born, errors.born, "");
    offerTowns();
    const request = ++latest;
    if (known && towns && choice.town !== null && settings!.countries.includes(choice.code!)) {
      const problem = await towns.fill(choice.town).then(
        (found) => (found === "changed" ? "" : found ? null : l.t("lifetime.errorTownGone")),
        () => l.t("lifetime.errorTowns"),
      );
      if (request !== latest) return;
      if (problem !== null) {
        clear();
        return towns.say(problem);
      }
    }
    if (known && !choice.born) return clear(); // a country page's link: the year is still to come
    const whole = await checked();
    if (request !== latest) return;
    if ("wrong" in whole) clear();
    else await show(whole, focus);
  }

  async function submit(): Promise<void> {
    const request = ++latest;
    const choice = await checked();
    if (request !== latest) return;
    if ("wrong" in choice) {
      clear();
      return choice.wrong.focus();
    }
    const address = addressOf(choice);
    if (location.hash !== address) history.pushState(null, "", address);
    await show(choice, true);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void submit();
  });
  // A choice on its way is of the fields as they were.
  country.addEventListener("change", () => {
    latest++;
    status.textContent = "";
    offerTowns();
  });
  // The link to the country's result replaces the text it stands in, so the new heading
  // takes the focus.
  let linked = false;
  body.addEventListener("click", (event) => {
    // Not one that opens elsewhere, after which no address changes here.
    linked =
      !(event.ctrlKey || event.metaKey || event.shiftKey) &&
      (event.target as Element).closest("a") !== null;
  });
  window.addEventListener("hashchange", () => {
    void follow(linked);
    linked = false;
  });
  offerTowns(); // for a country chosen before this script ran
  void follow();
}
