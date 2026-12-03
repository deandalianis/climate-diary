"""Stream CCKP's per-model yearly grids, find when each model reaches each global warming
level, and write every country's temperature there, re-based to 1991–2020 like the
scenario values, with a run report.

See docs/design/warming-levels.md.
"""

import hashlib
import json
import os
import time
from collections import defaultdict
from collections.abc import Callable
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import polars as pl

from climate_diary.assign.boundaries import read_boundaries
from climate_diary.sources.cckp_cmip6 import CITATION, CREDIT, LICENCE, SOURCE
from climate_diary.sources.cckp_cmip6.levels import (
    BASELINE,
    HISTORICAL,
    LEVELS,
    LEVELS_NOTE,
    MIN_MODELS,
    OBSERVED_WARMING,
    OUTPUT,
    REPORT,
    SCENARIOS,
    WINDOW_YEARS,
)
from climate_diary.sources.cckp_cmip6.levels.bucket import (
    FOLDER,
    YearlyFile,
    bucket_file,
    bucket_folders,
    chosen_runs,
    local_files,
)
from climate_diary.sources.cckp_cmip6.levels.grids import (
    Coordinates,
    CountryCells,
    GridError,
    coordinates,
    grid_of,
    summarise,
)
from climate_diary.sources.cckp_cmip6.levels.method import (
    Summary,
    across_models,
    baseline_index,
    joined,
    model_run,
    pooled,
)
from climate_diary.sources.cckp_cmip6.run import OUTPUT as PROJECTIONS
from climate_diary.sources.cckp_cmip6.run import REPORT as PROJECTIONS_REPORT
from climate_diary.sources.cckp_era5 import CITATION as ERA5_CITATION
from climate_diary.sources.cckp_era5 import SOURCE as ERA5_SOURCE
from climate_diary.sources.cckp_era5 import run as era5_run
from climate_diary.sources.cckp_era5.weights import CellGrid, cell_weights
from climate_diary.sources.download import fetch_file

MEASUREMENT = "temperature.mean"
UNIT = "°C"
CACHE_FOLDER = "cckp-cmip6-levels"
LISTING = "listing.json"  # the last listing, for --offline
SUMMARY_METHOD = 1  # raise when a change to the summaries should invalidate cached ones
MAX_FILE_BYTES = 1024**3  # the scenario files are 357 MB
NO_OFFSET = "no scenario value to take the offset from"
TOO_FEW_MODELS = f"fewer than {MIN_MODELS} models have a value"

SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "country": pl.String,
        "measurement": pl.String,
        "level": pl.Float64,
        "percentile": pl.String,
        "value": pl.Float64,
        "unit": pl.String,
        "cckp_anomaly": pl.Float64,
        "offset": pl.Float64,
        "offset_source": pl.String,
        "offset_years": pl.Int16,
        "model_count": pl.Int16,
        "models": pl.List(pl.String),
    }
)


class RunFailed(Exception):
    """An input or a file cannot be used; nothing was written."""


def _sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _coordinates_digest(coords: Coordinates) -> str:
    digest = hashlib.sha256(coords.latitude.astype("<f8").tobytes())
    digest.update(coords.longitude.astype("<f8").tobytes())
    return digest.hexdigest()


# --- inputs ----------------------------------------------------------------------------


def _offsets(data_dir: Path) -> tuple[pl.DataFrame, str, set[str]]:
    """Each country's offset from the scenario table, checked against its report; the
    table's SHA-256; and the sources that gave offsets."""
    hint = "run `climate-diary cckp-cmip6`"
    table_path, report_path = data_dir / PROJECTIONS, data_dir / PROJECTIONS_REPORT
    try:
        expected = json.loads(report_path.read_text("utf-8"))["outputs"][PROJECTIONS]
        matches = table_path.is_file() and _sha256(table_path) == expected
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise RunFailed(f"{report_path} is missing or unreadable; {hint}") from error
    if not matches:
        raise RunFailed(f"{table_path} is missing or does not match {report_path}; {hint}")
    offsets = (
        pl.read_parquet(table_path)
        .select("country", "offset", "offset_source", "offset_years")
        .unique()
        .sort("country")
    )
    if offsets["country"].is_duplicated().any():
        raise RunFailed(f"{table_path}: a country has more than one offset")
    return offsets, expected, set(offsets["offset_source"])


