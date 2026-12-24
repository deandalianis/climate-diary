"""The Parquet tables of an output set, rounded as docs/design/published-outputs.md says."""

import json
from collections.abc import Iterator
from dataclasses import dataclass
from functools import cache
from importlib.resources import files
from pathlib import Path

import polars as pl

from climate_diary.publish import restricted
from climate_diary.publish.inputs import Inputs, PublishError

COUNTRY_SERIES_SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "country": pl.String,
        "measurement": pl.String,
        "year": pl.Int16,
        "value": pl.Float64,
        "unit": pl.String,
        "uncertainty": pl.Float64,
        "anomaly": pl.Float64,
        "anomaly_unit": pl.String,
        "anomaly_low": pl.Float64,
        "anomaly_high": pl.Float64,
        "normal": pl.Float64,
        "stations": pl.Int32,
        "boxes": pl.Int32,
        "boxes_ever": pl.Int32,
        "coverage": pl.Float64,
        "station_land_share": pl.Float64,
        "shown": pl.Boolean,
        "reason": pl.String,
    }
)
STATIONS_AT_ONCE = 5_000  # read together for the station-years tables
SERIES_KEY = ("country", "measurement", "source", "year")
# Fixed writer settings, so the same rows always give the same bytes.
PARQUET = {"compression": "zstd", "compression_level": 9, "statistics": True}


@dataclass(frozen=True)
class Precision:
    units: dict[str, int]
    columns: dict[str, int]  # columns rounded the same whatever the unit
    trend_extra: int

    def decimals(self, unit: str) -> int:
        try:
            return self.units[unit]
        except KeyError:
            raise PublishError(
                f"no rounding precision for the unit {unit!r}; add it to publish/precision.json"
            ) from None


@cache
def load_precision() -> Precision:
    raw = json.loads(files(__package__).joinpath("precision.json").read_text("utf-8"))
    return Precision(units=raw["units"], columns=raw["columns"], trend_extra=raw["trend_extra"])


def _no_negative_zero(expression: pl.Expr) -> pl.Expr:
    """-0.0 (a small negative value rounded) written as 0.0. Polars drops `+ 0.0`."""
    return pl.when(expression == 0).then(pl.lit(0.0)).otherwise(expression)


def round_by_unit(
    table: pl.DataFrame, columns: list[str], unit_column: str, extra: int = 0
) -> pl.DataFrame:
    """Round each column to the decimals of the unit in `unit_column` on its row."""
    precision = load_precision()
    columns = [name for name in columns if name in table.columns]
    if not columns or table.is_empty():
        return table
    for name in columns:
        if table.filter(pl.col(name).is_not_null() & pl.col(unit_column).is_null()).height:
            raise PublishError(f"{name} has values without a {unit_column}")
    units = table[unit_column].drop_nulls().unique().sort().to_list()
    decimals = {unit: precision.decimals(unit) + extra for unit in units}

    def rounded(name: str) -> pl.Expr:
        expression = pl.lit(None, dtype=pl.Float64)
        for unit, places in decimals.items():
            expression = (
                pl.when(pl.col(unit_column) == unit)
                .then(pl.col(name).round(places))
                .otherwise(expression)
            )
        return _no_negative_zero(expression).alias(name)

    return table.with_columns(rounded(name) for name in columns)


def country_series(inputs: Inputs) -> pl.DataFrame:
    """The station-derived yearly series and every source's own series, in one table."""
    parts = [
        pl.read_parquet(files["yearly"]).with_columns(uncertainty=pl.lit(None, dtype=pl.Float64))
        for files in inputs.stations.values()
    ]
    for source, path in inputs.series.items():
        if source in inputs.gridded:
            parts.append(_with_anomalies(path, inputs.gridded[source]["yearly"]))
        else:
            parts.append(pl.read_parquet(path).with_columns(shown=pl.lit(True)))
    table = pl.concat(
        [
            part.select(name for name in COUNTRY_SERIES_SCHEMA if name in part.columns)
            for part in parts
        ],
        how="diagonal_relaxed",
    )
    table = table.select(
        pl.col(name).cast(dtype) if name in table.columns else pl.lit(None, dtype=dtype).alias(name)
        for name, dtype in COUNTRY_SERIES_SCHEMA.items()
    )
    duplicated = table.select(SERIES_KEY).is_duplicated()
    if duplicated.any():
        row = table.filter(duplicated).row(0, named=True)
        raise PublishError(
            f"{row['source']} gives {row['measurement']} for {row['country']} in {row['year']} "
            "twice"
        )
    table = round_by_unit(table, ["value", "uncertainty", "normal"], "unit")
    table = round_by_unit(table, ["anomaly", "anomaly_low", "anomaly_high"], "anomaly_unit")
    return round_fixed(table).sort(*SERIES_KEY)


