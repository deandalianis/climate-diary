import hashlib
import io
import json
import math
import re
import shutil
import urllib.request
from pathlib import Path

import numpy as np
import polars as pl
import pytest
import shapely
from netcdf_writer import write_netcdf

from climate_diary.__main__ import main
from climate_diary.assign.boundaries import Country, write_boundaries
from climate_diary.sources import download as download_module
from climate_diary.sources.cckp_cmip6.levels import OUTPUT, REPORT, bucket
from climate_diary.sources.cckp_cmip6.levels import run as levels_run
from climate_diary.sources.cckp_cmip6.levels.bucket import chosen_runs, local_files
from climate_diary.sources.cckp_cmip6.levels.grids import (
    CountryCells,
    GridError,
    coordinates,
    grid_of,
    summarise,
)
from climate_diary.sources.cckp_cmip6.levels.method import (
    Summary,
    across_models,
    crossing,
    joined,
    model_run,
    pooled,
)
from climate_diary.sources.cckp_cmip6.levels.run import RunFailed, run
from climate_diary.sources.cckp_era5.variables import grid_variable
from climate_diary.sources.cckp_era5.weights import cell_weights
from climate_diary.sources.download import CachedFile, DownloadError

VARIABLE = grid_variable("tas")

# A 10° grid laid out as CCKP's: latitudes from −90 to 90, longitudes from −180 to 170.
LATITUDES = np.arange(-90.0, 91.0, 10.0)
LONGITUDES = np.arange(-180.0, 180.0, 10.0)
FILL = np.float32(1e20)
HISTORICAL_YEARS = tuple(range(1950, 2015))
SCENARIO_YEARS = tuple(range(2015, 2101))
COUNTRIES = [
    Country("AAA", "AA", "Aland", None, shapely.box(-5, -5, 15, 15)),
    Country("BBB", "BB", "Beland", None, shapely.box(95, 25, 115, 45)),
    Country("CCC", "CC", "Celand", None, shapely.box(-65, -25, -45, -5)),
]
BBB_WARMER = 3.0  # BBB is always this much warmer than the rest of the grid
# Ten models warming at different, uneven rates (°C a year), so no window ends on a threshold.
SLOPES = {f"model{k}-r1i1p1f1": 0.0311 + 0.0047 * k for k in range(10)}
OFFSETS = {"AAA": (0.1, "gsoy", 20), "BBB": (-0.2, "cckp_era5", 18)}


def days(years: tuple[int, ...]) -> np.ndarray:
    return np.array(
        [(np.datetime64(f"{y}-07-01") - np.datetime64("1850-01-01")).astype(int) for y in years],
        dtype=np.float64,
    )


def grid_file(
    path: Path,
    values: np.ndarray,
    years: tuple[int, ...],
    units: str = "degC",
) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    return write_netcdf(
        path,
        {"time": len(years), "lat": len(LATITUDES), "lon": len(LONGITUDES)},
        [
            ("time", ("time",), days(years), {"units": "days since 1850-01-01 00:00:00"}),
            ("lat", ("lat",), LATITUDES.astype(np.float32), {"units": "degrees_north"}),
            ("lon", ("lon",), LONGITUDES.astype(np.float32), {"units": "degrees_east"}),
            (
                VARIABLE,
                ("time", "lat", "lon"),
                values.astype(np.float32),
                {"units": units, "_FillValue": FILL, "missing_value": FILL},
            ),
        ],
        unlimited="time",
    )


def warming_field(slope: float, years: tuple[int, ...]) -> np.ndarray:
    """14 °C in the middle of 1995–2014, warming by `slope` a year everywhere; BBB warmer
    by a constant; no value in the polar rows, as in CCKP's files."""
    values = np.empty((len(years), len(LATITUDES), len(LONGITUDES)))
    values[:] = (14 + slope * (np.array(years) - 2004.5))[:, None, None]
    values[:, 12:14, 28:30] += BBB_WARMER  # the cells centred on 30–40° N, 100–110° E
    values[:, [0, -1], :] = FILL
    return values


def file_name(folder: str, years: tuple[int, ...]) -> str:
    return (
        f"timeseries-tas-annual-mean_cmip6-x0.25_{folder}_timeseries_mean_{years[0]}-{years[-1]}.nc"
    )


