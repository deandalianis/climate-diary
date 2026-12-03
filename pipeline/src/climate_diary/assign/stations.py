"""Give every station a country by the rule agreed in CLIMATEDIARY-6.

Sign check against the source's country, then the country polygon that contains the
station, else the nearest one (flagged offshore beyond 25 km). See
docs/design/station-inventory.md ("Station rule").
"""

import math
from collections.abc import Sequence

import numpy as np
import polars as pl
import shapely
from pyproj import Geod
from shapely import STRtree
from shapely.geometry import Point
from shapely.geometry.base import BaseGeometry
from shapely.ops import nearest_points

from climate_diary.assign.boundaries import Country

GEOD = Geod(ellps="WGS84")
NEAR_KM = 25.0
ANTARCTICA = "ATA"
NO_COORDINATES = "no coordinates"
# Tried in this order; the first flipped point inside the source country is used.
FLIPS = (("longitude", -1, 1), ("latitude", 1, -1), ("both", -1, -1))

STATION_COLUMNS = pl.Schema(
    {
        "source": pl.String,
        "station": pl.String,
        "name": pl.String,
        "latitude": pl.Float64,
        "longitude": pl.Float64,
        "elevation": pl.Float64,
        "source_country_code": pl.String,
        "source_country_iso3": pl.String,
    }
)
ASSIGNED_COLUMNS = pl.Schema(
    {
        "source": pl.String,
        "station": pl.String,
        "name": pl.String,
        "latitude": pl.Float64,
        "longitude": pl.Float64,
        "elevation": pl.Float64,
        "country_iso3": pl.String,
        "country_iso2": pl.String,
        "country_name": pl.String,
        "distance_km": pl.Float64,
        "offshore": pl.Boolean,
        "coordinates_corrected": pl.String,
        "published_latitude": pl.Float64,
        "published_longitude": pl.Float64,
        "source_country_code": pl.String,
        "source_country_iso3": pl.String,
        "source_country_km": pl.Float64,
        "unassigned_reason": pl.String,
    }
)


def _shifts(longitude: float) -> tuple[float, ...]:
    """Longitude shifts that reach polygons across the 180th meridian."""
    if longitude > 170:
        return (0.0, -360.0)
    if longitude < -170:
        return (0.0, 360.0)
    return (0.0,)


def _geodesic_km(point: Point, geometry: BaseGeometry) -> float:
    """Distance on the ellipsoid from a point to the polygon's nearest point in degrees."""
    near = nearest_points(point, geometry)[1]
    return GEOD.inv(point.x, point.y, near.x, near.y)[2] / 1000


class Locator:
    """Point-in-polygon and nearest-polygon queries over the countries, in file order."""

    def __init__(self, countries: Sequence[Country]) -> None:
        self.geometries = [country.geometry for country in countries]
        for geometry in self.geometries:
            shapely.prepare(geometry)
        self.tree = STRtree(self.geometries)

    def containing(self, longitudes: np.ndarray, latitudes: np.ndarray) -> np.ndarray:
        """Index of the first country containing each point (borders included), or -1."""
        points = shapely.points(longitudes, latitudes)
        found = np.full(len(points), len(self.geometries), dtype=np.int64)
        point_index, country_index = self.tree.query(points, predicate="intersects")
        np.minimum.at(found, point_index, country_index)
        found[found == len(self.geometries)] = -1
        return found

    def km_to(self, longitude: float, latitude: float, index: int) -> float:
        """Geodesic distance from the point to one country, 0 inside it."""
        geometry = self.geometries[index]
        if geometry.intersects(Point(longitude, latitude)):
            return 0.0
        return min(
            _geodesic_km(Point(longitude + shift, latitude), geometry)
            for shift in _shifts(longitude)
        )

    def nearest(self, longitude: float, latitude: float) -> tuple[int, float]:
        """The country nearest on the ellipsoid, and its distance in km.

        Candidates are every country within three times the planar distance of the
        planar-nearest one, plus a degree, so a short degree of longitude at high
        latitude cannot hide the true nearest country.
        """
        best: tuple[float, int] | None = None
        for shift in _shifts(longitude):
            point = Point(longitude + shift, latitude)
            _, distances = self.tree.query_nearest(point, return_distance=True)
            reach = 3 * float(distances.min()) + 1.0
            for index in self.tree.query(point, predicate="dwithin", distance=reach):
                candidate = (_geodesic_km(point, self.geometries[index]), int(index))
                if best is None or candidate < best:
                    best = candidate
        assert best is not None
        return best[1], best[0]


