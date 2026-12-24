// The town field of the lifetime page (docs/design/lifetime.md, "How a town is found"): an
// ARIA combobox with a list popup, like Find a country in the header. The towns of a country
// are fetched when the field is first used, and searched in the browser.
import { pageLang } from "../lib/i18n/client";
import {
  searchTowns,
  townById,
  townLabel,
  townPlace,
  townsNamed,
  type Match,
  type Town,
  type TownList,
} from "../lib/lifetime/towns";
import { stepOption } from "../lib/search";

/** Rows shown at once; more only make the list long. */
const SHOWN = 50;

export interface TownField {
  /** Offers the towns of a country, or none for null, and empties the field. */
  offer(code: string | null): void;
  /**
   * Fills the field with a town of an address. False where the country has no such town, and
   * "changed" where the reader has used the form since.
   */
  fill(id: number): Promise<boolean | "changed">;
  /**
   * The town in the field: null where it is empty, and undefined where what was typed is not
   * one town, which the field then says; "changed" where the reader has used the form since.
   */
  chosen(): Promise<Town | null | undefined | "changed">;
  say(message: string): void;
  focus(): void;
}

export function mountTownField(
  root: HTMLElement,
  load: (code: string) => Promise<TownList>,
): TownField {
  const l = pageLang();
  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const input = find<HTMLInputElement>("[data-town]");
  const popup = find<HTMLElement>("[data-town-popup]");
  const list = find<HTMLElement>("[role=listbox]");
  const note = find("[data-town-note]");
  const status = find("[data-town-status]");
  const error = find("[data-town-error]");

  let country: string | null = null;
  let town: Town | null = null;
  let found: Match[] = [];
  let active = -1;

  const say = (message: string): void => {
    error.textContent = message;
    if (message) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  };

  const mark = (next: number, reveal = true): void => {
    list.children[active]?.setAttribute("aria-selected", "false");
    active = next;
    const option = list.children[active];
    if (!option) return input.removeAttribute("aria-activedescendant");
    option.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", option.id);
    if (reveal) option.scrollIntoView({ block: "nearest" });
  };

  /** Lists matches; none while they are not known, so that no key picks an older one. */
  const fillList = (matches: Match[]): void => {
    mark(-1);
    found = matches;
    list.replaceChildren(...found.map(option));
    input.setAttribute("aria-expanded", String(found.length > 0));
  };

  const hide = (): void => {
    mark(-1);
    popup.hidden = true;
    input.setAttribute("aria-expanded", "false");
  };

  const option = ({ town: match, other }: Match): HTMLLIElement => {
    const { id, name } = match;
    const item = document.createElement("li");
    item.id = `lifetime-town-${id}`;
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", "false");
    const main = document.createElement("span");
    main.textContent = other ?? name;
    const rest = document.createElement("span");
    rest.className = "where";
    rest.textContent = [other === null ? null : name, townPlace(l, match)]
      .filter(Boolean)
      .join(", ");
    item.append(main, " ", rest);
    return item;
  };

  const tell = (text: string): void => {
    note.textContent = text;
    status.textContent = text;
  };

  /** Shows what the typed text finds, with the first town ready for Enter. */
  const show = async (first = true): Promise<void> => {
    const [code, text] = [country, input.value];
    if (code === null) return;
    /** Whether the field still asks the same. */
    const current = () => code === country && text === input.value;
    let towns: TownList;
    const waiting = setTimeout(() => {
      if (!current() || document.activeElement !== input) return;
      fillList([]);
      tell(l.t("lifetime.townLoading"));
      popup.hidden = false;
    }, 150);
    try {
      towns = await load(code);
    } catch {
      if (!current()) return;
      hide();
      return say(l.t("lifetime.errorTowns"));
    } finally {
      clearTimeout(waiting);
    }
    if (!current() || document.activeElement !== input) return;
    const all = searchTowns(towns, text);
    fillList(all.slice(0, SHOWN));
    list.scrollTop = 0;
    popup.hidden = false;
    tell(
      all.length === 0
        ? l.t("lifetime.townNoMatch")
        : all.length > found.length
          ? l.t("lifetime.townMatchesMore", { shown: found.length, found: all.length })
          : l.t("lifetime.townMatches", { found: all.length }),
    );
    if (first) mark(found.length > 0 ? 0 : -1);
  };

  const choose = (next: Town): void => {
    town = next;
    input.value = townLabel(l, next);
    say("");
    status.textContent = "";
    hide();
  };

  input.addEventListener("focus", () => {
    // Fetched before the first letter; an error shows once the reader types.
    if (country !== null) load(country).catch(() => {});
  });
  input.addEventListener("input", () => {
    town = null;
    say("");
    if (input.value.trim() === "") hide();
    else void show();
  });
  input.addEventListener("click", () => {
    if (popup.hidden && !town && input.value.trim() !== "") void show();
  });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (!popup.hidden) mark(stepOption(active, step, found.length));
      else if (input.value.trim() !== "") {
        void show(false).then(() => mark(stepOption(-1, step, found.length)));
      }
    } else if (event.key === "Enter") {
      // The first Enter takes the town, the next one submits the form.
      const match = popup.hidden ? undefined : found[active];
      if (!match) return;
      event.preventDefault();
      choose(match.town);
    } else if (event.key === "Escape" && !popup.hidden) {
      event.preventDefault();
      hide();
    } else if (event.key === "Home" || event.key === "End") {
      mark(-1);
    }
  });
  input.addEventListener("blur", hide);

  // The list takes no focus: it stays in the field while a town is pressed or scrolled to.
  popup.addEventListener("mousedown", (event) => event.preventDefault());
  const optionAt = (event: Event): number => {
    const item = (event.target as Element).closest("[role=option]");
    return item ? Array.prototype.indexOf.call(list.children, item) : -1;
  };
  list.addEventListener("click", (event) => {
    const match = found[optionAt(event)];
    if (match) choose(match.town);
  });
  list.addEventListener("mousemove", (event) => {
    const at = optionAt(event);
    if (at >= 0 && at !== active) mark(at, false);
  });

  return {
    offer(code) {
      country = code;
      town = null;
      input.value = "";
      say("");
      fillList([]);
      hide();
      root.hidden = code === null;
    },
    async fill(id) {
      const [code, text] = [country, input.value];
      if (code === null) return false;
      const known = townById(await load(code), id);
      if (code !== country || text !== input.value) return "changed";
      if (known) choose(known);
      return known !== null;
    },
    async chosen() {
      const [code, text] = [country, input.value.trim()];
      if (code === null || text === "") return null;
      if (town) return town;
      try {
        const named = townsNamed(l, await load(code), text);
        // The field has changed since: it is not for this to fill or judge.
        if (code !== country || text !== input.value.trim()) return "changed";
        if (named.length === 1) {
          choose(named[0]!.town);
          return named[0]!.town;
        }
        say(
          l.t(named.length > 1 ? "lifetime.errorTownSeveral" : "lifetime.errorTownUnknown", {
            typed: text,
          }),
        );
      } catch {
        if (code === country) say(l.t("lifetime.errorTowns"));
      }
      return undefined;
    },
    say,
    focus: () => input.focus(),
  };
}