def write_model(files: Path, model: str, slope: float, scenario: str = "ssp245") -> None:
    for experiment, years in (("historical", HISTORICAL_YEARS), (scenario, SCENARIO_YEARS)):
        folder = f"{model}-{experiment}"
        grid_file(files / folder / file_name(folder, years), warming_field(slope, years), years)


@pytest.fixture(scope="module")
def model_files(tmp_path_factory: pytest.TempPathFactory) -> Path:
    folder = tmp_path_factory.mktemp("levels") / "files"
    for model, slope in SLOPES.items():
        write_model(folder, model, slope)
    # Not a model, and a model without a historical run: both left out.
    write_model(folder / "ignored", "x-r1i1p1f1", 0.05)
    (folder / "ensemble-all-historical").mkdir()
    lonely = "lonely-r1i1p1f1-ssp245"
    grid_file(
        folder / lonely / file_name(lonely, SCENARIO_YEARS),
        warming_field(0.05, SCENARIO_YEARS),
        SCENARIO_YEARS,
    )
    (folder / "taiesm1-r1i1p1f1-historical").mkdir()  # CCKP has folders without a file
    return folder


@pytest.fixture
def files(model_files: Path, tmp_path: Path) -> Path:
    """A copy of the model files for each test, which may change them."""
    return shutil.copytree(model_files, tmp_path / "files")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


@pytest.fixture
def data_dir(tmp_path: Path) -> Path:
    folder = tmp_path / "out"
    folder.mkdir()
    write_boundaries(COUNTRIES, folder / "boundaries.geojson")
    (folder / "stations-report.json").write_text(
        json.dumps({"outputs": {"boundaries.geojson": sha256(folder / "boundaries.geojson")}}),
        encoding="utf-8",
    )
    write_offsets(folder, OFFSETS)
    (folder / "cckp_era5-report.json").write_text(
        json.dumps({"credit": "ERA5 credit."}), encoding="utf-8"
    )
    return folder


def write_offsets(folder: Path, offsets: dict[str, tuple[float, str, int]]) -> None:
    """A scenario table with two rows per country, as the real one has many."""
    rows = [
        {"country": c, "scenario": s, "offset": o, "offset_source": src, "offset_years": n}
        for c, (o, src, n) in offsets.items()
        for s in ("ssp245", "ssp585")
    ]
    table = folder / "cckp_cmip6-country-projections.parquet"
    pl.DataFrame(rows).with_columns(pl.col("offset_years").cast(pl.Int16)).write_parquet(table)
    (folder / "cckp_cmip6-report.json").write_text(
        json.dumps({"outputs": {table.name: sha256(table)}}), encoding="utf-8"
    )


def expected_change(slope: float, level: float) -> float | None:
    """The window starting in year t has mean change slope × (t − 1995)."""
    for start in range(1950, 2082):
        change = slope * (start - 1995)
        assert abs(change - (level - 0.85)) > 1e-4  # no tie for float32 to break
        if change >= level - 0.85:
            return change
    return None


# --- the method ------------------------------------------------------------------------


def summary(years: range, global_mean: np.ndarray, country_means: np.ndarray) -> Summary:
    return Summary(
        years=np.array(years),
        global_mean=np.asarray(global_mean, dtype=float),
        countries=tuple(f"C{i}" for i in range(len(country_means))),
        country_means=np.asarray(country_means, dtype=float),
    )


def test_a_level_is_reached_in_the_first_20_years_at_level_minus_observed_warming() -> None:
    years = np.arange(2000, 2060)
    change = np.where(years >= 2030, 1.2, 0.0)  # a step: 1.2 °C from 2030 on
    # +2 °C needs 1.15 °C over 20 years: 2029–2048 has 19 years at 1.2 (1.14), 2030–2049 20.
    found = crossing(years, change, 2.0)
    assert (found.first_year, found.last_year) == (2030, 2049)
    assert found.global_change == pytest.approx(1.2)
    # +1.5 °C needs 0.65: 2021–2040 has 11 years at 1.2 (0.66), 2020–2039 has 10 (0.60).
    assert crossing(years, change, 1.5).first_year == 2021
    assert crossing(years, change, 2.1) is None  # 1.25 is never reached
    assert crossing(years[:19], change[:19], 0.5) is None  # too few years for a window


