"""Parse the fixed-width GHCN-Monthly files into station-years and stations.

The layout is in the GHCN-M readme; the rules on which months count are in
docs/design/ghcnm.md. A file with any line that does not fit is rejected whole.
"""

import json
from importlib.resources import files

import polars as pl

from climate_diary.measurements import load_measurements
from climate_diary.sources.ghcnm import SOURCE
from climate_diary.station_tables import OBSERVATIONS_SCHEMA, STATIONS_SCHEMA

ELEMENT = "TAVG"
MISSING = -9999
MONTHS = 12
FLAGS_AT, FLAGS_WIDTH, MONTH_WIDTH = 24, 3, 8
# Quality control flags a value may carry and still count: none, or `A`, adjusted by the
# alternative method.
ACCEPTED_QUALITY = (" ", "A")
ESTIMATED = "E"  # measurement flag of the QFE files: filled in from neighbours

# One month: value (5), measurement flag, quality flag, source flag.
_MONTH = r"[ 0-9-]{5}[ a-iE][ A-Z][ -~]"
DATA_LINE = rf"^[A-Za-z0-9_-]{{11}}[0-9]{{4}}{ELEMENT}(?:{_MONTH}){{{MONTHS}}}$"
# ID, latitude, longitude, elevation, name; some lines add a character after the name.
INVENTORY_LINE = r"^[A-Za-z0-9_-]{11} [ 0-9.-]{8} [ 0-9.-]{9} [ 0-9.-]{6} [ -~]{30}[ -~]?$"
MISSING_ELEVATIONS = (-999.0, 9999.0)  # the readme says -999.0, the file writes 9999.0


class FileError(Exception):
    """A GHCN-Monthly file does not have the layout it should; none of it is used."""


def load_ghcnm_measurements() -> dict[str, str]:
    """GHCN-M element to measurement ID, from `measurements.json` next to this module."""
    return json.loads(files(__package__).joinpath("measurements.json").read_text("utf-8"))


def load_excluded_stations() -> dict[str, str]:
    """Stations whose values are not written, with what each is (docs/design/ghcnm.md)."""
    return json.loads(files(__package__).joinpath("excluded_stations.json").read_text("utf-8"))


def _lines(data: bytes, what: str, pattern: str) -> pl.DataFrame:
    """The lines of a file as a one-column table, each checked against `pattern`."""
    if not data:
        raise FileError(f"the {what} is empty")
    if not data.endswith(b"\n"):
        raise FileError(f"the {what} does not end with a line break: it may be cut off")
    try:
        text = data.decode("ascii")
    except UnicodeDecodeError as error:
        raise FileError(f"the {what} is not ASCII (byte {error.start:,})") from None
    table = pl.DataFrame({"line": pl.Series(text[:-1].split("\n"), dtype=pl.String)})
    bad = table.with_row_index("number", offset=1).filter(~pl.col("line").str.contains(pattern))
    if bad.height:
        number, line = bad.row(0)
        raise FileError(f"{what}, line {number}: unexpected layout: {line[:120]!r}")
    return table


def _number(start: int, width: int, dtype: pl.DataType) -> pl.Expr:
    return pl.col("line").str.slice(start, width).str.strip_chars(" ").cast(dtype, strict=True)


def parse_inventory(data: bytes) -> pl.DataFrame:
    """The station list (`.inv`) as the common stations table."""
    lines = _lines(data, "station list", INVENTORY_LINE)
    try:
        stations = lines.select(
            pl.lit(SOURCE).alias("source"),
            pl.col("line").str.slice(0, 11).alias("station"),
            pl.col("line").str.slice(38, 30).str.strip_chars(" ").alias("name"),
            _number(12, 8, pl.Float64).alias("latitude"),
            _number(21, 9, pl.Float64).alias("longitude"),
            _number(31, 6, pl.Float64).alias("elevation"),
        )
    except pl.exceptions.PolarsError as error:
        raise FileError(f"station list: a number cannot be read: {error}") from None
    stations = stations.with_columns(
        pl.when(pl.col("elevation").is_in(MISSING_ELEVATIONS))
        .then(None)
        .otherwise(pl.col("elevation"))
        .alias("elevation")
    )
    inside = pl.col("latitude").is_between(-90, 90) & pl.col("longitude").is_between(-180, 180)
    outside = stations.filter(~inside)
    if outside.height:
        raise FileError(f"station list: coordinates out of range for {outside['station'][0]}")
    twice = stations.filter(pl.col("station").is_duplicated())
    if twice.height:
        raise FileError(f"station list: {twice['station'][0]} is listed twice")
    return stations.cast(STATIONS_SCHEMA).sort("station")


