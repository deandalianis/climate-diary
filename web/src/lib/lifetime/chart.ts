// The small chart of one measurement (docs/design/lifetime.md, "Where it sits"): every
// yearly value as a dot, the two ten-year sides as shaded spans with their means as lines.
// Its marks come from published numbers only; src/styles/lifetime.css colours them.
import type { Lang } from "../i18n/lang";
import { valueIn } from "../years";

export interface Span {
  first: number;
  last: number;
  /** The mean the pipeline gives, or null where too few years have values. */
  mean: number | null;
}

export interface ChartInput {
  firstYear: number;
  values: readonly (number | null)[];
  sides: readonly [Span, Span];
}

export const CHART = { width: 360, height: 170 } as const;
const PLOT = { left: 38, right: 352, top: 10, bottom: 146 } as const;
/** Years drawn on either side of the two spans, where there is room. */
const MARGIN_YEARS = 1;

/** About four round steps from `low` to at least `high`. */
export function ticks(low: number, high: number): number[] {
  const range = high - low || Math.abs(high) || 1;
  const power = 10 ** Math.floor(Math.log10(range / 3));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => range / s <= 4) ?? 10 * power;
  const first = Math.floor(low / step + 1e-9);
  const last = Math.ceil(high / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, i) =>
    Number(((first + i) * step).toPrecision(12)),
  );
}

/** Up to five years at round steps between two years. */
export function yearTicks(first: number, last: number): number[] {
  const step = [5, 10, 20, 50].find((s) => (last - first) / s <= 5) ?? 100;
  const years: number[] = [];
  for (let y = Math.ceil(first / step) * step; y <= last; y += step) years.push(y);
  return years;
}

const n = (x: number) => String(Number(x.toFixed(1)));

/**
 * The chart as SVG markup, or null without a value to draw. It is hidden from screen
 * readers: the card's words hold what it shows. The value axis starts at 0 for day counts and
 * for rain, whose size a reader compares.
 */
export function chartSvg(l: Lang, { firstYear, values, sides }: ChartInput): string | null {
  const from = Math.min(...sides.map((s) => s.first)) - MARGIN_YEARS;
  const to = Math.max(...sides.map((s) => s.last)) + MARGIN_YEARS;
  const dots: { year: number; value: number }[] = [];
  for (let year = from; year <= to; year++) {
    const value = valueIn(values, firstYear, year);
    if (value !== null) dots.push({ year, value });
  }
  if (dots.length === 0) return null;
  // A record of nothing but zeros still has an axis, from 0 to 1.
  const steps = ticks(0, Math.max(...dots.map((d) => d.value)) || 1);
  const top = steps.at(-1)!;
  const x = (year: number) => PLOT.left + ((year - from) / (to - from)) * (PLOT.right - PLOT.left);
  const y = (value: number) => PLOT.bottom - (value / top) * (PLOT.bottom - PLOT.top);
  const span = ({ first, last, mean }: Span) => {
    const [left, right] = [x(first - 0.5), x(last + 0.5)];
    const line =
      mean === null
        ? ""
        : `<line class="l-mean" x1="${n(left)}" x2="${n(right)}" y1="${n(y(mean))}" y2="${n(y(mean))}"/>`;
    return [
      `<rect class="l-span" x="${n(left)}" width="${n(right - left)}" y="${PLOT.top}" height="${PLOT.bottom - PLOT.top}"/>`,
      line,
    ] as const;
  };
  const inSide = (year: number) => sides.some((s) => year >= s.first && year <= s.last);
  const [early, late] = sides.map(span) as [ReturnType<typeof span>, ReturnType<typeof span>];
  return [
    `<svg class="lifetime-svg" viewBox="0 0 ${CHART.width} ${CHART.height}" aria-hidden="true" focusable="false">`,
    early[0],
    late[0],
    ...steps.map(
      (t) =>
        `<line class="l-grid" x1="${PLOT.left}" x2="${PLOT.right}" y1="${n(y(t))}" y2="${n(y(t))}"/>` +
        `<text x="${PLOT.left - 6}" y="${n(y(t) + 4)}" text-anchor="end">${l.decimal(String(t))}</text>`,
    ),
    ...yearTicks(from, to).map(
      (year) =>
        `<text x="${n(x(year))}" y="${PLOT.bottom + 17}" text-anchor="middle">${year}</text>`,
    ),
    ...dots.map(
      (d) =>
        `<circle class="l-dot${inSide(d.year) ? " in" : ""}" cx="${n(x(d.year))}" cy="${n(y(d.value))}" r="2.5"/>`,
    ),
    early[1],
    late[1],
    "</svg>",
  ].join("");
}
