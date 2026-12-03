// Find a country in the header (docs/design/site-shell.md, "Find a country"): an ARIA
// combobox with a list popup. The matching is lib/search.ts.
import { countryPath } from "../lib/paths";
import {
  FIND_COUNTRY_EVENT,
  decodeCountries,
  matchCount,
  searchCountries,
  stepOption,
  takesTyping,
  type FindCountryDetail,
  type Place,
} from "../lib/search";

export function mountFinder(root: HTMLElement): void {
  const part = <T extends Element>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Find a country's ${selector} is missing`);
    return element;
  };
  const opener = part<HTMLButtonElement>("[data-find-open]");
  const input = part<HTMLInputElement>("[role=combobox]");
  const close = part<HTMLButtonElement>("[data-find-close]");
  const popup = part<HTMLElement>("[data-find-popup]");
  const list = part<HTMLElement>("[role=listbox]");
  const none = part<HTMLElement>("[data-find-none]");
  const status = part<HTMLElement>("[data-find-status]");
  const places = decodeCountries(root.dataset["countries"] ?? "");

  let found: Place[] = [];
  let active = -1;
  /** Where focus was before the search took it, to give it back. */
  let from: HTMLElement | null = null;

  const mark = (next: number): void => {
    list.children[active]?.setAttribute("aria-selected", "false");
    active = next;
    const option = list.children[active];
    if (!option) return input.removeAttribute("aria-activedescendant");
    option.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({ block: "nearest" });
  };

  const hide = (): void => {
    mark(-1);
    popup.hidden = true;
    input.setAttribute("aria-expanded", "false");
    status.textContent = "";
  };

  const option = (place: Place): HTMLLIElement => {
    const item = document.createElement("li");
    item.id = `find-${place.code}`;
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", "false");
    item.dataset["code"] = place.code;
    const name = document.createElement("span");
    name.textContent = place.name;
    const code = document.createElement("span");
    code.className = "code";
    code.textContent = place.code;
    item.append(name, " ", code);
    return item;
  };

  /** Shows what the typed text finds, with the first result ready for Enter, or none. */
  const show = (first: boolean): void => {
    mark(-1);
    found = searchCountries(places, input.value);
    list.replaceChildren(...found.map(option));
    list.scrollTop = 0;
    none.hidden = found.length > 0;
    popup.hidden = false;
    input.setAttribute("aria-expanded", String(found.length > 0));
    status.textContent = matchCount(found.length);
    if (first) mark(found.length > 0 ? 0 : -1);
  };

  /** Below 1024 px: the search over the header, and back. */
  const open = (): void => {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && !root.contains(focused)) from = focused;
    // The phone's menu lies above everything, the search included.
    const menu = document.querySelector<HTMLElement>("#site-menu");
    if (menu?.matches(":popover-open")) {
      menu.hidePopover();
      from = null;
    }
    root.dataset["open"] = "";
    opener.setAttribute("aria-expanded", "true");
    input.focus();
    input.select();
  };

  const shut = (): void => {
    hide();
    delete root.dataset["open"];
    opener.setAttribute("aria-expanded", "false");
  };

  /** Closes the search and gives focus back to where it came from. */
  const leave = (): void => {
    const overlaid = "open" in root.dataset;
    shut();
    input.value = "";
    // On a wide window the opener is not shown, and takes no focus.
    const back = from?.isConnected ? from : overlaid ? opener : null;
    from = null;
    if (back) back.focus();
    else input.blur();
  };

  const choose = (place: Place): void => {
    const detail: FindCountryDetail = { code: place.code, name: place.name };
    const event = new CustomEvent(FIND_COUNTRY_EVENT, { detail, cancelable: true });
    // A page that shows the country itself takes the event over.
    if (document.dispatchEvent(event)) return location.assign(countryPath(place.code));
    leave();
  };

  input.addEventListener("input", () => {
    if (input.value.trim() === "") hide();
    else show(true);
  });
  input.addEventListener("click", () => {
    if (popup.hidden && input.value.trim() !== "") show(true);
  });
  input.addEventListener("keydown", (event) => {
    // Keys that finish composing a character belong to the keyboard.
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (popup.hidden) {
        show(false);
        // Alt opens the list without moving into it.
        if (!event.altKey) mark(stepOption(-1, step, found.length));
      } else if (event.altKey && step === -1) {
        hide();
      } else {
        mark(stepOption(active, step, found.length));
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      const place = popup.hidden ? undefined : found[active];
      if (place) choose(place);
      else if (input.value.trim() !== "") show(true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      // One thing at a time: the list, then the text, then the search itself.
      if (!popup.hidden) hide();
      else if (input.value !== "") input.value = "";
      else leave();
    } else if (event.key === "Home" || event.key === "End") {
      // These move in the text, and leave the list.
      mark(-1);
    }
  });

  // The list takes no focus: it stays in the box while a result is pressed or scrolled.
  popup.addEventListener("mousedown", (event) => event.preventDefault());
  const optionAt = (event: Event): number => {
    const item = (event.target as Element).closest("[role=option]");
    return item ? Array.prototype.indexOf.call(list.children, item) : -1;
  };
  list.addEventListener("click", (event) => {
    const place = found[optionAt(event)];
    if (place) choose(place);
  });
  list.addEventListener("mousemove", (event) => {
    const at = optionAt(event);
    if (at >= 0 && at !== active) mark(at);
  });

  opener.addEventListener("click", open);
  close.addEventListener("click", leave);
  root.addEventListener("focusout", (event) => {
    const next = event.relatedTarget;
    if (next instanceof Node && !root.contains(next)) shut();
  });
  // A press elsewhere, on something that takes no focus, closes it too.
  document.addEventListener("pointerdown", (event) => {
    if (event.target instanceof Node && !root.contains(event.target)) shut();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (takesTyping(document.activeElement as HTMLElement | null)) return;
    event.preventDefault();
    open();
  });

  // A page brought back by the browser's "back" starts with the search closed and empty.
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    shut();
    input.value = "";
    from = null;
  });

  root.dataset["ready"] = "";
}
