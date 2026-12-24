"""The CSV tables and the column documentation of the downloads (docs/design/data-downloads.md)."""

import json
from datetime import UTC, datetime
from pathlib import Path

import polars as pl
import pytest
from publish_fixtures import write_glaciers, write_projections, write_stage_outputs

from climate_diary.assign.run import INVENTORY_COLUMNS
from climate_diary.publish import licences
from climate_diary.publish.run import run
from climate_diary.publish.tables import COUNTRY_SERIES_SCHEMA, csv_bytes
from climate_diary.sources.cckp_cmip6.levels.run import SCHEMA as LEVELS_SCHEMA
from climate_diary.sources.cckp_cmip6.run import SCHEMA as SCENARIO_SCHEMA
from climate_diary.sources.wgms_fog.run import BALANCE_SCHEMA, GLACIERS_SCHEMA
from climate_diary.station_tables import OBSERVATIONS_SCHEMA
from climate_diary.trends.run import DECADAL_SCHEMA, SMOOTHED_SCHEMA, TRENDS_SCHEMA

TABLES_DOC = Path(__file__).parents[1] / "schema" / "tables.json"
MOMENT = datetime(2026, 12, 3, 10, 15, tzinfo=UTC)
CSV_TABLES = {"country-series", "country-decadal", "country-trends", "country-smoothed"}
CSV_TABLES |= {"glaciers", "glacier-balance"}
# The columns each table is written with, as the stages that make them declare them
WRITTEN = {
    "country-series": list(COUNTRY_SERIES_SCHEMA),
    "country-decadal": list(DECADAL_SCHEMA),
    "country-trends": list(TRENDS_SCHEMA),
    "country-smoothed": list(SMOOTHED_SCHEMA),
    "stations": list(INVENTORY_COLUMNS),
    "station-years": [*OBSERVATIONS_SCHEMA, "quality"],
    "projections": list(SCENARIO_SCHEMA),
    "warming-levels": list(LEVELS_SCHEMA),
    "glaciers": list(GLACIERS_SCHEMA),
    "glacier-balance": list(BALANCE_SCHEMA),
}
# The tables the fixtures write with every column, in order
WHOLE = CSV_TABLES | {"projections", "warming-levels"}
TYPES = {"string": pl.String, "boolean": pl.Boolean, "list of strings": pl.List(pl.String)}


@pytest.fixture(scope="module")
def published(tmp_path_factory: pytest.TempPathFactory) -> Path:
    work = tmp_path_factory.mktemp("stages")
    stages = write_projections(write_stage_outputs(work / "out"), work, levels=True)
    write_glaciers(stages, work)
    out = tmp_path_factory.mktemp("publish")
    run(stages, out, now=lambda: MOMENT)
    return out / "2026.11.28"


@pytest.fixture(scope="module")
def doc() -> list[dict]:
    return json.loads(TABLES_DOC.read_text("utf-8"))["tables"]


def table_of(file: str) -> str:
    """The table of a file name without extension, `<source>-<table>[-restricted]`."""
    return file.removesuffix("-restricted").split("-", 1)[1]


def entry_of(doc: list[dict], file: str) -> dict:
    return next(entry for entry in doc if entry["stem"] == table_of(file))


def table_files(published: Path) -> dict[str, set[str]]:
    """The formats each table of the set is published in, by file name without extension."""
    found: dict[str, set[str]] = {}
    for path in (published / "tables").iterdir():
        found.setdefault(path.stem, set()).add(path.suffix.removeprefix("."))
    return found


def files_of(published: Path, entry: dict) -> list[str]:
    found = [file for file in table_files(published) if table_of(file) == entry["stem"]]
    assert found, entry["stem"]
    return sorted(found)


def test_country_tables_have_csv_versions_of_the_same_rows(published: Path) -> None:
    for stem, formats in table_files(published).items():
        assert formats == ({"parquet", "csv"} if table_of(stem) in CSV_TABLES else {"parquet"}), (
            stem
        )
        if "csv" not in formats:
            continue
        table = pl.read_parquet(published / "tables" / f"{stem}.parquet")
        text = (published / "tables" / f"{stem}.csv").read_bytes()
        assert text == csv_bytes(table)
        assert text.decode("utf-8").splitlines()[0] == ",".join(table.columns)
        read = pl.read_csv(
            published / "tables" / f"{stem}.csv", schema=table.schema, null_values=[""]
        )
        assert read.equals(table), stem


def test_csv_numbers_are_never_in_exponent_form() -> None:
    table = pl.DataFrame({"rate": [0.00001, 12345678.5, None], "given": [True, False, None]})
    assert csv_bytes(table) == b"rate,given\n0.00001,true\n12345678.5,false\n,\n"


def test_a_csv_table_carries_the_terms_of_its_parquet_partner(published: Path) -> None:
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    entries = {entry["path"]: entry for entry in manifest["files"]}
    csvs = [path for path in entries if path.endswith(".csv")]
    assert len(csvs) == 23
    for path in csvs:
        partner = entries[path.removesuffix(".csv") + ".parquet"]
        for key in ("sources", "restricted", "licences", "commercial_use"):
            assert entries[path][key] == partner[key], (path, key)
        assert bool(entries[path]["restricted"]) == path.endswith("-restricted.csv")


def test_a_free_csv_table_that_holds_restricted_values_is_refused(published: Path) -> None:
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    free = next(e for e in manifest["files"] if e["path"] == "tables/gsoy-country-series.csv")
    held = next(
        e for e in manifest["files"] if e["path"] == "tables/gsoy-country-series-restricted.csv"
    )
    free.update({key: held[key] for key in ("restricted", "licences", "commercial_use")})
    assert "is not a restricted table" in licences.stale(manifest)


def test_every_table_of_the_set_is_documented(published: Path, doc: list[dict]) -> None:
    published_tables = table_files(published)
    assert {table_of(file) for file in published_tables} == {entry["stem"] for entry in doc}
    for stem, formats in published_tables.items():
        assert set(entry_of(doc, stem)["formats"]) == formats, stem


def test_documented_columns_are_those_the_stages_write(published: Path, doc: list[dict]) -> None:
    assert sorted(entry["name"] for entry in doc) == sorted(WRITTEN)
    for entry in doc:
        names = [column["name"] for column in entry["columns"]]
        assert names == WRITTEN[entry["name"]], entry["name"]
        assert set(entry["key"]) <= set(names)
        for stem in files_of(published, entry):
            columns = pl.read_parquet_schema(published / "tables" / f"{stem}.parquet")
            if entry["name"] in WHOLE:
                assert list(columns) == names, stem
            else:  # the fixtures' station tables hold only some columns, in their own order
                assert set(columns) <= set(names), stem


def test_documented_types_match_the_written_tables(published: Path, doc: list[dict]) -> None:
    for entry in doc:
        for stem in files_of(published, entry):
            columns = pl.read_parquet_schema(published / "tables" / f"{stem}.parquet")
            for column in entry["columns"]:
                dtype = columns.get(column["name"])
                if dtype is None:
                    continue
                kind = column["type"]
                if kind in TYPES:
                    assert dtype == TYPES[kind], (stem, column["name"])
                elif kind == "integer":
                    assert dtype.is_integer(), (stem, column["name"])
                else:
                    assert kind == "number" and dtype.is_float(), (stem, column["name"])


def test_every_column_is_described(doc: list[dict]) -> None:
    for entry in doc:
        assert entry["title"] and entry["rows"]
        for column in entry["columns"]:
            assert column["description"].strip(), (entry["name"], column["name"])
            unit = column["unit"]
            assert unit is None or unit.strip(), (entry["name"], column["name"])
