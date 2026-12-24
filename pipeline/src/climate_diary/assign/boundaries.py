"""Build the country boundary file from Natural Earth by the rule agreed in CLIMATEDIARY-6.

The ISO view has one feature per ISO 3166-1 code but leaves disputed areas blank; this
fills them. See docs/design/station-inventory.md ("Boundary file") and
docs/research/boundaries.md ("The agreed rule").
"""

import hashlib
import json
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from pathlib import Path

import shapely
from pyproj import Geod
from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.geometry.base import BaseGeometry

GEOD = Geod(ellps="WGS84")
BOUNDARIES = "boundaries.geojson"
STATIONS_REPORT = "stations-report.json"
NO_CODE = "-99"  # Natural Earth's value for a field that does not apply
SLIVER_KM2 = 0.1

# Default-file features (by ADM0_A3) that have no ISO code, and who gets their blank area.
LISTED_OWNERS = {
    "ESB": "CYP",  # Dhekelia
    "WSB": "CYP",  # Akrotiri
    "CNM": "CYP",  # UN buffer zone in Cyprus
    "USG": "CUB",  # Guantánamo Bay, leased
    "KAB": "KAZ",  # Baikonur, leased
    "KAS": "IND",  # Siachen Glacier
    "BRI": "BRA",  # Brazilian Island
}
# Default-file features whose blank area stays without a country.
NO_COUNTRY = {
    "BRT",  # Bir Tawil
    "SPI",  # Southern Patagonian Ice Field
    "PGA",  # Spratly Islands
    "SCR",  # Scarborough Reef
    "SER",  # Serranilla Bank
    "BJN",  # Bajo Nuevo
}
# Where the UN has ruled: the ISO code whose blank area is (partly) someone else's.
CRIMEA_HOLDER, CRIMEA_OWNER = "RUS", "UKR"  # UN General Assembly resolution 68/262
# Israel's blank area: each part goes to the neighbour it borders. The Golan Heights border
# Syria (UN Security Council resolution 497); East Jerusalem and the Latrun area border
# Palestine (resolutions 478 and 2334; Dean, 2026-12-03).
ISRAEL_HOLDER, ISRAEL_NEIGHBOURS = "ISR", ("SYR", "PSE")
TOUCHING_DEGREES = 1e-6
WESTERN_SAHARA, WESTERN_SAHARA_UKR_VIEW = "ESH", "SAH"
# The one ISO-view entry whose NAME_EN names only part of it (Dean, 2026-12-03).
NAME_FIELD = {"SJM": "NAME_LONG"}


class BuildError(Exception):
    """Natural Earth does not fit the rule; nothing is built."""


@dataclass(frozen=True)
class Feature:
    """One feature of a Natural Earth file: its attribute fields and its geometry."""

    fields: dict[str, object]
    geometry: BaseGeometry


@dataclass(frozen=True)
class Country:
    """One ISO 3166-1 entry of the boundary file."""

    iso3: str
    iso2: str
    name: str
    fips: str | None  # FIPS 10-4 code from Natural Earth, for checking station IDs
    geometry: BaseGeometry


def area_km2(geometry: BaseGeometry) -> float:
    """Area on the WGS84 ellipsoid."""
    return abs(GEOD.geometry_area_perimeter(geometry)[0]) / 1e6


def polygons_only(geometry: BaseGeometry) -> BaseGeometry:
    """The polygonal part of a geometry (overlay can leave stray lines and points)."""
    geometry = shapely.make_valid(geometry)
    if isinstance(geometry, Polygon | MultiPolygon):
        return geometry
    parts = [
        part
        for part in getattr(geometry, "geoms", [])
        if isinstance(part, Polygon | MultiPolygon) and not part.is_empty
    ]
    return shapely.union_all(parts) if parts else Polygon()


def _codes(iso_view: Sequence[Feature]) -> list[tuple[str, str, str, str | None]]:
    for field in ("ISO_A3_EH", "ISO_A2_EH"):
        values = [str(feature.fields[field]) for feature in iso_view]
        missing = sum(value == NO_CODE or not value for value in values)
        if missing or len(set(values)) != len(values):
            raise BuildError(
                f"{field}: {missing} features without a code, "
                f"{len(values) - len(set(values))} repeated"
            )
    rows = []
    for feature in iso_view:
        fields = feature.fields
        iso3 = str(fields["ISO_A3_EH"])
        name = str(fields[NAME_FIELD.get(iso3, "NAME_EN")]).strip()
        if not name:
            raise BuildError(f"{iso3} has no name")
        fips = str(fields["FIPS_10"])
        rows.append((iso3, str(fields["ISO_A2_EH"]), name, None if fips == NO_CODE else fips))
    return rows


def _by_adm0(features: Iterable[Feature], adm0: str) -> BaseGeometry:
    matches = [feature.geometry for feature in features if feature.fields["ADM0_A3"] == adm0]
    if len(matches) != 1:
        raise BuildError(f"the Ukraine view has {len(matches)} features {adm0}, expected 1")
    return shapely.make_valid(matches[0])