def test_a_country_change_is_its_window_mean_minus_its_own_1995_to_2014() -> None:
    years = range(1990, 2060)
    trend = np.arange(len(years)) * 0.05
    # C0 warms twice as fast as the world; C1 is 10 °C colder; C2 misses one window year.
    countries = np.vstack([5 + 2 * trend, trend - 10, trend])
    countries[2, 25] = np.nan  # 2015
    crossings, changes = model_run(summary(years, 14 + trend, countries), (1.5, 9.0))
    assert [c.level for c in crossings] == [1.5]  # +9 °C is never reached
    first = crossings[0].first_year
    world = crossings[0].global_change
    assert world >= 0.65
    assert changes[1.5][0] == pytest.approx(2 * world)
    assert changes[1.5][1] == pytest.approx(world)
    assert first <= 2015 <= first + 19 and math.isnan(changes[1.5][2])


def test_a_run_needs_its_whole_baseline_and_scenarios_join_the_historical_run() -> None:
    historical = summary(range(1950, 2015), np.zeros(65), np.zeros((1, 65)))
    scenario = summary(range(2015, 2101), np.ones(86), np.ones((1, 86)))
    both = joined(historical, scenario)
    assert both.years[0] == 1950 and both.years[-1] == 2100 and both.country_means.shape == (1, 151)
    late = summary(range(2016, 2101), np.ones(85), np.ones((1, 85)))
    with pytest.raises(ValueError, match="year after"):
        joined(historical, late)
    with pytest.raises(ValueError, match="1995–2014"):
        model_run(summary(range(2000, 2100), np.zeros(100), np.zeros((1, 100))), (1.5,))


def test_a_model_counts_once_with_the_mean_of_its_scenarios() -> None:
    pooled_ = pooled([np.array([1.0, 2.0, np.nan]), np.array([2.0, np.nan, np.nan])])
    assert pooled_[0] == 1.5 and pooled_[1] == 2.0 and math.isnan(pooled_[2])


def test_percentiles_across_models_need_ten_models() -> None:
    values = np.array([*np.arange(1.0, 11.0), np.nan])
    percentiles, count = across_models(values)
    assert count == 10
    assert percentiles == {
        "p10": pytest.approx(np.percentile(np.arange(1.0, 11.0), 10)),
        "median": pytest.approx(5.5),
        "p90": pytest.approx(9.1),
    }
    assert across_models(values[1:]) is None


# --- one file --------------------------------------------------------------------------


def summarised(path: Path) -> tuple[Summary, float]:
    header, coords = coordinates(path)
    grid = grid_of(coords)
    weights = {c.iso3: cell_weights(c.geometry, grid) for c in COUNTRIES}
    return summarise(path, header, grid, CountryCells.of(weights, len(LONGITUDES)))


def test_a_file_gives_global_and_country_means_per_year(tmp_path: Path) -> None:
    years = (2000, 2001)
    values = warming_field(0.1, years)
    values[:, 9, 18] = 50.0  # one hot cell on the equator at 0°, inside AAA
    found, share = summarised(grid_file(tmp_path / "grid.nc", values, years))
    assert found.years.tolist() == [2000, 2001] and found.countries == ("AAA", "BBB", "CCC")
    base = 14 + 0.1 * (np.array(years) - 2004.5)
    np.testing.assert_allclose(found.country_means[2], base, atol=1e-5)
    np.testing.assert_allclose(found.country_means[1], base + BBB_WARMER, atol=1e-5)
    # AAA: four cells of nearly equal area, one of them hot.
    assert np.all(found.country_means[0] > base + (50 - base) / 4 - 0.1)
    assert np.all(found.global_mean > base) and np.all(found.global_mean < base + 1)
    # The polar rows (85° to 90°) are left out, about 0.4 % of the Earth.
    assert share == pytest.approx(1 - math.sin(math.radians(85)), rel=1e-6)


def test_a_file_in_kelvin_gives_degrees_celsius(tmp_path: Path) -> None:
    years = (2000,)
    values = warming_field(0.0, years)
    values = np.where(values == FILL, FILL, values + 273.15)
    found, _ = summarised(grid_file(tmp_path / "grid.nc", values, years, units="K"))
    assert found.country_means[2][0] == pytest.approx(14 - 0.0, abs=1e-4)


