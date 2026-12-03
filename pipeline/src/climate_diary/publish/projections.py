"""The CMIP6 projections of the output set: scenario values and warming levels per country,
in files of their own (docs/design/published-outputs.md, "Projections")."""

from collections.abc import Mapping
from itertools import product
from pathlib import Path

import polars as pl

from climate_diary.publish import licences, site, tables
from climate_diary.publish.inputs import PublishError
from climate_diary.publish.restricted import SERIES_KEY
from climate_diary.sources.cckp_cmip6 import SOURCE
from climate_diary.sources.cckp_cmip6.parse import PERCENTILES, PERIODS, SCENARIOS
from climate_diary.sources.cckp_cmip6.run import MEASUREMENT

SCENARIO_TABLE = "tables/cckp_cmip6-country-projections.parquet"
LEVELS_TABLE = "tables/cckp_cmip6-warming-levels.parquet"
BASELINE = (1991, 2020)  # the normal period of every value
OFFSET = ["offset", "offset_source", "offset_years"]


def _rounded(path: Path) -> pl.DataFrame:
    """A table of the stage with its °C columns rounded, columns as the stage wrote them."""
    return tables.round_by_unit(pl.read_parquet(path), ["value", "cckp_anomaly", "offset"], "unit")


def scenario_table(path: Path) -> pl.DataFrame:
    return _rounded(path).sort("country", "scenario", "first_year", "percentile")


def levels_table(path: Path) -> pl.DataFrame:
    order = pl.col("percentile").replace_strict({"p10": 0, "median": 1, "p90": 2})
    return _rounded(path).sort("country", "level", order)


def split(table: pl.DataFrame, keys: pl.DataFrame) -> tuple[pl.DataFrame, pl.DataFrame]:
    """The rows whose offset comes from a series that is free, and from a restricted one
    (`restricted.series_keys`), order kept."""
    columns = ["offset_source", "country", "measurement"]
    held = keys.rename(dict(zip(SERIES_KEY, columns, strict=True)))
    return (
        table.join(held, on=columns, how="anti", maintain_order="left"),
        table.join(held, on=columns, how="semi", maintain_order="left"),
    )


def file_sources(offset_sources: set[str]) -> set[str]:
    """CCKP, the series that gave the offsets and the shapes those cover."""
    return {SOURCE, *offset_sources, licences.BOUNDARIES}


def _by_country(table: pl.DataFrame) -> dict[str, pl.DataFrame]:
    return {code: rows for (code,), rows in table.group_by("country", maintain_order=True)}


def _offset(code: str, rows: pl.DataFrame) -> dict[str, object]:
    found = rows.select(OFFSET).unique()
    if found.height != 1:
        raise PublishError(f"the projections of {code} have more than one offset")
    row = found.row(0, named=True)
    decimals = tables.load_precision().decimals(rows["unit"][0])
    return {
        "source": row["offset_source"],
        "value": round(row["offset"], decimals),
        "years": row["offset_years"],
    }


def _scenarios(code: str, rows: pl.DataFrame) -> dict[str, dict[str, list[float]]]:
    keys = [(r["scenario"], r["first_year"], r["percentile"]) for r in rows.iter_rows(named=True)]
    expected = set(product(SCENARIOS, [first for first, _ in PERIODS], PERCENTILES))
    if len(keys) != len(expected) or set(keys) != expected or rows["value"].null_count():
        raise PublishError(
            f"the projections of {code} are not one value for every scenario, period and percentile"
        )
    values = dict(zip(keys, rows["value"], strict=True))
    return {
        scenario: {
            percentile: [values[scenario, first, percentile] for first, _ in PERIODS]
            for percentile in PERCENTILES
        }
        for scenario in SCENARIOS
    }


def _levels(code: str, rows: pl.DataFrame) -> list[dict[str, object]]:
    entries = []
    for (level,), found in rows.group_by("level", maintain_order=True):
        values = dict(zip(found["percentile"], found["value"], strict=True))
        counts = found["model_count"].unique()
        if found.height != len(PERCENTILES) or set(values) != set(PERCENTILES) or len(counts) != 1:
            raise PublishError(f"the warming levels of {code} at {level} °C are incomplete")
        entries.append({"level": level, **values, "model_count": counts[0]})
    return entries


def documents(
    scenarios: pl.DataFrame,
    levels: pl.DataFrame | None,
    countries: Mapping[str, Mapping[str, object]],
    data_version: str,
) -> dict[str, dict[str, object]]:
    """One document per country with projections, from the rounded tables."""
    if set(scenarios["measurement"]) != {MEASUREMENT}:
        raise PublishError(f"the projections are not all of {MEASUREMENT}")
    at_levels = {} if levels is None else _by_country(levels)
    found = _by_country(scenarios)
    without = sorted(set(at_levels) - set(found))
    if without:
        raise PublishError(f"warming levels but no scenario values for {', '.join(without)}")
    out = {}
    for code, rows in found.items():
        if code not in countries:
            raise PublishError(f"projections for {code}, which is no country of the set")
        offset = _offset(code, rows)
        document: dict[str, object] = {
            "schema_version": site.SCHEMA_VERSION,
            "data_version": data_version,
            "code": code,
            "name": countries[code]["name"],
            "source": SOURCE,
            "measurement": MEASUREMENT,
            "unit": rows["unit"][0],
            "baseline": list(BASELINE),
            "offset": offset,
            "periods": [{"first_year": first, "last_year": last} for first, last in PERIODS],
            "scenarios": _scenarios(code, rows),
        }
        if code in at_levels:
            if _offset(code, at_levels[code]) != offset:
                raise PublishError(
                    f"the warming levels of {code} take another offset than its scenario values"
                )
            document["warming_levels"] = _levels(code, at_levels[code])
        out[code] = document
    return out
