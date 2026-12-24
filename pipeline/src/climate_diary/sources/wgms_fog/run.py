"""Turn the newest Fluctuations of Glaciers database into the two glacier tables and a run
report.

See docs/design/glaciers.md. A version that cannot be found, downloaded or read is refused,
and the last accepted one used, so that this source never stops the refresh of the others.
"""

import hashlib
import json
import os
import shutil
from collections import Counter
from collections.abc import Callable, Iterator, Mapping
from contextlib import suppress
from dataclasses import dataclass
from pathlib import Path

import polars as pl

from climate_diary.assign.boundaries import (
    BOUNDARIES,
    BoundariesError,
    assigned_countries,
    read_boundaries,
)
from climate_diary.refresh import TOLERANCE, RefreshError, read_json, too_low
from climate_diary.sources.download import CachedFile, DownloadError, cached_file, fetch_file
from climate_diary.sources.wgms_fog import (
    BALANCE,
    CREDIT,
    DOWNLOADS_URL,
    GLACIERS,
    LICENCE,
    MIN_YEARS,
    PAGE_URL,
    REPORT,
    SOURCE,
    UNIT,
    ZIP_NAME,
)
from climate_diary.sources.wgms_fog import remarks as read
from climate_diary.sources.wgms_fog.names import display_names, latin_names, own_name
from climate_diary.sources.wgms_fog.parse import (
    DOI,
    Database,
    FileError,
    newest_version,
    read_database,
    version_in,
)
from climate_diary.sources.wgms_fog.series import (
    Stretch,
    front_year_uncertainty,
    leading,
    stretches,
)

PAGE = f"{SOURCE}-page.html"  # the names in the cache
ACCEPTED = f"{SOURCE}.zip"
CANDIDATE = f"{SOURCE}-new.zip"  # until it is accepted
MAX_PAGE_BYTES = 2 * 1024 * 1024
MAX_ZIP_BYTES = 200 * 1024 * 1024  # the file of 2026 has 39 MB

GLACIERS_SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "glacier": pl.Int32,
        "name": pl.String,
        "short_name": pl.String,
        "full_names": pl.String,
        "country": pl.String,
        "latitude": pl.Float64,
        "longitude": pl.Float64,
        "parent": pl.Int32,
        "parent_name": pl.String,
        "front": pl.String,
        "front_year": pl.Int16,
        "front_year_uncertainty": pl.Int16,
        "calving": pl.String,
        "first_year": pl.Int16,
        "last_year": pl.Int16,
        "years": pl.Int16,
        "qualifies": pl.Boolean,
        "lead_first_year": pl.Int16,
        "lead_last_year": pl.Int16,
        "lead_total_from": pl.Int16,
        "lead_total": pl.Float64,
        "lead_no_total": pl.String,
        "lead_calving": pl.String,
        "unit": pl.String,
    }
)
BALANCE_SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "glacier": pl.Int32,
        "country": pl.String,
        "year": pl.Int16,
        "balance": pl.Float64,
        "uncertainty": pl.Float64,
        "status": pl.String,
        "method": pl.String,
        "calving": pl.String,
        "stretch": pl.Int16,
        "total": pl.Float64,
        "total_from": pl.Int16,
        "total_calving": pl.String,
        "total_open": pl.Boolean,
        "no_total": pl.String,
        "unit": pl.String,
    }
)


class RunFailed(Exception):
    """An input could not be used; nothing was written."""


@dataclass(frozen=True)
class _Source:
    """An accepted version: what it holds and which file it is."""

    database: Database
    file: dict[str, object]


def _json_of(path: Path) -> Path:
    return path.with_name(f"{path.name}.json")


def _drop(path: Path) -> None:
    path.unlink(missing_ok=True)
    _json_of(path).unlink(missing_ok=True)


def _cached(cache_dir: Path) -> CachedFile | None:
    try:
        return cached_file(cache_dir, ACCEPTED)
    except DownloadError, OSError:
        return None


def _extent(database: Database, codes: Mapping[str, str]) -> tuple[int, int]:
    """How many glaciers of these countries (by ISO code) would be in the site's files, and
    their last year; 0 and 0 for none."""
    years: dict[int, list] = {}
    for row in database.balances:
        if database.glaciers[row.glacier].iso2 in codes:
            years.setdefault(row.glacier, []).append(row)
    shown = [
        rows
        for rows in years.values()
        if leading(stretches(rows, database.release_year, "", [])) is not None
    ]
    return len(shown), max((row.year for rows in shown for row in rows), default=0)