def _has_coordinates(latitude: float | None, longitude: float | None) -> bool:
    return (
        latitude is not None
        and longitude is not None
        and math.isfinite(latitude)
        and math.isfinite(longitude)
    )


def assign_stations(stations: pl.DataFrame, countries: Sequence[Country]) -> pl.DataFrame:
    """The stations (STATION_COLUMNS) with their country and flags (ASSIGNED_COLUMNS).

    Row order is kept. Raises ValueError if a station names a source country that is not
    in `countries`.
    """
    locator = Locator(countries)
    index_of = {country.iso3: i for i, country in enumerate(countries)}
    rows = stations.select(STATION_COLUMNS.names()).to_dicts()

    unknown = {row["source_country_iso3"] for row in rows} - set(index_of) - {None}
    if unknown:
        raise ValueError(f"source countries not in the boundary file: {sorted(unknown)}")

    placed = [
        i for i, row in enumerate(rows) if _has_coordinates(row["latitude"], row["longitude"])
    ]
    longitudes = np.array([rows[i]["longitude"] for i in placed], dtype=float)
    latitudes = np.array([rows[i]["latitude"] for i in placed], dtype=float)
    inside = locator.containing(longitudes, latitudes)

    # 1. Sign check against the source country.
    corrected: dict[int, str] = {}
    for k, i in enumerate(placed):
        source = rows[i]["source_country_iso3"]
        if source is None or source == ANTARCTICA or inside[k] == index_of[source]:
            continue
        if locator.km_to(longitudes[k], latitudes[k], index_of[source]) <= NEAR_KM:
            continue
        geometry = locator.geometries[index_of[source]]
        for label, x, y in FLIPS:
            if geometry.contains(Point(x * longitudes[k], y * latitudes[k])):
                longitudes[k] *= x
                latitudes[k] *= y
                corrected[k] = label
                break
    if corrected:
        moved = np.array(sorted(corrected))
        inside[moved] = locator.containing(longitudes[moved], latitudes[moved])

    # 2. Inside a polygon, else the nearest one.
    results: list[dict[str, object]] = []
    by_row = dict(zip(placed, range(len(placed)), strict=True))
    for i, row in enumerate(rows):
        result = {
            **row,
            "country_iso3": None,
            "country_iso2": None,
            "country_name": None,
            "distance_km": None,
            "offshore": False,
            "coordinates_corrected": None,
            "published_latitude": row["latitude"],
            "published_longitude": row["longitude"],
            "source_country_km": None,
            "unassigned_reason": None,
        }
        k = by_row.get(i)
        if k is None:
            result["unassigned_reason"] = NO_COORDINATES
            results.append(result)
            continue
        longitude, latitude = float(longitudes[k]), float(latitudes[k])
        if inside[k] >= 0:
            index, distance = int(inside[k]), 0.0
        else:
            index, distance = locator.nearest(longitude, latitude)
        country = countries[index]
        source = row["source_country_iso3"]
        if source is not None:
            result["source_country_km"] = (
                distance
                if source == country.iso3
                else locator.km_to(longitude, latitude, index_of[source])
            )
        result.update(
            latitude=latitude,
            longitude=longitude,
            country_iso3=country.iso3,
            country_iso2=country.iso2,
            country_name=country.name,
            distance_km=distance,
            offshore=distance > NEAR_KM,
            coordinates_corrected=corrected.get(k),
        )
        results.append(result)
    return pl.DataFrame(results, schema=ASSIGNED_COLUMNS)
