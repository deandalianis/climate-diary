"""Area weights of grid cells over a country: the geodesic area of each cell's part inside it.

A cell fully inside the country counts with its whole area; a cell on a border counts
with the area of the part inside. The country is clipped to ever smaller blocks of cells
(halving the longer side each time), so a detailed border is cut into small pieces once
instead of being intersected with every cell. Longitudes may run from 0° to 360° or from
−180° to 180°, and a cell may reach across the antimeridian (bounds such as 179.875° to
180.125°): its part on the other side is measured as well.
"""

from dataclasses import dataclass, field

import numpy as np
import shapely
from shapely.geometry import MultiPolygon, Polygon
from shapely.geometry.base import BaseGeometry

from climate_diary.assign.boundaries import area_km2

EDGE_DEGREES = 1e-6  # how far apart two cell edges may be and still count as one
FULL_SHARE = 1 - 1e-9  # a block whose planar area inside is this share of it is full


@dataclass(frozen=True)
class CellGrid:
    """A latitude-longitude grid given by its cell bounds, in degrees.

    The cells must tile the globe: latitude bands that meet, and longitude bands that meet
    and go once around. Rows and columns may come in any order (CCKP's run north to south).
    """

    latitude_bounds: np.ndarray  # (rows, 2), either order within a pair
    longitude_bounds: np.ndarray  # (columns, 2)
    row_order: np.ndarray = field(init=False, repr=False)
    column_order: np.ndarray = field(init=False, repr=False)
    latitude_edges: np.ndarray = field(init=False, repr=False)  # rows + 1, south to north
    longitude_edges: np.ndarray = field(init=False, repr=False)  # columns + 1, west to east

    def __post_init__(self) -> None:
        for name in ("latitude_bounds", "longitude_bounds"):
            bounds = np.asarray(getattr(self, name), dtype=np.float64)
            if bounds.ndim != 2 or bounds.shape[1] != 2 or len(bounds) == 0:
                raise ValueError(f"{name} must be a list of pairs")
            if not np.isfinite(bounds).all():
                raise ValueError(f"{name} has a value that is not a number")
            object.__setattr__(self, name, bounds)
        south = self.latitude_bounds.min(axis=1)
        north = self.latitude_bounds.max(axis=1)
        if (south < -90 - EDGE_DEGREES).any() or (north > 90 + EDGE_DEGREES).any():
            raise ValueError("a latitude bound is beyond the pole")
        rows = np.argsort(south, kind="stable")
        if (north[rows] - south[rows] <= 0).any() or not np.allclose(
            north[rows][:-1], south[rows][1:], rtol=0, atol=EDGE_DEGREES
        ):
            raise ValueError("the latitude bands do not meet")

        low = self.longitude_bounds.min(axis=1)
        width = self.longitude_bounds.max(axis=1) - low
        west = (low + 180) % 360 - 180  # into [-180, 180)
        columns = np.argsort(west, kind="stable")
        ends = west[columns] + width[columns]
        if (width <= 0).any() or not np.allclose(
            ends[:-1], west[columns][1:], rtol=0, atol=EDGE_DEGREES
        ):
            raise ValueError("the longitude bands do not meet")
        if abs(ends[-1] - west[columns][0] - 360) > EDGE_DEGREES:
            raise ValueError("the longitude bands do not go once around the globe")

        object.__setattr__(self, "row_order", rows)
        object.__setattr__(self, "column_order", columns)
        object.__setattr__(
            self, "latitude_edges", np.clip(np.append(south[rows], north[rows][-1]), -90, 90)
        )
        object.__setattr__(self, "longitude_edges", np.append(west[columns], ends[-1]))


@dataclass(frozen=True)
class CellWeights:
    """Cells with part of a country in them (indices into the grid's own row and column
    order), and the area of that part (km²)."""

    rows: np.ndarray
    columns: np.ndarray
    area_km2: np.ndarray

    @property
    def total_km2(self) -> float:
        return float(self.area_km2.sum())


