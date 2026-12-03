"""Turn the GSOY archive into the common station tables and a run report.

See docs/design/station-observations.md for the tables and the rules on failure.
"""

import hashlib
import json
import os
import time
from collections import Counter
from dataclasses import dataclass, field
from itertools import repeat
from pathlib import Path

import polars as pl

from climate_diary.sources.gsoy import ARCHIVE_URL, SOURCE
from climate_diary.sources.gsoy.archive import ArchiveError, read_entries
from climate_diary.sources.gsoy.download import cached_archive, fetch_archive
from climate_diary.sources.gsoy.parse import (
    FileError,
    ParsedStation,
    load_gsoy_measurements,
    parse_station_file,
)

DEFAULT_MAX_FAILED_SHARE = 0.001
BATCH_ROWS = 2_000_000

OBSERVATIONS_SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "station": pl.String,
        "year": pl.Int16,
        "measurement": pl.String,
        "source_measurement": pl.String,
        "value": pl.Float64,
        "unit": pl.String,
        "measurement_flag": pl.String,
        "source_flag": pl.String,
        "extreme_month": pl.Int8,
        "extreme_day": pl.Int8,
        "extreme_repeated": pl.Boolean,
        "attributes": pl.String,
    }
)
STATIONS_SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "station": pl.String,
        "name": pl.String,
        "latitude": pl.Float64,
        "longitude": pl.Float64,
        "elevation": pl.Float64,
    }
)
OUTPUT_NAMES = {
    "observations": f"{SOURCE}-observations.parquet",
    "stations": f"{SOURCE}-stations.parquet",
    "report": f"{SOURCE}-report.json",
}


class RunFailed(Exception):
    """The run lost too much, or could not read the archive; nothing was written."""

    def __init__(self, message: str, errors: list[dict[str, object]] | None = None) -> None:
        super().__init__(message)
        self.errors = errors or []


@dataclass
class Tables:
    observations: pl.DataFrame
    stations: pl.DataFrame
    report: dict[str, object] = field(default_factory=dict)


class _Collector:
    """Gathers parsed stations into Polars frames, a batch of rows at a time."""

    def __init__(self) -> None:
        self.frames: list[pl.DataFrame] = []
        self.stations: list[tuple[object, ...]] = []
        self._reset()

    def _reset(self) -> None:
        self.station: list[str] = []
        self.rows: list[tuple[object, ...]] = []

    def add(self, parsed: ParsedStation) -> None:
        self.stations.append(
            (
                SOURCE,
                parsed.station,
                parsed.name,
                parsed.latitude,
                parsed.longitude,
                parsed.elevation,
            )
        )
        self.station.extend(repeat(parsed.station, len(parsed.rows)))
        self.rows.extend(parsed.rows)
        if len(self.rows) >= BATCH_ROWS:
            self.flush()

    def flush(self) -> None:
        schema = {name: OBSERVATIONS_SCHEMA[name] for name in ParsedStation.OBSERVATION_COLUMNS}
        frame = pl.DataFrame(self.rows, schema=schema, orient="row", strict=True)
        self.frames.append(
            frame.select(
                pl.lit(SOURCE).alias("source"),
                pl.Series("station", self.station, dtype=pl.String),
                *schema,
            ).select(OBSERVATIONS_SCHEMA.names())
        )
        self._reset()

    def tables(self) -> tuple[pl.DataFrame, pl.DataFrame]:
        self.flush()
        observations = pl.concat(self.frames).sort("station", "year", "source_measurement")
        stations = pl.DataFrame(self.stations, schema=STATIONS_SCHEMA, orient="row").sort("station")
        return observations, stations


def build_tables(archive: Path, *, max_failed_share: float = DEFAULT_MAX_FAILED_SHARE) -> Tables:
    """Read every entry of the archive; raise RunFailed if too much cannot be read."""
    started = time.monotonic()
    mapping = load_gsoy_measurements()
    collector = _Collector()
    errors: list[dict[str, object]] = []
    skipped: Counter[str] = Counter()
    entries = station_years = 0

    try:
        for entry in read_entries(archive):
            entries += 1
            if entry.data is None:
                errors.append({"entry": entry.name, "line": None, "message": entry.error})
                continue
            try:
                parsed = parse_station_file(entry.name, entry.data, mapping)
            except FileError as error:
                errors.append({"entry": entry.name, "line": error.line, "message": error.message})
                continue
            station_years += parsed.row_count
            skipped.update(parsed.skipped)
            collector.add(parsed)
    except ArchiveError as error:
        raise RunFailed(f"the archive cannot be read: {error}", errors) from error

    read = entries - len(errors)
    if read == 0:
        raise RunFailed(f"no station file could be read ({entries} entries in the archive)", errors)
    share = len(errors) / entries
    if share > max_failed_share:
        raise RunFailed(
            f"{len(errors)} of {entries} archive entries rejected ({share:.3%}), "
            f"more than the limit of {max_failed_share:.3%}",
            errors,
        )

    observations, stations = collector.tables()
    by_measurement = observations.group_by("source_measurement").len().sort("source_measurement")
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "partial" if errors else "complete",
        "files": {"entries": entries, "read": read, "rejected": len(errors)},
        "max_failed_share": max_failed_share,
        "stations": stations.height,
        "station_years": station_years,
        "observations": observations.height,
        "years": {"first": observations["year"].min(), "last": observations["year"].max()},
        "observations_by_measurement": dict(by_measurement.iter_rows()),
        "skipped_values": dict(sorted(skipped.items())),
        "errors": errors,
        "seconds": round(time.monotonic() - started, 1),
    }
    return Tables(observations, stations, report)


def _file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as file:
        while chunk := file.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def run(
    *,
    out_dir: Path,
    archive: Path | None = None,
    cache_dir: Path | None = None,
    url: str = ARCHIVE_URL,
    offline: bool = False,
    max_failed_share: float = DEFAULT_MAX_FAILED_SHARE,
) -> dict[str, object]:
    """Get the archive (a local file, the cache, or a conditional download) and write the tables.

    Raises DownloadError or RunFailed; on either, the outputs in `out_dir` are unchanged.
    """
    if archive is not None:
        archive = Path(archive)
        source: dict[str, object] = {
            "file": archive.name,
            "size": archive.stat().st_size,
            "sha256": _file_sha256(archive),
        }
    else:
        if cache_dir is None:
            raise ValueError("cache_dir is needed unless a local archive is given")
        info = cached_archive(cache_dir) if offline else fetch_archive(url, cache_dir)
        archive = info.path
        source = {**info.metadata(), "file": info.path.name, "changed": info.changed}

    tables = build_tables(archive, max_failed_share=max_failed_share)
    report = {**tables.report, "archive": source}

    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    staged = {key: out_dir / f".{name}.part" for key, name in OUTPUT_NAMES.items()}
    try:
        tables.observations.write_parquet(staged["observations"])
        tables.stations.write_parquet(staged["stations"])
        staged["report"].write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        for key, path in staged.items():
            os.replace(path, out_dir / OUTPUT_NAMES[key])
    finally:
        for path in staged.values():
            path.unlink(missing_ok=True)
    return report
