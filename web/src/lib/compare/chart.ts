// The chart of the compare page (docs/design/compare.md, "The compare page"): a thin line of
// yearly anomalies and a thick smoothed one for each place, which ends in the place's number
// and name. Its marks come from published numbers only; src/styles/compare.css colours them.
import { formatNumber, formatSigned } from "../format";
import { escapeHtml, type Lang } from "../i18n/lang";
import { ticks, yearTicks } from "../lifetime/chart";
import { yearAt } from "../years";

export interface Line {
  /** 0 to 4: the place's colour and, plus one, its number. */
  slot: number;
  name: string;
  firstYear: number;
  anomaly: readonly (number | null)[];
  smooth: readonly (number | null)[];
  /** Which smoothed line a year belongs to; years of one number are joined. */
  smoothLine: readonly (number | null)[];
}

/** In CSS pixels at full width: the wide drawing names its lines, the narrow numbers them. */
export const SIZES = {
  wide: { width: 960, height: 420, right: 180 },
  narrow: { width: 380, height: 320, right: 22 },
} as const;
export type Size = keyof typeof SIZES;

const LEFT = 46;
const TOP = 12;
const BOTTOM = 28;
/** The least distance between two names at the line ends. */
const LABEL_STEP = 16;
const LONGEST_NAME = 24;

interface Point {
  year: number;
  y: number;
}

const n = (x: number) => String(Number(x.toFixed(1)));

/** The years of a line in runs without a gap. */
export function runs(line: Pick<Line, "firstYear" | "anomaly">): Point[][] {
  const found: Point[][] = [];
  let open = false;
  line.anomaly.forEach((y, i) => {
    if (y === null) {
      open = false;
      return;
    }
    if (!open) found.push([]);
    open = true;
    found.at(-1)!.push({ year: yearAt(line.firstYear, i), y });
  });
  return found;
}

/** The smoothed lines, each joined across the years it bridges. */
export function smoothRuns(line: Pick<Line, "firstYear" | "smooth" | "smoothLine">): Point[][] {
  const found = new Map<number, Point[]>();
  line.smooth.forEach((y, i) => {
    const number = line.smoothLine[i];
    if (y === null || number == null) return;
    const points = found.get(number) ?? [];
    points.push({ year: yearAt(line.firstYear, i), y });
    found.set(number, points);
  });
  return [...found.values()];
}

/** Moves labels apart, keeping their order, within `top` and `bottom`. */
export function spread(ys: readonly number[], step: number, top: number, bottom: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  let last = top - step;
  for (const label of order) last = label.y = Math.max(label.y, last + step);
  let next = bottom + step;
  for (const label of [...order].reverse()) next = label.y = Math.min(label.y, next - step);
  const placed = [...ys];
  for (const { y, i } of order) placed[i] = y;
  return placed;
}

const short = (name: string) =>
  name.length > LONGEST_NAME ? `${name.slice(0, LONGEST_NAME - 1).trimEnd()}…` : name;

export interface Drawing {
  svg: string;
  /** Where the first and last year and the top and bottom of the plot lie, for the readout. */
  xs: [number, number];
  ys: [number, number];
}

export interface Chart {
  first: number;
  last: number;
  drawings: Record<Size, Drawing>;
}

/** The chart of lines whose normal is at `baseline` (0, or 100 % of normal), or null. */
export function drawChart(l: Lang, lines: readonly Line[], baseline: number): Chart | null {
  const points = lines.flatMap((line) => runs(line).flat());
  if (points.length === 0) return null;
  const allYears = points.map((p) => p.year);
  const first = Math.min(...allYears);
  const last = Math.max(...allYears);
  const values = [
    baseline,
    ...points.map((p) => p.y),
    ...lines.flatMap((line) => smoothRuns(line).flat()).map((p) => p.y),
  ];
  const steps = ticks(Math.min(...values), Math.max(...values));
  const [low, high] = [steps[0]!, steps.at(-1)!];
  const decimals = Math.max(...steps.map((t) => (String(t).split(".")[1] ?? "").length));
  const tick = (value: number) =>
    baseline === 0 ? formatSigned(l, value, decimals) : formatNumber(l, value, decimals);

  const draw = (size: Size): Drawing => {
    const { width, height, right } = SIZES[size];
    const xs: [number, number] = [LEFT, width - right];
    const ys: [number, number] = [TOP, height - BOTTOM];
    const x = (year: number) =>
      last === first ? xs[0] : xs[0] + ((year - first) / (last - first)) * (xs[1] - xs[0]);
    const y = (value: number) => ys[1] - ((value - low) / (high - low || 1)) * (ys[1] - ys[0]);
    // A year alone between two gaps is a line of no length, which its round cap makes a dot.
    const path = (run: readonly Point[]) =>
      run.map((p, i) => `${i ? "L" : "M"}${n(x(p.year))} ${n(y(p.y))}`).join("") +
      (run.length === 1 ? "h0" : "");
    const ends = lines.flatMap((line) => {
      const end = smoothRuns(line).at(-1)?.at(-1) ?? runs(line).at(-1)?.at(-1);
      return end ? [{ line, at: y(end.y) }] : [];
    });
    const placed = spread(
      ends.map((end) => end.at),
      LABEL_STEP,
      ys[0] + 4,
      ys[1] - 4,
    );
    const label = ({ slot, name }: Line) =>
      size === "wide" ? `${slot + 1} ${short(name)}` : `${slot + 1}`;
    return {
      xs,
      ys,
      svg: [
        `<svg class="chart-svg chart-${size} compare-svg" viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">`,
        ...steps.map(
          (t) =>
            `<line class="${t === baseline ? "x-base" : "x-grid"}" x1="${xs[0]}" x2="${xs[1]}" y1="${n(y(t))}" y2="${n(y(t))}"/>` +
            `<text x="${LEFT - 8}" y="${n(y(t) + 4)}" text-anchor="end">${tick(t)}</text>`,
        ),
        ...yearTicks(first, last).map(
          (year) => `<text x="${n(x(year))}" y="${height - 8}" text-anchor="middle">${year}</text>`,
        ),
        ...lines.map(
          (line) =>
            `<path class="x-years slot-${line.slot}" d="${runs(line).map(path).join("")}"/>`,
        ),
        ...lines.map(
          (line) =>
            `<path class="x-smooth slot-${line.slot}" d="${smoothRuns(line).map(path).join("")}"/>`,
        ),
        ...ends.map(
          ({ line }, i) =>
            `<circle class="x-end slot-${line.slot}" cx="${xs[1] + 8}" cy="${n(placed[i]!)}" r="3.5"/>` +
            `<text class="x-name" x="${xs[1] + 14}" y="${n(placed[i]! + 4)}">${escapeHtml(label(line))}</text>`,
        ),
        "</svg>",
      ].join(""),
    };
  };
  return { first, last, drawings: { wide: draw("wide"), narrow: draw("narrow") } };
}
