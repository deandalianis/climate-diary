"""Turn a Global Carbon Budget edition into the country-series table and a run report.

See docs/design/co2-emissions.md.
"""

import hashlib
import json
import math
from email.utils import format_datetime
from pathlib import Path

import polars as pl

from climate_diary.assign.boundaries import read_boundaries
from climate_diary.country_series import SCHEMA, write_country_series
from climate_diary.measurements import load_measurements
from climate_diary.sources.download import CachedFile, DownloadError, cached_file, fetch_file
from climate_diary.sources.gcb_fossil_co2 import (
    CREDIT,
    FILE_URL,
    LICENCE,
    PER_PERSON,
    RECORD_URL,
    SOURCE,
    TOTAL,
)
from climate_diary.sources.gcb_fossil_co2.parse import (
    Edition,
    Entity,
    FileError,
    RecordFile,
    parse_emissions,
    parse_population,
    parse_record,
)

RECORD = f"{SOURCE}-record.json"  # the names in the cache
CACHED = {"emissions": f"{SOURCE}-emissions.csv", "population": f"{SOURCE}-population.csv"}
MAX_RECORD_BYTES = 1024 * 1024
MAX_FILE_BYTES = 50 * 1024 * 1024  # the emissions of 2026 are 3.2 MB
BOUNDARIES = "boundaries.geojson"
STATIONS_REPORT = "stations-report.json"
PER_PERSON_FROM = 1950  # the population before is not the United Nations' (the design note)
TONNES = 1e6  # in a million tonnes
AGREES = 1e-4  # how far, as a share, the source's own column may be from the value per person
AGREES_TONNES = 2e-6  # its last decimal


class RunFailed(Exception):
    """An input could not be used; nothing was written."""


def _countries(data_dir: Path) -> tuple[dict[str, str], str]:
    """The countries of the last `assign` run, checked against its report, and the SHA-256
    of the file."""
    path, report_path = data_dir / BOUNDARIES, data_dir / STATIONS_REPORT
    try:
        expected = json.loads(report_path.read_text("utf-8"))["outputs"][BOUNDARIES]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise RunFailed(
            f"{report_path} is missing or unreadable; run `climate-diary assign`"
        ) from error
    if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise RunFailed(f"{path} is missing or does not match {report_path}; run `assign` again")
    return {country.iso3: country.name for country in read_boundaries(path)}, expected


def _md5(path: Path) -> str:
    return hashlib.md5(path.read_bytes(), usedforsecurity=False).hexdigest()


def _current(cache_dir: Path, name: str, url: str, md5: str) -> CachedFile | None:
    """The cached copy where it is the file the record names, else None."""
    try:
        info = cached_file(cache_dir, name)
    except DownloadError:
        return None
    return info if info.url == url and _md5(info.path) == md5 else None


def _record(files_dir: Path | None, cache_dir: Path | None, offline: bool) -> Edition:
    if files_dir is not None:
        path = Path(files_dir) / "record.json"
    elif cache_dir is None:
        raise ValueError("cache_dir is needed unless a local folder is given")
    elif offline:
        path = cached_file(cache_dir, RECORD).path
    else:
        # Not conditional: the ETag is a revision number, which two editions can share
        path = fetch_file(
            RECORD_URL,
            cache_dir,
            RECORD,
            max_bytes=MAX_RECORD_BYTES,
            allow_chunked=True,
            conditional=False,
        ).path
    try:
        return parse_record(path.read_bytes())
    except FileError as error:
        raise RunFailed(f"the Zenodo record: {error}") from error