def _era5_credit(data_dir: Path) -> str:
    path = data_dir / f"{ERA5_SOURCE}-report.json"
    try:
        return str(json.loads(path.read_text("utf-8"))["credit"])
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise RunFailed(f"{path} is missing or unreadable; ERA5 gave offsets") from error


# --- summaries, cached -----------------------------------------------------------------


class Summaries:
    """Summaries of the yearly files: from the cache when its record matches the file,
    else read from the local file or downloaded, summarised and deleted."""

    def __init__(
        self,
        cache_dir: Path | None,
        offline: bool,
        boundaries_path: Path,
        boundaries_sha: str,
        log: Callable[[str], None],
    ) -> None:
        self.cache = Path(cache_dir) / CACHE_FOLDER if cache_dir is not None else None
        self.offline = offline
        self.boundaries_path = boundaries_path
        self.boundaries_sha = boundaries_sha
        self.log = log
        self.cells: CountryCells | None = None
        self.coords: Coordinates | None = None
        self.grid: CellGrid | None = None
        self.records: list[dict[str, object]] = []

    def _record_path(self, file: YearlyFile) -> tuple[Path, Path]:
        assert self.cache is not None
        return self.cache / f"{file.folder}.json", self.cache / f"{file.folder}.parquet"

    def _cached(self, file: YearlyFile) -> tuple[Summary, dict[str, object]] | None:
        if self.cache is None or file.etag is None:
            return None
        record_path, table_path = self._record_path(file)
        try:
            record = json.loads(record_path.read_text("utf-8"))
            current = (
                record["key"] == file.key
                and record["size"] == file.size
                and record["etag"] == file.etag
                and record["boundaries"] == self.boundaries_sha
                and record["method"] == SUMMARY_METHOD
                and all(k in record for k in ("sha256", "coordinates", "missing_share"))
                and _sha256(table_path) == record["summary_sha256"]
            )
        except OSError, ValueError, KeyError, TypeError:
            return None
        if not current:
            return None
        table = pl.read_parquet(table_path)
        countries = tuple(c for c in table.columns if c not in ("year", "global"))
        summary = Summary(
            years=table["year"].to_numpy().astype(np.int64),
            global_mean=table["global"].to_numpy().astype(np.float64),
            countries=countries,
            country_means=table.select(countries).to_numpy().T.astype(np.float64)
            if countries
            else np.empty((0, table.height)),
        )
        return summary, record

    def _store(self, file: YearlyFile, summary: Summary, record: dict[str, object]) -> None:
        assert self.cache is not None
        self.cache.mkdir(parents=True, exist_ok=True)
        record_path, table_path = self._record_path(file)
        record_path.unlink(missing_ok=True)
        table = pl.DataFrame(
            {"year": summary.years, "global": summary.global_mean}
            | {c: summary.country_means[i] for i, c in enumerate(summary.countries)}
        )
        staged = table_path.with_name(f".{table_path.name}.part")
        table.write_parquet(staged)
        os.replace(staged, table_path)
        record = {**record, "summary_sha256": _sha256(table_path)}
        staged = record_path.with_name(f".{record_path.name}.part")
        staged.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
        os.replace(staged, record_path)

    def _country_cells(self, coords: Coordinates) -> CountryCells:
        if self.coords is None:
            grid = grid_of(coords)
            self.log("Computing every country's grid cells (once per run)...")
            weights = {
                country.iso3: cell_weights(country.geometry, grid)
                for country in read_boundaries(self.boundaries_path)
            }
            self.coords = coords
            self.grid = grid
            self.cells = CountryCells.of(weights, len(coords.longitude))
        elif not coords.same_as(self.coords):
            raise GridError("the grid differs from the first file's")
        assert self.cells is not None
        return self.cells

    def _read(self, file: YearlyFile, path: Path) -> tuple[Summary, dict[str, object]]:
        header, coords = coordinates(path)
        cells = self._country_cells(coords)
        assert self.grid is not None
        summary, share = summarise(path, header, self.grid, cells)
        record: dict[str, object] = {
            "key": file.key,
            "size": file.size,
            "etag": file.etag,
            "sha256": _sha256(path),
            "boundaries": self.boundaries_sha,
            "method": SUMMARY_METHOD,
            "coordinates": _coordinates_digest(coords),
            "missing_share": round(share, 6),
            "downloaded_at": datetime.now(UTC).isoformat(timespec="seconds") if file.url else None,
        }
        return summary, record

    def get(self, file: YearlyFile) -> Summary:
        found = self._cached(file)
        cached = found is not None
        if found is None:
            if file.path is not None:
                found = self._read(file, file.path)
            elif self.cache is None:
                raise ValueError("cache_dir is needed unless a local folder is given")
            elif self.offline:
                raise RunFailed(f"{file.key}: no cached summary (run without --offline)")
            else:
                found = self._download(file)
                self._store(file, *found)
        summary, record = found
        self.records.append(
            {
                "key": file.key,
                "size": file.size,
                "etag": file.etag,
                "sha256": record["sha256"],
                "missing_share": record["missing_share"],
                "from_cache": cached,
                "downloaded_at": record.get("downloaded_at"),
                "coordinates": record["coordinates"],
            }
        )
        return summary

    def _download(self, file: YearlyFile) -> tuple[Summary, dict[str, object]]:
        assert self.cache is not None and file.url is not None
        folder = self.cache / "download"
        self.log(f"Downloading {file.name} ({file.size / 1e6:,.0f} MB)...")
        try:
            info = fetch_file(file.url, folder, file.name, max_bytes=MAX_FILE_BYTES)
            if info.size != file.size:
                raise RunFailed(f"{file.key}: {info.size} bytes, the listing says {file.size}")
            etag = (info.etag or "").strip('"') or None
            if etag and file.etag and etag != file.etag:
                raise RunFailed(f"{file.key} changed since it was listed; run again")
            return self._read(file, info.path)
        finally:
            # Large files are never kept, whatever happened; nor what a killed run left.
            (folder / file.name).unlink(missing_ok=True)
            (folder / f"{file.name}.json").unlink(missing_ok=True)
            for partial in folder.glob(".*.part"):
                partial.unlink(missing_ok=True)


