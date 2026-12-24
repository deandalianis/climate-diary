"""Read the GWIS burned area file: one row per first-level region and month, in hectares.

Anything that does not fit raises `FileError`, so a changed layout stops the run instead
of publishing part of the data.
"""

import io
import zipfile
import zlib

import polars as pl

from climate_diary.sources.gwis_burned_area import CSV_NAME

LAND_COVER = ("forest", "savannas", "shrublands_grasslands", "croplands", "other")
SCHEMA = pl.Schema(
    {
        "year": pl.Int32,
        "month": pl.Int32,
        "gid_0": pl.String,
        "country": pl.String,
        "gid_1": pl.String,
        "region": pl.String,
        **dict.fromkeys(LAND_COVER, pl.Float64),
    }
)
MAX_CSV_BYTES = 300 * 1024 * 1024  # the file of 2026 has 66 MB
# A MODIS pixel in hectares: the sinusoidal grid has 2400 to a tile of 1,111,950.52 m
PIXEL_HA = (1_111_950.5196666666 / 2400) ** 2 / 10_000
SMALLEST_HA = 21.0  # just below a pixel; a smaller area above 0 is in another unit
HELD_MONTH_SHARE = 0.5  # of a calendar month's lowest world total: below, a month is not done


class FileError(Exception):
    """A file that cannot be read completely."""


def unzip(data: bytes) -> bytes:
    """The CSV of the zip, which must hold nothing else."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            names = archive.namelist()
            if names != [CSV_NAME]:
                raise FileError(f"the zip holds {str(names)[:200]}, not only {CSV_NAME}")
            with archive.open(CSV_NAME) as file:
                text = file.read(MAX_CSV_BYTES + 1)  # checks the CRC once it is all read
    except (zipfile.BadZipFile, zlib.error, EOFError, NotImplementedError, RuntimeError) as error:
        raise FileError(f"not a readable zip: {error}") from None
    if len(text) > MAX_CSV_BYTES:
        raise FileError(f"{CSV_NAME} is larger than {MAX_CSV_BYTES:,} bytes")
    return text


def _first(rows: pl.DataFrame) -> str:
    row = rows.row(0, named=True)
    return f"{row['gid_1']} {row['year']}-{row['month']:02}"


def parse(data: bytes) -> pl.DataFrame:
    """Every row of the CSV, with all its land cover classes added up in `total`.

    Every region has each month it could have exactly once: a month is there for all the
    regions or for none.
    """
    header = data[: data.find(b"\n")].decode("utf-8", "replace").strip().replace('"', "")
    if header != ",".join(SCHEMA):
        raise FileError(f"line 1: expected the header {','.join(SCHEMA)}, found {header[:200]!r}")
    if not data.endswith(b"\n"):
        raise FileError("the last line has no newline, so the file may be cut off")
    try:
        rows = pl.read_csv(data, schema=SCHEMA)
    except pl.exceptions.PolarsError as error:
        raise FileError(f"a row does not parse: {str(error)[:300]}") from None
    if rows.is_empty():
        raise FileError("no data rows")
    if any(rows[name].null_count() for name in SCHEMA):
        raise FileError("a row has an empty field or too few of them")
    bad = rows.filter(~pl.col("year").is_between(2000, 2100) | ~pl.col("month").is_between(1, 12))
    if not bad.is_empty():
        raise FileError(f"{_first(bad)} is not a month of the record")
    for name in LAND_COVER:
        value = pl.col(name)
        bad = rows.filter(~value.is_finite() | (value < 0) | ((value > 0) & (value < SMALLEST_HA)))
        if not bad.is_empty():
            raise FileError(
                f"{_first(bad)}: {name} {bad[name][0]} is neither 0 nor a pixel ({PIXEL_HA:.1f} "
                "ha) or more"
            )
    regions = rows.select("gid_0", "country", "gid_1", "region").unique()
    if regions["gid_1"].is_duplicated().any():
        raise FileError("a region belongs to two areas or has two names")
    if rows.select("gid_1", "year", "month").is_duplicated().any():
        raise FileError("a region has a month twice")
    short = rows.group_by("year", "month").len().filter(pl.col("len") != regions.height)
    if not short.is_empty():
        year, month, count = short.sort("year", "month").row(0)
        raise FileError(f"{year}-{month:02} has {count} of the {regions.height} regions")
    return rows.with_columns(total=pl.sum_horizontal(LAND_COVER))


def finished_years(rows: pl.DataFrame) -> tuple[list[int], list[int]]:
    """The complete years, and the newest one where it is unfinished: a month of it is not
    there, or burned less, all over the world, than half of that calendar month's lowest
    value in the years before (filled in with 0, or made for a part of the world)."""
    world = {
        (year, month): total
        for year, month, total in rows.group_by("year", "month").agg(pl.sum("total")).iter_rows()
    }
    first, last = min(world)[0], max(world)[0]
    for year in range(first, last):
        for month in range(1, 13):
            if not world.get((year, month)):
                raise FileError(f"{year}-{month:02} is missing or 0 all over the world")

    def finished(month: int) -> bool:
        total = world.get((last, month), 0.0)
        before = [world[year, month] for year in range(first, last)]
        return total > 0 and total >= HELD_MONTH_SHARE * min(before, default=0.0)

    years = list(range(first, last + 1))
    if all(finished(month) for month in range(1, 13)):
        return years, []
    return years[:-1], years[-1:]
