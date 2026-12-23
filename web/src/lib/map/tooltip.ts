// Where the map's tooltip goes (docs/design/world-map.md, "Using it").

interface Size {
  width: number;
  height: number;
}

/** Space between the pointed place and the tooltip. */
const GAP = 12;

/** Which side of the point the tooltip lies on. */
export type Side = "left" | "right";

/** Within this many pixels of the middle, a tooltip that stays put keeps its side. */
export const SIDE_SLACK = 8;

/**
 * The side facing the middle of a frame `width` wide. Near the middle, `kept` wins, so a
 * tooltip on a place there (a country the map turned to) is not sent across by rounding.
 */
export function tooltipSide(x: number, width: number, kept?: Side): Side {
  if (kept && Math.abs(x - width / 2) <= SIDE_SLACK) return kept;
  return x > width / 2 ? "left" : "right";
}

/**
 * The tooltip's top left corner in its frame: below the point and on the side of it that
 * faces the middle, moved as far as it must to stay in the frame, which clips it, and below
 * the frame's `top`, where something lies over it. A phone's
 * frame is little wider than a long tooltip.
 */
export function tooltipPosition(
  point: { x: number; y: number },
  tooltip: Size,
  frame: Size & { top?: number },
  side: Side = tooltipSide(point.x, frame.width),
): { x: number; y: number } {
  const beside = side === "left" ? point.x - GAP - tooltip.width : point.x + GAP;
  const below = point.y + GAP;
  const above = point.y - GAP - tooltip.height;
  const top = frame.top ?? 0;
  // Below the point, else above it; where it fits neither way, on the frame's bottom edge,
  // beside the point.
  const bottom = frame.height - tooltip.height;
  const y = below <= bottom ? below : above >= top ? above : bottom;
  return {
    x: Math.max(0, Math.min(beside, frame.width - tooltip.width)),
    y: Math.max(top, Math.min(y, bottom)),
  };
}