# --- the run ---------------------------------------------------------------------------


def _files(
    files_dir: Path | None,
    cache_dir: Path | None,
    offline: bool,
    scenarios: tuple[str, ...],
    log: Callable[[str], None],
) -> tuple[list[YearlyFile], dict[str, str], list[str]]:
    """The files to read, the models left out with the reason, and the model run folders
    asked for that have no yearly file. Offline, the last listing kept in the cache."""
    listing = Path(cache_dir) / CACHE_FOLDER / LISTING if cache_dir is not None else None
    if files_dir is not None:
        found = local_files(files_dir)
        folders = sorted(p.name for p in Path(files_dir).iterdir() if p.is_dir())
    elif offline:
        try:
            kept = json.loads(listing.read_text("utf-8")) if listing else None
            folders = list(kept["folders"])
            found = [YearlyFile(**f) for f in kept["files"]]
        except (OSError, ValueError, KeyError, TypeError) as error:
            raise RunFailed("no listing of the bucket in the cache; run without --offline") from (
                error
            )
    else:
        folders = bucket_folders()
        wanted = [f for f in folders if _wanted(f, scenarios)]
        log(f"Listing {len(wanted)} model runs in CCKP's bucket...")
        found = [f for f in (bucket_file(folder) for folder in wanted) if f is not None]
        if listing is not None:
            listing.parent.mkdir(parents=True, exist_ok=True)
            kept = {"folders": folders, "files": [asdict(f) for f in found]}
            listing.write_text(json.dumps(kept, indent=2) + "\n", encoding="utf-8")
    wanted = [f for f in folders if _wanted(f, scenarios)]
    found = [f for f in found if f.folder in wanted]
    runs, left_out = chosen_runs([f.folder for f in found], scenarios)
    by_run = {(f.model, f.experiment): f for f in found}
    have = {f.folder for f in found}
    return [by_run[run] for run in runs], left_out, [f for f in wanted if f not in have]