@pytest.mark.parametrize(
    ("break_it", "message"),
    [
        (lambda v: v.__setitem__((1, 5, 5), FILL), "missing cells change"),
        (lambda v: v.__setitem__((slice(None), slice(1, 6)), FILL), "cover"),
        (lambda v: v.__setitem__((0, 5, 5), 70.0), "implausible"),
        (lambda v: v.__setitem__((slice(None), slice(1, -1)), -40.0), "global means"),
    ],
)
def test_a_broken_file_is_refused(tmp_path: Path, break_it, message: str) -> None:
    values = warming_field(0.1, (2000, 2001))
    break_it(values)
    with pytest.raises(GridError, match=message):
        summarised(grid_file(tmp_path / "grid.nc", values, (2000, 2001)))


def test_a_cut_off_file_is_refused(tmp_path: Path) -> None:
    path = grid_file(tmp_path / "grid.nc", warming_field(0.1, (2000, 2001)), (2000, 2001))
    path.write_bytes(path.read_bytes()[:-10])
    with pytest.raises(GridError, match="shorter"):
        summarised(path)


def test_years_must_follow_each_other(tmp_path: Path) -> None:
    path = grid_file(tmp_path / "grid.nc", warming_field(0.1, (2000, 2002)), (2000, 2002))
    with pytest.raises(GridError, match="consecutive"):
        summarised(path)


# --- the run ---------------------------------------------------------------------------


def values_by_key(data_dir: Path) -> dict[tuple[str, float, str], dict[str, object]]:
    table = pl.read_parquet(data_dir / OUTPUT)
    return {(r["country"], r["level"], r["percentile"]): r for r in table.iter_rows(named=True)}


def test_writes_every_country_at_every_level_with_the_scenario_offset(
    data_dir: Path, files: Path
) -> None:
    report = run(data_dir=data_dir, files_dir=files)
    table = pl.read_parquet(data_dir / OUTPUT)
    assert table.schema == levels_run.SCHEMA
    found = values_by_key(data_dir)
    models = sorted(SLOPES)
    for level in (1.5, 2.0, 3.0):
        changes = np.array([expected_change(SLOPES[m], level) for m in models])
        for name, q in (("p10", 10), ("median", 50), ("p90", 90)):
            for country, (offset, source, years) in OFFSETS.items():
                row = found[country, level, name]
                assert row["cckp_anomaly"] == pytest.approx(np.percentile(changes, q), abs=1e-4)
                assert row["value"] == pytest.approx(row["cckp_anomaly"] + offset)
                assert (row["offset"], row["offset_source"], row["offset_years"]) == (
                    offset,
                    source,
                    years,
                )
                assert row["models"] == models and row["model_count"] == 10
                assert row["source"] == "cckp_cmip6" and row["unit"] == "°C"
    # +4 °C is reached by 8 models, too few; CCC has no scenario value to take its offset from.
    assert {k[1] for k in found} == {1.5, 2.0, 3.0} and {k[0] for k in found} == {"AAA", "BBB"}
    assert table["percentile"].to_list()[:3] == ["p10", "median", "p90"]

    assert report["models"] == models
    assert report["models_left_out"] == [
        {"model": "lonely-r1i1p1f1", "reason": "no historical run"}
    ]
    assert report["folders_without_yearly_file"] == ["taiesm1-r1i1p1f1-historical"]
    assert report["levels_reached"]["4.0"]["models"] == 8
    assert report["countries_without_value"] == [
        {"country": "CCC", "reason": "no scenario value to take the offset from"},
        {
            "country": "AAA",
            "reason": "fewer than 10 models have a value",
            "models_by_level": {"4.0": 8},
        },
        {
            "country": "BBB",
            "reason": "fewer than 10 models have a value",
            "models_by_level": {"4.0": 8},
        },
    ]
    crossing_ = next(
        c for c in report["crossings"] if c["model"] == models[0] and c["level"] == 2.0
    )
    start = 1995 + math.ceil(1.15 / SLOPES[models[0]])
    assert (crossing_["scenario"], crossing_["first_year"], crossing_["last_year"]) == (
        "ssp245",
        start,
        start + 19,
    )
    assert len(report["files"]) == 20 and not any(f["from_cache"] for f in report["files"])
    assert "CC BY 4.0" in report["licence"]
    assert "NEX-GDDP-CMIP6" in report["credit"] and "CMIP6" in report["credit"]
    assert "access date not recorded" in report["credit"]
    assert report["credit"].endswith("Re-base of some countries: ERA5 credit.")
    assert "Hersbach" in report["citation"] and "Thrasher" in report["citation"]
    assert report["outputs"] == {OUTPUT: sha256(data_dir / OUTPUT)}
    assert json.loads((data_dir / REPORT).read_text("utf-8")) == report


