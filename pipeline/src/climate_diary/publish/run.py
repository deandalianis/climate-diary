"""Write one versioned output set: `climate-diary publish`."""

import gzip
import json
import os
import shutil
import subprocess
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import polars as pl
import shapely

from climate_diary import __version__
from climate_diary.assign.boundaries import area_km2, read_boundaries
from climate_diary.publish import (
    compare,
    comparison,
    glaciers,
    licences,
    lifetime,
    projections,
    ranking,
    restricted,
    site,
    stations,
    tables,
    towns,
)
from climate_diary.publish.inputs import (
    Inputs,
    PublishError,
    data_version,
    find_inputs,
    rejected,
    sha256,
)
from climate_diary.sources.wgms_fog import SOURCE as WGMS

MANIFEST = "manifest.json"
MAP_LIMIT_GZIP_BYTES = 300 * 1000  # the largest map file, gzipped (published-outputs.md)
RESTRICTED_SUFFIX = licences.RESTRICTED_TABLE


def _source_texts() -> dict[str, dict[str, object]]:
    return licences.source_texts()


def gzip_size(data: bytes) -> int:
    return len(gzip.compress(data, compresslevel=9, mtime=0))


def git_commit(cwd: Path | None = None) -> dict[str, object]:
    """The pipeline's Git commit and whether `pipeline/` has uncommitted changes."""
    cwd = cwd or Path(__file__).parents[3]  # pipeline/

    def git(*args: str) -> str | None:
        try:
            done = subprocess.run(
                ["git", *args], cwd=cwd, capture_output=True, text=True, timeout=30, check=True
            )
        except OSError, subprocess.SubprocessError:
            return None
        return done.stdout.strip()

    commit = os.environ.get("GITHUB_SHA") or git("rev-parse", "HEAD")
    status = git("status", "--porcelain", "--untracked-files=no", "--", ".")
    return {"commit": commit or None, "dirty": bool(status) if status is not None else None}


def _sources(inputs: Inputs) -> list[dict[str, object]]:
    texts = _source_texts()
    entries = []
    for source, source_files in sorted(inputs.source_files.items()):
        text = dict(texts.get(source, {}))
        report = inputs.reports.get(source, {})
        series = report.get("series") if isinstance(report.get("series"), list) else []
        found = [report, *series]  # a report may name them once, or per series
        citations = sorted({s["citation"] for s in found if isinstance(s.get("citation"), str)})
        credits_ = sorted({s["credit"] for s in found if isinstance(s.get("credit"), str)})
        dates = [f.date() for f in source_files]
        # Optional fields: when its files were fetched, and the files a partial run rejected
        optional = {"fetched": inputs.fetched[source]} if source in inputs.fetched else {}
        if source in inputs.stations and (files_rejected := rejected(source, report)):
            optional["rejected"] = files_rejected
        entries.append(
            {
                **optional,
                "id": source,
                "name": text.get("name", source),
                "licence": text.get("licence") or report.get("licence"),
                "licences": sorted(text.get("licences", [])),
                "restricted_licences": sorted(text.get("restricted_licences", [])),
                "suppliers": restricted.listed_suppliers(source),
                "credit": text.get("credit") or "; ".join(credits_) or None,
                "citation": text.get("citation") or " ".join(citations) or None,
                "date": max(dates) if dates and None not in dates else None,
                "files": [
                    {
                        "name": f.name,
                        "url": f.url,
                        "last_modified": f.last_modified,
                        "etag": f.etag,
                        "bytes": f.size,
                        "sha256": f.sha256,
                    }
                    for f in source_files
                ],
            }
        )
    missing = [e["id"] for e in entries if not (e["licence"] and e["licences"] and e["credit"])]
    if missing:
        raise PublishError(f"no licence or credit for the source {', '.join(missing)}")
    return entries


def _countries(inputs: Inputs) -> tuple[dict[str, str], dict[str, int]]:
    collection = json.loads(inputs.files["boundaries"].read_text("utf-8"))
    names = {f["properties"]["iso3"]: f["properties"]["name"] for f in collection["features"]}
    stations = (
        pl.read_parquet(inputs.files["inventory"], columns=["station", "country_iso3"])
        .drop_nulls()
        .group_by("country_iso3")
        .agg(pl.col("station").n_unique())  # the station sources share many IDs
    )
    return names, dict(stations.iter_rows())