def _wanted(folder: str, scenarios: tuple[str, ...]) -> bool:
    match = FOLDER.fullmatch(folder)
    return match is not None and match["experiment"] in (HISTORICAL, *scenarios)


def _write(data_dir: Path, table: pl.DataFrame, report: dict[str, object]) -> dict[str, object]:
    """The report is removed first and written last, with the SHA-256 of the table."""
    table_path, report_path = data_dir / OUTPUT, data_dir / REPORT
    staged_table = data_dir / f".{OUTPUT}.part"
    staged_report = data_dir / f".{REPORT}.part"
    try:
        table.write_parquet(staged_table)
        report = {**report, "outputs": {OUTPUT: _sha256(staged_table)}}
        text = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
        staged_report.write_text(text, encoding="utf-8")
        report_path.unlink(missing_ok=True)
        os.replace(staged_table, table_path)
        os.replace(staged_report, report_path)
    finally:
        staged_table.unlink(missing_ok=True)
        staged_report.unlink(missing_ok=True)
    return report


def run(
    *,
    data_dir: Path,
    cache_dir: Path | None = None,
    files_dir: Path | None = None,
    offline: bool = False,
    scenarios: tuple[str, ...] = SCENARIOS,
    log: Callable[[str], None] = lambda _: None,
) -> dict[str, object]:
    """Write `cckp_cmip6-warming-levels.parquet` and its report into `data_dir`, from its
    boundary file and scenario table and CCKP's yearly grids.

    Raises DownloadError, RunFailed or OSError; the outputs are then unchanged.
    """
    started = time.monotonic()
    data_dir = Path(data_dir)
    scenarios = tuple(dict.fromkeys(scenarios))  # each once, in the order given
    unknown = set(scenarios) - set(SCENARIOS)
    if unknown or not scenarios:
        raise RunFailed(f"scenarios must be among {', '.join(SCENARIOS)}")
    try:
        boundaries_path, boundaries_sha = era5_run._boundaries(data_dir)
    except era5_run.RunFailed as error:
        raise RunFailed(str(error)) from error
    offsets, projections_sha, offset_sources = _offsets(data_dir)
    files, left_out, without_file = _files(files_dir, cache_dir, offline, scenarios, log)
    if not files:
        raise RunFailed("no model has a historical run and one of the scenarios asked for")

    summaries = Summaries(cache_dir, offline, boundaries_path, boundaries_sha, log)
    read: dict[tuple[str, str], Summary] = {}
    missing: dict[tuple[str, str], object] = {}
    for number, file in enumerate(files, start=1):
        log(f"[{number}/{len(files)}] {file.folder}")
        run_ = file.model, file.experiment
        try:
            read[run_] = summaries.get(file)
            # Check the years and the missing cells now, not after every download.
            if file.experiment == HISTORICAL:
                baseline_index(read[run_].years)
            else:
                joined(read[file.model, HISTORICAL], read[run_])
        except (GridError, ValueError) as error:
            raise RunFailed(f"{file.key}: {error}") from error
        missing[run_] = summaries.records[-1]["missing_share"]
        if missing[run_] != missing[file.model, HISTORICAL]:
            raise RunFailed(
                f"{file.key}: missing cells cover {missing[run_]} of the Earth, the "
                f"historical run's {missing[file.model, HISTORICAL]}"
            )
    if len({r["coordinates"] for r in summaries.records}) != 1:
        raise RunFailed("the files are not all on the same grid")

    countries = next(iter(read.values())).countries
    if any(s.countries != countries for s in read.values()):
        raise RunFailed("the summaries do not all have the same countries")
    models = sorted({model for model, _ in read})
    crossings: list[dict[str, object]] = []
    per_level: dict[float, dict[str, np.ndarray]] = defaultdict(dict)
    for model in models:
        by_level: dict[float, list[np.ndarray]] = defaultdict(list)
        for scenario in scenarios:
            if (model, scenario) not in read:
                continue
            try:
                series = joined(read[model, HISTORICAL], read[model, scenario])
                found, changes = model_run(series, LEVELS)
            except ValueError as error:
                raise RunFailed(f"{model} {scenario}: {error}") from error
            crossings += [
                {
                    "model": model,
                    "scenario": scenario,
                    "level": c.level,
                    "first_year": c.first_year,
                    "last_year": c.last_year,
                    "global_change": round(c.global_change, 3),
                }
                for c in found
            ]
            for level, change in changes.items():
                by_level[level].append(change)
        for level, changes_ in by_level.items():
            per_level[level][model] = pooled(changes_)

    offset_of = {row["country"]: row for row in offsets.iter_rows(named=True)}
    rows: list[dict[str, object]] = []
    too_few: dict[str, dict[str, int]] = defaultdict(dict)
    for index, country in enumerate(countries):
        if country not in offset_of:
            continue
        offset = offset_of[country]
        for level in LEVELS:
            names = sorted(per_level.get(level, {}))
            values = np.array([per_level[level][m][index] for m in names])
            result = across_models(values) if names else None
            if result is None:
                too_few[country][str(level)] = int(np.isfinite(values).sum())
                continue
            percentiles, count = result
            behind = [m for m, v in zip(names, values, strict=True) if np.isfinite(v)]
            for name, change in percentiles.items():
                rows.append(
                    {
                        "source": SOURCE,
                        "country": country,
                        "measurement": MEASUREMENT,
                        "level": level,
                        "percentile": name,
                        "value": change + offset["offset"],
                        "unit": UNIT,
                        "cckp_anomaly": change,
                        "offset": offset["offset"],
                        "offset_source": offset["offset_source"],
                        "offset_years": offset["offset_years"],
                        "model_count": count,
                        "models": behind,
                    }
                )
    if not rows:
        raise RunFailed("no country has a value at any level")
    table = pl.DataFrame(rows, schema=SCHEMA).sort(
        "country", "level", pl.col("percentile").replace_strict({"p10": 0, "median": 1, "p90": 2})
    )

    dates = [str(r["downloaded_at"])[:10] for r in summaries.records if r["downloaded_at"]]
    accessed = f"accessed {min(dates)}" if dates else "access date not recorded"
    credit = f"{CREDIT.format(accessed=accessed)} {LEVELS_NOTE}"
    citation = CITATION
    used = set(table["offset_source"])
    if ERA5_SOURCE in used:
        credit = f"{credit} Re-base of some countries: {_era5_credit(data_dir)}"
        citation = f"{CITATION}; {ERA5_CITATION}"

    reached = {
        str(level): {
            "models": len(per_level.get(level, {})),
            "by_scenario": {
                s: sum(1 for c in crossings if c["level"] == level and c["scenario"] == s)
                for s in scenarios
            },
        }
        for level in LEVELS
    }
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "credit": credit,
        "citation": citation,
        "measurement": MEASUREMENT,
        "method": {
            "levels": list(LEVELS),
            "observed_warming_to_1995_2014": OBSERVED_WARMING,
            "model_baseline": list(BASELINE),
            "window_years": WINDOW_YEARS,
            "min_models": MIN_MODELS,
            "scenarios": list(scenarios),
            "percentiles": "numpy.percentile, linear",
        },
        "inputs": {
            era5_run.BOUNDARIES: boundaries_sha,
            PROJECTIONS: projections_sha,
        },
        "offset_sources_in_scenario_table": sorted(offset_sources),
        "files": summaries.records,
        "models": models,
        "models_left_out": [{"model": m, "reason": r} for m, r in sorted(left_out.items())],
        "folders_without_yearly_file": without_file,
        "levels_reached": reached,
        "crossings": crossings,
        "rows": table.height,
        "countries": table["country"].n_unique(),
        "countries_without_value": [
            {"country": c, "reason": NO_OFFSET} for c in countries if c not in offset_of
        ]
        + [
            {"country": c, "reason": TOO_FEW_MODELS, "models_by_level": levels}
            for c, levels in sorted(too_few.items())
        ],
        "scenario_countries_without_cells": sorted(set(offset_of) - set(countries)),
        "seconds": round(time.monotonic() - started, 1),
    }
    return _write(data_dir, table, report)
