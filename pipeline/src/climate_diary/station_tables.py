"""The common station tables, for sources that come per station.

Observations (one row per source, station, year and measurement) and stations; see
docs/design/station-observations.md.
"""

import hashlib
import json
import os
from pathlib import Path

import polars as pl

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


def output_names(source: str) -> dict[str, str]:
    return {
        "observations": f"{source}-observations.parquet",
        "stations": f"{source}-stations.parquet",
        "report": f"{source}-report.json",
    }


def file_sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def write_station_tables(
    out_dir: Path,
    source: str,
    observations: pl.DataFrame,
    stations: pl.DataFrame,
    report: dict[str, object],
) -> dict[str, object]:
    """Write the two tables and the report of a station source into `out_dir`.

    The report is removed first and written last, with the SHA-256 of each table, so a
    set left half-replaced (a file locked by another program) has no report.
    """
    names = output_names(source)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    staged = {key: out_dir / f".{name}.part" for key, name in names.items()}
    try:
        observations.write_parquet(staged["observations"])
        stations.write_parquet(staged["stations"])
        report = {
            **report,
            "outputs": {
                names[key]: file_sha256(staged[key]) for key in ("observations", "stations")
            },
        }
        text = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
        staged["report"].write_text(text, encoding="utf-8")
        (out_dir / names["report"]).unlink(missing_ok=True)
        for key in ("observations", "stations", "report"):
            os.replace(staged[key], out_dir / names[key])
    finally:
        for path in staged.values():
            path.unlink(missing_ok=True)
    return report
