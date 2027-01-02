import gzip
import hashlib
import json
import random
import re
import shutil
from datetime import UTC, datetime
from pathlib import Path

import polars as pl
import pytest
from jsonschema import Draft202012Validator
from publish_fixtures import (
    read_table,
    write_era5_stages,
    write_fires,
    write_glaciers,
    write_stage_outputs,
)

from climate_diary.__main__ import main
from climate_diary.publish import comparison, glaciers, licences, site, tables
from climate_diary.publish import run as publish_run
from climate_diary.publish.inputs import Inputs, PublishError
from climate_diary.publish.restricted import (
    Keys,
    check_source_flags,
    is_flagged,
    is_restricted,
    listed_suppliers,
    unlisted_flags,
)
from climate_diary.publish.run import MAP_LIMIT_GZIP_BYTES, run
from climate_diary.publish.tables import round_by_unit
from climate_diary.trends.run import run as trends_run

SCHEMA_DIR = Path(__file__).parents[1] / "schema"
SCHEMAS = {
    name: json.loads((SCHEMA_DIR / f"{name}.schema.json").read_text("utf-8"))
    for name in ("manifest", "measurements", "countries", "series", "map", "comparison")
    + ("stations", "station-values", "station-counts", "lifetime", "compare")
    + ("ranking", "regions", "towns", "town-stations", "glaciers")
}
MOMENT = datetime(2026, 12, 3, 10, 15, tzinfo=UTC)


def schema_for(path: str) -> str:
    if path == "manifest.json":
        return "manifest"
    if path.startswith("series/"):
        return "series"
    if path.startswith("map/"):
        return "map"
    if path.startswith("station-counts/"):
        return "station-counts"
    if path.startswith("stations/"):
        return "stations" if path.count("/") == 1 else "station-values"
    if path.startswith(("lifetime/", "compare/", "towns/", "town-stations/", "glaciers/")):
        return path.split("/")[0]
    if path == "comparison-era5.json":
        return "comparison"
    return path.removesuffix(".json")


@pytest.fixture(scope="module")
def stage_outputs(tmp_path_factory: pytest.TempPathFactory) -> Path:
    return write_stage_outputs(tmp_path_factory.mktemp("stages") / "out")


@pytest.fixture(scope="module")
def published(stage_outputs: Path, tmp_path_factory: pytest.TempPathFactory) -> Path:
    out = tmp_path_factory.mktemp("publish")
    run(stage_outputs, out, now=lambda: MOMENT)
    return out / "2026.11.28"


def read(folder: Path, path: str) -> dict:
    return json.loads((folder / path).read_text("utf-8"))


@pytest.mark.parametrize("name", sorted(SCHEMAS))
def test_schemas_are_valid_json_schema(name: str) -> None:
    Draft202012Validator.check_schema(SCHEMAS[name])


def test_every_json_file_matches_its_schema(published: Path) -> None:
    paths = sorted(p.relative_to(published).as_posix() for p in published.rglob("*.json"))
    assert {"manifest.json", "countries.json", "measurements.json"} <= set(paths)
    assert any(p.startswith("series/") for p in paths)
    assert any(p.startswith("map/") for p in paths)
    for path in paths:
        validator = Draft202012Validator(SCHEMAS[schema_for(path)])
        errors = [error.message for error in validator.iter_errors(read(published, path))]
        assert errors == [], path


def test_folder_has_the_layout_of_the_contract(published: Path) -> None:
    files = sorted(p.relative_to(published).as_posix() for p in published.rglob("*") if p.is_file())
    assert files == [
        "compare/BIG.json",
        "compare/NON.json",
        "compare/WLD.json",
        "countries.json",
        "lifetime/BIG.json",
        "manifest.json",
        "map/days.max_at_most_0c.json",
        "map/days.min_at_most_-17.8c.json",
        "map/degree_days.heating.json",
        "map/precipitation.total.json",
        "map/temperature.mean.json",
        "measurements.json",
        "ranking.json",
        "series/BIG.json",
        "series/NON.json",
        "series/SML.json",
        "series/WLD.json",
        "station-counts/days.max_at_most_0c.json",
        "station-counts/days.min_at_most_-17.8c.json",
        "station-counts/degree_days.heating.json",
        "station-counts/precipitation.total.json",
        "station-counts/temperature.mean.json",
        "stations/BIG.json",
        "stations/BIG/days.max_at_most_0c/1961.json",
        "stations/BIG/days.min_at_most_-17.8c/1961.json",
        "stations/BIG/degree_days.heating/1995.json",
        "stations/BIG/precipitation.total/1961.json",
        "stations/BIG/temperature.mean/1961.json",
        "stations/SML.json",
        "stations/SML/temperature.mean/1961.json",
        "tables/cckp_era5-country-decadal.csv",
        "tables/cckp_era5-country-decadal.parquet",
        "tables/cckp_era5-country-series.csv",
        "tables/cckp_era5-country-series.parquet",
        "tables/cckp_era5-country-smoothed.csv",
        "tables/cckp_era5-country-smoothed.parquet",
        "tables/cckp_era5-country-trends.csv",
        "tables/cckp_era5-country-trends.parquet",
        "tables/ghcnm-country-decadal-restricted.csv",
        "tables/ghcnm-country-decadal-restricted.parquet",
        "tables/ghcnm-country-decadal.csv",
        "tables/ghcnm-country-decadal.parquet",
        "tables/ghcnm-country-series-restricted.csv",
        "tables/ghcnm-country-series-restricted.parquet",
        "tables/ghcnm-country-series.csv",
        "tables/ghcnm-country-series.parquet",
        "tables/ghcnm-country-smoothed-restricted.csv",
        "tables/ghcnm-country-smoothed-restricted.parquet",
        "tables/ghcnm-country-smoothed.csv",
        "tables/ghcnm-country-smoothed.parquet",
        "tables/ghcnm-country-trends-restricted.csv",
        "tables/ghcnm-country-trends-restricted.parquet",
        "tables/ghcnm-country-trends.csv",
        "tables/ghcnm-country-trends.parquet",
        "tables/ghcnm-station-years-restricted.parquet",
        "tables/ghcnm-station-years.parquet",
        "tables/ghcnm-stations.parquet",
        "tables/gsoy-country-decadal-restricted.csv",
        "tables/gsoy-country-decadal-restricted.parquet",
        "tables/gsoy-country-decadal.csv",
        "tables/gsoy-country-decadal.parquet",
        "tables/gsoy-country-series-restricted.csv",
        "tables/gsoy-country-series-restricted.parquet",
        "tables/gsoy-country-series.csv",
        "tables/gsoy-country-series.parquet",
        "tables/gsoy-country-smoothed-restricted.csv",
        "tables/gsoy-country-smoothed-restricted.parquet",
        "tables/gsoy-country-smoothed.csv",
        "tables/gsoy-country-smoothed.parquet",
        "tables/gsoy-country-trends-restricted.csv",
        "tables/gsoy-country-trends-restricted.parquet",
        "tables/gsoy-country-trends.csv",
        "tables/gsoy-country-trends.parquet",
        "tables/gsoy-station-years-restricted.parquet",
        "tables/gsoy-station-years.parquet",
        "tables/gsoy-stations.parquet",
        "tables/noaa_gml-country-series.csv",
        "tables/noaa_gml-country-series.parquet",
        "town-stations/BIG/1.json",
        "towns/BIG.json",
    ]


def test_manifest_lists_every_file_with_size_and_checksum(published: Path) -> None:
    manifest = read(published, "manifest.json")
    assert manifest["data_version"] == "2026.11.28"
    assert manifest["schema_version"] == 1
    assert manifest["generated_at"] == "2026-12-03T10:15:00Z"
    listed = {entry["path"]: entry for entry in manifest["files"]}
    on_disk = {
        p.relative_to(published).as_posix(): p
        for p in published.rglob("*")
        if p.is_file() and p.name != "manifest.json"
    }
    assert set(listed) == set(on_disk)
    for path, file in on_disk.items():
        assert listed[path]["bytes"] == file.stat().st_size
        assert listed[path]["sha256"] == hashlib.sha256(file.read_bytes()).hexdigest()


def test_manifest_names_sources_dates_and_measurements(published: Path) -> None:
    manifest = read(published, "manifest.json")
    sources = {source["id"]: source for source in manifest["sources"]}
    assert set(sources) == {"cckp_era5", "geonames", "ghcnm", "gsoy", "naturalearth", "noaa_gml"}
    assert sources["ghcnm"]["licence"].startswith("No licence stated by NCEI")
    assert sources["ghcnm"]["credit"].startswith("NOAA National Centers")
    assert "doi:10.7289/V5XW4GTH" in sources["ghcnm"]["citation"]
    assert sources["ghcnm"]["date"] == "2026-11-27"
    assert sources["cckp_era5"]["credit"].startswith("World Bank")
    assert sources["gsoy"]["date"] == "2026-11-28"
    assert sources["gsoy"]["files"][0]["sha256"] == "1" * 64
    assert "doi:10.7289/jwpf-y430" in sources["gsoy"]["citation"]
    assert sources["noaa_gml"]["date"] == "2026-06-01"
    assert sources["noaa_gml"]["licence"] == "Public domain"
    assert sources["naturalearth"]["date"] is None
    # The town list of the repository has a date, which does not date the set
    assert sources["geonames"]["date"] > "2026-11-28" == manifest["data_version"].replace(".", "-")
    assert "GeoNames" in sources["geonames"]["credit"]
    units = {m["id"]: (m["unit"], m["anomaly_unit"]) for m in manifest["measurements"]}
    assert units["temperature.mean"] == ("°C", "°C")
    assert units["precipitation.total"] == ("mm", "% of normal")
    assert units["co2.concentration.mauna_loa"] == ("ppm", None)


def test_countries_lists_every_country_and_region_with_a_status(published: Path) -> None:
    countries = read(published, "countries.json")
    assert list(countries) == ["BIG", "NON", "SML", "WLD"]
    assert countries["NON"]["stations"] == 0
    assert list(countries["NON"]["measurements"]) == ["temperature.mean"]  # ERA5 alone
    assert countries["WLD"]["kind"] == "region" and countries["WLD"]["name"] == "World"
    big = countries["BIG"]["measurements"]
    assert countries["SML"]["measurements"]["temperature.mean"]["source"] == "gsoy"
    assert big["temperature.mean"] == {
        "source": "ghcnm",
        "status": "shown",
        "shown_years": 60,
        "first_year": 1961,
        "last_year": 2020,
    }
    assert big["days.min_at_most_-17.8c"]["status"] == "not_applicable"
    assert big["degree_days.heating"]["status"] == "not_enough_data"
    assert countries["BIG"]["stations"] == 3