Content = bytes | pl.DataFrame | Callable[[Path, dict[str, str]], None]


@dataclass(frozen=True)
class Build:
    contents: dict[str, Content]  # by relative path
    sources: dict[str, set[str]]  # the sources each of those files is made from
    restricted: dict[str, set[str]]  # the sources whose restricted values each file holds
    info: dict[str, site.MeasurementInfo]
    lifetime_short: dict[str, list[str]]  # countries too short of latest years, by measurement


def table_path(source: str, table: str) -> str:
    """The file of a source's table (docs/design/published-outputs.md, "Parquet tables")."""
    return f"tables/{source}-{table}.parquet"


def _station_years_writers(
    inputs: Inputs, source: str
) -> Callable[[bool], Callable[[Path, dict[str, str]], None]]:
    """The writers of a source's free and restricted station-years tables: its values are
    read once for both, when the first is written, and dropped after the second."""
    parts: dict[bool, pl.DataFrame] = {}

    def writer(held: bool) -> Callable[[Path, dict[str, str]], None]:
        def write(path: Path, metadata: dict[str, str]) -> None:
            if not parts:
                split: dict[bool, list[pl.DataFrame]] = {False: [], True: []}
                for rows in tables.station_years(inputs, source):
                    for part, found in split.items():
                        own = rows.filter(pl.col("restricted") == part)
                        found.append(own.drop("restricted"))
                parts.update({part: pl.concat(found) for part, found in split.items()})
            tables.write_parquet(parts.pop(held), path, metadata)

        return write

    return writer


def restricted_path(path: str) -> str:
    """The file that holds the restricted rows of a table."""
    return path.removesuffix(".parquet") + RESTRICTED_SUFFIX


def csv_path(path: str) -> str:
    """The CSV version of a Parquet table (docs/design/data-downloads.md)."""
    return path.removesuffix(".parquet") + ".csv"


