"""Turn the GHCN-Monthly archive into the common station tables and a run report.

See docs/design/ghcnm.md. The archive is two files, so there is no partial run: anything
that cannot be read fails the whole run and leaves the previous outputs.
"""

import time
from datetime import UTC, datetime
from pathlib import Path

import polars as pl

from climate_diary.sources.ghcnm import ARCHIVE_URL, CITATION, LICENCE, SOURCE
from climate_diary.sources.ghcnm.archive import ArchiveError, read_archive
from climate_diary.sources.ghcnm.download import cached_archive, fetch_archive
from climate_diary.sources.ghcnm.parse import (
    FileError,
    load_excluded_stations,
    parse_data,
    parse_inventory,
)
from climate_diary.station_tables import file_sha256, write_station_tables


class RunFailed(Exception):
    """The archive could not be read; nothing was written."""


def run(
    *,
    out_dir: Path,
    archive: Path | None = None,
    cache_dir: Path | None = None,
    url: str = ARCHIVE_URL,
    offline: bool = False,
) -> dict[str, object]:
    """Get the archive (a local file, the cache, or a conditional download) and write the
    station tables and the report.

    Raises DownloadError, RunFailed or OSError; the outputs in `out_dir` are then
    unchanged (see `write_station_tables` for a replacement stopped half-way).
    """
    if archive is not None:
        archive = Path(archive)
        source: dict[str, object] = {
            "file": archive.name,
            "size": archive.stat().st_size,
            "sha256": file_sha256(archive),
        }
        accessed = datetime.now(UTC).date().isoformat()
    else:
        if cache_dir is None:
            raise ValueError("cache_dir is needed unless a local archive is given")
        info = cached_archive(cache_dir) if offline else fetch_archive(url, cache_dir)
        archive = info.path
        source = {**info.metadata(), "file": info.path.name, "changed": info.changed}
        accessed = info.downloaded_at[:10]

    started = time.monotonic()
    try:
        content = read_archive(archive)
        stations = parse_inventory(content.inventory)
        observations, counts = parse_data(content.data)
    except (ArchiveError, FileError) as error:
        raise RunFailed(str(error)) from error
    unlisted = sorted(set(counts["stations"]) - set(stations["station"]))
    if unlisted:
        raise RunFailed(
            f"{len(unlisted)} stations of the data file are not in the station list "
            f"(first: {unlisted[0]})"
        )
    incomplete = counts["station_years"] - observations.height
    excluded = observations.filter(pl.col("station").is_in(list(load_excluded_stations())))
    observations = observations.filter(~pl.col("station").is_in(list(load_excluded_stations())))
    if observations.is_empty():
        raise RunFailed("no station-year has all twelve months")

    version = f"{content.dataset}.{content.date}"
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "version": {
            "dataset": content.dataset,
            "date": f"{content.date[:4]}-{content.date[4:6]}-{content.date[6:]}",
        },
        "licence": LICENCE,
        "citation": CITATION.format(version=version, accessed=accessed),
        "stations": stations.height,
        "stations_without_a_year": stations.height - observations["station"].n_unique(),
        "station_years": observations.height,
        "incomplete_station_years": incomplete,
        "excluded": {
            "stations": excluded["station"].unique().sort().to_list(),
            "station_years": excluded.height,
        },
        "observations": observations.height,
        "years": {"first": observations["year"].min(), "last": observations["year"].max()},
        "months": counts["months"],
        "seconds": round(time.monotonic() - started, 1),
        "archive": source,
    }
    return write_station_tables(out_dir, SOURCE, observations, stations, report)