def test_without_era5_offsets_there_is_no_era5_credit(data_dir: Path, files: Path) -> None:
    write_offsets(data_dir, {"AAA": OFFSETS["AAA"]})
    report = run(data_dir=data_dir, files_dir=files)
    assert "ERA5" not in report["credit"] and "Hersbach" not in report["citation"]


def test_scenarios_are_pooled_per_model(data_dir: Path, files: Path) -> None:
    # model0 gets a second scenario warming much faster after 2014: its value at +1.5 °C
    # is the mean of the two scenarios' values.
    model = "model0-r1i1p1f1"
    years = SCENARIO_YEARS
    fast = warming_field(SLOPES[model], years) + np.where(
        warming_field(0, years) == FILL, 0, 0.02 * (np.array(years) - 2014)[:, None, None]
    )
    folder = f"{model}-ssp585"
    grid_file(files / folder / file_name(folder, years), fast, years)
    report = run(data_dir=data_dir, files_dir=files)
    first = {
        c["scenario"]: c["global_change"]
        for c in report["crossings"]
        if c["model"] == model and c["level"] == 1.5
    }
    assert set(first) == {"ssp245", "ssp585"}
    assert report["levels_reached"]["1.5"]["by_scenario"] == {
        "ssp126": 0,
        "ssp245": 10,
        "ssp370": 0,
        "ssp585": 1,
    }
    # With uniform warming the country change equals the global change of the window.
    others = [expected_change(SLOPES[m], 1.5) for m in sorted(SLOPES) if m != model]
    values = np.array([np.mean(list(first.values())), *others])
    row = values_by_key(data_dir)["AAA", 1.5, "p10"]
    assert row["cckp_anomaly"] == pytest.approx(np.percentile(values, 10), abs=1e-4)
    ssp245_only = run(data_dir=data_dir, files_dir=files, scenarios=("ssp245",))
    assert ssp245_only["method"]["scenarios"] == ["ssp245"]
    assert all(c["scenario"] == "ssp245" for c in ssp245_only["crossings"])


def test_a_broken_file_fails_the_run_and_keeps_the_last_outputs(
    data_dir: Path, files: Path
) -> None:
    run(data_dir=data_dir, files_dir=files)
    before = (data_dir / OUTPUT).read_bytes(), (data_dir / REPORT).read_bytes()
    broken = next((files / "model3-r1i1p1f1-ssp245").iterdir())
    broken.write_bytes(broken.read_bytes()[:-100])
    with pytest.raises(RunFailed, match="model3-r1i1p1f1-ssp245.*shorter"):
        run(data_dir=data_dir, files_dir=files)
    assert ((data_dir / OUTPUT).read_bytes(), (data_dir / REPORT).read_bytes()) == before
    assert sorted(p.name for p in data_dir.iterdir() if p.name.startswith(".")) == []


def test_fails_when_the_scenario_table_does_not_match_its_report(
    data_dir: Path, files: Path
) -> None:
    (data_dir / "cckp_cmip6-country-projections.parquet").write_bytes(b"changed")
    with pytest.raises(RunFailed, match="cckp-cmip6"):
        run(data_dir=data_dir, files_dir=files)
    (data_dir / "cckp_cmip6-report.json").unlink()
    with pytest.raises(RunFailed, match="cckp-cmip6"):
        run(data_dir=data_dir, files_dir=files)


def test_fails_without_the_boundaries_or_any_model(data_dir: Path, files: Path) -> None:
    with pytest.raises(RunFailed, match="no model"):
        run(data_dir=data_dir, files_dir=files / "ignored", scenarios=("ssp585",))
    with pytest.raises(RunFailed, match="scenarios"):
        run(data_dir=data_dir, files_dir=files, scenarios=("ssp119",))
    (data_dir / "boundaries.geojson").write_text("{}", encoding="utf-8")
    with pytest.raises(RunFailed, match="assign"):
        run(data_dir=data_dir, files_dir=files)


