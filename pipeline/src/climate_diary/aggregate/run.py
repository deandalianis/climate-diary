"""Read the checked station tables, compute every country's yearly series and write them."""

import dataclasses
import hashlib
import json
import os
import time
from collections import Counter
from pathlib import Path

import polars as pl
import shapely

from climate_diary.aggregate.grid import Grid, country_boxes, place_stations
from climate_diary.aggregate.method import AggregateError, Method, load_method
from climate_diary.aggregate.series import ROW_SCHEMA, country_series
from climate_diary.aggregate.world import region_series, world_series
from climate_diary.assign.boundaries import area_km2, read_boundaries
from climate_diary.country_series import WORLD
from climate_diary.headline import SHOWN_YEARS_FOR_A_PAGE
from climate_diary.measurements import load_measurements
from climate_diary.quality.rules import USED
from climate_diary.regions import load_regions
from climate_diary.sources.gsoy import SOURCE
from climate_diary.sources.gsoy.season import AT_LIMIT
from climate_diary.sources.gsoy.season import MEASUREMENT as FROST_FREE_SEASON

TABLE = "{source}-country-yearly.parquet"
REPORT = "{source}-country-yearly-report.json"
STATIONS_REPORT = "stations-report.json"
INVENTORY = "stations.parquet"
BOUNDARIES = "boundaries.geojson"
RATIO_UNIT = "% of normal"

TABLE_SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "country": pl.String,
        "measurement": pl.String,
        "year": pl.Int16,
        "value": pl.Float64,
        "unit": pl.String,
        "anomaly": pl.Float64,
        "anomaly_unit": pl.String,
        **{
            name: ROW_SCHEMA[name]
            for name in ROW_SCHEMA.names()
            if name not in ("year", "value", "anomaly")
        },
    }
)


def _sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _report(path: Path, command: str) -> dict[str, object]:
    try:
        return json.loads(path.read_text("utf-8"))
    except (OSError, ValueError) as error:
        raise AggregateError(f"{path} is missing or cannot be read; run `{command}`") from error


def _check(path: Path, expected: object, report: Path, command: str) -> str:
    if not path.is_file() or _sha256(path) != expected:
        raise AggregateError(f"{path} is missing or does not match {report}; run `{command}`")
    return str(expected)


def check_inputs(data_dir: Path, source: str) -> dict[str, object]:
    """The quality table, the inventory and the boundary file, each checked against the
    SHA-256 its run report gives, and all from the same source run."""
    quality_report_path = data_dir / f"{source}-quality-report.json"
    stations_report_path = data_dir / STATIONS_REPORT
    quality_report = _report(quality_report_path, "climate-diary quality")
    stations_report = _report(stations_report_path, "climate-diary assign")
    quality_name = f"{source}-quality.parquet"
    try:
        files = {
            quality_name: _check(
                data_dir / quality_name,
                quality_report["outputs"][quality_name],
                quality_report_path,
                "climate-diary quality",
            ),
            **{
                name: _check(
                    data_dir / name,
                    stations_report["outputs"][name],
                    stations_report_path,
                    "climate-diary assign",
                )
                for name in (INVENTORY, BOUNDARIES)
            },
        }
        observations = quality_report["input"]["sha256"]
        assigned = stations_report["inputs"]
        if source not in assigned:
            raise AggregateError(
                f"{INVENTORY} has no {source} stations; run `climate-diary assign` again"
            )
        assigned_from = assigned[source]["files"][f"{source}-observations.parquet"]
        status = quality_report["input"]["status"]
    except (KeyError, TypeError) as error:
        raise AggregateError(f"a run report in {data_dir} has an unexpected layout") from error
    if observations != assigned_from:
        raise AggregateError(
            f"{quality_name} and {INVENTORY} come from different `climate-diary {source}` runs; "
            "run `climate-diary quality` and `climate-diary assign` again"
        )
    return {"files": files, "observations": observations, "status": status}


def _used_values(data_dir: Path, source: str, method: Method) -> pl.DataFrame:
    """Every used value of a combined measurement, with its station's country and place."""
    inventory = pl.read_parquet(
        data_dir / INVENTORY, columns=["source", "station", "latitude", "longitude", "country_iso3"]
    ).filter((pl.col("source") == source) & pl.col("country_iso3").is_not_null())
    return (
        pl.scan_parquet(data_dir / f"{source}-quality.parquet")
        .filter(
            (pl.col("quality") == USED) & pl.col("measurement").is_in(list(method.measurements))
        )
        .select(
            "station",
            "year",
            "measurement",
            "value",
            at_limit=pl.col("measurement_flag").eq(AT_LIMIT).fill_null(False),
        )
        .join(inventory.lazy().drop("source"), on="station", how="inner")
        .collect()
    )