def _live_extent(folder: Path) -> tuple[int, int]:
    """The same of the live release in `folder`."""
    shown = [
        glacier
        for path in sorted((folder / "glaciers").glob("*.json"))
        for glacier in read_json(path)["glaciers"]
    ]
    return len(shown), max((g["first_year"] + len(g["balance"]) - 1 for g in shown), default=0)


Check = Callable[[Database], None]


def _check(codes: Mapping[str, str], cache_dir: Path, previous: Path | None) -> Check:
    """The check a readable version must pass: it holds the glaciers of the live release, but
    for the drop `check-drop` allows, ends no earlier and is not an older version. Otherwise
    a broken version would replace a good one, and `check-drop` stop every refresh from then
    on. Only where no live release has glaciers is it compared with the last accepted version:
    a person can publish a real drop, and the version before it must not stand in the way."""
    what, count, last_year, oldest = "", 0, 0, ""
    if previous is not None:
        with suppress(RefreshError, KeyError):
            count, last_year = _live_extent(Path(previous).parent)
            what = "the live release"
        with suppress(FileError):  # no glaciers
            oldest = version_in(_released(Path(previous)))
    if not count:
        with suppress(FileError, OSError):  # none, or not readable any more
            count, last_year = _extent(_last_accepted(cache_dir).database, codes)
            what = "the last accepted version"

    def check(database: Database) -> None:
        version = f"version {database.version}"
        if database.version < oldest:
            raise FileError(f"{version} is older than {oldest} of the live release")
        found, ends = _extent(database, codes)
        if not found:
            raise FileError(f"{version} has no glacier with enough years")
        if too_low(found, count, TOLERANCE):
            raise FileError(f"{version} has {found} glaciers with enough years, {what} {count}")
        if ends < last_year:
            raise FileError(f"{version} ends in {ends}, {what} in {last_year}")

    return check


def _use(info: CachedFile, version: str, check: Check | None = None) -> _Source:
    database = read_database(info.path.read_bytes(), version)
    if check is not None:
        check(database)
    name = info.url.rsplit("/", 1)[-1]
    return _Source(database, {**info.metadata(), "file": name, "changed": info.changed})


def _accept(cache_dir: Path, check: Check, url: str) -> _Source:
    """The zip at `url`, downloaded where it changed. It takes the place of the accepted
    one only once it is read without an error and passes the check."""
    accepted, candidate = cache_dir / ACCEPTED, cache_dir / CANDIDATE
    before = _cached(cache_dir)
    try:
        if before is not None and before.url == url:  # so that it is asked for a change only
            shutil.copyfile(accepted, candidate)
            shutil.copyfile(_json_of(accepted), _json_of(candidate))
        info = fetch_file(url, cache_dir, CANDIDATE, max_bytes=MAX_ZIP_BYTES)
        found = _use(info, version_in(url), check)
        os.replace(candidate, accepted)
        os.replace(_json_of(candidate), _json_of(accepted))
        return found
    finally:
        _drop(candidate)


def _released(manifest: Path) -> str:
    """The address of the zip a release was made from, by its manifest: as downloaded, or for
    a zip read with `--file` that of the version its citation names."""
    try:
        sources = json.loads(manifest.read_text("utf-8"))["sources"]
        source = next(s for s in sources if s["id"] == SOURCE)
        if url := source["files"][0].get("url"):
            return str(url)
        version = DOI.search(source["citation"])
    except StopIteration:
        raise FileError(f"{manifest} has no glaciers") from None
    except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError) as error:
        raise FileError(f"{manifest} cannot be used: {error!r}") from None
    if version is None:
        raise FileError(f"{manifest} does not name the version of its glaciers")
    return DOWNLOADS_URL + ZIP_NAME.format(version=version[1])


def _newest(cache_dir: Path, check: Check) -> _Source:
    # Not conditional: the page has no ETag
    page = fetch_file(
        PAGE_URL,
        cache_dir,
        PAGE,
        max_bytes=MAX_PAGE_BYTES,
        allow_chunked=True,
        conditional=False,
    )
    _, url = newest_version(page.path.read_bytes())
    return _accept(cache_dir, check, url)


def _last_accepted(cache_dir: Path, check: Check | None = None) -> _Source:
    info = _cached(cache_dir)
    if info is None:
        raise FileError(f"the cache holds no accepted version ({cache_dir / ACCEPTED})")
    return _use(info, version_in(info.url), check)