def build(inputs: Inputs, version: str) -> Build:
    """Every file of the set and the sources it is made from. A file is JSON as bytes, a table
    as a frame, or, for the station-years tables (the largest), a
    function that writes it, so they are read only when their turn comes.

    The rows of every table that hold or are computed from a restricted value go to a table
    of their own; a site file says which sources' restricted series it holds."""
    restricted.check_source_flags(inputs)
    all_series = tables.country_series(inputs)
    series = site.site_series(all_series)
    decadal = tables.decadal([files["decadal"] for files in inputs.stations.values()])
    trends = tables.trends([files["trends"] for files in inputs.stations.values()])
    smoothed = tables.smoothed([files["smoothed"] for files in inputs.stations.values()])
    gridded = {
        source: {
            "decadal": tables.decadal([files["decadal"]]),
            "trends": tables.trends([files["trends"]]),
            "smoothed": tables.smoothed([files["smoothed"]]),
        }
        for source, files in sorted(inputs.gridded.items())
    }

    def every(role: str, stations: pl.DataFrame) -> pl.DataFrame:
        """A table of the station sources with that of every gridded source."""
        return pl.concat([stations, *(g[role] for g in gridded.values())], how="diagonal_relaxed")

    every_decadal, every_trend = every("decadal", decadal), every("trends", trends)
    every_smoothed = every("smoothed", smoothed)
    info = site.measurement_info(all_series)
    names, station_counts = _countries(inputs)
    countries = site.countries_document(
        series,
        info,
        names,
        station_counts,
        all_series=all_series,
        trends_differ=inputs.trends_differ,
    )
    keys = restricted.with_areas(restricted.series_keys(inputs), all_series)
    is_restricted = restricted.Keys(keys)

    stations_of = set(inputs.stations)  # the station sources
    with_shapes = stations_of | {licences.BOUNDARIES}
    series_sources = set(all_series["source"].unique())
    shown_sources = set(series["source"].unique())

    out: dict[str, Content] = {}
    sources: dict[str, set[str]] = {}
    restricted_in: dict[str, set[str]] = {}

    def add(path: str, content: Content, made_from: set[str], held: set[str] = frozenset()):
        out[path] = content
        sources[path] = made_from
        restricted_in[path] = set(held)

    def add_table(
        path: str, table: pl.DataFrame, made_from: set[str], held: set[str] = frozenset()
    ):
        """A table, and its CSV version from the same rows, with the same terms."""
        add(path, table, made_from, held)
        add(csv_path(path), tables.csv_bytes(table), made_from, held)

    def add_split(path: str, table: pl.DataFrame, made_from: set[str]) -> None:
        free, kept = restricted.split(table, keys)
        add_table(path, free, made_from)
        add_table(restricted_path(path), kept, made_from, set(kept["source"].unique()))

    add(
        "measurements.json",
        site.dumps(site.measurements_document(info)),
        {source for m in info.values() for source in m.sources},
    )
    # What it shows of each series, and the station counts of the inventory
    add(
        "countries.json",
        site.dumps(countries),
        shown_sources | with_shapes | site.compared_sources(countries),
        is_restricted.in_countries(countries),
    )
    series_files = site.series_documents(
        series,
        every_decadal,
        every_trend,
        info,
        countries,
        version,
        all_series=all_series,
        smoothed=every_smoothed,
        trends_differ=inputs.trends_differ,
        closeness=inputs.closeness,
    )
    for code, document in series_files.items():
        add(
            f"series/{code}.json",
            site.dumps(document),
            licences.series_file_sources(document),
            is_restricted.in_series_file(document),
        )
    _add_comparisons(
        inputs, version, info, countries, all_series, every_trend, every_smoothed, keys, add
    )
    lifetimes = lifetime.documents(series_files, version)
    for code, document in lifetimes.items():
        add(
            f"lifetime/{code}.json",
            site.dumps(document),
            lifetime.file_sources(document),
            is_restricted.in_series_file(document),
        )
    for measurement, document in site.map_documents(series, info, countries, version).items():
        station_rows = all_series.filter(
            (pl.col("measurement") == measurement) & pl.col("stations").is_not_null()
        )
        add(
            f"map/{measurement}.json",
            site.dumps(document),
            licences.map_file_sources(document, set(station_rows["source"])),
            is_restricted.in_map_file(document),
        )
    if inputs.comparison:
        compared = comparison.document(
            inputs.comparison,
            names,
            info[inputs.comparison["measurement"]].unit,
            site.SCHEMA_VERSION,
            version,
        )
        if compared:
            add(
                comparison.FILE,
                site.dumps(compared),
                comparison.file_sources(compared),
                comparison.restricted_sources(compared, is_restricted),
            )
    for file in stations.station_files(inputs, info, site.station_sources(all_series)):
        add(
            file.path,
            site.dumps(file.document),
            file.sources | {licences.BOUNDARIES},
            file.restricted,
        )
    for file in towns.town_files(inputs, info, lifetime.last_years(lifetimes)):
        add(file.path, site.dumps(file.document), file.sources, file.restricted)
    # A table holds one source, so that it carries that source's terms and no other's
    inventory = pl.read_parquet(inputs.files["inventory"])
    with_restricted_values = restricted.sources_with_restricted_values(inputs)
    station_tables = {"decadal": decadal, "trends": trends, "smoothed": smoothed}
    for source in sorted(stations_of):
        made_from = {source, licences.BOUNDARIES}
        own = inventory.filter(pl.col("source") == source)
        add(table_path(source, "stations"), own, made_from)
        path = table_path(source, "station-years")
        held = {source} & with_restricted_values
        write = _station_years_writers(inputs, source)
        add(path, write(False), {source})
        add(restricted_path(path), write(True), {source}, held)
        for role, table in station_tables.items():
            rows = table.filter(pl.col("source") == source)
            add_split(table_path(source, f"country-{role}"), rows, made_from)
    for source in sorted(series_sources):
        rows = all_series.filter(pl.col("source") == source)
        made_from = {source}
        # The boundaries shape every series of countries; the world's and polar ones of a
        # source's own are not computed with them
        of_countries = not rows["country"].is_in(list(site.region_names())).all()
        if source in stations_of or source in gridded or of_countries:
            made_from.add(licences.BOUNDARIES)
        path = table_path(source, "country-series")
        if source in stations_of:
            add_split(path, rows, made_from)
        else:
            add_table(path, rows, made_from)
    for source, own_tables in gridded.items():
        for role, table in own_tables.items():
            add_table(table_path(source, f"country-{role}"), table, {source, licences.BOUNDARIES})
    if "scenarios" in inputs.projections:
        _add_projections(inputs, version, countries, keys, add)
    if inputs.glaciers:
        measured, balance = glaciers.read_tables(inputs.glaciers)
        for role, table in (("glaciers", measured), ("glacier-balance", balance)):
            add_table(table_path(WGMS, role), table, glaciers.FILE_SOURCES)
        for code, document in glaciers.documents(measured, balance, names, version).items():
            add(f"glaciers/{code}.json", site.dumps(document), glaciers.FILE_SOURCES)
    return Build(out, sources, restricted_in, info, lifetime.without_latest(lifetimes))


