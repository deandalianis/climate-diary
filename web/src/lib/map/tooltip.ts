// Where the map's tooltip goes (docs/design/world-map.md, "Using it").

interface Size {
  width: number;
  height: number;
}

/** Space between the pointed place and the tooltip. */
const GAP = 12;

/**
 * The tooltip's top left corner in its frame: below the point and on the side of it that
 * faces the middle, moved as far as it must to stay in the frame, which clips it. A phone's
 * frame is little wider than a long tooltip.
 */
export function tooltipPosition(
  point: { x: number; y: number },
  tooltip: Size,
  frame: Size,
): { x: number; y: number } {
  const beside = point.x > frame.width / 2 ? point.x - GAP - tooltip.width : point.x + GAP;
  const below = point.y + GAP;
  const y = below + tooltip.height > frame.height ? point.y - GAP - tooltip.height : below;
  return {
    x: Math.max(0, Math.min(beside, frame.width - tooltip.width)),
    y: Math.max(0, y),
  };
}
