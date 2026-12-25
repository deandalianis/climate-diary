"""GPCC's precipitation in the published set (docs/design/gpcc-precipitation.md): the series of
the world and its regions, and the country series only for the comparisons."""

import json
import shutil
from collections.abc import Callable
from pathlib import Path

import polars as pl
import pytest
from jsonschema import Draft202012Validator
from publish_fixtures import write_stage_outputs

from climate_diary.publish.inputs import PublishError
from climate_diary.publish.run import run

SCHEMAS = Path(__file__).parent.parent / "schema"
RAIN = "precipitation.total"


@pytest.fixture(scope="module")
def stages(tmp_path_factory: pytest.TempPathFactory) -> Path:
    return write_stage_outputs(tmp_path_factory.mktemp("stages") / "out", gpcc=True, more_era5=True)


@pytest.fixture(scope="module")
def published(stages: Path, tmp_path_factory: pytest.TempPathFactory) -> Path:
    out = tmp_path_factory.mktemp("published")
    run(stages, out, version="2026.12.01")
    return out / "2026.12.01"


@pytest.fixture(scope="module")
def read(published: Path) -> Callable[[str], dict]:
    return lambda path: json.loads((published / path).read_text("utf-8"))


def test_the_files_match_their_schemas(published: Path) -> None:
    for name, pattern in (
        ("series", "series/*.json"),
        ("countries", "countries.json"),
        ("compare", "compare/*.json"),
        ("measurements", "measurements.json"),
        ("manifest", "manifest.json"),
    ):
        schema = json.loads((SCHEMAS / f"{name}.schema.json").read_text("utf-8"))
        paths = list(published.glob(pattern))
        assert paths, pattern
        for path in paths:
            Draft202012Validator(schema).validate(json.loads(path.read_text("utf-8")))


def test_the_world_has_the_rain_gauges_series(read: Callable[[str], dict]) -> None:
    world = read("series/WLD.json")["measurements"][RAIN]
    assert (world["source"], world["status"]) == ("gpcc", "shown")
    assert (world["unit"], world["anomaly_unit"]) == ("mm", "% of normal")
    assert world["first_year"] == 1951 and len(world["value"]) == 69
    # The years with too few gauges say so and have no value; the others say how many
    assert world["value"][:4] == [None] * 4
    assert world["reason"][:5] == ["too few rain gauges"] * 4 + [None]
    assert world["gauged_share"][4] == 0.654 and world["gauged_share"][0] == 0.2
    assert "land_share" not in world and "stations" not in world and "comparison" not in world
    since = next(t for t in world["trends"] if t["period"] == "since_1971")
    assert (since["first_year"], since["last_year"], since["years"]) == (1971, 2019, 49)
    entry = read("countries.json")["WLD"]["measurements"][RAIN]
    assert (entry["source"], entry["first_year"], entry["last_year"]) == ("gpcc", 1955, 2019)


def test_a_country_page_and_the_map_keep_the_stations(read: Callable[[str], dict]) -> None:
    big = read("series/BIG.json")["measurements"][RAIN]
    assert big["source"] == "gsoy"
    assert [line["source"] for line in big["comparison"]] == ["cckp_era5"]
    assert "gauged_share" not in big
    assert {c["source"] for c in read(f"map/{RAIN}.json")["countries"].values()} == {"gsoy"}
    assert read("countries.json")["BIG"]["measurements"][RAIN]["source"] == "gsoy"
    assert RAIN not in read("series/NON.json")["measurements"]  # nothing stands in


def test_a_country_is_compared_by_rain_gauges_on_both_sides(read: Callable[[str], dict]) -> None:
    big, world = (read(f"compare/{code}.json")["measurements"][RAIN] for code in ("BIG", "WLD"))
    assert big["source"] == world["source"] == "gpcc"
    assert big["first_year"] == 1951 and world["first_year"] == 1955
    assert set(big["gauged_share"]) == {0.654} and "land_share" not in world
    (against,) = [c for c in big["comparisons"] if c["with"] == "WLD"]
    assert (against["first_year"], against["last_year"]) == (1971, 2019)
    assert against["years_alone"] == 0 and 0 < against["share"] < 1
    assert RAIN not in read("compare/NON.json")["measurements"]


def test_the_terms_and_the_credit(read: Callable[[str], dict]) -> None:
    manifest = read("manifest.json")
    (source,) = [s for s in manifest["sources"] if s["id"] == "gpcc"]
    assert source["licences"] == ["cc-by-4.0"] and "Deutscher Wetterdienst" in source["credit"]
    assert "MONTHLY_V2025_100" in source["citation"]
    files = {file["path"]: file for file in manifest["files"]}
    series = files["tables/gpcc-country-series.parquet"]
    assert series["sources"] == ["gpcc", "naturalearth"] and series["commercial_use"] is True
    assert "gpcc" in files["series/WLD.json"]["sources"]
    assert "gpcc" in files["compare/BIG.json"]["sources"]
    assert "gpcc" not in files["series/BIG.json"]["sources"]
    assert "tables/gpcc-country-series-restricted.parquet" not in files


def test_the_tables_hold_the_gauged_share(published: Path) -> None:
    table = pl.read_parquet(published / "tables/gpcc-country-series.parquet")
    assert set(table["country"]) == {"BIG", "WLD"}
    assert table["coverage"].null_count() == 0
    assert set(table.filter(~pl.col("shown"))["reason"]) == {"too few rain gauges"}
    trends = pl.read_parquet(published / "tables/gpcc-country-trends.parquet")
    assert set(trends["last_year"]) == {2019}


def test_a_series_of_other_stations_is_refused(stages: Path, tmp_path: Path) -> None:
    data = shutil.copytree(stages, tmp_path / "out")
    report = json.loads((data / "gpcc-report.json").read_text("utf-8"))
    report["inputs"]["gsoy-country-yearly.parquet"] = "0" * 64
    (data / "gpcc-report.json").write_text(json.dumps(report), "utf-8")
    with pytest.raises(PublishError, match="climate-diary gpcc"):
        run(data, tmp_path / "published", version="2026.12.01")