def _add_comparisons(
    inputs: Inputs,
    version: str,
    info: dict[str, site.MeasurementInfo],
    countries: dict[str, dict],
    all_series: pl.DataFrame,
    trends: pl.DataFrame,
    smoothed: pl.DataFrame,
    keys: pl.DataFrame,
    add: Callable[..., None],
) -> None:
    """The regions, every place's like-for-like series and the ranking (compare.md)."""
    is_restricted = restricted.Keys(keys)
    areas = compare.Areas(
        {
            country.iso3: area_km2(shapely.orient_polygons(country.geometry))
            for country in read_boundaries(inputs.files["boundaries"])
        }
    )
    grouping = compare.regions_document(areas, version)
    if grouping:
        add("regions.json", site.dumps(grouping), {licences.BOUNDARIES})
    lines = compare.lines(all_series, trends, info)
    documents = compare.documents(lines, smoothed, info, countries, areas, version)
    for code, document in documents.items():
        add(
            f"compare/{code}.json",
            site.dumps(document),
            compare.file_sources(document),
            compare.restricted_sources(document, is_restricted),
        )
    ranked = ranking.document(
        lines.get(ranking.MEASUREMENT, {}),
        all_series,
        trends,
        site.station_sources(all_series),
        countries,
        areas,
        version,
    )
    if ranked:
        add(
            ranking.FILE,
            site.dumps(ranked),
            ranking.file_sources(ranked),
            ranking.restricted_sources(ranked, is_restricted),
        )


def _add_projections(
    inputs: Inputs,
    version: str,
    countries: dict[str, dict],
    keys: pl.DataFrame,
    add: Callable[..., None],
) -> None:
    """The projection files: one per country, and each table split like the others by
    whether the series that gave the offset is restricted."""
    scenarios = projections.scenario_table(inputs.projections["scenarios"])
    levels = None
    if "levels" in inputs.projections:
        levels = projections.levels_table(inputs.projections["levels"])
    is_restricted = restricted.Keys(keys)
    for code, document in projections.documents(scenarios, levels, countries, version).items():
        source = document["offset"]["source"]
        add(
            f"projections/{code}.json",
            site.dumps(document),
            projections.file_sources({source}),
            {source} if is_restricted(source, code, document["measurement"]) else set(),
        )
    for path, table in (
        (projections.SCENARIO_TABLE, scenarios),
        (projections.LEVELS_TABLE, levels),
    ):
        if table is None:
            continue
        free, kept = projections.split(table, keys)
        made_from = projections.file_sources(set(table["offset_source"]))
        add(path, free, made_from)
        add(restricted_path(path), kept, made_from, set(kept["offset_source"]))


def parquet_terms(built: Build, path: str) -> dict[str, str]:
    """What a table says of its own terms in its Parquet metadata, so that a download read
    without the manifest still states them: the licences that apply, whether commercial use
    is allowed, and each licence's conditions (ECA&D's citation among them)."""
    terms = licences.file_terms(
        built.sources[path],
        licences.source_licences(),
        path,
        restricted=built.restricted[path],
        restricted_licences=licences.restricted_licences(),
    )
    known = licences.definitions()
    return {
        "climate_diary.licences": ", ".join(terms["licences"]),
        "climate_diary.commercial_use": "yes" if terms["commercial_use"] else "no",
        "climate_diary.restricted": ", ".join(terms["restricted"]) or "none",
        "climate_diary.terms": "\n".join(
            f"{known[i]['name']} ({known[i]['url']}): {known[i]['conditions']}"
            for i in terms["licences"]
        ),
    }