def _polygonal(geometry: BaseGeometry) -> BaseGeometry:
    """The polygons of a clip result (which can hold stray lines and points)."""
    if isinstance(geometry, Polygon | MultiPolygon):
        return geometry
    parts = [p for p in shapely.get_parts(geometry) if isinstance(p, Polygon | MultiPolygon)]
    return MultiPolygon(
        [poly for p in parts for poly in shapely.get_parts(p)]  # flatten
    )


class _Collector:
    def __init__(self, grid: CellGrid) -> None:
        self.grid = grid
        self.found: dict[tuple[int, int], float] = {}
        self.band_areas: dict[tuple[int, float], float] = {}

    def add(self, row: int, column: int, area: float) -> None:
        if area > 0:
            key = (row, column)
            self.found[key] = self.found.get(key, 0.0) + area

    def band_area(self, row: int, width: float) -> float:
        key = (row, round(width, 9))
        if key not in self.band_areas:
            south, north = self.grid.latitude_edges[row], self.grid.latitude_edges[row + 1]
            self.band_areas[key] = area_km2(shapely.box(0.0, south, width, north))
        return self.band_areas[key]

    def block(
        self, geometry: BaseGeometry, r0: int, r1: int, c0: int, c1: int, edges: np.ndarray
    ) -> None:
        """Cells [r0, r1) × [c0, c1) of the grid in sorted order; `edges` are the longitude
        edges, shifted a full turn when the block is measured on the other side of ±180°."""
        if geometry.is_empty:
            return
        lat = self.grid.latitude_edges
        block_area = (edges[c1] - edges[c0]) * (lat[r1] - lat[r0])
        if geometry.area >= block_area * FULL_SHARE:
            for row in range(r0, r1):
                for column in range(c0, c1):
                    self.add(row, column, self.band_area(row, edges[column + 1] - edges[column]))
            return
        if r1 - r0 == 1 and c1 - c0 == 1:
            piece = shapely.orient_polygons(_polygonal(geometry))  # signed areas must not cancel
            if not piece.is_empty:
                self.add(r0, c0, area_km2(piece))
            return
        if c1 - c0 >= r1 - r0:
            middle = (c0 + c1) // 2
            halves = [
                (r0, r1, c0, middle, (edges[c0], lat[r0], edges[middle], lat[r1])),
                (r0, r1, middle, c1, (edges[middle], lat[r0], edges[c1], lat[r1])),
            ]
        else:
            middle = (r0 + r1) // 2
            halves = [
                (r0, middle, c0, c1, (edges[c0], lat[r0], edges[c1], lat[middle])),
                (middle, r1, c0, c1, (edges[c0], lat[middle], edges[c1], lat[r1])),
            ]
        for a0, a1, b0, b1, rect in halves:
            self.block(shapely.clip_by_rect(geometry, *rect), a0, a1, b0, b1, edges)


def _overlapping(edges: np.ndarray, low: float, high: float) -> tuple[int, int]:
    """The range [first, last) of bands that overlap (low, high)."""
    first = int(np.searchsorted(edges[1:], low, side="right"))
    last = int(np.searchsorted(edges[:-1], high, side="left"))
    return first, last


def cell_weights(geometry: BaseGeometry, grid: CellGrid) -> CellWeights:
    """The cells of `grid` that hold part of `geometry` (longitude, latitude, WGS84)."""
    collector = _Collector(grid)
    for part in shapely.get_parts(_polygonal(geometry)):
        west, south, east, north = part.bounds
        r0, r1 = _overlapping(grid.latitude_edges, south, north)
        if r0 >= r1:
            continue
        for turn in (0.0, 360.0, -360.0):
            edges = grid.longitude_edges + turn
            c0, c1 = _overlapping(edges, west, east)
            if c0 < c1:
                rect = (edges[c0], grid.latitude_edges[r0], edges[c1], grid.latitude_edges[r1])
                collector.block(shapely.clip_by_rect(part, *rect), r0, r1, c0, c1, edges)
    cells = sorted(collector.found)
    return CellWeights(
        rows=np.array([grid.row_order[r] for r, _ in cells], dtype=np.int64),
        columns=np.array([grid.column_order[c] for _, c in cells], dtype=np.int64),
        area_km2=np.array([collector.found[c] for c in cells], dtype=np.float64),
    )
