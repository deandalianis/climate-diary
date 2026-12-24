"""ERA5's other measurements in the published set (docs/design/era5-measurements.md):
maximum temperature stands in as mean temperature does, precipitation only runs beside."""

import json
from pathlib import Path

import polars as pl
import pytest
from jsonschema import Draft202012Validator
from publish_fixtures import write_stage_outputs

from climate_diary.publish.run import run

SCHEMAS = Path(__file__).parent.parent / "schema"
MAX, RAIN = "temperature.max", "precipitation.total"


@pytest.fixture(scope="module")
def published(tmp_path_factory: pytest.TempPathFactory) -> Path:
    stages = write_stage_outputs(tmp_path_factory.mktemp("stages") / "out", more_era5=True)
    out = tmp_path_factory.mktemp("published")
    run(stages, out, version="2026.12.01")
    return out / "2026.12.01"


def read(folder: Path, path: str) -> dict:
    return json.loads((folder / path).read_text("utf-8"))


def measured(folder: Path, code: str) -> dict:
    return read(folder, f"series/{code}.json")["measurements"]


def test_the_files_match_their_schemas(published: Path) -> None:
    for name, pattern in (
        ("series", "series/*.json"),
        ("map", "map/*.json"),
        ("countries", "countries.json"),
        ("compare", "compare/*.json"),
        ("manifest", "manifest.json"),
    ):
        schema = json.loads((SCHEMAS / f"{name}.schema.json").read_text("utf-8"))
        paths = list(published.glob(pattern))
        assert paths, pattern
        for path in paths:
            Draft202012Validator(schema).validate(json.loads(path.read_text("utf-8")))


def test_maximum_temperature_stands_in_and_gives_the_world(published: Path) -> None:
    for code in ("NON", "WLD"):
        entry = measured(published, code)[MAX]
        assert entry["source"] == "cckp_era5" and entry["status"] == "shown"
        assert entry["trends"] and entry["decades"] and entry["anomaly_smooth"]
    line = measured(published, "BIG")[MAX]["comparison"][0]
    assert line["source"] == "cckp_era5" and line["trends"] and line["normal"] == 15.66
    shown = read(published, f"map/{MAX}.json")["countries"]
    assert {code: entry["source"] for code, entry in shown.items()} == {
        "BIG": "gsoy",
        "NON": "cckp_era5",
    }
    # The comparisons are of ERA5 on both sides, as for mean temperature
    assert read(published, "compare/BIG.json")["measurements"][MAX]["source"] == "cckp_era5"


def test_precipitation_is_a_plain_line_beside_a_country_s_stations(published: Path) -> None:
    big = measured(published, "BIG")[RAIN]
    assert big["source"] == "gsoy" and big["anomaly_unit"] == "% of normal"
    (line,) = big["comparison"]
    # No trend to be read, but how closely it follows the stations
    assert set(line) == {"source", "first_year", "anomaly", "correlation"}
    assert -1 <= line["correlation"] <= 1
    assert line["source"] == "cckp_era5" and line["first_year"] == 1950
    assert len(line["anomaly"]) == 76 and min(line["anomaly"]) > 90
    assert "trends_differ" not in read(published, "countries.json")["BIG"]["measurements"][RAIN]


def test_precipitation_is_never_the_series_shown(published: Path) -> None:
    assert RAIN not in measured(published, "NON")
    assert RAIN not in read(published, "countries.json")["NON"]["measurements"]
    assert set(read(published, f"map/{RAIN}.json")["countries"]) == {"BIG"}
    world = measured(published, "WLD").get(RAIN)
    # The mean of the countries with records is of other land than ERA5's
    assert world is None or (world["source"] == "gsoy" and "comparison" not in world)


def test_the_tables_hold_every_series_and_no_trend_of_precipitation(published: Path) -> None:
    series = pl.read_parquet(published / "tables/cckp_era5-country-series.parquet")
    rain = series.filter(pl.col("measurement") == RAIN)
    assert set(rain["country"]) == {"BIG", "NON", "WLD"} and rain["shown"].all()
    assert set(rain["anomaly_unit"]) == {"% of normal"} and rain["value"].null_count() == 0
    for name in ("decadal", "trends", "smoothed"):
        table = pl.read_parquet(published / f"tables/cckp_era5-country-{name}.parquet")
        assert set(table["measurement"]) == {"temperature.mean", MAX}


def test_the_manifest_lists_every_grid(published: Path) -> None:
    sources = {source["id"]: source for source in read(published, "manifest.json")["sources"]}
    names = [file["name"] for file in sources["cckp_era5"]["files"]]
    assert names == ["pr.nc", "tas.nc", "tasmax.nc"]
    precipitation = read(published, "measurements.json")[RAIN]
    assert precipitation["sources"] == ["cckp_era5", "gsoy"]
