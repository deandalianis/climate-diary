/** The points of a path of moves and lines as `relativePath` writes it, to a tenth of a pixel. */
export function pathPoints(d: string): [number, number][] {
  const points: [number, number][] = [];
  let [x, y] = [0, 0];
  for (const [, command, text] of d.matchAll(/([MLl])([^MLlZ]*)/g)) {
    const numbers = text!.match(/-?(?:\d+(?:\.\d+)?|\.\d+)/g)!.map(Number);
    for (let i = 0; i < numbers.length; i += 2) {
      const [a, b] = [numbers[i]!, numbers[i + 1]!];
      [x, y] = command === "l" ? [x + a, y + b] : [a, b];
      points.push([Number(x.toFixed(1)), Number(y.toFixed(1))]);
      [x, y] = points.at(-1)!;
    }
  }
  return points;
}