def _read(
    edition: Edition,
    role: str,
    file: RecordFile,
    files_dir: Path | None,
    cache_dir: Path | None,
    offline: bool,
) -> tuple[bytes, dict[str, object]]:
    """The bytes of one file (a local folder, the cache, or a download) and its version."""
    if files_dir is not None:
        data = (Path(files_dir) / file.name).read_bytes()
        version: dict[str, object] = {
            "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        }
    else:
        name, url = CACHED[role], FILE_URL.format(record=edition.record, name=file.name)
        info = _current(cache_dir, name, url, file.md5)
        if info is None:
            if offline:
                raise DownloadError(f"the cache does not hold {file.name}")
            info = fetch_file(url, cache_dir, name, max_bytes=MAX_FILE_BYTES)
        data = info.path.read_bytes()
        # Zenodo sends no Last-Modified: the time the edition's record was made
        version = {
            **info.metadata(),
            "last_modified": format_datetime(edition.created, usegmt=True),
            "changed": info.changed,
        }
    if hashlib.md5(data, usedforsecurity=False).hexdigest() != file.md5:
        raise RunFailed(f"{file.name} does not have the MD5 its record gives")
    return data, version


def _parsed(parse, name: str, data: bytes) -> list[Entity]:
    try:
        return parse(data)
    except FileError as error:
        raise RunFailed(f"{name}: {error}") from error


def _per_person(entity: Entity, people: dict[int, float]) -> dict[int, float]:
    """Tonnes per person from 1950 on; the source's own column must agree with them."""
    values = {}
    for year, total in entity.values.items():
        if year < PER_PERSON_FROM or not people.get(year):
            continue
        value = total * TONNES / people[year]
        own = entity.per_person.get(year)
        if own is None or not math.isclose(value, own, rel_tol=AGREES, abs_tol=AGREES_TONNES):
            raise RunFailed(
                f"{entity.name} {year}: {value:.6f} tonnes per person from the two files, "
                f"but the emissions file says {own}"
            )
        values[year] = value
    return values


def _span(values: dict[int, float]) -> dict[str, int] | None:
    return {"first": min(values), "last": max(values)} if values else None


def run(
    *,
    data_dir: Path,
    files_dir: Path | None = None,
    cache_dir: Path | None = None,
    offline: bool = False,
) -> dict[str, object]:
    """Read the newest edition and write its table and report into `data_dir`, which holds
    the outputs of `assign`.

    Raises DownloadError, RunFailed or OSError; the outputs are then unchanged.
    """
    data_dir = Path(data_dir)
    countries, boundaries_sha = _countries(data_dir)
    edition = _record(files_dir, cache_dir, offline)
    parsed, described = {}, []
    for role, file, parse in (
        ("emissions", edition.emissions, parse_emissions),
        ("population", edition.population, parse_population),
    ):
        data, version = _read(edition, role, file, files_dir, cache_dir, offline)
        parsed[role] = _parsed(parse, file.name, data)
        described.append({**version, "file": file.name})

    people = {entity.code: entity.values for entity in parsed["population"] if entity.code}
    units = {name: load_measurements()[name].unit for name in (TOTAL, PER_PERSON)}
    rows: list[tuple[object, ...]] = []
    unmatched, with_values, without_population = [], set(), []
    for entity in parsed["emissions"]:
        if entity.code not in countries:
            unmatched.append(
                {"name": entity.name, "code": entity.code, "years": _span(entity.values)}
            )
            continue
        if not entity.values:
            continue
        with_values.add(entity.code)
        per_person = _per_person(entity, people.get(entity.code, {}))
        if not per_person:
            without_population.append(entity.code)
        for measurement, values in ((TOTAL, entity.values), (PER_PERSON, per_person)):
            rows.extend(
                (SOURCE, entity.code, year, measurement, value, None, units[measurement])
                for year, value in values.items()
            )
    if not rows:
        raise RunFailed("no country of the boundary file has emissions")

    table = pl.DataFrame(rows, schema=SCHEMA, orient="row", strict=True)
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "credit": CREDIT,
        "citation": edition.citation(),
        "edition": {
            "version": edition.version,
            "record": edition.record,
            "doi": edition.doi,
            "published": edition.published,
        },
        "files": described,
        "inputs": {BOUNDARIES: boundaries_sha},
        "rows": table.height,
        "countries": len(with_values),
        "years": {"first": int(table["year"].min()), "last": int(table["year"].max())},
        "not_in_boundaries": unmatched,
        "without_emissions": [
            {"code": code, "name": name}
            for code, name in sorted(countries.items())
            if code not in with_values
        ],
        "without_population": sorted(without_population),
    }
    return write_country_series(data_dir, SOURCE, table, report)