def aggregate(
    values: pl.DataFrame, geometries: dict[str, object], method: Method, source: str
) -> tuple[pl.DataFrame, dict[str, dict[str, object]]]:
    """Every country's series for every combined measurement, the series of the world and its
    regions made from them (`world_series`, `region_series`), and counts for the report.

    `values` has columns station, year, measurement, value, at_limit (for the frost-free
    season), latitude, longitude and country_iso3; `geometries` maps each ISO alpha-3 code to
    its boundary.
    """
    grid = Grid(method.box_degrees)
    units = load_measurements()
    tables: list[pl.DataFrame] = []
    counts: dict[str, Counter[str]] = {m: Counter() for m in method.measurements}
    left_out: dict[str, Counter[str]] = {m: Counter() for m in method.measurements}
    rounds: dict[str, int] = dict.fromkeys(method.measurements, 0)
    not_settled: dict[str, list[str]] = {m: [] for m in method.measurements}
    for (country,), in_country in values.sort("country_iso3").group_by(
        "country_iso3", maintain_order=True
    ):
        if country not in geometries:
            raise AggregateError(f"{country} has stations but no boundary")
        boxes = country_boxes(geometries[country], grid)
        small = boxes.area_km2 <= method.small_country_km2
        places = in_country.select("station", "latitude", "longitude").unique("station")
        placed = places.with_columns(
            box=pl.Series(
                place_stations(
                    places["latitude"].to_numpy(), places["longitude"].to_numpy(), boxes, grid
                ),
                dtype=pl.Int32,
            )
        ).select("station", "box")
        with_box = in_country.join(placed, on="station")
        for (measurement,), part in with_box.group_by("measurement", maintain_order=True):
            kind = method.measurements[measurement]
            columns = ["station", "year", "value", "box"]
            if measurement == FROST_FREE_SEASON:
                columns.append("at_limit")
            rows, info = country_series(
                part.select(columns),
                kind=kind,
                box_weights=boxes.weights,
                small=small,
                method=method,
                never_below_zero=measurement in method.never_below_zero,
            )
            unit = units[measurement].unit
            tables.append(
                rows.with_columns(
                    source=pl.lit(source),
                    country=pl.lit(country),
                    measurement=pl.lit(measurement),
                    unit=pl.lit(unit),
                    anomaly_unit=pl.lit(RATIO_UNIT if kind == "ratio" else unit),
                ).select(TABLE_SCHEMA.names())
            )
            shown = int(rows["shown"].sum())
            counts[measurement].update(
                countries=1,
                country_years=rows.height,
                shown=shown,
                records=int(info["records"]),
                **{"countries_with_30_shown_years": int(shown >= SHOWN_YEARS_FOR_A_PAGE)},
            )
            left_out[measurement].update(info["left_out"])
            if info.get("not_settled"):
                not_settled[measurement].append(country)
            rounds[measurement] = max(rounds[measurement], int(info["rounds"]))
    countries = (
        pl.concat(tables).cast(TABLE_SCHEMA) if tables else pl.DataFrame(schema=TABLE_SCHEMA)
    )
    land_km2 = {
        code: area_km2(shapely.orient_polygons(geometry)) for code, geometry in geometries.items()
    }
    world = world_series(countries, land_km2, method)
    regions = region_series(countries, land_km2, method)
    table = pl.concat([countries, world, regions]).sort("country", "measurement", "year")
    summary = {
        measurement: {
            "countries": counts[measurement]["countries"],
            "country_years": counts[measurement]["country_years"],
            "shown": counts[measurement]["shown"],
            "countries_with_30_shown_years": counts[measurement]["countries_with_30_shown_years"],
            "records": counts[measurement]["records"],
            "records_left_out": dict(sorted(left_out[measurement].items())),
            "most_fitting_rounds": rounds[measurement],
            "normals_not_settled": not_settled[measurement],
            # None where a gridded source gives the world's series (world-series.md)
            "world_shown_years": None
            if measurement in method.world_from_gridded
            else int(world.filter((pl.col("measurement") == measurement) & pl.col("shown")).height),
            "regions_with_30_shown_years": None
            if measurement in method.world_from_gridded
            else regions.filter((pl.col("measurement") == measurement) & pl.col("shown"))
            .group_by("country")
            .len()
            .filter(pl.col("len") >= SHOWN_YEARS_FOR_A_PAGE)["country"]
            .sort()
            .to_list(),
        }
        for measurement in method.measurements
    }
    return table, summary


def run(data_dir: Path, *, source: str = SOURCE) -> dict[str, object]:
    """Write `<source>-country-yearly.parquet` and its report into `data_dir`.

    Raises AggregateError or OSError; the outputs are then unchanged. The report is
    removed first and written last, with the table's SHA-256.
    """
    started = time.monotonic()
    data_dir = Path(data_dir)
    method = load_method()
    inputs = check_inputs(data_dir, source)
    values = _used_values(data_dir, source, method)
    if values.is_empty():
        raise AggregateError("no used value of a combined measurement has a country")
    geometries = {
        country.iso3: country.geometry for country in read_boundaries(data_dir / BOUNDARIES)
    }
    table, summary = aggregate(values, geometries, method, source)

    table_path = data_dir / TABLE.format(source=source)
    report_path = data_dir / REPORT.format(source=source)
    staged_table = data_dir / f".{table_path.name}.part"
    staged_report = data_dir / f".{report_path.name}.part"
    try:
        table.write_parquet(staged_table)
        report: dict[str, object] = {
            "source": source,
            "inputs": inputs,
            "method": {
                key: list(value) if isinstance(value, tuple) else value
                for key, value in dataclasses.asdict(method).items()
            },
            "rows": table.height,
            "shown": int(table["shown"].sum()),
            "countries": table.filter(~pl.col("country").is_in([WORLD, *load_regions()]))[
                "country"
            ].n_unique(),
            "measurements": summary,
            "seconds": round(time.monotonic() - started, 1),
            "outputs": {table_path.name: _sha256(staged_table)},
        }
        staged_report.write_text(
            json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
        report_path.unlink(missing_ok=True)
        os.replace(staged_table, table_path)
        os.replace(staged_report, report_path)
    finally:
        staged_table.unlink(missing_ok=True)
        staged_report.unlink(missing_ok=True)
    return report
