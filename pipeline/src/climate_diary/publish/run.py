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
from functools import cache
from importlib.resources import files
from pathlib import Path

import polars as pl

from climate_diary import __version__
from climate_diary.publish import licences, site, tables
from climate_diary.publish.inputs import Inputs, PublishError, data_version, find_inputs, sha256

MANIFEST = "manifest.json"
MAP_LIMIT_GZIP_BYTES = 300 * 1000  # the largest map file, gzipped (published-outputs.md)
TABLES = {
    "stations": "tables/stations.parquet",
    "station_years": "tables/station-years.parquet",
    "country_series": "tables/country-series.parquet",
    "decadal": "tables/country-decadal.parquet",
    "trends": "tables/country-trends.parquet",
}


@cache
def _source_texts() -> dict[str, dict[str, object]]:
    return json.loads(files(__package__).joinpath("sources.json").read_text("utf-8"))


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
        entries.append(
            {
                "id": source,
                "name": text.get("name", source),
                "licence": text.get("licence") or report.get("licence"),
                "licences": sorted(text.get("licences", [])),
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


Content = bytes | Path | pl.DataFrame | Callable[[Path], None]


@dataclass(frozen=True)
class Build:
    contents: dict[str, Content]  # by relative path
    sources: dict[str, set[str]]  # the sources each of those files is made from
    info: dict[str, site.MeasurementInfo]


def build(inputs: Inputs, version: str) -> Build:
    """Every file of the set and the sources it is made from. A file is JSON as bytes, a table
    as a frame, a copy as the path to copy, or, for the station-years table (the largest), a
    function that writes it, so it is read only when its turn comes."""
    all_series = tables.country_series(inputs)
    series = site.site_series(all_series)
    decadal = tables.decadal(inputs)
    trends = tables.trends(inputs)
    info = site.measurement_info(all_series)
    names, stations = _countries(inputs)
    countries = site.countries_document(series, info, names, stations)

    stations_of = set(inputs.stations)  # the station sources
    with_shapes = stations_of | {licences.BOUNDARIES}
    series_sources = set(all_series["source"].unique())
    shown_sources = set(series["source"].unique())

    out: dict[str, Content] = {}
    sources: dict[str, set[str]] = {}

    def add(path: str, content: Content, made_from: set[str]) -> None:
        out[path] = content
        sources[path] = made_from

    add(
        "measurements.json",
        site.dumps(site.measurements_document(info)),
        {source for m in info.values() for source in m.sources},
    )
    # What it shows of each series, and the station counts of the inventory
    add("countries.json", site.dumps(countries), shown_sources | with_shapes)
    for code, document in site.series_documents(
        series, decadal, trends, info, countries, version, all_series=all_series
    ).items():
        add(f"series/{code}.json", site.dumps(document), licences.series_file_sources(document))
    for measurement, document in site.map_documents(series, info, countries, version).items():
        station_rows = all_series.filter(
            (pl.col("measurement") == measurement) & pl.col("stations").is_not_null()
        )
        add(
            f"map/{measurement}.json",
            site.dumps(document),
            licences.map_file_sources(document, set(station_rows["source"])),
        )
    add(TABLES["stations"], inputs.files["inventory"], with_shapes)
    add(
        TABLES["station_years"],
        lambda path: tables.write_parquet(tables.station_years(inputs), path),
        stations_of,
    )
    add(TABLES["country_series"], all_series, series_sources | {licences.BOUNDARIES})
    add(TABLES["decadal"], decadal, with_shapes)
    add(TABLES["trends"], trends, with_shapes)
    return Build(out, sources, info)


def manifest(
    inputs: Inputs,
    version: str,
    built: Build,
    written: dict[str, Path],
    now: datetime,
) -> dict[str, object]:
    sources = _sources(inputs)
    source_licences = {source["id"]: source["licences"] for source in sources}
    return {
        "schema_version": site.SCHEMA_VERSION,
        "data_version": version,
        "generated_at": now.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "pipeline": {"version": __version__, **git_commit()},
        "licences": licences.listed(i for ids in source_licences.values() for i in ids),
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
                **licences.file_terms(built.sources[path], source_licences),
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
            elif isinstance(content, Path):
                shutil.copyfile(content, file)
            elif isinstance(content, pl.DataFrame):
                tables.write_parquet(content, file)
            else:
                content(file)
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
