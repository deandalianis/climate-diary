// The lifetime page's form and result (docs/design/lifetime.md, "Where it sits"). The choice
// is kept after the # of the address, so the birth year never leaves the browser.
import { birthYear, readChoice, writeChoice, type BirthYears } from "../lib/lifetime/address";
import { resultHtml } from "../lib/lifetime/card";
import { ERRORS, PAGE, RESULT } from "../lib/lifetime/messages";
import type { LifetimeData } from "../lib/lifetime/page";
import { lifetimeFilePath } from "../lib/paths";

export function initLifetime(): void {
  const root = document.querySelector<HTMLElement>("[data-lifetime]");
  if (!root) return;
  const find = <T extends Element>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const form = find<HTMLFormElement>("form");
  const country = find<HTMLSelectElement>("country");
  const born = find<HTMLInputElement>("born");
  const errors = { country: find("country-error"), born: find("born-error") };
  const status = find("status");
  const result = find<HTMLElement>("result");
  const heading = find<HTMLElement>("result-heading");
  const body = find("result-body");
  const version = root.dataset["version"]!;
  const allowed: BirthYears = {
    first: Number(root.dataset["first"]),
    last: Number(root.dataset["last"]),
  };

  const loaded = new Map<string, Promise<LifetimeData>>();
  function load(code: string): Promise<LifetimeData> {
    let data = loaded.get(code);
    if (!data) {
      data = fetch(lifetimeFilePath(version, code)).then((response) => {
        if (!response.ok) throw new Error(`${response.status} for ${response.url}`);
        return response.json() as Promise<LifetimeData>;
      });
      loaded.set(code, data);
      data.catch(() => loaded.delete(code)); // so that the next try asks again
    }
    return data;
  }

  function say(field: HTMLElement, place: Element, message: string): void {
    place.textContent = message;
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }

  /** The choice in the form, or null after saying what is wrong with it. */
  function checked(): { code: string; year: number } | null {
    const year = birthYear(born.value, allowed);
    say(country, errors.country, country.value ? "" : ERRORS.country);
    say(born, errors.born, year === null ? ERRORS.born(allowed) : "");
    return country.value && year !== null ? { code: country.value, year } : null;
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

  async function show(code: string, year: number, focus: boolean): Promise<void> {
    const request = ++latest;
    shownAddress = writeChoice(code, year);
    status.textContent = PAGE.loading;
    try {
      const data = await load(code);
      if (request !== latest) return; // a later choice is on its way
      heading.textContent = RESULT.title(data.name, year);
      body.innerHTML = resultHtml(data, year);
      status.textContent = "";
      result.hidden = false;
      if (focus) heading.focus();
    } catch {
      if (request !== latest) return;
      result.hidden = true;
      status.textContent = ERRORS.load;
    }
  }

  /** Fills the form from the address and shows its result where it has a whole choice. */
  function follow(): void {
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
    if (known && !choice.born) return clear(); // a country page's link: the year is still to come
    const whole = checked();
    if (whole) void show(whole.code, whole.year, false);
    else clear();
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const choice = checked();
    if (!choice) {
      clear();
      (country.value ? born : country).focus();
      return;
    }
    const address = writeChoice(choice.code, choice.year);
    if (location.hash !== address) history.pushState(null, "", address);
    void show(choice.code, choice.year, true);
  });
  window.addEventListener("hashchange", follow);
  follow();
}
