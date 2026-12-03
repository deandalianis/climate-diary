import math

import numpy as np
import pytest
import shapely

from climate_diary.aggregate.grid import Grid, country_boxes, place_stations

GRID = Grid(2.5)
# One degree of latitude on WGS84 near the equator, and of longitude at the equator, in km.
KM_LATITUDE = 110.574
KM_LONGITUDE = 111.320


def test_box_numbers() -> None:
    assert GRID.columns == 144 and GRID.rows == 72
    latitude = np.array([-90.0, -89.9, 0.0, 1.2, 89.9, 90.0, 0.0, 0.0])
    longitude = np.array([-180.0, -177.4, 0.0, 2.6, 179.9, 180.0, -0.1, 180.0])
    assert GRID.box_of(latitude, longitude).tolist() == [
        0,
        1,
        36 * 144 + 72,
        36 * 144 + 73,
        71 * 144 + 143,
        71 * 144,  # 90 °N folds into the top row, 180° into the first column
        36 * 144 + 71,
        36 * 144,
    ]
    assert GRID.polygon(36 * 144 + 73).bounds == (2.5, 0.0, 5.0, 2.5)


def test_country_boxes_weight_the_area_inside() -> None:
    # A country covering one box and half of the next, just north of the equator.
    country = shapely.box(0.0, 0.0, 3.75, 2.5)
    boxes = country_boxes(country, GRID)

    first, second = 36 * 144 + 72, 36 * 144 + 73
    assert set(boxes.weights) == {first, second}
    assert boxes.weights[second] == pytest.approx(boxes.weights[first] / 2, rel=1e-3)
    full_box = 2.5 * KM_LATITUDE * 2.5 * KM_LONGITUDE * math.cos(math.radians(1.25))
    assert boxes.weights[first] == pytest.approx(full_box, rel=5e-3)
    # Geodesic edges of one large polygon differ slightly from those of its pieces.
    assert boxes.area_km2 == pytest.approx(sum(boxes.weights.values()), rel=1e-3)


def test_boxes_shrink_with_latitude() -> None:
    boxes = country_boxes(shapely.box(0.0, 60.0, 2.5, 62.5), GRID)

    (weight,) = boxes.weights.values()
    equator = country_boxes(shapely.box(0.0, 0.0, 2.5, 2.5), GRID).weights.values()
    assert weight / next(iter(equator)) == pytest.approx(
        math.cos(math.radians(61.25)) / math.cos(math.radians(1.25)), rel=1e-2
    )


def test_station_outside_its_country_goes_to_the_nearest_box() -> None:
    # The country is two boxes wide; an island station sits 0.3° east of it, in a box
    # with no part of the country.
    country = shapely.box(0.0, 0.0, 5.0, 2.5)
    boxes = country_boxes(country, GRID)
    placed = place_stations(np.array([1.0, 1.0]), np.array([1.0, 5.3]), boxes, GRID)

    assert placed.tolist() == [36 * 144 + 72, 36 * 144 + 73]


def test_station_across_the_antimeridian_finds_the_near_box() -> None:
    # The country spans 170 to 180 °E; the station is at 179.9 °W, in a box with none of
    # it. Flat in degrees the 170 °E box would look nearest; across the line it is 180 °E.
    country = shapely.box(170.0, 0.0, 180.0, 2.5)
    boxes = country_boxes(country, GRID)
    placed = place_stations(np.array([1.0]), np.array([-179.9]), boxes, GRID)

    assert placed.tolist() == [36 * 144 + 143]
