"""Read the WGMS page of database versions and the tables of one version's zip.

Anything that does not fit raises `FileError`, so a changed layout is refused instead of
published in part.
"""

import io
import json
import math
import re
import zipfile
from dataclasses import dataclass
from datetime import date

import polars as pl

from climate_diary.sources.wgms_fog import DOWNLOADS_URL, UNIT, USAGE_TERMS, ZIP_NAME

PACKAGE = "datapackage.json"
MB = 1024 * 1024
# The most each member may unpack to; in 2026 they have 0.1, 3.5, 19.6 and 2.2 MB
MEMBERS = {
    PACKAGE: 5 * MB,
    "data/mass_balance.csv": 50 * MB,
    "data/glacier.csv": 200 * MB,
    "data/state.csv": 50 * MB,
}
# The columns read of each table, with the unit the package must give them
COLUMNS = {
    "mass_balance": {
        "glacier_id": None,
        "year": None,
        "annual_balance": UNIT,
        "annual_balance_unc": UNIT,
        "remarks": None,
    },
    "glacier": {
        "id": None,
        "country": None,
        "short_name": None,
        "names": None,
        "latitude": "degrees",
        "longitude": "degrees",
        "parent_glacier_id": None,
        "remarks": None,
    },
    "state": {"glacier_id": None, "date": None, "date_unc": "days", "terminus_type": None},
}
FRONTS = ("land", "cliff", "lake", "marine", "shelf")
MAX_BALANCE = 20.0  # m w.e.; the largest of 2026 is 5.6, and one in mm would be far beyond
FIRST_YEAR = 1500

VERSION = r"\d{4}-\d{2}(?:-\d{2}|[a-z])?"
DOI = re.compile(rf"10\.5904/wgms-fog-({VERSION})(?![\w-])", re.IGNORECASE)
ZIP_LINK = re.compile(
    rf'href="({re.escape(DOWNLOADS_URL)}DOI-WGMS-FoG-({VERSION})\.zip)"', re.IGNORECASE
)


class FileError(Exception):
    """A page or file that cannot be read as expected."""


@dataclass(frozen=True)
class Balance:
    """The mass balance of one glacier in one hydrological year."""

    glacier: int
    year: int
    balance: float
    uncertainty: float | None
    remarks: str


@dataclass(frozen=True)
class Glacier:
    id: int
    iso2: str
    short_name: str
    full_names: tuple[str, ...]
    latitude: float
    longitude: float
    parent: int | None
    remarks: str


@dataclass(frozen=True)
class Front:
    """What a glacier ended in on a day known to `uncertainty` days either way."""

    day: date
    uncertainty: float
    kind: str


@dataclass(frozen=True)
class Database:
    version: str
    citation: str
    balances: list[Balance]
    glaciers: dict[int, Glacier]
    fronts: dict[int, list[Front]]  # by glacier, oldest first

    @property
    def release_year(self) -> int:
        return int(self.version[:4])


def newest_version(page: bytes) -> tuple[str, str]:
    """The version and zip address of the current database: the first DOI the page names,
    which must also be the newest one it links."""
    text = page.decode("utf-8", "replace")
    current = DOI.search(text)
    links = {version.lower(): url for url, version in ZIP_LINK.findall(text)}
    if current is None or not links:
        raise FileError("the page names no database version or links no zip")
    version = current[1].lower()
    if version not in links:
        raise FileError(f"the page links no zip of its current version {version}")
    newest = max(links)  # they start with the year and month
    if newest != version:
        raise FileError(f"the page gives {version} as current but links {newest}")
    return version, links[version]


def version_in(url: str) -> str:
    """The version a zip's address names."""
    found = re.fullmatch(
        re.escape(DOWNLOADS_URL + ZIP_NAME).replace(re.escape("{version}"), f"({VERSION})"), url
    )
    if found is None:
        raise FileError(f"{url} is not the address of a database version")
    return found[1]


def _members(data: bytes) -> dict[str, bytes]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            found = {}
            for name, limit in MEMBERS.items():
                with archive.open(name) as file:
                    found[name] = file.read(limit + 1)  # checks the CRC once it is all read
                if len(found[name]) > limit:
                    raise FileError(f"{name} is larger than {limit:,} bytes")
            return found
    except KeyError as error:
        raise FileError(f"the zip has no such file: {error}") from None
    except FileError:
        raise
    except Exception as error:  # a damaged zip raises errors of many kinds, ValueError among them
        raise FileError(f"not a readable zip: {error}") from None


def _package(data: bytes) -> dict[str, object]:
    """The description of the version, checked for its terms, columns and units."""
    try:
        package = json.loads(data)
        units = {
            table["name"]: {
                field["name"]: field.get("units") for field in table["schema"]["fields"]
            }
            for table in package["resources"]
        }
        version, terms, citation = (package[k] for k in ("version", "usageTerms", "citation"))
    except (ValueError, KeyError, TypeError, AttributeError, RecursionError) as error:
        raise FileError(f"{PACKAGE} has an unexpected layout: {error!r}") from None
    if terms != USAGE_TERMS:
        raise FileError(f"the terms of use changed: {str(terms)[:300]!r}")
    if not isinstance(version, str) or not re.fullmatch(VERSION, version):
        raise FileError(f"{PACKAGE} gives the version {str(version)[:50]!r}")
    if not isinstance(citation, str) or version not in citation:
        raise FileError(f"the citation does not name the version: {str(citation)[:300]!r}")
    for table, columns in COLUMNS.items():
        for name, unit in columns.items():
            if name not in units.get(table, {}):
                raise FileError(f"{table} has no column {name}")
            if unit is not None and units[table][name] != unit:
                raise FileError(f"{table}.{name} is in {units[table][name]!r}, not {unit!r}")
    return package


