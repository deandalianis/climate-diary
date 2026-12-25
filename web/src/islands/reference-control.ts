// Wires the reference period control (components/ReferencePeriod.astro): a preset applies at
// once; "Custom period…" opens two year fields, applied with the button or Enter, and a
// period that breaks a rule is refused in words, leaving the view as it was
// (docs/design/reference-period.md).
import { pageLang } from "../lib/i18n/client";
import {
  checkPeriod,
  parsePeriod,
  PRESETS,
  samePeriod,
  writePeriod,
  type Period,
} from "../lib/reference";

export interface ReferenceControl {
  /** Shows `period` as chosen, without telling the page. */
  show(period: Period): void;
}

/** The preset `period` is, or null for a custom one. */
function presetOf(period: Period): Period | null {
  return PRESETS.find((preset) => samePeriod(preset, period)) ?? null;
}

export function initReferenceControl(
  root: HTMLElement,
  initial: Period,
  onChange: (period: Period) => void,
): ReferenceControl {
  const latest = Number(root.dataset.latest);
  const select = root.querySelector<HTMLSelectElement>("[data-reference-select]")!;
  const custom = root.querySelector<HTMLElement>("[data-reference-custom]")!;
  const from = root.querySelector<HTMLInputElement>("[data-reference-from]")!;
  const to = root.querySelector<HTMLInputElement>("[data-reference-to]")!;
  const apply = root.querySelector<HTMLButtonElement>("[data-reference-apply]")!;
  const error = root.querySelector<HTMLElement>("[data-reference-error]")!;
  let current = initial;

  /** Says what is wrong with the two years; "" clears it. */
  const say = (words: string) => {
    error.textContent = words;
    for (const field of [from, to]) {
      if (words) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
    }
  };

  const show = (period: Period) => {
    current = period;
    const preset = presetOf(period);
    select.value = preset ? writePeriod(preset) : "custom";
    custom.hidden = preset !== null;
    from.value = String(period.first);
    to.value = String(period.last);
    say("");
  };

  const choose = (period: Period) => {
    if (samePeriod(period, current)) return;
    current = period;
    onChange(period);
  };

  select.addEventListener("change", () => {
    say("");
    if (select.value === "custom") {
      custom.hidden = false;
      from.value = String(current.first);
      to.value = String(current.last);
      // Focus stays on the list: a keyboard may only be passing through this option.
      return;
    }
    custom.hidden = true;
    const period = parsePeriod(select.value, latest);
    if (period) choose(period);
  });

  const applyCustom = () => {
    const checked = checkPeriod(from.valueAsNumber, to.valueAsNumber, latest);
    if ("error" in checked) {
      say(checked.error(pageLang()));
      return;
    }
    const changed = !samePeriod(checked.period, current);
    // A custom period equal to a preset shows as that preset.
    show(checked.period);
    if (changed) onChange(checked.period);
  };
  apply.addEventListener("click", applyCustom);
  for (const field of [from, to]) {
    field.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      // The map's fields sit in its form: Enter must not submit it.
      event.preventDefault();
      applyCustom();
    });
  }

  show(initial);
  return { show };
}