def _choose(
    codes: Mapping[str, str],
    file: Path | None,
    cache_dir: Path | None,
    previous: Path | None,
    offline: bool,
) -> tuple[_Source, str | None]:
    """The version to use, and why it is not the newest where it may not be."""
    if file is not None:
        data = Path(file).read_bytes()
        described = {
            "file": Path(file).name,
            "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        }
        try:
            return _Source(read_database(data), described), None
        except FileError as error:
            raise RunFailed(f"{file}: {error}") from error
    if cache_dir is None:
        raise ValueError("cache_dir is needed unless a file is given")
    cache_dir = Path(cache_dir)
    check = _check(codes, cache_dir, previous)

    def attempts() -> Iterator:
        if not offline:
            yield lambda: _newest(cache_dir, check)
        yield lambda: _last_accepted(cache_dir, check)
        if previous is not None and not offline:
            yield lambda: _accept(cache_dir, check, _released(Path(previous)))

    problems: list[str] = []
    for attempt in attempts():
        try:
            return attempt(), problems[0] if problems else None
        except (DownloadError, FileError, OSError) as error:
            problems.append(str(error))
    raise RunFailed("; ".join(problems))


def _glacier_row(
    number: int, database: Database, name: str, country: str, found: list[Stretch]
) -> dict[str, object]:
    glacier = database.glaciers[number]
    fronts = database.fronts.get(number, [])
    front = fronts[-1] if fronts else None
    parent = database.glaciers[glacier.parent] if glacier.parent is not None else None
    lead = leading(found)
    row: dict[str, object] = {
        "source": SOURCE,
        "glacier": number,
        "name": name,
        "short_name": glacier.short_name,
        "full_names": " | ".join(glacier.full_names) or None,
        "country": country,
        "latitude": glacier.latitude,
        "longitude": glacier.longitude,
        "parent": glacier.parent,
        "parent_name": own_name(parent) if parent else None,
        "front": front.kind if front else None,
        "front_year": front.day.year if front else None,
        "front_year_uncertainty": front_year_uncertainty(front) if front else None,
        "calving": read.together([year.calving for part in found for year in part.years]),
        "first_year": found[0].first_year,
        "last_year": found[-1].last_year,
        "years": sum(len(part.years) for part in found),
        "qualifies": lead is not None,
        "unit": UNIT,
    }
    if lead is not None:
        part = found[lead]
        row |= {
            "lead_first_year": part.first_year,
            "lead_last_year": part.last_year,
            "lead_total_from": part.total_from,
            "lead_total": part.total,
            "lead_no_total": part.no_total,
            "lead_calving": part.calving,
        }
    return row


def _balance_rows(country: str, found: list[Stretch]) -> Iterator[dict[str, object]]:
    for number, part in enumerate(found, start=1):
        for year in part.years:
            before = part.total_from is not None and year.total is None
            yield {
                "source": SOURCE,
                "glacier": year.row.glacier,
                "country": country,
                "year": year.row.year,
                "balance": year.row.balance,
                "uncertainty": year.row.uncertainty,
                "status": year.status,
                "method": year.method,
                "calving": year.calving,
                "stretch": number,
                "total": year.total,
                "total_from": None if before else part.total_from,
                "total_calving": year.total_calving,
                "total_open": year.total_open,
                # Before the total starts, the glacier still ended in water
                "no_total": "ends_in_water" if before else part.no_total,
                "unit": UNIT,
            }


def _remarks(database: Database, reading) -> list[dict[str, object]]:
    """The remarks on yearly balances that `reading` names something in, with how each was
    read and the glaciers and years it is on."""
    found: dict[tuple[str, str], dict[int, list[int]]] = {}
    for row in database.balances:
        label = reading(row.remarks) if row.remarks else None
        if label:
            found.setdefault((label, row.remarks), {}).setdefault(row.glacier, []).append(row.year)
    return [
        {"read_as": label, "remark": remark, "years": {str(g): y for g, y in glaciers.items()}}
        for (label, remark), glaciers in sorted(found.items())
    ]


def _loss(remarks: str) -> str | None:
    return read.calving(remarks) if read.names_loss(remarks) else None


def _report(
    source: _Source,
    refused: str | None,
    boundaries_sha: str,
    glaciers: pl.DataFrame,
    balance: pl.DataFrame,
    unmatched: list[int],
) -> dict[str, object]:
    database = source.database
    qualifying = glaciers.filter(pl.col("qualifies"))

    def counts(column: str) -> dict[str, int]:
        return dict(sorted(Counter(balance[column].drop_nulls()).items()))

    return {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "credit": CREDIT,
        "citation": database.citation,
        "version": database.version,
        "newer_version_refused": refused,
        "files": [source.file],
        "inputs": {BOUNDARIES: boundaries_sha},
        "glaciers": glaciers.height,
        "rows": balance.height,
        "countries": glaciers["country"].n_unique(),
        "years": {"first": int(balance["year"].min()), "last": int(balance["year"].max())},
        "with_gaps": balance.filter(pl.col("stretch") > 1)["glacier"].n_unique(),
        "qualifying": {
            "min_years": MIN_YEARS,
            "glaciers": qualifying.height,
            "countries": qualifying["country"].n_unique(),
            "without_total": [
                {"glacier": number, "name": name, "why": why}
                for number, name, why in qualifying.drop_nulls("lead_no_total")
                .select("glacier", "name", "lead_no_total")
                .iter_rows()
            ],
        },
        "not_in_boundaries": [
            {
                "glacier": number,
                "name": own_name(database.glaciers[number]),
                "country": database.glaciers[number].iso2,
            }
            for number in unmatched
        ],
        "statuses": counts("status"),
        "methods": counts("method"),
        "calving": counts("calving"),
        "remarks": {
            "status": _remarks(
                database, lambda text: read.PRELIMINARY if read.is_preliminary(text) else None
            ),
            "method": _remarks(database, read.method),
            "calving": _remarks(database, _loss),
            "calving_of_glaciers": [
                {"read_as": read.calving(glacier.remarks), "remark": glacier.remarks, "glacier": n}
                for n, glacier in sorted(database.glaciers.items())
                if read.names_loss(glacier.remarks)
            ],
        },
        "not_first_latin_name": [
            {"glacier": number, "name": own_name(glacier), "first": latin_names(glacier)[0]}
            for number, glacier in sorted(database.glaciers.items())
            if latin_names(glacier) and own_name(glacier) != latin_names(glacier)[0]
        ],
    }


def _write(out_dir: Path, tables: dict[str, pl.DataFrame], report: dict[str, object]) -> dict:
    """Write the tables and, last, the report with their SHA-256, so that a set left
    half-replaced has no report."""
    staged = {name: out_dir / f".{name}.part" for name in (*tables, REPORT)}
    try:
        for name, table in tables.items():
            table.write_parquet(staged[name])
        sums = {
            name: hashlib.sha256(staged[name].read_bytes()).hexdigest() for name in sorted(tables)
        }
        report = {**report, "outputs": sums}
        text = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
        staged[REPORT].write_text(text, encoding="utf-8")
        (out_dir / REPORT).unlink(missing_ok=True)
        for name, path in staged.items():  # the report is the last
            os.replace(path, out_dir / name)
    finally:
        for path in staged.values():
            path.unlink(missing_ok=True)
    return report


def run(
    *,
    data_dir: Path,
    file: Path | None = None,
    cache_dir: Path | None = None,
    previous: Path | None = None,
    offline: bool = False,
) -> dict[str, object]:
    """Read the newest version and write its tables and report into `data_dir`, which holds
    the outputs of `assign`. `previous` is the manifest of the live release, for the version
    to fall back on when the cache holds none.

    Raises RunFailed or OSError; the outputs are then unchanged.
    """
    data_dir = Path(data_dir)
    try:
        _, boundaries_sha = assigned_countries(data_dir)
    except BoundariesError as error:
        raise RunFailed(str(error)) from error
    codes = {country.iso2: country.iso3 for country in read_boundaries(data_dir / BOUNDARIES)}
    source, refused = _choose(codes, file, cache_dir, previous, offline)
    database = source.database

    by_glacier: dict[int, list] = {}
    for row in database.balances:
        by_glacier.setdefault(row.glacier, []).append(row)
    unmatched = [n for n in by_glacier if database.glaciers[n].iso2 not in codes]
    matched = [n for n in by_glacier if n not in set(unmatched)]
    if not matched:
        raise RunFailed("no glacier is in a country of the boundary file")
    names = display_names({number: database.glaciers[number] for number in matched})

    glacier_rows, balance_rows = [], []
    for number in matched:
        country = codes[database.glaciers[number].iso2]
        found = stretches(
            by_glacier[number],
            database.release_year,
            database.glaciers[number].remarks,
            database.fronts.get(number, []),
        )
        glacier_rows.append(_glacier_row(number, database, names[number], country, found))
        balance_rows.extend(_balance_rows(country, found))
    glaciers = pl.DataFrame(glacier_rows, schema=GLACIERS_SCHEMA).sort("country", "glacier")
    balance = pl.DataFrame(balance_rows, schema=BALANCE_SCHEMA).sort("country", "glacier", "year")
    report = _report(source, refused, boundaries_sha, glaciers, balance, unmatched)
    return _write(data_dir, {GLACIERS: glaciers, BALANCE: balance}, report)