def test_files_on_another_grid_fail_the_run(data_dir: Path, files: Path) -> None:
    folder = files / "model5-r1i1p1f1-ssp245"
    path = next(folder.iterdir())
    values = np.repeat(np.repeat(warming_field(0.05, SCENARIO_YEARS), 2, axis=1), 2, axis=2)
    write_netcdf(
        path,
        {"time": len(SCENARIO_YEARS), "lat": 38, "lon": 72},
        [
            ("time", ("time",), days(SCENARIO_YEARS), {"units": "days since 1850-01-01"}),
            ("lat", ("lat",), np.linspace(-92.5, 92.5, 38), {}),
            ("lon", ("lon",), np.arange(-180.0, 180.0, 5.0), {}),
            (VARIABLE, ("time", "lat", "lon"), values.astype(np.float32), {"units": "degC"}),
        ],
        unlimited="time",
    )
    with pytest.raises(RunFailed, match="model5-r1i1p1f1-ssp245"):
        run(data_dir=data_dir, files_dir=files)


# --- from the bucket, one file at a time ----------------------------------------------------


def serve_from(files: Path, monkeypatch: pytest.MonkeyPatch, seen: list[str]) -> None:
    """Make the bucket functions and the download serve the local files."""
    local = {f.folder: f for f in local_files(files)}
    monkeypatch.setattr(
        levels_run, "bucket_folders", lambda: [*sorted(local), "ensemble-all-ssp245"]
    )

    def bucket_file(folder: str) -> bucket.YearlyFile:
        f = local[folder]
        return bucket.YearlyFile(
            model=f.model,
            experiment=f.experiment,
            name=f.name,
            key=f"data/cmip6-x0.25/tas/{f.key}",
            size=f.size,
            etag=sha256(f.path)[:32],
            url=f"https://example.test/{f.key}",
        )

    def fake_fetch(url: str, cache_dir: Path, name: str, **options: object) -> CachedFile:
        key = url.removeprefix("https://example.test/")
        # No other large file is on disk while this one downloads.
        assert not [p for p in Path(cache_dir).glob("*.nc")] if Path(cache_dir).exists() else True
        seen.append(key)
        Path(cache_dir).mkdir(parents=True, exist_ok=True)
        shutil.copyfile(files / key, Path(cache_dir) / name)
        (Path(cache_dir) / f"{name}.json").write_text("{}", encoding="utf-8")
        path = Path(cache_dir) / name
        return CachedFile(
            path,
            url,
            None,
            None,
            path.stat().st_size,
            sha256(path),
            "2026-12-03T10:00:00+00:00",
            True,
        )

    monkeypatch.setattr(levels_run, "bucket_file", bucket_file)
    monkeypatch.setattr(download_module, "fetch_file", fake_fetch)