def test_series_holds_yearly_values_decades_and_trends(published: Path) -> None:
    series = read(published, "series/BIG.json")
    temperature = series["measurements"]["temperature.mean"]
    assert temperature["first_year"] == 1961
    assert len(temperature["value"]) == 60
    assert temperature["stations"] == [3] * 60
    assert temperature["reason"] == [None] * 60
    assert [d["first_year"] for d in temperature["decades"]] == [1961, 1971, 1981, 1991, 2001, 2011]
    assert temperature["decades"][0]["change"] is None
    assert temperature["decades"][1]["change"] == 0.2  # 10 years at 0.02 °C a year
    assert [n["first_year"] for n in temperature["normals"]] == [1961, 1991]
    assert temperature["normals"][1]["change"] == 0.6
    record, since_1971 = temperature["trends"]
    assert record["period"] == "record"
    assert record["rate"] == 0.123  # one decimal more than °C
    assert record["rate_low"] == 0  # -0.0001 rounds to 0, not -0.0
    assert since_1971["rate"] is None and since_1971["reason"] == "fewer than 30 shown years"
    # Where the line sits, with the decimals of the rate.
    assert (record["mean_year"], record["mean_anomaly"]) == (1990.5, -0.054)
    assert since_1971["mean_year"] is None and since_1971["mean_anomaly"] is None
    heating = series["measurements"]["degree_days.heating"]
    assert heating["status"] == "not_enough_data"
    assert set(heating["value"]) == {None}  # the downloads keep the numbers
    assert heating["trends"] == [] and heating["decades"] == [] and heating["normals"] == []
    co2 = read(published, "series/WLD.json")["measurements"]["co2.concentration.mauna_loa"]
    assert co2["status"] == "shown" and co2["first_year"] == 1959
    assert co2["value"][1] == 316.46  # 316.4567 at 2 decimals for ppm
    assert co2["uncertainty"][0] == 0.12
    assert "stations" not in co2


def test_the_world_has_era5_mean_temperature_and_a_mean_of_country_series(
    published: Path,
) -> None:
    """docs/design/world-series.md: mean temperature from ERA5; days without a thaw
    as the mean of the countries with records, with the share of the land they cover."""
    world = read(published, "series/WLD.json")["measurements"]
    temperature = world["temperature.mean"]
    assert temperature["source"] == "cckp_era5" and temperature["status"] == "shown"
    assert temperature["trends"] and temperature["decades"]
    assert "stations" not in temperature and "land_share" not in temperature
    ice = world["days.max_at_most_0c"]
    assert ice["source"] == "gsoy" and ice["status"] == "shown"
    assert set(ice["value"]) == {None} and ice["normal"] is None  # no absolute world value
    shown = [a for a in ice["anomaly"] if a is not None]
    assert len(shown) >= 30
    assert len(ice["land_share"]) == len(ice["anomaly"])
    assert all(0 < share <= 1 for share in ice["land_share"] if share is not None)
    assert ice["stations"] and ice["reason"]
    assert "precipitation.total" not in world  # only GPCC gives it, which this set lacks
    for path in published.glob("map/*.json"):
        assert "WLD" not in json.loads(path.read_text("utf-8"))["countries"], path.name
    countries = read(published, "countries.json")
    assert countries["WLD"]["measurements"]["days.max_at_most_0c"]["status"] == "shown"


def test_values_are_rounded_by_unit(published: Path) -> None:
    def decimals(number: float) -> int:
        text = repr(number)
        return len(text.split(".")[1]) if "." in text else 0

    series = read(published, "series/BIG.json")["measurements"]
    for measurement, places in (("temperature.mean", 2), ("precipitation.total", 1)):
        entry = series[measurement]
        values = [v for v in entry["value"] + entry["anomaly"] if v is not None]
        assert values and max(decimals(v) for v in values) <= places, measurement
    table = read_table(published, "country-series")
    temperature = table.filter(pl.col("unit") == "°C")["value"].drop_nulls()
    assert (temperature == temperature.round(2)).all()
    assert not re.search(r"-0(\.0+)?(?![.0-9])", (published / "series/BIG.json").read_text("utf-8"))


def test_map_holds_only_countries_with_a_shown_series(published: Path) -> None:
    temperature = read(published, "map/temperature.mean.json")
    assert set(temperature["countries"]) == {"BIG", "NON", "SML"}
    assert temperature["countries"]["NON"]["source"] == "cckp_era5"
    # ERA5's anomalies, not its absolute values: those are not mixed with the stations'
    assert set(temperature["countries"]["NON"]["value"]) == {None}
    assert None not in temperature["countries"]["NON"]["anomaly"]
    assert None not in temperature["countries"]["BIG"]["value"][11:71]
    assert temperature["first_year"] == 1950 and temperature["last_year"] == 2025  # ERA5's
    assert len(temperature["countries"]["BIG"]["anomaly"]) == 76
    assert temperature["countries"]["BIG"]["source"] == "ghcnm"
    assert temperature["countries"]["SML"]["source"] == "gsoy"
    assert read(published, "map/degree_days.heating.json")["countries"] == {}
    assert not (published / "map/co2.concentration.mauna_loa.json").exists()