def build_boundaries(
    iso_view: Sequence[Feature], default_view: Sequence[Feature], ukraine_view: Sequence[Feature]
) -> tuple[list[Country], list[dict[str, object]]]:
    """The 249 countries, and one log entry per blank piece filled (or left blank)."""
    codes = _codes(iso_view)
    geometries = {
        row[0]: shapely.make_valid(f.geometry) for row, f in zip(codes, iso_view, strict=True)
    }
    covered = shapely.union_all(list(geometries.values()))
    crimea_area = _by_adm0(ukraine_view, CRIMEA_OWNER)
    added: dict[str, list[BaseGeometry]] = {}
    log: list[dict[str, object]] = []

    def give(feature: str, owner: str | None, piece: BaseGeometry) -> None:
        piece = polygons_only(piece)
        if piece.is_empty:
            return
        log.append({"feature": feature, "owner": owner, "km2": round(area_km2(piece), 1)})
        if owner is not None:
            if owner not in geometries:
                raise BuildError(f"{feature}: owner {owner} is not in the ISO view")
            added.setdefault(owner, []).append(piece)

    for feature in default_view:
        adm0 = str(feature.fields["ADM0_A3"])
        iso3 = str(feature.fields["ISO_A3_EH"])
        piece = polygons_only(shapely.make_valid(feature.geometry).difference(covered))
        if piece.is_empty or area_km2(piece) < SLIVER_KM2:
            continue
        if adm0 in NO_COUNTRY:
            give(adm0, None, piece)
        elif adm0 in LISTED_OWNERS:
            give(adm0, LISTED_OWNERS[adm0], piece)
        elif iso3 == NO_CODE:
            raise BuildError(
                f"{adm0} ({feature.fields.get('NAME', '')}) leaves {area_km2(piece):,.0f} km² "
                "blank and has neither an ISO code nor a listed owner"
            )
        elif iso3 == CRIMEA_HOLDER:
            give(adm0, CRIMEA_OWNER, piece.intersection(crimea_area))
            give(adm0, iso3, piece.difference(crimea_area))
        elif iso3 == ISRAEL_HOLDER:
            for part in getattr(piece, "geoms", [piece]):
                owners = [
                    owner
                    for owner in ISRAEL_NEIGHBOURS
                    if part.distance(geometries[owner]) < TOUCHING_DEGREES
                ]
                if len(owners) != 1:
                    raise BuildError(
                        f"{adm0}: a blank part of {area_km2(part):,.0f} km² at "
                        f"{part.representative_point().wkt} borders {owners or 'neither'} "
                        f"of {', '.join(ISRAEL_NEIGHBOURS)}"
                    )
                give(adm0, owners[0], part)
        else:
            give(adm0, iso3, piece)

    for owner, pieces in added.items():
        geometries[owner] = polygons_only(shapely.union_all([geometries[owner], *pieces]))

    # Western Sahara is the whole territory, as the Ukraine view draws it.
    sahara = _by_adm0(ukraine_view, WESTERN_SAHARA_UKR_VIEW)
    for iso3, geometry in geometries.items():
        if iso3 != WESTERN_SAHARA and geometry.intersects(sahara):
            overlap = polygons_only(geometry.intersection(sahara))
            if not overlap.is_empty and area_km2(overlap) >= SLIVER_KM2:
                log.append(
                    {"feature": iso3, "owner": WESTERN_SAHARA, "km2": round(area_km2(overlap), 1)}
                )
            geometries[iso3] = polygons_only(geometry.difference(sahara))
    geometries[WESTERN_SAHARA] = polygons_only(geometries[WESTERN_SAHARA].union(sahara))

    countries = [
        Country(iso3, iso2, name, fips, geometries[iso3]) for iso3, iso2, name, fips in codes
    ]
    return countries, log


def write_boundaries(countries: Sequence[Country], path: Path) -> Path:
    """Write the countries as a GeoJSON FeatureCollection (WGS84 longitude, latitude)."""
    collection = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"iso3": c.iso3, "iso2": c.iso2, "name": c.name, "fips": c.fips},
                "geometry": mapping(c.geometry),
            }
            for c in countries
        ],
    }
    Path(path).write_text(json.dumps(collection, ensure_ascii=False), encoding="utf-8")
    return Path(path)


def read_boundaries(path: Path) -> list[Country]:
    """Read a file written by `write_boundaries`."""
    collection = json.loads(Path(path).read_text("utf-8"))
    return [
        Country(
            iso3=feature["properties"]["iso3"],
            iso2=feature["properties"]["iso2"],
            name=feature["properties"]["name"],
            fips=feature["properties"]["fips"],
            geometry=shape(feature["geometry"]),
        )
        for feature in collection["features"]
    ]


class BoundariesError(Exception):
    """The boundary file of the last `assign` run is missing or another one."""


def assigned_countries(data_dir: Path) -> tuple[dict[str, str], str]:
    """The names of the countries of the last `assign` run by code, checked against its
    report, and the SHA-256 of the boundary file."""
    path, report_path = data_dir / BOUNDARIES, data_dir / STATIONS_REPORT
    try:
        expected = json.loads(report_path.read_text("utf-8"))["outputs"][BOUNDARIES]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise BoundariesError(
            f"{report_path} is missing or unreadable; run `climate-diary assign`"
        ) from error
    if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise BoundariesError(
            f"{path} is missing or does not match {report_path}; run `assign` again"
        )
    return {country.iso3: country.name for country in read_boundaries(path)}, expected
