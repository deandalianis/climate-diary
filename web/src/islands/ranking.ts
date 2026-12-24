// The ranking's two choices (docs/design/compare.md, "The ranking"): one region, and only
// countries with a station trend. They hide rows and never renumber them, and are kept in the
// address: `/ranking/?region=xue&stations=1`.
import { pageLang } from "../lib/i18n/client";

export function initRanking(): void {
  const root = document.querySelector<HTMLElement>("[data-ranking]");
  const region = root?.querySelector<HTMLSelectElement>("[data-region]");
  const hide = root?.querySelector<HTMLInputElement>("[data-hide]");
  const showing = root?.querySelector<HTMLElement>("[data-showing]");
  if (!root || !region || !hide || !showing) return;
  const l = pageLang();
  const rows = [...root.querySelectorAll<HTMLTableRowElement>("tbody tr")];

  function filter(): void {
    let shown = 0;
    for (const row of rows) {
      const inRegion = !region!.value || row.dataset["regions"]!.split(" ").includes(region!.value);
      row.hidden = !inRegion || (hide!.checked && row.dataset["stations"] === undefined);
      if (!row.hidden) shown++;
    }
    showing!.textContent =
      shown === rows.length
        ? ""
        : shown === 0
          ? l.t("ranking.none")
          : l.t("ranking.showing", { shown, total: rows.length });
  }

  /** Sets both choices from the address, whatever a browser restored in the fields. */
  function follow(): void {
    const params = new URLSearchParams(location.search);
    const asked = params.get("region")?.toLowerCase() ?? "";
    region!.value = [...region!.options].some((o) => o.value === asked) ? asked : "";
    hide!.checked = params.get("stations") === "1";
    filter();
  }

  function change(): void {
    const params = new URLSearchParams();
    if (region!.value) params.set("region", region!.value);
    if (hide!.checked) params.set("stations", "1");
    const query = params.toString();
    history.replaceState(history.state, "", location.pathname + (query && `?${query}`));
    filter();
  }
  region.addEventListener("change", change);
  hide.addEventListener("change", change);
  window.addEventListener("pageshow", follow);
  follow();
}
