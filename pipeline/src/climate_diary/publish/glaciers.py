"""The glaciers of an output set: two tables of all of them, and a file per country with
those that have enough years (docs/design/glaciers.md)."""

from collections.abc import Mapping
from pathlib import Path

import polars as pl

from climate_diary.publish.licences import BOUNDARIES
from climate_diary.publish.site import SCHEMA_VERSION
from climate_diary.publish.tables import round_by_unit
from climate_diary.sources.wgms_fog import MIN_YEARS, SOURCE
from climate_diary.sources.wgms_fog.remarks import together

FILE_SOURCES = {SOURCE, BOUNDARIES}  # the boundaries decide which countries there are
MARKS = {
    "preliminary": "status",
    "recent": "status",
    "spread": "method",
    "reconstructed": "method",
}


def read_tables(files: Mapping[str, Path]) -> tuple[pl.DataFrame, pl.DataFrame]:
    """The glaciers and their yearly balances, rounded as published."""
    glaciers = round_by_unit(pl.read_parquet(files["glaciers"]), ["lead_total"], "unit")
    balance = round_by_unit(
        pl.read_parquet(files["balance"]), ["balance", "uncertainty", "total"], "unit"
    )
    return glaciers, balance


def _stretches(rows: list[dict]) -> list[dict[str, object]]:
    parts: dict[int, list[dict]] = {}
    for row in rows:
        parts.setdefault(row["stretch"], []).append(row)
    found = []
    for part in parts.values():
        last = part[-1]
        found.append(
            {
                "first_year": part[0]["year"],
                "last_year": last["year"],
                "total_from": last["total_from"],
                "total": last["total"],
                "no_total": last["no_total"],
                "calving": last["total_calving"] or together([row["calving"] for row in part]),
                **{
                    mark: [row["year"] for row in part if row[column] == mark]
                    for mark, column in MARKS.items()
                },
            }
        )
    return found


def _document(glacier: dict, rows: list[dict]) -> dict[str, object]:
    by_year = {row["year"]: row for row in rows}
    years = range(glacier["first_year"], glacier["last_year"] + 1)
    stretches = _stretches(rows)
    names = glacier["full_names"]
    return {
        "id": glacier["glacier"],
        "full_names": names.split(" | ") if names else [],
        **{
            name: glacier[name]
            for name in ("name", "short_name", "latitude", "longitude", "parent", "parent_name")
            + ("front", "front_year", "front_year_uncertainty", "calving", "years", "first_year")
        },
        **{
            name: [by_year[year][name] if year in by_year else None for year in years]
            for name in ("balance", "total", "status", "method", "calving_by_year")
        },
        "stretches": stretches,
        "lead": next(
            i for i, s in enumerate(stretches) if s["first_year"] == glacier["lead_first_year"]
        ),
    }


def documents(
    glaciers: pl.DataFrame, balance: pl.DataFrame, names: Mapping[str, str], version: str
) -> dict[str, dict[str, object]]:
    """`glaciers/<CODE>.json` of every country with a glacier that qualifies, by code."""
    rows: dict[int, list[dict]] = {}
    for row in (
        balance.sort("glacier", "year")
        .with_columns(calving_by_year=pl.col("calving"))
        .iter_rows(named=True)
    ):
        rows.setdefault(row["glacier"], []).append(row)
    found = {}
    for (code,), group in glaciers.sort("country", "name", "glacier").group_by(
        "country", maintain_order=True
    ):
        shown = [g for g in group.iter_rows(named=True) if g["qualifies"]]
        if not shown:
            continue
        found[code] = {
            "schema_version": SCHEMA_VERSION,
            "data_version": version,
            "code": code,
            "name": names[code],
            "source": SOURCE,
            "unit": shown[0]["unit"],
            "min_years": MIN_YEARS,
            "measured": group.height,
            "glaciers": [_document(glacier, rows[glacier["glacier"]]) for glacier in shown],
        }
    return found
