"""The common country-series table, for sources that do not come per station.

One row per source, area, year and measurement (architecture.md, decision 8). `country`
holds an ISO 3166-1 alpha-3 code, or a reserved code for a series that is not a country.
"""

import hashlib
import json
import os
import re
from pathlib import Path

import polars as pl

from climate_diary.measurements import load_measurements

WORLD = "WLD"  # a global series; not an ISO 3166-1 code
# Polar regions, from the codes ISO 3166-1 leaves to users (ATA is the country Antarctica)
ARCTIC = "XAR"
ANTARCTIC = "XAN"
AREA_CODE = re.compile(r"[A-Z]{3}")

SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "country": pl.String,
        "year": pl.Int16,
        "measurement": pl.String,
        "value": pl.Float64,
        "uncertainty": pl.Float64,
        "unit": pl.String,
    }
)
# A gridded source that rests on instruments also gives the share of each area's land they
# stand in that year; the others have no such column
COVERAGE = {"coverage": pl.Float64}
KEY = ("source", "country", "year", "measurement")


def _check(source: str, table: pl.DataFrame) -> None:
    coverage = table["coverage"] if "coverage" in table.columns else None
    if table.schema != pl.Schema({**SCHEMA, **(COVERAGE if coverage is not None else {})}):
        raise ValueError(f"{source}: the country series needs the columns {SCHEMA.names()}")
    if table.is_empty():
        raise ValueError(f"{source}: the country series has no rows")
    required = [name for name in SCHEMA.names() if name != "uncertainty"]
    if any(table[name].null_count() for name in required):
        raise ValueError(f"{source}: a column other than uncertainty has a null")
    if not (
        table["value"].is_finite().all() and table["uncertainty"].drop_nulls().is_finite().all()
    ):
        raise ValueError(f"{source}: a value or uncertainty is not a finite number")
    if coverage is not None and not coverage.is_between(0, 1).fill_null(False).all():
        raise ValueError(f"{source}: a coverage is not a share of 0 to 1")
    if table["source"].unique().to_list() != [source]:
        raise ValueError(f"{source}: the source column holds another name")
    if (table["uncertainty"].drop_nulls() < 0).any():
        raise ValueError(f"{source}: an uncertainty is negative")
    if not all(AREA_CODE.fullmatch(code) for code in table["country"].unique()):
        raise ValueError(f"{source}: a country is not a three-letter code")
    measurements = load_measurements()
    for measurement, unit in table.select("measurement", "unit").unique().iter_rows():
        if measurement not in measurements or measurements[measurement].unit != unit:
            raise ValueError(f"{source}: unknown measurement or wrong unit: {measurement} {unit}")
    if table.select(KEY).is_duplicated().any():
        raise ValueError(f"{source}: an area, year and measurement appears twice")


def write_country_series(
    out_dir: Path, source: str, table: pl.DataFrame, report: dict[str, object]
) -> dict[str, object]:
    """Write `<source>-country-series.parquet` and `<source>-report.json`.

    The report is removed first and written last, with the SHA-256 of the table, so a
    pair left half-replaced (a file locked by another program) has no report.
    """
    _check(source, table)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    table_path = out_dir / f"{source}-country-series.parquet"
    report_path = out_dir / f"{source}-report.json"
    staged_table = out_dir / f".{table_path.name}.part"
    staged_report = out_dir / f".{report_path.name}.part"
    try:
        table.sort("country", "measurement", "year").write_parquet(staged_table)
        checksum = hashlib.sha256(staged_table.read_bytes()).hexdigest()
        report = {**report, "outputs": {table_path.name: checksum}}
        text = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
        staged_report.write_text(text, encoding="utf-8")
        report_path.unlink(missing_ok=True)
        os.replace(staged_table, table_path)
        os.replace(staged_report, report_path)
    finally:
        staged_table.unlink(missing_ok=True)
        staged_report.unlink(missing_ok=True)
    return report
