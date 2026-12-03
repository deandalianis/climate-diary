"""Judge a source's observation table and write the result and a report."""

import hashlib
import json
import os
from pathlib import Path

import polars as pl

from climate_diary.quality.rules import REASONS, USED, QualityError, apply_rules, load_rules
from climate_diary.sources.gsoy import SOURCE


def _file_sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _read_input(data_dir: Path, source: str) -> tuple[pl.DataFrame, dict[str, object]]:
    """The observation table, after checking it is the one the source's report describes."""
    report_path = data_dir / f"{source}-report.json"
    path = data_dir / f"{source}-observations.parquet"
    for needed in (report_path, path):
        if not needed.is_file():
            raise QualityError(f"{needed} is missing; run `climate-diary {source}` first")
    try:
        report = json.loads(report_path.read_text("utf-8"))
        expected, status = report["outputs"][path.name], report["status"]
    except (ValueError, KeyError, TypeError) as error:
        raise QualityError(f"{report_path} cannot be read; run `climate-diary {source}`") from error
    checksum = _file_sha256(path)
    if expected != checksum:
        raise QualityError(f"{path} does not match {report_path}; run `climate-diary {source}`")
    version = {"file": path.name, "sha256": checksum, "status": status}
    return pl.read_parquet(path), version


def _dropped(table: pl.DataFrame) -> dict[str, dict[str, int]]:
    """For each rule, in order, how many values of each measurement it dropped."""
    counts = (
        table.filter(pl.col("quality") != USED)
        .group_by("quality", "measurement")
        .len()
        .sort("measurement")
    )
    dropped: dict[str, dict[str, int]] = {reason: {} for reason in REASONS}
    for reason, measurement, count in counts.iter_rows():
        dropped[reason][measurement] = count
    return dropped


def run(data_dir: Path, *, source: str = SOURCE) -> dict[str, object]:
    """Write `<source>-quality.parquet` (the observations with a `quality` column) and
    `<source>-quality-report.json` next to the source's outputs in `data_dir`.

    Raises QualityError or OSError; the outputs are then unchanged. As for the source's own
    outputs, the report is removed first and written last, with the table's SHA-256.
    """
    data_dir = Path(data_dir)
    observations, version = _read_input(data_dir, source)
    if observations.is_empty():
        raise QualityError("the observation table has no rows")
    table = apply_rules(observations, load_rules())

    table_path = data_dir / f"{source}-quality.parquet"
    report_path = data_dir / f"{source}-quality-report.json"
    staged_table = data_dir / f".{table_path.name}.part"
    staged_report = data_dir / f".{report_path.name}.part"
    try:
        table.write_parquet(staged_table)
        report: dict[str, object] = {
            "source": source,
            "input": version,
            "observations": table.height,
            "used": table.filter(pl.col("quality") == USED).height,
            "current_year": table["year"].max(),
            "dropped": _dropped(table),
            "outputs": {table_path.name: _file_sha256(staged_table)},
        }
        staged_report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        report_path.unlink(missing_ok=True)
        os.replace(staged_table, table_path)
        os.replace(staged_report, report_path)
    finally:
        staged_table.unlink(missing_ok=True)
        staged_report.unlink(missing_ok=True)
    return report