def _table(members: dict[str, bytes], name: str) -> list[dict[str, str]]:
    """The rows of a table as text, an empty field as ''."""
    path = f"data/{name}.csv"
    columns = list(COLUMNS[name])
    try:
        rows = pl.read_csv(members[path], infer_schema=False).select(columns)
    except pl.exceptions.PolarsError as error:
        raise FileError(f"{path} does not parse: {str(error)[:300]}") from None
    if rows.is_empty():
        raise FileError(f"{path} has no rows")
    return rows.fill_null("").to_dicts()


def _number(text: str, what: str, low: float, high: float) -> float:
    try:
        value = float(text)
    except ValueError:
        raise FileError(f"{what} is not a number: {text[:50]!r}") from None
    if not (math.isfinite(value) and low <= value <= high):
        raise FileError(f"{what} is {text[:50]}, not between {low:g} and {high:g}")
    return value


def _whole(text: str, what: str, low: int = 0, high: int = 10**9) -> int:
    value = _number(text, what, low, high)
    if value != int(value):
        raise FileError(f"{what} is not a whole number: {text[:50]!r}")
    return int(value)


def _balances(rows: list[dict[str, str]], last_year: int) -> list[Balance]:
    found: dict[tuple[int, int], Balance] = {}
    for row in rows:
        if not row["annual_balance"]:
            continue
        glacier = _whole(row["glacier_id"], "the glacier of a balance")
        year = _whole(row["year"], f"a year of glacier {glacier}", FIRST_YEAR, last_year)
        what = f"the balance of glacier {glacier} in {year}"
        if (glacier, year) in found:
            raise FileError(f"{what} is there twice")
        uncertainty = row["annual_balance_unc"]
        found[glacier, year] = Balance(
            glacier,
            year,
            _number(row["annual_balance"], what, -MAX_BALANCE, MAX_BALANCE),
            _number(uncertainty, f"the uncertainty of {what}", 0, MAX_BALANCE)
            if uncertainty
            else None,
            row["remarks"],
        )
    if not found:
        raise FileError("no glacier has a yearly balance")
    return [found[key] for key in sorted(found)]


def _glaciers(rows: list[dict[str, str]], measured: set[int]) -> dict[int, Glacier]:
    """The glaciers with a balance and the ones they are or were a part of."""
    by_id: dict[int, dict[str, str]] = {}
    for row in rows:
        glacier = _whole(row["id"], "the number of a glacier")
        if glacier in by_id:
            raise FileError(f"glacier {glacier} is there twice")
        by_id[glacier] = row
    unknown = sorted(measured - by_id.keys())
    if unknown:
        raise FileError(f"glacier {unknown[0]} has a balance but is not in the list of glaciers")

    def parent(glacier: int) -> int | None:
        text = by_id[glacier]["parent_glacier_id"]
        return _whole(text, f"the parent of glacier {glacier}") if text else None

    wanted = measured | {p for p in map(parent, measured) if p in by_id}
    found = {}
    for glacier in sorted(wanted):
        row = by_id[glacier]
        if not row["short_name"]:
            raise FileError(f"glacier {glacier} has no name")
        above = parent(glacier)
        found[glacier] = Glacier(
            glacier,
            row["country"],
            row["short_name"],
            tuple(name.strip() for name in row["names"].split("|") if name.strip()),
            _number(row["latitude"], f"the latitude of glacier {glacier}", -90, 90),
            _number(row["longitude"], f"the longitude of glacier {glacier}", -180, 180),
            above if above in by_id else None,
            row["remarks"],
        )
    return found


def _fronts(rows: list[dict[str, str]], measured: set[int]) -> dict[int, list[Front]]:
    found: dict[int, list[Front]] = {}
    for row in rows:
        # The source also allows a front of an outline without a glacier number
        if not row["terminus_type"] or not row["glacier_id"]:
            continue
        glacier = _whole(row["glacier_id"], "the glacier of a front")
        if glacier not in measured:
            continue
        if row["terminus_type"] not in FRONTS:
            raise FileError(f"glacier {glacier} ends in {row['terminus_type'][:50]!r}")
        try:
            day = date.fromisoformat(row["date"])
        except ValueError:
            raise FileError(f"glacier {glacier} has a front of {row['date'][:50]!r}") from None
        uncertainty = _number(row["date_unc"] or "0", f"a date of glacier {glacier}", 0, 400_000)
        found.setdefault(glacier, []).append(Front(day, uncertainty, row["terminus_type"]))
    return {glacier: sorted(fronts, key=lambda f: f.day) for glacier, fronts in found.items()}


def read_database(data: bytes, version: str | None = None) -> Database:
    """The mass balances, glaciers and fronts in a version's zip, which must be `version`
    where that is given."""
    members = _members(data)
    package = _package(members[PACKAGE])
    if version is not None and package["version"] != version:
        raise FileError(f"the zip of version {version} holds {package['version']}")
    balances = _balances(_table(members, "mass_balance"), int(package["version"][:4]))
    measured = {row.glacier for row in balances}
    return Database(
        version=package["version"],
        citation=package["citation"],
        balances=balances,
        glaciers=_glaciers(_table(members, "glacier"), measured),
        fronts=_fronts(_table(members, "state"), measured),
    )
