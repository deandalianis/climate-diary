/**
 * The centres of a path of dots (lib/charts/draw.ts, `joinDots`): a move to the first, then a
 * move from each to the next, each followed by a stroke of no length.
 */
export function dotPoints(d: string): [number, number][] {
  if (!/^M-?[\d.]+,-?[\d.]+h0(?:m-?[\d.]+,?-?[\d.]+h0)*$/.test(d)) {
    throw new Error(`not a path of dots: ${d.slice(0, 40)}`);
  }
  let [x, y] = [0, 0];
  return d
    .split("h0")
    .slice(0, -1)
    .map((step) => {
      const [dx, dy] = step
        .slice(1)
        .match(/-?(?:\d+(?:\.\d+)?|\.\d+)/g)!
        .map(Number);
      // In tenths, so adding the steps up gives the rounded points exactly.
      [x, y] = [x + Math.round(dx! * 10), y + Math.round(dy! * 10)];
      return [x / 10, y / 10];
    });
}