def test_downloads_one_file_at_a_time_keeps_none_and_resumes_from_summaries(
    data_dir: Path, files: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    cache = tmp_path / "cache"
    seen: list[str] = []
    serve_from(files, monkeypatch, seen)
    report = run(data_dir=data_dir, cache_dir=cache, files_dir=None)
    assert len(seen) == 20
    assert not list(cache.rglob("*.nc")) and not list(
        (cache / "cckp-cmip6-levels" / "download").iterdir()
    )
    assert len(list((cache / "cckp-cmip6-levels").glob("*.parquet"))) == 20
    assert report["files"][0]["key"].startswith("data/cmip6-x0.25/tas/")
    assert re.search(r"accessed \d{4}-\d{2}-\d{2},", report["credit"])  # the day it ran
    table = (data_dir / OUTPUT).read_bytes()

    seen.clear()
    again = run(data_dir=data_dir, cache_dir=cache)
    assert seen == [] and all(f["from_cache"] for f in again["files"])
    assert (data_dir / OUTPUT).read_bytes() == table

    # Offline needs no network: the listing is kept in the cache too.
    def no_network(*args: object) -> None:
        raise AssertionError("offline runs must not list the bucket")

    monkeypatch.setattr(levels_run, "bucket_folders", no_network)
    monkeypatch.setattr(levels_run, "bucket_file", no_network)
    offline = run(data_dir=data_dir, cache_dir=cache, offline=True)
    assert offline["rows"] == report["rows"]
    serve_from(files, monkeypatch, seen)

    # Summaries made by another version of the method are not reused.
    record_path = cache / "cckp-cmip6-levels" / "model1-r1i1p1f1-ssp245.json"
    record = json.loads(record_path.read_text("utf-8"))
    record_path.write_text(json.dumps({**record, "method": 0}), encoding="utf-8")
    run(data_dir=data_dir, cache_dir=cache)
    assert seen == ["model1-r1i1p1f1-ssp245/" + file_name("model1-r1i1p1f1-ssp245", SCENARIO_YEARS)]
    seen.clear()

    # A file whose ETag changed is downloaded again; a missing summary fails offline.
    (cache / "cckp-cmip6-levels" / "model0-r1i1p1f1-historical.json").unlink()
    with pytest.raises(RunFailed, match="no cached summary"):
        run(data_dir=data_dir, cache_dir=cache, offline=True)
    run(data_dir=data_dir, cache_dir=cache)
    assert seen == [
        "model0-r1i1p1f1-historical/" + file_name("model0-r1i1p1f1-historical", HISTORICAL_YEARS)
    ]


def test_a_download_shorter_than_the_listing_fails_and_is_not_kept(
    data_dir: Path, files: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: list[str] = []
    serve_from(files, monkeypatch, seen)
    real = levels_run.bucket_file
    monkeypatch.setattr(
        levels_run,
        "bucket_file",
        lambda folder: real(folder).__class__(**{**real(folder).__dict__, "size": 1}),
    )
    with pytest.raises(DownloadError, match="the listing says 1"):
        run(data_dir=data_dir, cache_dir=tmp_path / "cache")
    assert not list((tmp_path / "cache").rglob("*.nc"))
    assert not (data_dir / OUTPUT).exists()


# --- the bucket listing ----------------------------------------------------------------------


def listing(
    keys: list[tuple[str, int]], prefixes: list[str] = (), truncated: bool = False
) -> bytes:
    ns = "http://s3.amazonaws.com/doc/2006-03-01/"
    contents = "".join(
        f"<Contents><Key>{k}</Key><ETag>&quot;abc{n}&quot;</ETag><Size>{n}</Size></Contents>"
        for k, n in keys
    )
    common = "".join(f"<CommonPrefixes><Prefix>{p}</Prefix></CommonPrefixes>" for p in prefixes)
    return (
        f'<?xml version="1.0"?><ListBucketResult xmlns="{ns}">'
        f"<IsTruncated>{'true' if truncated else 'false'}</IsTruncated>{contents}{common}"
        "</ListBucketResult>"
    ).encode()


def answer_with(monkeypatch: pytest.MonkeyPatch, body: bytes, urls: list[str]) -> None:
    def urlopen(url: str, timeout: float) -> io.BytesIO:
        urls.append(url)
        return io.BytesIO(body)

    monkeypatch.setattr(urllib.request, "urlopen", urlopen)


def test_lists_model_folders_and_their_yearly_file(monkeypatch: pytest.MonkeyPatch) -> None:
    prefix = "data/cmip6-x0.25/tas/"
    urls: list[str] = []
    folders = ["canesm5-r1i1p1f1-historical", "canesm5-r1i1p1f1-ssp585", "ensemble-all-ssp585"]
    answer_with(monkeypatch, listing([], [prefix, *(f"{prefix}{f}/" for f in folders)]), urls)
    assert bucket.bucket_folders() == folders[:2]
    assert "delimiter=%2F" in urls[0]

    name = file_name("canesm5-r1i1p1f1-ssp585", SCENARIO_YEARS)
    other = name.replace("annual", "monthly")
    answer_with(
        monkeypatch, listing([(f"{prefix}canesm5-r1i1p1f1-ssp585/{name}", 357), (other, 9)]), urls
    )
    found = bucket.bucket_file("canesm5-r1i1p1f1-ssp585")
    assert (found.model, found.experiment, found.size, found.etag) == (
        "canesm5-r1i1p1f1",
        "ssp585",
        357,
        "abc357",
    )
    assert found.url.endswith(name) and found.path is None

    answer_with(monkeypatch, listing([]), urls)
    assert bucket.bucket_file("canesm5-r1i1p1f1-ssp585") is None  # as CCKP's TaiESM1 folders
    key = f"{prefix}canesm5-r1i1p1f1-ssp585/{name}"
    answer_with(monkeypatch, listing([(key, 1), (key.replace("2015-2100", "2015-2099"), 2)]), urls)
    with pytest.raises(DownloadError, match="2 yearly files"):
        bucket.bucket_file("canesm5-r1i1p1f1-ssp585")
    answer_with(monkeypatch, listing([], [f"{prefix}x/"], truncated=True), urls)
    with pytest.raises(DownloadError, match="cut short"):
        bucket.bucket_folders()
    answer_with(monkeypatch, b"<not xml", urls)
    with pytest.raises(DownloadError, match="not XML"):
        bucket.bucket_folders()


def test_models_need_a_historical_run_and_a_scenario() -> None:
    runs, left_out = chosen_runs(
        [
            "a-r1i1p1f1-historical",
            "a-r1i1p1f1-ssp245",
            "a-r1i1p1f1-ssp119",
            "b-r1i1p1f1-ssp245",
            "c-r2i1p1f1-historical",
            "c-r2i1p1f1-ssp370",
            "d-r1i1p1f1-historical",
        ],
        ("ssp245", "ssp585"),
    )
    assert runs == [("a-r1i1p1f1", "historical"), ("a-r1i1p1f1", "ssp245")]
    assert left_out == {
        "b-r1i1p1f1": "no historical run",
        "c-r2i1p1f1": "none of the scenarios asked for",
        "d-r1i1p1f1": "none of the scenarios asked for",
    }


# --- the command line ----------------------------------------------------------------------


def test_command_line(data_dir: Path, files: Path, capsys: pytest.CaptureFixture[str]) -> None:
    code = main(["cckp-cmip6-levels", "--data-dir", str(data_dir), "--files", str(files)])
    out = capsys.readouterr().out
    assert code == 0, out
    assert "10 models" in out and "2 countries" in out


def test_command_line_failure(
    data_dir: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (tmp_path / "empty").mkdir()
    code = main(
        ["cckp-cmip6-levels", "--data-dir", str(data_dir), "--files", str(tmp_path / "empty")]
    )
    assert code == 1
    assert "Nothing was written" in capsys.readouterr().err


def test_a_file_changed_since_the_listing_fails_and_partial_downloads_go(
    data_dir: Path, files: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: list[str] = []
    serve_from(files, monkeypatch, seen)
    fetch = download_module.fetch_file
    download = tmp_path / "cache" / "cckp-cmip6-levels" / "download"
    download.mkdir(parents=True)
    (download / ".left-by-a-killed-run.part").write_bytes(b"x" * 100)

    def other_etag(url: str, cache_dir: Path, name: str, **options: object) -> CachedFile:
        info = fetch(url, cache_dir, name, **options)
        return CachedFile(**{**info.__dict__, "etag": '"something-else"'})

    monkeypatch.setattr(download_module, "fetch_file", other_etag)
    with pytest.raises(DownloadError, match="changed since it was listed"):
        run(data_dir=data_dir, cache_dir=tmp_path / "cache")
    assert list(download.iterdir()) == []


def test_missing_cells_must_match_the_historical_run(data_dir: Path, files: Path) -> None:
    folder = "model2-r1i1p1f1-ssp245"
    values = warming_field(SLOPES["model2-r1i1p1f1"], SCENARIO_YEARS)
    values[:, 1, :2] = FILL  # two more cells missing than in the historical file
    grid_file(files / folder / file_name(folder, SCENARIO_YEARS), values, SCENARIO_YEARS)
    with pytest.raises(RunFailed, match="model2-r1i1p1f1-ssp245.*historical run's"):
        run(data_dir=data_dir, files_dir=files)


def test_a_historical_run_without_its_baseline_fails_at_once(data_dir: Path, files: Path) -> None:
    folder = "model0-r1i1p1f1-historical"
    shutil.rmtree(files / folder)
    years = tuple(range(1950, 2000))
    grid_file(files / folder / file_name(folder, years), warming_field(0.03, years), years)
    with pytest.raises(RunFailed, match="model0-r1i1p1f1-historical.*1995–2014"):
        run(data_dir=data_dir, files_dir=files)


def test_a_scenario_named_twice_is_read_once(data_dir: Path, files: Path) -> None:
    once = run(data_dir=data_dir, files_dir=files, scenarios=("ssp245",))
    twice = run(data_dir=data_dir, files_dir=files, scenarios=("ssp245", "ssp245"))
    assert twice["crossings"] == once["crossings"] and twice["rows"] == once["rows"]