def test_emissions_have_a_map_of_values_and_no_climate_fields(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out", emissions=True)
    run(stages, tmp_path / "publish", now=lambda: MOMENT)
    folder = tmp_path / "publish" / "2026.11.28"
    total, per_person = "co2.emissions.fossil", "co2.emissions.fossil_per_person"
    for path in ("measurements.json", "countries.json", "series/BIG.json", f"map/{total}.json"):
        Draft202012Validator(SCHEMAS[schema_for(path)]).validate(read(folder, path))

    measurements = read(folder, "measurements.json")
    for measurement in (total, per_person):
        info = measurements[measurement]
        assert info["map"] is True and info["kind"] == "series"
        assert info["anomaly_unit"] is None and info["decimals"] == 3
    assert measurements["co2.concentration.mauna_loa"]["map"] is False  # the world's only

    on_map = read(folder, f"map/{total}.json")
    assert set(on_map["countries"]) == {"BIG", "NON"}
    assert on_map["anomaly_unit"] is None
    assert (on_map["first_year"], on_map["last_year"]) == (1900, 2025)
    big = on_map["countries"]["BIG"]
    assert big["source"] == "gcb_fossil_co2"
    assert big["value"][:5] == [0.123, 1.123, 2.123, None, 4.123]
    assert set(big["anomaly"]) == {None} and len(big["anomaly"]) == 126
    assert read(folder, f"map/{per_person}.json")["first_year"] == 1950

    entry = read(folder, "series/BIG.json")["measurements"][total]
    assert entry["status"] == "shown" and entry["normal"] is None
    assert entry["decades"] == entry["normals"] == entry["trends"] == []
    assert not {"stations", "anomaly_smooth", "station_series"} & entry.keys()
    assert not (folder / "station-counts" / f"{total}.json").exists()

    manifest = read(folder, "manifest.json")
    source = next(s for s in manifest["sources"] if s["id"] == "gcb_fossil_co2")
    assert source["licences"] == ["cc-by-4.0"] and source["date"] == "2026-10-26"
    assert source["citation"] == "Andrew & Peters (2026)"
    file = next(f for f in manifest["files"] if f["path"] == f"map/{total}.json")
    assert file["sources"] == ["gcb_fossil_co2", "naturalearth"]
    assert file["commercial_use"] is True and file["restricted"] == []


def test_only_the_burned_share_of_the_fires_has_a_map(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    write_fires(stages)
    run(stages, tmp_path / "publish", now=lambda: MOMENT)
    folder = tmp_path / "publish" / "2026.11.28"
    for path in ("measurements.json", "countries.json", "series/BIG.json", "series/NON.json"):
        Draft202012Validator(SCHEMAS[schema_for(path)]).validate(read(folder, path))

    measurements = read(folder, "measurements.json")
    for measurement, unit in (
        ("fires.burned_area", "hectares"),
        ("fires.burned_area.cropland", "hectares"),
        ("fires.season_length", "months"),
    ):
        info = measurements[measurement]
        assert (info["unit"], info["decimals"], info["kind"]) == (unit, 0, "series")
        assert info["map"] is False and info["anomaly_unit"] is None
        assert not (folder / f"map/{measurement}.json").exists()

    share = "fires.burned_share"
    assert measurements[share] == {
        "name": "Share of land burned by fires",
        "unit": "% of land",
        "anomaly_unit": None,
        "decimals": 6,
        "anomaly_decimals": None,
        "trend_decimals": 7,
        "sources": ["gwis_burned_area"],
        "kind": "series",
        "map": True,
    }
    on_map = read(folder, f"map/{share}.json")
    Draft202012Validator(SCHEMAS[schema_for(f"map/{share}.json")]).validate(on_map)
    assert (on_map["first_year"], on_map["last_year"]) == (2002, 2025)
    assert (on_map["unit"], on_map["anomaly_unit"]) == ("% of land", None)
    # A single pixel in a country as large as Russia is not 0; nothing burned is 0, not null
    assert on_map["countries"]["BIG"]["value"][:3] == [0.000823, 0.000001, 0.000823]
    assert on_map["countries"]["NON"]["value"] == [0] * 24
    assert set(on_map["countries"]) == {"BIG", "NON"}
    entry = read(folder, "series/BIG.json")["measurements"][share]
    assert entry["trends"] == entry["decades"] == entry["normals"] == []
    assert entry["normal"] is None and set(entry["anomaly"]) == {None}
    world = folder / "series/WLD.json"
    assert not world.exists() or share not in world.read_text("utf-8")

    big = read(folder, "series/BIG.json")["measurements"]
    area, season = big["fires.burned_area"], big["fires.season_length"]
    assert area["first_year"] == season["first_year"] == 2002
    # 2003 burned too little for a season, which is not the same as no data
    assert area["value"][:3] == [12346, 21, 12346]
    assert season["value"][:3] == [3, None, 3]
    assert area["trends"] == area["decades"] == area["normals"] == []
    # Nothing burned in NON: 0, not null, and no season at all
    none = read(folder, "series/NON.json")["measurements"]
    assert none["fires.burned_area"]["value"] == [0] * 24
    assert "fires.season_length" not in none
    assert read(folder, "countries.json")["NON"]["measurements"]["fires.burned_area"] == {
        "source": "gwis_burned_area",
        "status": "shown",
        "shown_years": 24,
        "first_year": 2002,
        "last_year": 2025,
    }

    manifest = read(folder, "manifest.json")
    source = next(s for s in manifest["sources"] if s["id"] == "gwis_burned_area")
    assert source["licences"] == ["cc-by-4.0"] and source["date"] == "2026-08-25"
    assert source["citation"] == "European Commission, Joint Research Centre (2026)"
    path = "tables/gwis_burned_area-country-series.parquet"
    file = next(f for f in manifest["files"] if f["path"] == path)
    assert file["sources"] == ["gwis_burned_area", "naturalearth"]
    assert file["commercial_use"] is True and file["restricted"] == []


@pytest.fixture(scope="module")
def with_glaciers(tmp_path_factory: pytest.TempPathFactory) -> Path:
    work = tmp_path_factory.mktemp("glaciers")
    stages = write_stage_outputs(work / "out")
    write_glaciers(stages, work)
    run(stages, work / "publish", now=lambda: MOMENT)
    return work / "publish" / "2026.11.28"


def test_glaciers_have_a_file_per_country_and_tables_of_all(with_glaciers: Path) -> None:
    assert sorted(p.name for p in (with_glaciers / "glaciers").iterdir()) == [
        "BIG.json",
        "NON.json",
    ]
    for code in ("BIG", "NON"):
        document = read(with_glaciers, f"glaciers/{code}.json")
        Draft202012Validator(SCHEMAS["glaciers"]).validate(document)
    big = read(with_glaciers, "glaciers/BIG.json")
    assert (big["name"], big["unit"], big["min_years"]) == ("Big", "m w.e.", 10)
    names = ["Austdalsbreen", "Glaciar Yanamarey", "Rhonegletscher"]
    assert [g["name"] for g in big["glaciers"]] == names
    # The Columbia Glacier of Alaska has three years, so it is in the tables only, but the
    # other one keeps the number that tells them apart
    other = read(with_glaciers, "glaciers/NON.json")
    assert (other["measured"], len(other["glaciers"])) == (5, 4)
    assert other["glaciers"][0]["name"] == "Columbia Glacier (WGMS 76)"

    measured = pl.read_parquet(with_glaciers / "tables/wgms_fog-glaciers.parquet")
    assert measured.height == 8
    assert measured.filter(~pl.col("qualifies"))["glacier"].to_list() == [156]
    assert "glaciers" not in str(read(with_glaciers, "measurements.json"))


def test_the_arrays_of_a_glacier_follow_its_years_and_stretches(with_glaciers: Path) -> None:
    rhone = read(with_glaciers, "glaciers/BIG.json")["glaciers"][2]
    assert (rhone["first_year"], rhone["years"], len(rhone["balance"])) == (1885, 48, 141)
    for name in ("total", "status", "method", "calving_by_year"):
        assert len(rhone[name]) == 141
    gap = 1910 - 1885
    assert rhone["balance"][gap] is rhone["status"][gap] is rhone["calving_by_year"][gap] is None
    first, lead = rhone["stretches"][0], rhone["stretches"][rhone["lead"]]
    assert (first["first_year"], first["last_year"], first["no_total"]) == (1885, 1909, None)
    assert first["total"] == rhone["total"][gap - 1]
    assert first["total"] == pytest.approx(sum(rhone["balance"][:gap]), abs=0.002)
    assert (lead["first_year"], lead["last_year"]) == (2007, 2025)
    assert (lead["total_from"], lead["total"], lead["no_total"]) == (None, None, "ends_in_water")
    assert lead["recent"] == [2025] and lead["calving"] == "not_stated"

    austdalsbreen = read(with_glaciers, "glaciers/BIG.json")["glaciers"][0]
    (whole,) = austdalsbreen["stretches"]
    assert whole["calving"] == "included" and whole["preliminary"] == [2025]
    assert whole["total"] == austdalsbreen["total"][-1]


def test_the_numbers_of_the_glacier_tables_are_rounded(tmp_path: Path) -> None:
    long = {"unit": ["m w.e."], "lead_total": [-1.23456]}
    pl.DataFrame(long).write_parquet(tmp_path / "g.parquet")
    values = {"balance": [0.12345], "uncertainty": [0.98765], "total": [2.71828]}
    pl.DataFrame({"unit": ["m w.e."], **values}).write_parquet(tmp_path / "b.parquet")
    files = {"glaciers": tmp_path / "g.parquet", "balance": tmp_path / "b.parquet"}
    measured, balance = glaciers.read_tables(files)
    assert measured["lead_total"].to_list() == [-1.235]
    assert balance.row(0) == ("m w.e.", 0.123, 0.988, 2.718)


def test_glaciers_carry_the_terms_of_wgms(with_glaciers: Path) -> None:
    manifest = read(with_glaciers, "manifest.json")
    source = next(s for s in manifest["sources"] if s["id"] == "wgms_fog")
    assert source["licences"] == ["wgms"] and source["date"] == "2026-02-10"
    assert source["citation"].endswith("https://doi.org/10.5904/wgms-fog-2026-02-10")
    files = {f["path"]: f for f in manifest["files"]}
    for path in ("glaciers/BIG.json", "tables/wgms_fog-glaciers.csv"):
        assert files[path]["sources"] == ["naturalearth", "wgms_fog"]
        assert files[path]["commercial_use"] is True and files[path]["restricted"] == []


def test_glaciers_matched_to_other_boundaries_are_refused(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    write_glaciers(stages, tmp_path)
    path = stages / "wgms_fog-report.json"
    report = json.loads(path.read_text("utf-8"))
    path.write_text(json.dumps(report | {"inputs": {"boundaries.geojson": "0" * 64}}), "utf-8")
    with pytest.raises(PublishError, match="run `climate-diary wgms-fog`"):
        run(stages, tmp_path / "publish")
    path.unlink()  # a run that stopped half-way leaves tables without a report
    with pytest.raises(PublishError, match="run `climate-diary wgms-fog`"):
        run(stages, tmp_path / "publish")


def test_parquet_tables_join_station_and_source_series(published: Path) -> None:
    table = read_table(published, "country-series")
    assert set(table["source"]) == {"cckp_era5", "ghcnm", "gsoy", "noaa_gml"}
    co2 = table.filter(pl.col("source") == "noaa_gml")
    assert co2["shown"].all() and co2["stations"].is_null().all()
    trends = read_table(published, "country-trends")
    assert set(trends["r1"].drop_nulls()) == {0.123} and set(trends["n_eff"].drop_nulls()) == {41.2}
    years = read_table(published, "station-years")
    assert "quality" in years.columns and set(years["source"]) == {"ghcnm", "gsoy"}
    assert "restricted" not in years.columns


def test_two_runs_give_identical_bytes_apart_from_the_run_time(
    stage_outputs: Path, tmp_path: Path
) -> None:
    run(stage_outputs, tmp_path / "a", now=lambda: MOMENT)
    run(stage_outputs, tmp_path / "b", now=lambda: datetime(2027, 1, 1, tzinfo=UTC))
    a, b = tmp_path / "a" / "2026.11.28", tmp_path / "b" / "2026.11.28"
    files = sorted(p.relative_to(a) for p in a.rglob("*") if p.is_file())
    assert files == sorted(p.relative_to(b) for p in b.rglob("*") if p.is_file())
    for path in files:
        left, right = (a / path).read_bytes(), (b / path).read_bytes()
        if path.name == "manifest.json":
            left, right = (
                json.loads(left) | {"generated_at": None},
                json.loads(right) | {"generated_at": None},
            )
        assert left == right, path


def test_rerun_of_the_same_version_replaces_the_folder(stage_outputs: Path, tmp_path: Path) -> None:
    run(stage_outputs, tmp_path, now=lambda: MOMENT)
    (tmp_path / "2026.11.28" / "stale.json").write_text("{}", encoding="utf-8")
    run(stage_outputs, tmp_path, now=lambda: MOMENT)
    assert not (tmp_path / "2026.11.28" / "stale.json").exists()
    assert [p.name for p in tmp_path.iterdir()] == ["2026.11.28"]


def test_version_can_be_given(stage_outputs: Path, tmp_path: Path) -> None:
    summary = run(stage_outputs, tmp_path, version="2026.11.28.1", now=lambda: MOMENT)
    assert summary["folder"] == tmp_path / "2026.11.28.1"
    assert read(summary["folder"], "series/BIG.json")["data_version"] == "2026.11.28.1"
    with pytest.raises(PublishError, match="not YYYY.MM.DD"):
        run(stage_outputs, tmp_path, version="v1")


def test_a_source_without_a_date_needs_a_version(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out", gsoy_last_modified=None)
    with pytest.raises(PublishError, match="--version"):
        run(stages, tmp_path / "publish")
    assert run(stages, tmp_path / "publish", version="2026.12.01")["version"] == "2026.12.01"


def test_a_changed_input_stops_the_run_and_writes_nothing(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    trends = pl.read_parquet(stages / "gsoy-country-trends.parquet")
    trends.with_columns(rate=pl.lit(9.0)).write_parquet(stages / "gsoy-country-trends.parquet")
    with pytest.raises(PublishError, match="does not match gsoy-country-trends-report.json"):
        run(stages, tmp_path / "publish")
    assert not (tmp_path / "publish").exists()


def test_trends_from_another_yearly_table_are_refused(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    report = json.loads((stages / "gsoy-country-trends-report.json").read_text("utf-8"))
    report["inputs"] = {"gsoy-country-yearly.parquet": "0" * 64}
    (stages / "gsoy-country-trends-report.json").write_text(json.dumps(report), encoding="utf-8")
    with pytest.raises(PublishError, match="run `climate-diary trends`"):
        run(stages, tmp_path / "publish")


def test_a_missing_input_names_the_command_to_run(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    (stages / "gsoy-country-yearly-report.json").unlink()
    with pytest.raises(PublishError, match="climate-diary aggregate"):
        run(stages, tmp_path / "publish")


REJECTED = [
    {"entry": "US1INHN0011.csv", "line": 2, "message": "LATITUDE is not a number: ''"},
    {"entry": "AA000000001.csv", "line": None, "message": "not a CSV file"},
]


def _partial_gsoy(stages: Path, *, errors=REJECTED, quality_status: str = "partial") -> None:
    """Make the GSOY run partial: it rejected `errors`, below its limit."""
    report = read(stages, "gsoy-report.json")
    report["status"] = "partial"
    report["files"] = {"entries": 86215, "read": 86215 - len(errors), "rejected": len(errors)}
    report["errors"] = errors
    (stages / "gsoy-report.json").write_text(json.dumps(report), encoding="utf-8")
    quality = read(stages, "gsoy-quality-report.json")
    quality["input"]["status"] = quality_status
    (stages / "gsoy-quality-report.json").write_text(json.dumps(quality), encoding="utf-8")


def test_a_partial_run_is_published_with_its_rejected_files(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    _partial_gsoy(stages)
    run(stages, tmp_path / "publish", now=lambda: MOMENT)
    manifest = read(tmp_path / "publish" / "2026.11.28", "manifest.json")
    errors = list(Draft202012Validator(SCHEMAS["manifest"]).iter_errors(manifest))
    assert [error.message for error in errors] == []
    sources = {source["id"]: source for source in manifest["sources"]}
    assert sources["gsoy"]["rejected"] == {
        "entries": 86215,
        "files": [
            {"name": "AA000000001.csv", "line": None, "reason": "not a CSV file"},
            {"name": "US1INHN0011.csv", "line": 2, "reason": "LATITUDE is not a number: ''"},
        ],
    }
    assert all("rejected" not in source for key, source in sources.items() if key != "gsoy")


def test_a_complete_run_lists_no_rejected_files(published: Path) -> None:
    assert all("rejected" not in source for source in read(published, "manifest.json")["sources"])


def test_a_partial_run_must_list_its_files_and_agree_with_its_quality_report(
    tmp_path: Path,
) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    _partial_gsoy(stages, errors=[])
    with pytest.raises(PublishError, match="does not list its files"):
        run(stages, tmp_path / "publish")
    _partial_gsoy(stages, quality_status="complete")
    with pytest.raises(PublishError, match="climate-diary quality"):
        run(stages, tmp_path / "publish")


def test_a_source_flag_no_supplier_lists_stops_the_run(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    quality = stages / "gsoy-quality.parquet"
    table = pl.read_parquet(quality)
    table.with_columns(
        pl.when(pl.col("station") == "S1")
        .then(pl.lit("Y"))  # no GSOY supplier carries this flag
        .otherwise(pl.col("source_flag"))
        .alias("source_flag")
    ).write_parquet(quality)
    digest = hashlib.sha256(quality.read_bytes()).hexdigest()
    for name, keys in (
        ("gsoy-quality-report.json", ("outputs", "gsoy-quality.parquet")),
        ("gsoy-country-yearly-report.json", ("inputs", "files", "gsoy-quality.parquet")),
    ):
        report = json.loads((stages / name).read_text("utf-8"))
        found = report
        for key in keys[:-1]:
            found = found[key]
        found[keys[-1]] = digest
        (stages / name).write_text(json.dumps(report), encoding="utf-8")
    with pytest.raises(PublishError) as error:
        run(stages, tmp_path / "publish")
    assert "'Y'" in str(error.value)
    assert "gsoy" in str(error.value)


def test_an_unknown_unit_fails_instead_of_guessing() -> None:
    table = pl.DataFrame({"value": [1.23456], "unit": ["furlongs"]})
    with pytest.raises(PublishError, match="precision.json"):
        round_by_unit(table, ["value"], "unit")


def test_whole_world_map_stays_under_the_size_limit() -> None:
    """249 countries with a value in every year 1763-2026: the worst case for one map file."""
    generator = random.Random(18)
    codes = [f"{a}{b}{c}" for a in "ABCDEFGHIJ" for b in "ABCDE" for c in "ABCDE"][:249]
    years = list(range(1763, 2027))
    document = {
        "countries": {
            code: {
                "source": "cckp_era5",
                "anomaly": [round(generator.gauss(0, 1.2), 2) for _ in years],
                "value": [round(generator.uniform(-20, 30), 2) for _ in years],
            }
            for code in codes
        }
    }
    size = len(gzip.compress(site.dumps(document), compresslevel=9))
    assert size < MAP_LIMIT_GZIP_BYTES


def test_cli_prints_every_file_with_its_size(
    stage_outputs: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    code = main(["publish", "--data-dir", str(stage_outputs), "--out", str(tmp_path)])
    printed = capsys.readouterr().out
    assert code == 0
    assert "Published data version 2026.11.28" in printed
    for path in ("countries.json", "series/BIG.json", "tables/gsoy-station-years.parquet"):
        assert path in printed
    assert "Lifetime comparisons of 1 countries." in printed
    assert "Largest map file: map/" in printed


def test_cli_reports_a_failure(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["publish", "--data-dir", str(tmp_path), "--out", str(tmp_path / "p")]) == 1
    assert "FAILED" in capsys.readouterr().err


def test_fixture_trend_tables_have_the_trends_stage_layout(
    stage_outputs: Path, tmp_path: Path
) -> None:
    """The fixture writes its own decadal and trend tables (with values the tests can
    predict); the real stage must write the same columns and types."""
    copy = Path(shutil.copytree(stage_outputs, tmp_path / "out"))
    trends_run(copy)
    write_era5_stages(copy)  # the comparison reads the new station trends
    for name in (
        "gsoy-country-decadal.parquet",
        "gsoy-country-trends.parquet",
        "gsoy-country-smoothed.parquet",
    ):
        real = pl.read_parquet_schema(copy / name)
        assert pl.read_parquet_schema(stage_outputs / name) == real, name
    run(copy, tmp_path / "publish", now=lambda: MOMENT)


def test_a_failed_swap_puts_the_previous_set_back(
    stage_outputs: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    run(stage_outputs, tmp_path, now=lambda: MOMENT)
    before = (tmp_path / "2026.11.28" / "manifest.json").read_bytes()
    rename = Path.rename

    def locked(self: Path, target: Path) -> Path:
        if self.name.endswith(".part"):
            raise PermissionError("a file is open")
        return rename(self, target)

    monkeypatch.setattr(Path, "rename", locked)
    with pytest.raises(PermissionError):
        run(stage_outputs, tmp_path, now=lambda: datetime(2027, 1, 1, tzinfo=UTC))
    assert (tmp_path / "2026.11.28" / "manifest.json").read_bytes() == before
    assert [p.name for p in tmp_path.iterdir()] == ["2026.11.28"]


def test_an_input_with_an_unexpected_layout_fails_cleanly(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    yearly = pl.read_parquet(stages / "gsoy-country-yearly.parquet").drop("shown")
    yearly.write_parquet(stages / "gsoy-country-yearly.parquet")
    report = json.loads((stages / "gsoy-country-yearly-report.json").read_text("utf-8"))
    report["outputs"]["gsoy-country-yearly.parquet"] = hashlib.sha256(
        (stages / "gsoy-country-yearly.parquet").read_bytes()
    ).hexdigest()
    (stages / "gsoy-country-yearly-report.json").write_text(json.dumps(report), encoding="utf-8")
    with pytest.raises(PublishError):
        run(stages, tmp_path / "publish")


def test_measurements_give_the_decimals_of_every_number(published: Path) -> None:
    measurements = read(published, "measurements.json")
    precipitation = measurements["precipitation.total"]
    assert (precipitation["decimals"], precipitation["anomaly_decimals"]) == (1, 1)
    assert precipitation["trend_decimals"] == 2
    co2 = measurements["co2.concentration.mauna_loa"]
    assert (co2["anomaly_decimals"], co2["trend_decimals"]) == (None, 3)


def test_schema_reasons_are_the_aggregate_stage_reasons() -> None:
    from climate_diary.aggregate import series, world
    from climate_diary.trends.gridded import TOO_FEW_GAUGES

    reasons = SCHEMAS["series"]["$defs"]["reason"]["enum"]
    expected = {
        series.NOT_APPLICABLE,
        series.NEARLY_EVERY_DAY,
        series.MOSTLY_AT_LIMIT,
        series.NO_STATION,
        series.NO_STATION_THIS_YEAR,
        series.NOT_SETTLED,
        series.NO_BASELINE,
        series.TOO_FEW_STATIONS,
        series.TOO_FEW_BOXES,
        world.TOO_LITTLE_LAND,
        TOO_FEW_GAUGES,
    }
    assert set(reasons) == expected | {None}


def test_the_site_shows_the_station_series_and_another_source_only_where_there_is_none(
    published: Path,
) -> None:
    big = read(published, "series/BIG.json")["measurements"]["temperature.mean"]
    assert big["source"] == "ghcnm" and big["first_year"] == 1961
    non = read(published, "series/NON.json")["measurements"]["temperature.mean"]
    assert non["source"] == "cckp_era5" and non["status"] == "shown"
    assert non["first_year"] == 1950 and non["value"][0] == 26.0
    assert non["anomaly_unit"] == "°C" and "stations" not in non
    assert read(published, "measurements.json")["temperature.mean"]["sources"] == [
        "cckp_era5",
        "ghcnm",
        "gsoy",
    ]
    summary = read(published, "countries.json")["NON"]["measurements"]["temperature.mean"]
    assert summary["source"] == "cckp_era5" and summary["status"] == "shown"
    table = read_table(published, "country-series")
    both = table.filter(
        (pl.col("country") == "BIG") & (pl.col("measurement") == "temperature.mean")
    )
    assert set(both["source"]) == {"cckp_era5", "ghcnm", "gsoy"}


def test_another_source_is_the_headline_where_the_station_series_has_too_little_data(
    published: Path,
) -> None:
    table = read_table(published, "country-series")
    station = pl.col("source").is_in(["gsoy", "ghcnm"])
    short = (pl.col("country") == "BIG") & station & (pl.col("year") < 2001)
    table = table.with_columns(shown=pl.when(short).then(False).otherwise(pl.col("shown")))
    chosen = site.site_series(table).filter(pl.col("measurement") == "temperature.mean")
    by_country = dict(chosen.select("country", "source").unique().iter_rows())
    assert by_country == {"BIG": "cckp_era5", "NON": "cckp_era5", "SML": "gsoy", "WLD": "cckp_era5"}
    names = {"BIG": "Big", "NON": "Non", "SML": "Small"}
    chosen_all = site.site_series(table)
    info = site.measurement_info(table)
    countries = site.countries_document(chosen_all, info, names, {})
    documents = site.series_documents(
        chosen_all,
        read_table(published, "country-decadal"),
        read_table(published, "country-trends"),
        info,
        countries,
        "2026.11.28",
        all_series=table,
        smoothed=read_table(published, "country-smoothed"),
    )
    big = documents["BIG"]["measurements"]["temperature.mean"]
    assert big["source"] == "cckp_era5" and big["status"] == "shown"
    assert big["decades"] == big["normals"] == big["trends"] == []  # never the station series'
    assert big["station_series"]["source"] == "ghcnm"
    assert big["station_series"]["status"] == "not_enough_data"
    assert big["station_series"]["shown_years"] == 20
    assert len(big["station_series"]["stations"]) == len(big["station_series"]["reason"]) == 60
    assert "comparison" not in big
    assert list(Draft202012Validator(SCHEMAS["series"]).iter_errors(documents["BIG"])) == []
    assert licences.series_file_sources(documents["BIG"]) >= {"cckp_era5", "ghcnm"}
    assert Keys(
        pl.DataFrame({"source": ["ghcnm"], "country": ["BIG"], "measurement": ["temperature.mean"]})
    ).in_series_file(documents["BIG"]) == {"ghcnm"}
    assert countries["BIG"]["measurements"]["temperature.mean"]["source"] == "cckp_era5"
    heating = site.site_series(table).filter(
        (pl.col("country") == "BIG") & (pl.col("measurement") == "degree_days.heating")
    )
    assert set(heating["source"]) == {"gsoy"}  # no other source: the station series stays


def test_the_primary_station_source_has_the_other_as_a_comparison_line(published: Path) -> None:
    big = read(published, "series/BIG.json")["measurements"]
    temperature = big["temperature.mean"]
    assert temperature["source"] == "ghcnm" and "primary_missing" not in temperature
    comparison, era5 = temperature["comparison"]
    assert era5["source"] == "cckp_era5"
    assert (
        comparison["source"] == "gsoy"
        and "trends" not in comparison
        and comparison["first_year"] == 1961
    )
    assert len(comparison["anomaly"]) == 60 and None not in comparison["anomaly"]
    assert [d["first_year"] for d in temperature["decades"]][0] == 1961
    rain = big["precipitation.total"]
    assert rain["source"] == "gsoy"
    assert "comparison" not in rain and "primary_missing" not in rain


def test_a_stand_in_says_why_the_primary_source_is_missing(published: Path) -> None:
    small = read(published, "series/SML.json")["measurements"]["temperature.mean"]
    assert small["source"] == "gsoy" and small["status"] == "shown"
    assert small["primary_missing"] == {"source": "ghcnm", "shown_years": 21, "reason": None}
    assert "comparison" not in small  # 21 years are too few for a line of their own


def _station_rows(published: Path) -> pl.DataFrame:
    table = read_table(published, "country-series")
    return table.filter(
        (pl.col("measurement") == "temperature.mean") & pl.col("stations").is_not_null()
    )


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        (None, "no station takes part"),
        ("no 1991–2020 baseline", "no 1991–2020 baseline"),
        ("too few boxes", "too few boxes"),
    ],
)
def test_why_the_primary_source_is_missing(
    published: Path, change: str | None, expected: str
) -> None:
    table = _station_rows(published).filter(pl.col("country") == "BIG")
    primary = pl.col("source") == "ghcnm"
    if change is None:
        table = table.filter(~primary)
    else:
        table = table.with_columns(
            shown=pl.when(primary).then(False).otherwise(pl.col("shown")),
            reason=pl.when(primary).then(pl.lit(change)).otherwise(pl.col("reason")),
        )
    chosen = site.site_series(table)
    info = site.measurement_info(table)
    documents = site.series_documents(
        chosen,
        read_table(published, "country-decadal"),
        read_table(published, "country-trends"),
        info,
        site.countries_document(chosen, info, {"BIG": "Big"}, {}),
        "2026.11.28",
        all_series=table,
        smoothed=read_table(published, "country-smoothed"),
    )
    entry = documents["BIG"]["measurements"]["temperature.mean"]
    assert entry["source"] == "gsoy"
    assert entry["primary_missing"] == {"source": "ghcnm", "shown_years": 0, "reason": expected}


def test_a_station_source_not_listed_for_a_measurement_is_refused(published: Path) -> None:
    table = _station_rows(published).with_columns(measurement=pl.lit("temperature.max"))
    with pytest.raises(PublishError, match="station_choice.json"):
        site.site_series(table)


def test_a_missing_second_station_source_names_the_command(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    (stages / "ghcnm-country-yearly-report.json").unlink()
    with pytest.raises(PublishError, match="climate-diary aggregate --source ghcnm"):
        run(stages, tmp_path / "publish")


def _files(published: Path) -> dict[str, dict]:
    return {entry["path"]: entry for entry in read(published, "manifest.json")["files"]}


def test_every_file_has_the_licences_of_its_sources(published: Path) -> None:
    manifest = read(published, "manifest.json")
    licences = {licence["id"]: licence for licence in manifest["licences"]}
    sources = {source["id"]: source["licences"] for source in manifest["sources"]}
    held = {source["id"]: source["restricted_licences"] for source in manifest["sources"]}
    assert set(licences) == {i for ids in (*sources.values(), *held.values()) for i in ids}
    for entry in manifest["files"]:
        assert entry["sources"] and set(entry["sources"]) <= set(sources), entry["path"]
        assert set(entry["restricted"]) <= set(entry["sources"]), entry["path"]
        expected = sorted(
            {i for source in entry["sources"] for i in sources[source]}
            | {i for source in entry["restricted"] for i in held[source]}
        )
        assert entry["licences"] == expected, entry["path"]
        commercial = all(licences[i]["commercial_use"] for i in expected)
        assert entry["commercial_use"] is commercial, entry["path"]


def test_each_file_names_the_sources_it_is_made_from(published: Path) -> None:
    sources = {path: entry["sources"] for path, entry in _files(published).items()}
    stations = ["ghcnm", "gsoy", "naturalearth"]
    everything = ["cckp_era5", "ghcnm", "gsoy", "naturalearth", "noaa_gml"]
    # CO2, ERA5's mean temperature and a mean of GSOY's countries
    assert sources["series/WLD.json"] == ["cckp_era5", "gsoy", "naturalearth", "noaa_gml"]
    assert sources["series/NON.json"] == ["cckp_era5", "naturalearth"]
    assert sources["series/BIG.json"] == ["cckp_era5", *stations]  # ERA5 runs beside
    assert sources["lifetime/BIG.json"] == ["gsoy", "naturalearth"]
    assert sources["towns/BIG.json"] == ["geonames", "gsoy", "naturalearth"]
    assert sources["town-stations/BIG/1.json"] == ["geonames", "gsoy", "naturalearth"]
    assert sources["series/SML.json"] == stations  # GHCN-Monthly says why GSOY stands in
    assert sources["map/temperature.mean.json"] == ["cckp_era5", *stations]
    assert sources["map/precipitation.total.json"] == ["gsoy", "naturalearth"]
    assert sources["map/degree_days.heating.json"] == ["gsoy", "naturalearth"]  # empty map
    assert sources["countries.json"] == everything
    assert sources["measurements.json"] == ["cckp_era5", "ghcnm", "gsoy", "noaa_gml"]
    for source in ("ghcnm", "gsoy"):
        of_countries = [source, "naturalearth"]
        assert sources[f"tables/{source}-stations.parquet"] == of_countries
        for suffix in ("", "-restricted"):
            assert sources[f"tables/{source}-station-years{suffix}.parquet"] == [source]
            for role in ("series", "decadal", "trends", "smoothed"):
                path = f"tables/{source}-country-{role}{suffix}.parquet"
                assert sources[path] == of_countries, path
    assert sources["tables/noaa_gml-country-series.parquet"] == ["noaa_gml"]  # the world only
    assert sources["tables/cckp_era5-country-series.parquet"] == ["cckp_era5", "naturalearth"]
    assert sources["tables/cckp_era5-country-smoothed.parquet"] == ["cckp_era5", "naturalearth"]


def test_files_holding_station_values_are_not_free_for_commercial_use(published: Path) -> None:
    files = _files(published)
    # The world's days without a thaw are a mean of country series, BIG's restricted one too
    assert files["series/WLD.json"]["commercial_use"] is False
    assert "noaa-gml" in files["series/WLD.json"]["licences"]
    assert files["series/NON.json"]["commercial_use"] is True
    assert files["series/NON.json"]["licences"] == ["cc-by-4.0", "natural-earth"]
    assert files["series/BIG.json"]["commercial_use"] is False
    sources = {s["id"]: s for s in read(published, "manifest.json")["sources"]}
    assert sources["gsoy"]["licences"] == ["cocorahs", "eccc", "ncei"]
    assert sources["ghcnm"]["licences"] == GHCNM_LICENCES
    for source in ("gsoy", "ghcnm"):
        free = files[f"tables/{source}-station-years.parquet"]
        assert free["licences"] == sources[source]["licences"], source
        # Without restricted values a file of station values may be used commercially
        assert free["commercial_use"] is True, source
        kept = files[f"tables/{source}-station-years-restricted.parquet"]
        assert kept["commercial_use"] is False, source
    assert files["tables/gsoy-country-series-restricted.parquet"]["licences"] == sorted(
        {*sources["gsoy"]["licences"], "ecad", "ncei-synoptic", "natural-earth"}
    )
    for name in ("noaa_gml", "cckp_era5"):
        assert files[f"tables/{name}-country-series.parquet"]["commercial_use"] is True
    # GHCN-Monthly's flag S is the Global Summary of the Day too
    assert sources["gsoy"]["restricted_licences"] == ["ecad", "ncei-synoptic"]
    assert sources["ghcnm"]["restricted_licences"] == GHCNM_RESTRICTED
    assert sources["noaa_gml"]["restricted_licences"] == []
    assert "Free to use" not in sources["gsoy"]["licence"]
    assert files["series/SML.json"]["commercial_use"] is False


GHCNM_RESTRICTED = ["ecad", "ecad-monthly", "hadisd", "histalp", "ncei-synoptic", "sacad"]
GHCNM_LICENCES = [
    "amrc",
    "cocorahs",
    "dwd",
    "eccc",
    "jma",
    "meteoswiss",
    "metno",
    "ncei",
    "nsidc-central-asia",
    "scar-reader",
    "smhi",
    "ukmo",
    "wmo",
]
RESTRICTED_LICENCES = set(GHCNM_RESTRICTED)
# The 91 flags of NCEI's ghcnm-flags.txt (docs/research/ghcnm-source-terms.md)
GHCNM_FLAGS = set(
    r"""!"#$&'*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\]^_`abcdefghijklmnopqrstuvwxyz{|}~"""
)
# "Not settled" in that note, and Australia (a, probably open)
GHCNM_NO_TERMS = set(
    r"""a"rU_IyJsG{wivt`['qQ+9g2>bfmxo.zL!u^Vl\Oc~Y-/en"""
    "j14p"
)


def test_restricted_values_are_only_in_files_marked_restricted(published: Path) -> None:
    """BIG has a restricted precipitation series (one ECA&D value at B1) beside unrestricted
    ones; SML's GHCN-Monthly series holds one synoptic month of a station outside the US."""
    files = _files(published)
    for path, entry in files.items():
        carries = RESTRICTED_LICENCES & set(entry["licences"])
        assert bool(carries) is bool(entry["restricted"]), path
        if entry["restricted"]:
            assert entry["commercial_use"] is False, path
    restricted = {path: entry["restricted"] for path, entry in files.items() if entry["restricted"]}
    assert restricted == {
        "compare/BIG.json": ["gsoy"],
        "compare/WLD.json": ["gsoy"],
        "countries.json": ["gsoy"],
        "lifetime/BIG.json": ["gsoy"],  # its precipitation
        "map/days.max_at_most_0c.json": ["gsoy"],
        "map/precipitation.total.json": ["gsoy"],
        "series/BIG.json": ["gsoy"],
        "series/SML.json": ["ghcnm"],  # why GSOY stands in: GHCN-Monthly's shown years
        "series/WLD.json": ["gsoy"],  # a mean of countries, BIG among them
        "stations/BIG/days.max_at_most_0c/1961.json": ["gsoy"],
        "stations/BIG/precipitation.total/1961.json": ["gsoy"],
        "tables/ghcnm-country-decadal-restricted.csv": ["ghcnm"],
        "tables/ghcnm-country-decadal-restricted.parquet": ["ghcnm"],
        "tables/ghcnm-country-series-restricted.csv": ["ghcnm"],
        "tables/ghcnm-country-series-restricted.parquet": ["ghcnm"],
        "tables/ghcnm-country-smoothed-restricted.csv": ["ghcnm"],
        "tables/ghcnm-country-smoothed-restricted.parquet": ["ghcnm"],
        "tables/ghcnm-country-trends-restricted.csv": ["ghcnm"],
        "tables/ghcnm-country-trends-restricted.parquet": ["ghcnm"],
        "tables/ghcnm-station-years-restricted.parquet": ["ghcnm"],
        "tables/gsoy-country-decadal-restricted.csv": ["gsoy"],
        "tables/gsoy-country-decadal-restricted.parquet": ["gsoy"],
        "tables/gsoy-country-series-restricted.csv": ["gsoy"],
        "tables/gsoy-country-series-restricted.parquet": ["gsoy"],
        "tables/gsoy-country-smoothed-restricted.csv": ["gsoy"],
        "tables/gsoy-country-smoothed-restricted.parquet": ["gsoy"],
        "tables/gsoy-country-trends-restricted.csv": ["gsoy"],
        "tables/gsoy-country-trends-restricted.parquet": ["gsoy"],
        "tables/gsoy-station-years-restricted.parquet": ["gsoy"],
        "town-stations/BIG/1.json": ["gsoy"],  # B1's record
    }


def test_lifetimes_follow_from_the_published_series(published: Path) -> None:
    series = read(published, "series/BIG.json")["measurements"]["precipitation.total"]
    rain = read(published, "lifetime/BIG.json")["measurements"]["precipitation.total"]
    assert (rain["latest"]["first_year"], rain["latest"]["last_year"]) == (2011, 2020)
    assert rain["births"][-1]["birth_year"] == 2001
    values = series["value"][1980 - series["first_year"] :][:10]
    row = next(row for row in rain["births"] if row["birth_year"] == 1980)
    assert (row["years"], row["value"]) == (10, round(sum(values) / 10, 1))
    assert row["change"] == round(rain["latest"]["value"] - row["value"], 1)


def test_a_series_with_one_restricted_value_is_restricted_as_a_whole(published: Path) -> None:
    key = ["source", "country", "measurement"]
    for name in ("country-series", "country-decadal", "country-trends", "country-smoothed"):
        free = read_table(published, name)
        kept = read_table(published, name, restricted=True)
        assert free.join(kept.select(key).unique(), on=key, how="semi").is_empty(), name
        assert free.schema == kept.schema, name
    kept = read_table(published, "country-series", restricted=True)
    assert kept.select(key).unique().sort(key).rows() == [
        ("ghcnm", "SML", "temperature.mean"),
        ("gsoy", "BIG", "days.max_at_most_0c"),
        ("gsoy", "BIG", "precipitation.total"),
        ("gsoy", "WLD", "days.max_at_most_0c"),  # a mean with BIG's in it
    ]
    big = kept.filter(
        (pl.col("country") == "BIG") & (pl.col("measurement") == "precipitation.total")
    )
    assert big["year"].to_list() == list(range(1961, 2021))  # every year, not only 1990
    free = read_table(published, "country-series")
    big = free.filter((pl.col("country") == "BIG") & (pl.col("source") == "gsoy"))
    assert "temperature.mean" in set(big["measurement"])  # BIG's other series stay free
    assert "precipitation.total" not in set(big["measurement"])
    trends = read_table(published, "country-trends", restricted=True)
    assert set(trends["measurement"]) == {
        "days.max_at_most_0c",
        "precipitation.total",
        "temperature.mean",
    }


def test_station_years_are_split_by_station_and_measurement(
    stage_outputs: Path, published: Path
) -> None:
    """One flagged value makes every value of its station and measurement restricted."""
    free = read_table(published, "station-years")
    kept = read_table(published, "station-years", restricted=True)
    assert free.schema == kept.schema
    counts = (
        kept.group_by("source", "station", "measurement")
        .len()
        .sort("source", "station", "measurement")
    )
    assert counts.rows() == [
        ("ghcnm", "S1", "temperature.mean", 21),
        ("gsoy", "B1", "days.max_at_most_0c", 60),
        ("gsoy", "B1", "precipitation.total", 60),
        ("gsoy", "X1", "temperature.mean", 1),
    ]
    every = sum(
        pl.read_parquet(stage_outputs / f"{source}-quality.parquet").height
        for source in ("ghcnm", "gsoy")
    )
    assert free.height + kept.height == every
    b1 = free.filter(pl.col("station") == "B1")
    assert "precipitation.total" not in set(b1["measurement"])
    assert "temperature.mean" in set(b1["measurement"])  # B1's other measurements stay free


@pytest.mark.parametrize(
    ("source", "station", "flags", "restricted"),
    [
        ("gsoy", "GM000010147", ["E"], True),
        ("gsoy", "USW00094728", ["E"], True),  # ECA&D's terms hold everywhere
        ("gsoy", "JA000047662", ["S"], True),
        ("gsoy", "JA000047662", ["2"], True),
        ("gsoy", "USW00094728", ["S"], False),  # US government data
        ("gsoy", "RQW00011641", ["S"], True),  # Puerto Rico: not one of the 50 states
        ("gsoy", "JA000047662", ["I"], False),  # no terms found: on NOAA's statement
        ("gsoy", "JA000047662", [None], False),
        ("ghcnm", "GM000010147", ["W"] * 11 + ["E"], True),
        ("ghcnm", "JA000047662", ["S"] + ["W"] * 11, True),
        ("ghcnm", "USW00094728", ["S"] * 12, False),
        ("ghcnm", "AR000087860", ["2"] * 12, False),  # an Argentine collection, not synoptic
        ("ghcnm", "GM000010147", ["W"] * 11 + ["k"], True),  # ECA&D's monthly series
        ("ghcnm", "USW00094728", ["]"] + ["W"] * 11, True),  # HadISD, in the US too
        ("ghcnm", "AU000005901", ["h"] * 12, True),  # HISTALP
        ("ghcnm", "IDM00096745", ["W"] * 5 + [":"] + ["W"] * 6, True),  # SACA&D
        ("ghcnm", "ASN00066062", ["a"] * 12, False),  # no terms found: on NCEI's distribution
        ("gsoy", "GM000010147", ["k"], False),  # these letters are GHCN-Monthly's
        ("ghcnm", "JA000047662", [" "] * 12, False),
    ],
)
def test_which_values_are_restricted(
    source: str, station: str, flags: list[str | None], restricted: bool
) -> None:
    if source == "gsoy":
        row = {"station": [station], "source_flag": flags, "attributes": flags}
    else:
        row = {"station": [station], "attributes": ["".join(f"  {f}" for f in flags)]}
    table = pl.DataFrame(row, schema=dict.fromkeys(row, pl.String))
    marked = table.select(is_flagged(source, table.columns))
    assert marked.to_series().to_list() == [restricted]


def test_a_gsoy_flag_no_supplier_lists_is_found() -> None:
    flags = ["0", "E", None, "", " "]
    row = {"station": ["S1"] * len(flags), "source_flag": flags, "attributes": flags}
    table = pl.DataFrame(row, schema=dict.fromkeys(row, pl.String))
    assert unlisted_flags("gsoy", table) == []
    flags += ["Y", "k"]  # `k` is a GHCN-Monthly flag, not a GSOY one
    row["station"] = ["S1"] * len(flags)
    table = pl.DataFrame(row, schema=dict.fromkeys(row, pl.String))
    assert unlisted_flags("gsoy", table) == ["Y", "k"]


@pytest.mark.parametrize(
    ("station", "flags", "restricted"),
    [
        ("NZ000937470", "0", False),
        ("NZ000937470", "02", True),
        ("USW00094728", "SW", False),  # US government data
        ("USW00094728", "EW", True),
    ],
)
def test_a_frost_free_season_has_the_terms_of_all_its_stations_years(
    station: str, flags: str, restricted: bool
) -> None:
    """A flagged year may have no season of its own, so the others name its flag."""
    row = {"station": [station], "source_flag": ["0"], "attributes": [f"0,1003;0,0402;{flags}"]}
    table = pl.DataFrame(row)
    assert table.select(is_flagged("gsoy", table.columns)).to_series().to_list() == [restricted]
    assert unlisted_flags("gsoy", table) == []
    odd = table.with_columns(attributes=pl.lit(";;0%"))
    assert unlisted_flags("gsoy", odd) == ["%"]


def test_station_years_are_the_same_in_groups_of_stations(tmp_path: Path) -> None:
    quality = tmp_path / "gsoy-quality.parquet"
    rows = [
        {
            "source": "gsoy",
            "station": f"S{station}",
            "year": year,
            "measurement": "temperature.mean",
            "value": station + year / 1000,
            "unit": "°C",
            "source_flag": "E" if (station, year) == (3, 2001) else "0",
            "attributes": "0",
        }
        for year in (2002, 2000, 2001)
        for station in (4, 0, 3, 1, 2)
    ]
    pl.DataFrame(rows).write_parquet(quality)
    inputs = Inputs(tmp_path, stations={"gsoy": {"quality": quality}})
    (whole,) = tables.station_years(inputs, "gsoy")
    parts = list(tables.station_years(inputs, "gsoy", stations_at_once=2))
    assert [part.height for part in parts] == [6, 6, 3]
    assert pl.concat(parts).equals(whole)
    assert whole["station"].to_list() == [f"S{n}" for n in range(5) for _ in range(3)]
    assert whole.filter("restricted")["station"].to_list() == ["S3"] * 3
    pl.DataFrame(rows).clear().write_parquet(quality)
    assert [part.height for part in tables.station_years(inputs, "gsoy")] == [0]


@pytest.mark.parametrize(
    ("flags", "unlisted"),
    [(["W"] * 12, []), ([" "] * 12, []), (["W"] * 11 + ["%"], ["%"])],
)
def test_a_ghcnm_flag_no_supplier_lists_is_found(flags: list[str], unlisted: list[str]) -> None:
    row = {"station": ["JA000047662"], "attributes": ["".join(f"  {f}" for f in flags)]}
    table = pl.DataFrame(row, schema=dict.fromkeys(row, pl.String))
    assert unlisted_flags("ghcnm", table) == unlisted


def test_check_source_flags_names_the_source_and_its_flag(tmp_path: Path) -> None:
    quality = tmp_path / "gsoy-quality.parquet"
    flags = ["k", "E"]
    pl.DataFrame(
        {"station": ["S1", "S2"], "source_flag": flags, "attributes": flags}
    ).write_parquet(quality)
    inputs = Inputs(tmp_path, stations={"gsoy": {"quality": quality}})
    with pytest.raises(PublishError, match=r"the gsoy quality table holds the source flag 'k'"):
        check_source_flags(inputs)


def test_one_flagged_value_restricts_its_station_and_measurement() -> None:
    table = pl.DataFrame(
        {
            "station": ["GM1", "GM1", "GM1", "GM2"],
            "measurement": ["p", "p", "t", "p"],
            "source_flag": ["E", "I", "I", None],
            "attributes": ["E", "I", "I", None],
        }
    )
    marked = table.select(is_restricted("gsoy", table.columns)).to_series().to_list()
    assert marked == [True, True, False, False]


def test_a_comparison_line_or_missing_primary_makes_a_series_file_restricted() -> None:
    keys = Keys(
        pl.DataFrame({"source": ["gsoy"], "country": ["DEU"], "measurement": ["temperature.mean"]})
    )
    shown = {"source": "ghcnm", "comparison": [{"source": "gsoy"}]}
    assert keys.in_series_file({"code": "DEU", "measurements": {"temperature.mean": shown}}) == {
        "gsoy"
    }
    assert (
        keys.in_series_file({"code": "FRA", "measurements": {"temperature.mean": shown}}) == set()
    )
    stand_in = {"source": "ghcnm", "primary_missing": {"source": "gsoy"}}
    document = {"code": "DEU", "measurements": {"temperature.mean": stand_in}}
    assert keys.in_series_file(document) == {"gsoy"}


def test_every_table_states_its_terms_in_its_metadata(published: Path) -> None:
    files = _files(published)
    for path in (p for p in files if p.endswith(".parquet")):
        meta = pl.read_parquet_metadata(published / path)
        assert meta["climate_diary.licences"] == ", ".join(files[path]["licences"]), path
        free = not files[path]["restricted"]
        assert meta["climate_diary.commercial_use"] == ("yes" if free else "no"), path
        restricted = ", ".join(files[path]["restricted"]) or "none"
        assert meta["climate_diary.restricted"] == restricted, path
    meta = pl.read_parquet_metadata(published / "tables/gsoy-country-series-restricted.parquet")
    assert "Klein Tank" in meta["climate_diary.terms"]
    meta = pl.read_parquet_metadata(published / "tables/gsoy-country-series.parquet")
    assert "Klein Tank" not in meta["climate_diary.terms"]


def test_a_quality_table_without_source_flags_is_refused() -> None:
    with pytest.raises(PublishError, match="source_flag"):
        is_flagged("gsoy", ["station", "value"])
    with pytest.raises(PublishError, match="attributes"):
        is_flagged("ghcnm", ["station", "source_flag"])
    with pytest.raises(PublishError, match="elsewhere"):
        is_flagged("elsewhere", ["station"])


def test_suppliers_and_source_licences_agree() -> None:
    """Each station supplier is named with its terms; the licences of the restricted
    suppliers are the source's restricted licences, the others among its own."""
    texts = licences.source_texts()
    for source in ("gsoy", "ghcnm"):
        suppliers = listed_suppliers(source)
        assert all(s["name"] and s["terms"] for s in suppliers), source
        flags = [flag for s in suppliers for flag in s["flags"]]
        assert len(flags) == len(set(flags)), source
        held = {i for s in suppliers if s["restricted"] for i in s["licences"]}
        assert sorted(held) == texts[source]["restricted_licences"], source
        rest = {i for s in suppliers if not s["restricted"] for i in s["licences"]}
        assert rest <= set(texts[source]["licences"]), source
        assert not held & set(texts[source]["licences"]), source
        assert not any(licences.definitions()[i]["commercial_use"] for i in held)
    gsoy = {flag for s in listed_suppliers("gsoy") for flag in s["flags"]}
    # The 34 flags of docs/research/station-source-terms.md, "Counts"
    assert gsoy == set("0aEICm67rNTUWXsSGZRQK12BHfFbzMudAD")
    ghcnm = listed_suppliers("ghcnm")
    flags = [flag for s in ghcnm for flag in s["flags"]]
    assert set(flags) == GHCNM_FLAGS and len(flags) == 91
    assert {f for s in ghcnm if s["restricted"] == "everywhere" for f in s["flags"]} == set("Ek]h:")
    unfound = [s for s in ghcnm if not s["licences"]]
    assert {f for s in unfound for f in s["flags"]} == GHCNM_NO_TERMS
    for supplier in unfound:
        assert "NCEI's distribution" in supplier["terms"], supplier["name"]
        assert "terms" in supplier["terms"] and "found" in supplier["terms"], supplier["name"]
    assert listed_suppliers("noaa_gml") == []


def test_hadisd_files_carry_its_statement_of_usage(published: Path) -> None:
    meta = pl.read_parquet_metadata(published / "tables/ghcnm-country-series-restricted.parquet")
    assert "similar statement of usage policy" in meta["climate_diary.terms"]
    assert "Non-Commercial Government Licence" in meta["climate_diary.terms"]


def test_no_licence_says_the_ghcnm_terms_are_unchecked() -> None:
    assert "ghcnm-unchecked" not in licences.definitions()
    for text in licences.source_texts().values():
        assert "ghcnm-unchecked" not in [
            *text.get("licences", []),
            *text.get("restricted_licences", []),
        ]
    for source in ("gsoy", "ghcnm"):
        assert all("ghcnm-unchecked" not in s["licences"] for s in listed_suppliers(source))


def test_every_source_text_names_defined_licences() -> None:
    texts = json.loads((Path(site.__file__).with_name("sources.json")).read_text("utf-8"))
    for source, text in texts.items():
        assert text["licences"] and set(text["licences"]) <= set(licences.definitions()), source


def test_a_source_without_a_licence_is_not_published(
    stage_outputs: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    texts = {**publish_run._source_texts()}
    texts["noaa_gml"] = {"name": "Atmospheric CO2"}
    monkeypatch.setattr(publish_run, "_source_texts", lambda: texts)
    with pytest.raises(PublishError, match="noaa_gml"):
        run(stage_outputs, tmp_path / "publish")
    assert not (tmp_path / "publish" / "2026.11.28").exists()


def test_a_file_may_not_name_a_source_the_manifest_lacks() -> None:
    with pytest.raises(PublishError, match="nowhere"):
        licences.file_terms({"nowhere"}, {"gsoy": ["ncei"]})
    with pytest.raises(PublishError, match="no source"):
        licences.file_terms(set(), {"gsoy": ["ncei"]})


def test_restricted_values_need_a_source_and_its_licences() -> None:
    with pytest.raises(PublishError, match="not its sources"):
        licences.file_terms({"gsoy"}, {"gsoy": ["ncei"]}, restricted={"ghcnm"})
    with pytest.raises(PublishError, match="no licence for them"):
        licences.file_terms({"gsoy"}, {"gsoy": ["ncei"]}, restricted={"gsoy"})
    terms = licences.file_terms(
        {"gsoy"}, {"gsoy": ["ncei"]}, restricted={"gsoy"}, restricted_licences={"gsoy": ["ecad"]}
    )
    assert terms == {
        "sources": ["gsoy"],
        "restricted": ["gsoy"],
        "licences": ["ecad", "ncei"],
        "commercial_use": False,
    }


def test_the_era5_headline_has_anomalies_decades_normals_and_trends(published: Path) -> None:
    non = read(published, "series/NON.json")["measurements"]["temperature.mean"]
    # 26 + 0.03 a year from 1950; the 1991–2020 mean is the value of 2005.5
    assert non["normal"] == 27.67 and non["first_year"] == 1950
    assert non["anomaly"][0] == -1.67 and len(non["anomaly"]) == 76
    assert set(non["anomaly_low"]) == set(non["anomaly_high"]) == {None}
    assert non["decades"][1]["first_year"] == 1961 and non["decades"][1]["change"] == 0.3
    first, second = non["normals"]
    assert (first["first_year"], second["first_year"]) == (1961, 1991)
    assert second["anomaly"] == 0 and second["change"] == 0.9
    trends = {trend["period"]: trend for trend in non["trends"]}
    assert trends["since_1971"]["rate"] == 0.3
    # The window ends where the station trends of the primary source do, as the trends
    # stage computed it
    assert trends["since_1971"]["last_year"] == 2020
    assert trends["record"]["first_year"] == 1950 and trends["record"]["last_year"] == 2025
    assert "station_series" not in non and "comparison" not in non


def test_era5_is_a_comparison_line_beside_a_shown_station_series(published: Path) -> None:
    temperature = read(published, "series/BIG.json")["measurements"]["temperature.mean"]
    assert temperature["source"] == "ghcnm"
    era5 = temperature["comparison"][-1]
    assert era5["source"] == "cckp_era5" and era5["first_year"] == 1950
    assert len(era5["anomaly"]) == 76 and era5["normal"] == 10.66
    assert [n["first_year"] for n in era5["normals"]] == [1961, 1991]
    assert era5["decades"][0]["first_year"] == 1951
    assert {t["period"]: t["rate"] for t in era5["trends"]}["since_1971"] == 0.3
    assert era5["trends_differ"] is None  # the station series has no trend since 1971
    summary = read(published, "countries.json")["BIG"]["measurements"]["temperature.mean"]
    assert summary["source"] == "ghcnm" and "trends_differ" not in summary
    rain = read(published, "series/BIG.json")["measurements"]["precipitation.total"]
    assert "comparison" not in rain


def test_countries_whose_station_and_era5_trends_differ_are_marked(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out", since_given=True)
    run(stages, tmp_path / "publish")
    folder = tmp_path / "publish" / "2026.11.28"
    comparison = json.loads((stages / "cckp_era5-comparison.json").read_text("utf-8"))
    assert comparison["measurements"]["temperature.mean"]["trends_differ"] == ["BIG"]
    temperature = read(folder, "series/BIG.json")["measurements"]["temperature.mean"]
    assert temperature["comparison"][-1]["trends_differ"] is True
    countries = read(folder, "countries.json")
    marked = [
        (code, measurement)
        for code, entry in countries.items()
        for measurement, summary in entry["measurements"].items()
        if summary.get("trends_differ")
    ]
    assert marked == [("BIG", "temperature.mean")]
    assert "cckp_era5" in _files(folder)["countries.json"]["sources"]
    for path, schema in (("countries.json", "countries"), ("series/BIG.json", "series")):
        assert list(Draft202012Validator(SCHEMAS[schema]).iter_errors(read(folder, path))) == []


def test_era5_tables_keep_their_own_licence(published: Path) -> None:
    series = read_table(published, "country-series")
    era5 = series.filter(pl.col("source") == "cckp_era5")
    assert era5.height == 228 and era5["anomaly"].null_count() == 0  # BIG, NON and WLD
    assert set(era5["anomaly_unit"]) == {"°C"} and era5["shown"].all()
    assert era5.filter(pl.col("country") == "NON")["normal"].unique().to_list() == [27.67]
    for name in ("decadal", "trends"):
        path = f"tables/cckp_era5-country-{name}.parquet"
        table = pl.read_parquet(published / path)
        assert set(table["source"]) == {"cckp_era5"}
        assert set(table["country"]) == {"BIG", "NON", "WLD"}
        entry = _files(published)[path]
        assert entry["sources"] == ["cckp_era5", "naturalearth"]
        assert entry["licences"] == ["cc-by-4.0", "natural-earth"]
        assert entry["commercial_use"] is True and entry["restricted"] == []
        metadata = pl.read_parquet_metadata(published / path)
        assert metadata["climate_diary.licences"] == "cc-by-4.0, natural-earth"
        station = read_table(published, f"country-{name}")
        assert "cckp_era5" not in set(station["source"])
    trends = pl.read_parquet(published / "tables/cckp_era5-country-trends.parquet")
    rates = trends["rate"].drop_nulls()
    assert (rates == rates.round(3)).all()


def test_a_source_series_without_a_baseline_is_not_shown(published: Path) -> None:
    table = read_table(published, "country-series")
    table = table.filter(pl.col("source") == "cckp_era5").with_columns(
        shown=pl.lit(False),
        anomaly=pl.lit(None, dtype=pl.Float64),
        normal=pl.lit(None, dtype=pl.Float64),
    )
    info = site.measurement_info(table)
    countries = site.countries_document(site.site_series(table), info, {"NON": "Non"}, {})
    assert countries["NON"]["measurements"]["temperature.mean"]["status"] == "not_enough_data"


@pytest.mark.parametrize(
    "name",
    [
        "cckp_era5-country-yearly.parquet",
        "cckp_era5-country-decadal.parquet",
        "cckp_era5-country-trends.parquet",
    ],
)
def test_a_changed_era5_input_is_refused(tmp_path: Path, name: str) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    table = pl.read_parquet(stages / name)
    table.head(table.height - 1).write_parquet(stages / name)
    with pytest.raises(PublishError, match="climate-diary trends --source cckp_era5"):
        run(stages, tmp_path / "publish")
    assert not (tmp_path / "publish").exists()


def test_era5_trends_are_needed_and_from_these_inputs(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    report_path = stages / "cckp_era5-country-trends-report.json"
    report = json.loads(report_path.read_text("utf-8"))
    for name in ("cckp_era5-country-series.parquet", "ghcnm-country-trends.parquet"):
        changed = {**report, "inputs": {**report["inputs"], name: "0" * 64}}
        report_path.write_text(json.dumps(changed), "utf-8")
        with pytest.raises(PublishError, match="climate-diary trends --source cckp_era5"):
            run(stages, tmp_path / "publish")
    report_path.unlink()
    with pytest.raises(PublishError, match="climate-diary trends --source cckp_era5"):
        run(stages, tmp_path / "publish")


@pytest.mark.parametrize(
    "name",
    [
        "cckp_era5-country-series.parquet",
        "ghcnm-country-yearly.parquet",
        "gsoy-country-trends.parquet",
    ],
)
def test_a_comparison_of_other_inputs_is_refused(tmp_path: Path, name: str) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    path = stages / "cckp_era5-comparison.json"
    comparison = json.loads(path.read_text("utf-8"))
    comparison["inputs"][name] = "0" * 64
    path.write_text(json.dumps(comparison), "utf-8")
    with pytest.raises(PublishError, match="climate-diary compare-era5"):
        run(stages, tmp_path / "publish")
    path.unlink()
    with pytest.raises(PublishError, match="climate-diary compare-era5"):
        run(stages, tmp_path / "publish")


def _smoothed_by_year(stages: Path, source: str, code: str, measurement: str) -> dict:
    """The smoothed value and line of each year, as the trends stage wrote them."""
    table = pl.read_parquet(stages / f"{source}-country-smoothed.parquet").filter(
        (pl.col("country") == code) & (pl.col("measurement") == measurement)
    )
    return {row["year"]: (row["anomaly_smooth"], row["line"]) for row in table.to_dicts()}


@pytest.mark.parametrize(
    ("code", "measurement", "source", "decimals"),
    [
        ("BIG", "temperature.mean", "ghcnm", 2),
        ("SML", "temperature.mean", "gsoy", 2),
        ("BIG", "precipitation.total", "gsoy", 1),
        ("NON", "temperature.mean", "cckp_era5", 2),
    ],
)
def test_a_shown_series_carries_the_smoothed_line_of_its_own_source(
    stage_outputs: Path, published: Path, code: str, measurement: str, source: str, decimals: int
) -> None:
    entry = read(published, f"series/{code}.json")["measurements"][measurement]
    assert entry["source"] == source and entry["status"] == "shown"
    expected = _smoothed_by_year(stage_outputs, source, code, measurement)
    years = range(entry["first_year"], entry["first_year"] + len(entry["anomaly"]))
    assert expected and set(expected) <= set(years)
    assert len(entry["anomaly_smooth"]) == len(entry["smooth_line"]) == len(years)
    for year, value, line in zip(years, entry["anomaly_smooth"], entry["smooth_line"], strict=True):
        smooth, number = expected.get(year, (None, None))
        assert line == number, year
        assert value == (None if smooth is None else pytest.approx(smooth, abs=0.5 / 10**decimals))
        assert value is None or value == round(value, decimals), year


def test_only_series_with_a_trends_stage_have_the_smoothed_fields(published: Path) -> None:
    heating = read(published, "series/BIG.json")["measurements"]["degree_days.heating"]
    assert heating["status"] == "not_enough_data"
    assert set(heating["anomaly_smooth"]) == set(heating["smooth_line"]) == {None}
    assert len(heating["smooth_line"]) == len(heating["anomaly"])
    co2 = read(published, "series/WLD.json")["measurements"]["co2.concentration.mauna_loa"]
    assert "anomaly_smooth" not in co2 and "smooth_line" not in co2


def test_the_series_schema_wants_both_smoothed_fields(published: Path) -> None:
    document = read(published, "series/BIG.json")
    del document["measurements"]["temperature.mean"]["smooth_line"]
    assert list(Draft202012Validator(SCHEMAS["series"]).iter_errors(document))


def test_smoothed_tables_are_rounded_split_and_complete(
    stage_outputs: Path, published: Path
) -> None:
    free = read_table(published, "country-smoothed")
    kept = read_table(published, "country-smoothed", restricted=True)
    era5 = pl.read_parquet(published / "tables/cckp_era5-country-smoothed.parquet")
    for source, table in (("stations", pl.concat([free, kept])), ("cckp_era5", era5)):
        names = ("gsoy", "ghcnm") if source == "stations" else ("cckp_era5",)
        written = pl.concat(
            [pl.read_parquet(stage_outputs / f"{name}-country-smoothed.parquet") for name in names]
        )
        assert table.height == written.height and table.schema == written.schema
    celsius = era5["anomaly_smooth"]
    assert celsius.len() and (celsius == celsius.round(2)).all()
    share = kept.filter(pl.col("anomaly_unit") == "% of normal")["anomaly_smooth"]
    assert share.len() and (share == share.round(1)).all()
    key = ["country", "measurement", "source", "year"]
    assert free.equals(free.sort(key))


@pytest.mark.parametrize("source", ["gsoy", "cckp_era5"])
def test_a_changed_smoothed_table_stops_the_run(tmp_path: Path, source: str) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    path = stages / f"{source}-country-smoothed.parquet"
    pl.read_parquet(path).with_columns(anomaly_smooth=pl.lit(9.0)).write_parquet(path)
    with pytest.raises(PublishError, match=f"does not match {source}-country-trends-report.json"):
        run(stages, tmp_path / "publish")
    assert not (tmp_path / "publish").exists()


def test_a_trends_run_without_smoothed_lines_is_refused(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out")
    report_path = stages / "gsoy-country-trends-report.json"
    report = json.loads(report_path.read_text("utf-8"))
    del report["outputs"]["gsoy-country-smoothed.parquet"]
    report_path.write_text(json.dumps(report), encoding="utf-8")
    with pytest.raises(PublishError, match="run `climate-diary trends`"):
        run(stages, tmp_path / "publish")


def _with_reference_countries(tmp_path: Path, *codes: str) -> Path:
    """Stage outputs with a trend since 1971, whose comparison names these reference
    countries (the real ones are not among the made-up countries)."""
    stages = write_stage_outputs(tmp_path / "out", since_given=True)
    path = stages / "cckp_era5-comparison.json"
    report = json.loads(path.read_text("utf-8"))
    report["measurements"]["temperature.mean"]["reference_countries"] = list(codes)
    path.write_text(json.dumps(report), "utf-8")
    return stages


def test_the_comparison_of_the_reference_countries_is_published(tmp_path: Path) -> None:
    stages = _with_reference_countries(tmp_path, "SML", "BIG", "NON")
    run(stages, tmp_path / "publish")
    folder = tmp_path / "publish" / "2026.11.28"
    document = read(folder, "comparison-era5.json")
    assert list(Draft202012Validator(SCHEMAS["comparison"]).iter_errors(document)) == []
    report = json.loads((stages / "cckp_era5-comparison.json").read_text("utf-8"))
    report = report["measurements"]["temperature.mean"]
    assert document["data_version"] == "2026.11.28"
    assert document["measurement"] == "temperature.mean" and document["unit"] == "°C"
    assert document["source"] == "cckp_era5" and document["trend_first_year"] == 1971
    # One without both series (SML has no ERA5, NON no stations) is left out
    assert [c["code"] for c in document["countries"]] == ["BIG"]
    for country in document["countries"]:
        compared = report["countries"][country["code"]]
        source = compared["station_source"]
        assert country["station_source"] == source
        assert country["name"] == "Big"
        assert country["trend_end_year"] == report["trend_window"]["last"][source]
        for key in ("all_years", "shown_years", "trend_since_1971", "trends_differ"):
            assert country[key] == compared[key], key
    entry = _files(folder)["comparison-era5.json"]
    used = {c["station_source"] for c in document["countries"]}
    assert entry["sources"] == sorted(used | {"cckp_era5", "naturalearth"})


def test_a_set_without_a_reference_country_has_no_comparison_file(published: Path) -> None:
    assert not (published / "comparison-era5.json").exists()
    assert "comparison-era5.json" not in _files(published)


def test_the_comparison_keeps_the_order_of_the_reference_countries_and_writes_no_minus_zero() -> (
    None
):
    row = {
        "station_source": "gsoy",
        "all_years": {"mean_offset": -0.0},
        "shown_years": None,
        "trend_since_1971": {"station": None, "era5": None},
        "trends_differ": None,
    }
    report = {
        "measurement": "temperature.mean",
        "reference_countries": ["SML", "NON", "BIG"],
        "trend_window": {"first": 1971, "last": {"gsoy": 2020}},
        "countries": {"BIG": row, "SML": row, "ZZZ": row},
    }
    names = {"BIG": "Big", "SML": "Small"}
    document = comparison.document(report, names, "°C", 1, "2026.11.28")
    assert [c["code"] for c in document["countries"]] == ["SML", "BIG"]
    assert document["countries"][0]["trend_end_year"] == 2020
    assert b"-0.0" not in site.dumps(document)
    report["reference_countries"] = ["NON"]
    assert comparison.document(report, names, "°C", 1, "2026.11.28") is None


def test_the_comparison_lists_the_sources_of_its_restricted_series() -> None:
    document = {
        "measurement": "temperature.mean",
        "countries": [
            {"code": "SML", "station_source": "ghcnm"},
            {"code": "BIG", "station_source": "gsoy"},
        ],
    }
    keys = pl.DataFrame(
        [("ghcnm", "SML", "temperature.mean"), ("gsoy", "BIG", "precipitation.total")],
        schema=["source", "country", "measurement"],
        orient="row",
    )
    assert comparison.restricted_sources(document, Keys(keys)) == {"ghcnm"}


def test_each_table_holds_one_source_under_that_source_s_terms(published: Path) -> None:
    files = _files(published)
    sources = {s["id"]: s for s in read(published, "manifest.json")["sources"]}
    checked = 0
    for path, entry in files.items():
        if not path.startswith("tables/") or not path.endswith(".parquet") or "cmip6" in path:
            continue
        source = Path(path).stem.split("-")[0]
        table = pl.read_parquet(published / path)
        if "source" in table.columns:
            assert set(table["source"]) <= {source}, path
        own = {
            *sources[source]["licences"],
            *(["natural-earth"] * ("naturalearth" in entry["sources"])),
        }
        if entry["restricted"]:
            own |= set(sources[source]["restricted_licences"])
        assert set(entry["licences"]) == own, path
        assert entry["commercial_use"] is (not entry["restricted"]), path
        checked += 1
    assert checked > 20