def _with_anomalies(series: Path, yearly: Path) -> pl.DataFrame:
    """A gridded source's country series with the anomalies, normals and `shown` of the
    yearly table the trends stage made from it, and the series' own uncertainty."""
    key = list(SERIES_KEY)
    own = pl.read_parquet(series)
    table = pl.read_parquet(yearly)
    joined = table.join(own.select(*key, "uncertainty"), on=key, how="inner")
    if not table.height == own.height == joined.height:
        raise PublishError(f"{yearly.name} does not hold the rows of {series.name}")
    return joined


def round_fixed(table: pl.DataFrame) -> pl.DataFrame:
    """Round the columns whose precision does not depend on a unit (coverage, r1, n_eff)."""
    columns = load_precision().columns
    return table.with_columns(
        _no_negative_zero(pl.col(name).round(places)).alias(name)
        for name, places in columns.items()
        if name in table.columns
    )


def _joined(paths: list[Path]) -> pl.DataFrame:
    return pl.concat([pl.read_parquet(path) for path in paths], how="diagonal_relaxed")


def decadal(paths: list[Path]) -> pl.DataFrame:
    """The decadal tables of the trends stage at `paths`, as one."""
    table = _joined(paths)
    table = round_by_unit(table, ["value"], "unit")
    table = round_by_unit(table, ["anomaly", "change"], "anomaly_unit")
    return table.sort("country", "measurement", "source", "kind", "first_year")


def trends(paths: list[Path]) -> pl.DataFrame:
    """The trend tables of the trends stage at `paths`, as one."""
    table = _joined(paths)
    extra = load_precision().trend_extra
    table = round_by_unit(
        table, ["rate", "rate_low", "rate_high", "theil_sen", "mean_anomaly"], "anomaly_unit", extra
    )
    return round_fixed(table).sort("country", "measurement", "source", "period")


def smoothed(paths: list[Path]) -> pl.DataFrame:
    """The smoothed lines of the trends stage at `paths`, as one table."""
    table = round_by_unit(_joined(paths), ["anomaly_smooth"], "anomaly_unit")
    return table.sort("country", "measurement", "source", "year")


def station_years(
    inputs: Inputs, source: str, stations_at_once: int = STATIONS_AT_ONCE
) -> Iterator[pl.DataFrame]:
    """Every value of a station source, with `restricted` (restricted.is_restricted), in
    parts of whole stations in the table's order. GSOY has 26 million values, and sorting
    them in one go would hold all of them twice."""
    scan = pl.scan_parquet(inputs.stations[source]["quality"])
    stations = scan.select(pl.col("station").unique().sort()).collect()["station"]
    if stations.is_empty():
        yield restricted.station_years(inputs, source).collect()
    for first in range(0, len(stations), stations_at_once):
        ids = stations[first : first + stations_at_once]
        part = restricted.station_years(inputs, source, stations=(ids[0], ids[-1])).collect()
        yield round_by_unit(part, ["value"], "unit").sort(
            "station", "year", "measurement", "source"
        )


def write_parquet(table: pl.DataFrame, path, metadata: dict[str, str] | None = None) -> None:
    """Write a table; `metadata` (its terms) goes into the file's key-value metadata."""
    table.write_parquet(path, **PARQUET, metadata=metadata or None)


def csv_bytes(table: pl.DataFrame) -> bytes:
    """A table as CSV (docs/design/data-downloads.md, "CSV tables"): a header row, UTF-8,
    `\\n` line ends, quotes only where needed, an empty field for a missing value, and
    numbers as rounded, never in exponent form."""
    return table.write_csv(null_value="", float_scientific=False).encode("utf-8")
