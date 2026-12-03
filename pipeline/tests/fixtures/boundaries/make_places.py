"""Cut places.geojson out of a full boundaries.geojson written by `climate-diary assign`.

usage: uv run python tests/fixtures/boundaries/make_places.py data/out/boundaries.geojson
"""

import sys
from pathlib import Path

import shapely
from shapely.geometry import box

from climate_diary.assign.boundaries import Country, read_boundaries, write_boundaries

# (west, south, east, north) around each place the tests use.
BOXES = {
    "Valencia": (-1.0, 38.8, 1.0, 40.0),
    "Drobeta-Turnu Severin": (22.4, 44.45, 22.85, 44.8),
    "Svalbard": (11.0, 78.0, 16.5, 79.1),
    "Oslofjord (Norway)": (10.6, 59.3, 11.0, 59.5),
    "Jersey": (-2.3, 49.15, -2.0, 49.3),
    "Portsmouth (United Kingdom)": (-1.2, 50.7, -0.9, 50.9),
    "Baltijsk": (19.6, 54.4, 20.2, 54.8),
    "Brest (Belarus)": (23.7, 53.6, 24.0, 53.8),
    "North Sea coast": (2.5, 51.5, 5.0, 53.0),
    "Simferopol": (33.9, 44.5, 34.4, 44.9),
    "Srinagar": (74.6, 33.9, 75.1, 34.3),
    "Humacao, Puerto Rico": (-65.9, 18.05, -65.6, 18.3),
}


def main(source: Path) -> None:
    area = shapely.union_all([box(*bounds) for bounds in BOXES.values()])
    places = []
    for country in read_boundaries(source):
        piece = country.geometry.intersection(area)
        if not piece.is_empty:
            places.append(Country(country.iso3, country.iso2, country.name, country.fips, piece))
    path = write_boundaries(places, Path(__file__).with_name("places.geojson"))
    print(f"{len(places)} countries, {path.stat().st_size:,} bytes")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