def parse_data(data: bytes) -> tuple[pl.DataFrame, dict[str, object]]:
    """The data file (`.dat`) as annual observations, and counts for the report.

    A station-year gives a row only when all twelve months count.
    """
    lines = _lines(data, "data file", DATA_LINE)
    flags = [FLAGS_AT + MONTH_WIDTH * month for month in range(MONTHS)]
    try:
        years = lines.select(
            pl.col("line").str.slice(0, 11).alias("station"),
            _number(11, 4, pl.Int16).alias("year"),
            *(_number(at - 5, 5, pl.Int32).alias(f"value{m}") for m, at in enumerate(flags)),
            *(pl.col("line").str.slice(at, 1).alias(f"measured{m}") for m, at in enumerate(flags)),
            *(
                pl.col("line").str.slice(at + 1, 1).alias(f"quality{m}")
                for m, at in enumerate(flags)
            ),
            *(pl.col("line").str.slice(at + 2, 1).alias(f"from{m}") for m, at in enumerate(flags)),
            pl.concat_str([pl.col("line").str.slice(at, FLAGS_WIDTH) for at in flags]).alias(
                "attributes"
            ),
        )
    except pl.exceptions.PolarsError as error:
        raise FileError(f"data file: a number cannot be read: {error}") from None
    twice = years.filter(pl.struct("station", "year").is_duplicated())
    if twice.height:
        raise FileError(f"data file: {twice['station'][0]} has {twice['year'][0]} twice")

    present = [pl.col(f"value{m}") != MISSING for m in range(MONTHS)]
    accepted = [
        pl.col(f"quality{m}").is_in(ACCEPTED_QUALITY) & (pl.col(f"measured{m}") != ESTIMATED)
        for m in range(MONTHS)
    ]
    counted = [p & a for p, a in zip(present, accepted, strict=True)]
    quality = pl.concat([years.select(pl.col(f"quality{m}").alias("flag")) for m in range(MONTHS)])[
        "flag"
    ]
    measured = pl.concat(
        [
            years.filter(present[m]).select(pl.col(f"measured{m}").alias("flag"))
            for m in range(MONTHS)
        ]
    )["flag"]
    counts: dict[str, object] = {
        "station_years": years.height,
        "stations": years["station"].unique().sort().to_list(),
        "months": {
            "values": sum(years.select(p.sum()).item() for p in present),
            "quality_flags": _flag_counts(quality),
            "measurement_flags": _flag_counts(measured),
            "flagged_with_a_value": sum(
                years.select((p & ~a).sum()).item() for p, a in zip(present, accepted, strict=True)
            ),
        },
    }

    code = ELEMENT
    measurement = load_ghcnm_measurements()[code]
    same_source = pl.all_horizontal(pl.col(f"from{m}") == pl.col("from0") for m in range(MONTHS))
    observations = (
        years.filter(pl.all_horizontal(counted))
        .select(
            pl.lit(SOURCE).alias("source"),
            "station",
            "year",
            pl.lit(measurement).alias("measurement"),
            pl.lit(code).alias("source_measurement"),
            # The twelve months weighted equally; they are in hundredths of a degree.
            (pl.sum_horizontal(f"value{m}" for m in range(MONTHS)) / (MONTHS * 100)).alias("value"),
            pl.lit(load_measurements()[measurement].unit).alias("unit"),
            pl.lit(None, dtype=pl.String).alias("measurement_flag"),
            pl.when(same_source & (pl.col("from0") != " "))
            .then(pl.col("from0"))
            .alias("source_flag"),
            pl.lit(None, dtype=pl.Int8).alias("extreme_month"),
            pl.lit(None, dtype=pl.Int8).alias("extreme_day"),
            pl.lit(None, dtype=pl.Boolean).alias("extreme_repeated"),
            "attributes",
        )
        .cast(OBSERVATIONS_SCHEMA)
        .sort("station", "year")
    )
    return observations, counts


def _flag_counts(flags: pl.Series) -> dict[str, int]:
    """How often each non-blank flag occurs."""
    counted = flags.filter(flags != " ").value_counts().sort("flag")
    return dict(counted.iter_rows())
