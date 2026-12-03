"""Step 6: grid boxes, their area inside each country, and the box of each station."""

import math
from dataclasses import dataclass

import numpy as np
import shapely
from shapely.geometry import Point
from shapely.geometry.base import BaseGeometry

from climate_diary.assign.boundaries import area_km2, polygons_only


@dataclass(frozen=True)
class Grid:
    degrees: float

    @property
    def columns(self) -> int:
        return round(360 / self.degrees)

    @property
    def rows(self) -> int:
        return round(180 / self.degrees)

    def box_of(self, latitude: np.ndarray, longitude: np.ndarray) -> np.ndarray:
        """Box number (row from −90°, column from −180°) of each point."""
        row = np.clip(np.floor((np.asarray(latitude) + 90) / self.degrees), 0, self.rows - 1)
        column = np.floor((np.asarray(longitude) + 180) / self.degrees) % self.columns
        return (row * self.columns + column).astype(np.int64)

    def polygon(self, box: int) -> BaseGeometry:
        row, column = divmod(box, self.columns)
        west, south = -180 + column * self.degrees, -90 + row * self.degrees
        return shapely.box(west, south, west + self.degrees, south + self.degrees)


@dataclass(frozen=True)
class CountryBoxes:
    """The boxes with part of a country in them: area inside (km²) and that part."""

    area_km2: float
    weights: dict[int, float]
    pieces: dict[int, BaseGeometry]


def country_boxes(geometry: BaseGeometry, grid: Grid) -> CountryBoxes:
    """Every box that holds part of the country, weighted by the geodesic area of that part."""
    west, south, east, north = geometry.bounds
    first_row = max(math.floor((south + 90) / grid.degrees), 0)
    last_row = min(math.floor((north + 90) / grid.degrees), grid.rows - 1)
    first_column = math.floor((west + 180) / grid.degrees)
    last_column = min(math.floor((east + 180) / grid.degrees), grid.columns - 1)
    boxes = np.array(
        [
            row * grid.columns + column
            for row in range(first_row, last_row + 1)
            for column in range(first_column, last_column + 1)
        ]
    )
    shapely.prepare(geometry)
    polygons = np.array([grid.polygon(int(box)) for box in boxes])
    touching = shapely.intersects(geometry, polygons)
    weights: dict[int, float] = {}
    pieces: dict[int, BaseGeometry] = {}
    for box, piece in zip(
        boxes[touching], shapely.intersection(geometry, polygons[touching]), strict=True
    ):
        piece = shapely.orient_polygons(polygons_only(piece))  # signed areas must not cancel
        area = area_km2(piece) if not piece.is_empty else 0.0
        if area > 0:
            weights[int(box)], pieces[int(box)] = area, piece
    total = area_km2(shapely.orient_polygons(geometry))
    return CountryBoxes(area_km2=total, weights=weights, pieces=pieces)


def place_stations(
    latitude: np.ndarray, longitude: np.ndarray, boxes: CountryBoxes, grid: Grid
) -> np.ndarray:
    """Each station's box; a station whose box has no part in its country (placed there by
    the nearest-country rule) goes to the box whose part of the country is nearest."""
    placed = grid.box_of(latitude, longitude)
    for i, box in enumerate(placed):
        if int(box) not in boxes.weights:
            # The point and its copies a full turn east and west, so a station near 180°
            # finds its country's boxes across the line.
            points = [
                Point(float(longitude[i]) + turn, float(latitude[i])) for turn in (0, 360, -360)
            ]
            placed[i] = min(
                boxes.pieces,
                key=lambda other: min(boxes.pieces[other].distance(point) for point in points),
            )
    return placed
