"""Which station values carry non-commercial supplier terms, and what is computed from them.

Values from suppliers whose terms forbid commercial use (ECA&D, HadISD, HISTALP, SACA&D,
and synoptic summaries of stations outside the United States) are published only in files
of their own (docs/design/methodology.md, "Station sources and
their terms"; docs/design/published-outputs.md, "Restricted values"). The suppliers and
their flags are in suppliers.json.
"""

import json
import re
from collections.abc import Iterable, Mapping
from functools import cache
from importlib.resources import files

import polars as pl

from climate_diary import regions as m49
from climate_diary.country_series import WORLD
from climate_diary.publish.inputs import Inputs, PublishError
from climate_diary.quality.rules import USED

US_STATION_PREFIX = "US"  # GHCN station IDs start with the FIPS code; US is the 50 states
MONTHS = 12
GHCNM_FLAG_WIDTH = 3  # measurement, quality and source flag of each month in `attributes`
SEASON_FLAGS = r";[^;]*;([^;]*)$"  # in the `attributes` of a frost-free season
BLANK_FLAGS = ["", " "]  # a value without a source flag, which no supplier needs to list
SERIES_KEY = ["source", "country", "measurement"]
EMPTY_KEYS = pl.Schema({"source": pl.String, "country": pl.String, "measurement": pl.String})


@cache
def suppliers() -> dict[str, list[dict[str, object]]]:
    """The suppliers of each station source, with their flags and terms."""
    return json.loads(files(__package__).joinpath("suppliers.json").read_text("utf-8"))


def _flags(source: str, where: str) -> list[str]:
    return sorted(
        flag
        for supplier in suppliers()[source]
        if supplier.get("restricted") == where
        for flag in supplier["flags"]
    )


def _source_flags(source: str) -> list[pl.Expr]:
    """The source flags of one value: GSOY gives one per value; GHCN-Monthly one per month,
    in `attributes`, and only where all twelve agree in `source_flag`."""
    if source == "gsoy":
        return [pl.col("source_flag")]
    if source == "ghcnm":
        return [
            pl.col("attributes").str.slice(GHCNM_FLAG_WIDTH * month + 2, 1)
            for month in range(MONTHS)
        ]
    raise PublishError(f"no rule says which {source} values carry supplier terms")


def _checked_columns(source: str, columns: Iterable[str]) -> None:
    """Whether suppliers.json knows this source and the table has the columns its flags
    live in."""
    if source not in suppliers():
        raise PublishError(f"suppliers.json does not name the suppliers of {source}")
    columns = set(columns)
    needed = {"station", "attributes"} | ({"source_flag"} if source == "gsoy" else set())
    if needed - columns:
        raise PublishError(
            f"the {source} quality table lacks {', '.join(sorted(needed - columns))}, "
            "needed to keep restricted values apart"
        )


def _season_from(listed: list[str]) -> pl.Expr:
    """True on a frost-free season of a station where any year, also one without a season,
    has one of these source flags: the last part of its `attributes` (sources/gsoy/season.py).
    No other GSOY attribute holds a semicolon."""
    if not listed:
        return pl.lit(False)
    return pl.col("attributes").str.contains(f";[^;]*;[^;]*[{re.escape(''.join(listed))}]")


def is_flagged(source: str, columns: Iterable[str]) -> pl.Expr:
    """True on a row of a station source's quality table whose source flag (any month's, in
    GHCN-Monthly) is that of a supplier whose terms forbid commercial use. Never null."""
    _checked_columns(source, columns)
    flags = _source_flags(source)
    everywhere, outside_us = _flags(source, "everywhere"), _flags(source, "outside_us")
    abroad = ~pl.col("station").str.starts_with(US_STATION_PREFIX)

    def among(flag: pl.Expr, listed: list[str]) -> pl.Expr:
        return flag.is_in(pl.lit(listed, dtype=pl.List(pl.String))) if listed else pl.lit(False)

    flagged = [among(flag, everywhere) | (abroad & among(flag, outside_us)) for flag in flags]
    if source == "gsoy":
        flagged += [_season_from(everywhere), abroad & _season_from(outside_us)]
    return pl.any_horizontal(flagged).fill_null(False)


def is_restricted(source: str, columns: Iterable[str]) -> pl.Expr:
    """True on every row of a station and measurement with at least one flagged value
    (is_flagged). A flag names only the supplier of most of the days or months behind a
    value, so the others of the same station may hold some of that supplier's too."""
    return is_flagged(source, columns).any().over("station", "measurement")


def unlisted_flags(source: str, table: pl.LazyFrame | pl.DataFrame) -> list[str]:
    """The source flags of a quality table that no supplier of `source` lists in
    suppliers.json, sorted and without repeats; a blank flag (null, empty or a space) is
    allowed. suppliers.json should name every flag NCEI gives, so a flag missing from it
    would otherwise publish its values as free for commercial use."""
    _checked_columns(source, table.collect_schema().names())
    listed = sorted({flag for supplier in suppliers()[source] for flag in supplier["flags"]})
    table = table.lazy()
    # The distinct flags of each month first, so a large table is never stacked twelve times
    parts = [table.select(flag.alias("flag")).unique() for flag in _source_flags(source)]
    if source == "gsoy":
        seasons = pl.col("attributes").str.extract(SEASON_FLAGS).alias("flag")
        parts.append(
            table.select(seasons).unique().select(pl.col("flag").str.split("").explode()).unique()
        )
    found = pl.concat(parts, how="vertical_relaxed")
    return (
        found.select(pl.col("flag").fill_null(""))
        .filter(~pl.col("flag").is_in(BLANK_FLAGS) & ~pl.col("flag").is_in(listed))
        .unique()
        .sort("flag")
        .collect()["flag"]
        .to_list()
    )