def manifest(
    inputs: Inputs,
    version: str,
    built: Build,
    written: dict[str, Path],
    now: datetime,
) -> dict[str, object]:
    sources = _sources(inputs)
    source_licences = {source["id"]: source["licences"] for source in sources}
    held_licences = {source["id"]: source["restricted_licences"] for source in sources}
    every = [*source_licences.values(), *held_licences.values()]
    return {
        "schema_version": site.SCHEMA_VERSION,
        "data_version": version,
        "generated_at": now.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "pipeline": {"version": __version__, **git_commit()},
        "licences": licences.listed(i for ids in every for i in ids),
        "sources": sources,
        "measurements": [
            {
                "id": m.id,
                "name": m.name,
                "unit": m.unit,
                "anomaly_unit": m.anomaly_unit,
                "decimals": m.decimals,
                "anomaly_decimals": m.anomaly_decimals,
                "trend_decimals": m.trend_decimals,
            }
            for m in built.info.values()
        ],
        "files": [
            {
                "path": path,
                "bytes": file.stat().st_size,
                "sha256": sha256(file),
                **licences.file_terms(
                    built.sources[path],
                    source_licences,
                    path,
                    restricted=built.restricted[path],
                    restricted_licences=held_licences,
                ),
            }
            for path, file in sorted(written.items())
        ],
    }


def run(
    data_dir: Path,
    out_dir: Path,
    *,
    version: str | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> dict[str, object]:
    """Write `out_dir/<version>/` and return a summary with every file's size.

    Raises PublishError or OSError; then no output set is written or changed. An existing
    folder of the same version is replaced only once the new one is complete.
    """
    try:
        return _run(data_dir, out_dir, version=version, now=now)
    except (KeyError, TypeError, ValueError, pl.exceptions.PolarsError) as error:
        # A table or report with columns or keys other than the contract expects
        raise PublishError(f"an input has an unexpected layout: {error!r}") from error


def _run(
    data_dir: Path, out_dir: Path, *, version: str | None, now: Callable[[], datetime]
) -> dict[str, object]:
    started = time.monotonic()
    inputs = find_inputs(Path(data_dir))
    version = data_version(inputs, version)
    built = build(inputs, version)

    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / version
    staging = out_dir / f".{version}.part"
    shutil.rmtree(staging, ignore_errors=True)
    try:
        written: dict[str, Path] = {}
        for path, content in built.contents.items():
            file = staging / path
            file.parent.mkdir(parents=True, exist_ok=True)
            if isinstance(content, bytes):
                file.write_bytes(content)
            elif isinstance(content, pl.DataFrame):
                tables.write_parquet(content, file, parquet_terms(built, path))
            else:
                content(file, parquet_terms(built, path))
            written[path] = file
        document = manifest(inputs, version, built, written, now())
        (staging / MANIFEST).write_bytes(site.dumps(document, indent=2))

        sizes = _sizes(staging)
        maps = [s for s in sizes if s["path"].startswith("map/")]
        largest = max(maps, key=lambda s: s["gzip_bytes"], default=None)
        if largest and largest["gzip_bytes"] > MAP_LIMIT_GZIP_BYTES:
            raise PublishError(
                f"{largest['path']} is {largest['gzip_bytes']} bytes gzipped, over the "
                f"{MAP_LIMIT_GZIP_BYTES} byte limit for a map file"
            )
        old = out_dir / f".{version}.old"
        shutil.rmtree(old, ignore_errors=True)
        if target.exists():
            target.rename(old)
        try:
            staging.rename(target)
        except OSError:
            if old.exists():  # put the previous set back
                old.rename(target)
            raise
        shutil.rmtree(old, ignore_errors=True)
    finally:
        shutil.rmtree(staging, ignore_errors=True)

    return {
        "version": version,
        "folder": target,
        "files": sizes,
        "largest_map": largest,
        "series": sum(1 for path in built.contents if path.startswith("series/")),
        "maps": len(maps),
        "projections": sum(1 for path in built.contents if path.startswith("projections/")),
        "compared": sum(1 for path in built.contents if path.startswith("compare/")),
        "lifetimes": sum(1 for path in built.contents if path.startswith("lifetime/")),
        "lifetime_short": built.lifetime_short,
        "towns": sum(1 for path in built.contents if path.startswith("towns/")),
        "seconds": round(time.monotonic() - started, 1),
    }


def _sizes(folder: Path) -> list[dict[str, object]]:
    """Every file with its size and gzip size (JSON only), smallest first."""
    sizes = []
    for file in sorted(p for p in folder.rglob("*") if p.is_file()):
        data = file.read_bytes()
        path = file.relative_to(folder).as_posix()
        sizes.append(
            {
                "path": path,
                "bytes": len(data),
                "gzip_bytes": gzip_size(data) if path.endswith(".json") else None,
            }
        )
    return sorted(sizes, key=lambda s: (s["bytes"], s["path"]))