def check_source_flags(inputs: Inputs) -> None:
    """Stop when a quality table holds a source flag that no supplier of its source lists."""
    for source, paths in inputs.stations.items():
        flags = unlisted_flags(source, pl.scan_parquet(paths["quality"]))
        if flags:
            word = "flags" if len(flags) > 1 else "flag"
            named = ", ".join(f"'{flag}'" for flag in flags)
            raise PublishError(
                f"the {source} quality table holds the source {word} {named}, which no "
                f"supplier of {source} lists in publish/suppliers.json"
            )


def station_years(
    inputs: Inputs, only: str | None = None, *, stations: tuple[str, str] | None = None
) -> pl.LazyFrame:
    """Every row of the quality tables, or of the source `only`, with a `restricted` column
    (is_restricted). `stations` gives the first and last station ID to read."""
    parts = []
    for source, paths in inputs.stations.items():
        if only is not None and source != only:
            continue
        scan = pl.scan_parquet(paths["quality"])
        names = scan.collect_schema().names()
        if stations is not None:  # whole stations, so is_restricted sees all it needs
            scan = scan.filter(pl.col("station").is_between(*map(pl.lit, stations)))
        parts.append(scan.with_columns(restricted=is_restricted(source, names)))
    return pl.concat(parts, how="diagonal_relaxed")


def sources_with_restricted_values(inputs: Inputs) -> set[str]:
    """The station sources with at least one restricted value, used or not."""
    found = station_years(inputs).filter(pl.col("restricted")).select("source").unique().collect()
    return set(found["source"])


def listed_suppliers(source: str) -> list[dict[str, object]]:
    """The manifest's `suppliers` of a source: every supplier with its flags, whether and
    where its values are restricted, its licences and its terms in words."""
    return [
        {
            "name": supplier["name"],
            "flags": sorted(supplier["flags"]),
            "restricted": supplier.get("restricted"),
            "licences": sorted(supplier["licences"]),
            "terms": supplier["terms"],
        }
        for supplier in suppliers().get(source, [])
    ]


def series_keys(inputs: Inputs) -> pl.DataFrame:
    """Source, country and measurement of every station-derived country series computed
    from a restricted value: the aggregate stage combines a source's used values of the
    stations assigned to a country, so one such value makes the whole series restricted."""
    inventory = (
        pl.scan_parquet(inputs.files["inventory"])
        .select("source", "station", pl.col("country_iso3").alias("country"))
        .drop_nulls()
    )
    return (
        station_years(inputs)
        .filter(pl.col("restricted") & (pl.col("quality") == USED))
        .select("source", "station", "measurement")
        .unique()
        .join(inventory, on=["source", "station"], how="inner")
        .select(SERIES_KEY)
        .unique()
        .sort(SERIES_KEY)
        .collect()
        .cast(EMPTY_KEYS)
    )


def split(table: pl.DataFrame, keys: pl.DataFrame) -> tuple[pl.DataFrame, pl.DataFrame]:
    """The rows of `table` outside and inside the restricted series, order kept."""
    restricted = table.join(keys, on=SERIES_KEY, how="semi", maintain_order="left")
    return table.join(keys, on=SERIES_KEY, how="anti", maintain_order="left"), restricted


class Keys:
    """The restricted series, looked up by source, code and measurement."""

    def __init__(self, keys: pl.DataFrame) -> None:
        self._keys = {tuple(row) for row in keys.select(SERIES_KEY).iter_rows()}

    def __call__(self, source: str, code: str, measurement: str) -> bool:
        return (source, code, measurement) in self._keys

    def in_series_file(self, document: Mapping[str, object]) -> set[str]:
        """The sources whose restricted series a series file holds: the series shown, its
        comparison lines, and the facts of a missing primary series or of the station series
        another source stands in for."""
        code, found = document["code"], set()
        for measurement, entry in document["measurements"].items():
            lines = [entry["source"], *(line["source"] for line in entry.get("comparison", []))]
            lines.extend(
                entry[part]["source"]
                for part in ("primary_missing", "station_series")
                if part in entry
            )
            found.update(source for source in lines if self(source, code, measurement))
        return found

    def in_map_file(self, document: Mapping[str, object]) -> set[str]:
        measurement = document["measurement"]
        return {
            country["source"]
            for code, country in document["countries"].items()
            if self(country["source"], code, measurement)
        }

    def in_countries(self, document: Mapping[str, Mapping[str, object]]) -> set[str]:
        """The sources whose restricted series give a status or shown years in
        countries.json."""
        return {
            entry["source"]
            for code, country in document.items()
            for measurement, entry in country["measurements"].items()
            if self(entry["source"], code, measurement)
        }


def with_areas(keys: pl.DataFrame, series: pl.DataFrame) -> pl.DataFrame:
    """`keys` and the station series of the world and its regions (world-series.md, compare.md)
    of each source and measurement with a restricted series of a country in them: theirs is
    a mean of country series, so it is restricted when any of them may be among them."""
    areas = {code: region.countries for code, region in m49.load_regions().items()}
    members = pl.DataFrame(
        [(code, country) for code, countries in areas.items() for country in countries],
        schema={"area": pl.String, "country": pl.String},
        orient="row",
    )
    of_regions = keys.join(members, on="country").select("source", "area", "measurement")
    of_world = keys.select("source", pl.lit(WORLD).alias("area"), "measurement")
    inherited = pl.concat([of_regions, of_world]).rename({"area": "country"}).unique()
    made = series.filter(pl.col("stations").is_not_null()).select(SERIES_KEY).unique()
    return (
        pl.concat([keys, inherited.join(made, on=SERIES_KEY, how="semi").cast(EMPTY_KEYS)])
        .unique()
        .sort(SERIES_KEY)
    )
