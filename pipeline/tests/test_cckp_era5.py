import hashlib
import io
import json
import math
import shutil
import urllib.request
from pathlib import Path

import numpy as np
import polars as pl
import pytest
import shapely
from netcdf_writer import write_netcdf

from climate_diary.__main__ import main
from climate_diary.aggregate.method import load_method as load_aggregate_method
from climate_diary.aggregate.run import TABLE_SCHEMA as YEARLY_SCHEMA
from climate_diary.assign.boundaries import Country, area_km2, write_boundaries
from climate_diary.country_series import write_country_series
from climate_diary.measurements import load_measurements
from climate_diary.regions import SUBREGION, Region
from climate_diary.sources import download
from climate_diary.sources.cckp_era5 import BUCKET_URL
from climate_diary.sources.cckp_era5.bucket import FOLDER, ListedFile, newest_file
from climate_diary.sources.cckp_era5.compare import CompareError, compare_country, gridded_trend
from climate_diary.sources.cckp_era5.compare import run as compare_run
from climate_diary.sources.cckp_era5.grids import grid_from_centres
from climate_diary.sources.cckp_era5.netcdf import NetCDFError, read_header, read_variable
from climate_diary.sources.cckp_era5.run import RunFailed, run
from climate_diary.sources.cckp_era5.variables import (
    STANDS_IN,
    Variable,
    grid_variable,
    load_variables,
)
from climate_diary.sources.cckp_era5.weights import CellGrid, cell_weights
from climate_diary.sources.download import CachedFile, DownloadError
from climate_diary.trends.gridded import world_source
from climate_diary.trends.method import load_method
from climate_diary.trends.run import run as trends_run

VARIABLE = grid_variable("tas")
MEAN = "temperature.mean"

# A 1° grid laid out as CCKP's is: latitudes from −90 to 90, longitudes from −180 to 179.
LATITUDES = np.arange(-90.0, 91.0)
LONGITUDES = np.arange(-180.0, 180.0)
GRID = grid_from_centres(LATITUDES, LONGITUDES)


def row_of(latitude: float) -> int:
    return int(np.flatnonzero(latitude == LATITUDES)[0])


def column_of(longitude: float) -> int:
    return int(np.flatnonzero(longitude == LONGITUDES)[0])


def weights_by_cell(geometry: shapely.Geometry, grid: CellGrid = GRID) -> dict[tuple, float]:
    weights = cell_weights(geometry, grid)
    return {
        (int(r), int(c)): float(a)
        for r, c, a in zip(weights.rows, weights.columns, weights.area_km2, strict=True)
    }


# --- the NetCDF reader ---------------------------------------------------------------


def era5_file(
    path: Path,
    values: np.ndarray,
    *,
    years: tuple[int, ...] = (2000, 2001, 2002),
    units: str = "degC",
    version: int = 1,
    variable: str = "tas",
    calculation: str | None = None,
    latitudes: np.ndarray = LATITUDES,
    longitudes: np.ndarray = LONGITUDES,
) -> Path:
    days = np.array(
        [(np.datetime64(f"{y}-07-01") - np.datetime64("1850-01-01")).astype(int) for y in years],
        dtype=np.float64,
    )
    return write_netcdf(
        path,
        {"time": len(years), "lat": len(latitudes), "lon": len(longitudes)},
        [
            ("time", ("time",), days, {"units": "days since 1850-01-01 00:00:00"}),
            ("lat", ("lat",), latitudes.astype(np.float64), {"units": "degrees_north"}),
            ("lon", ("lon",), longitudes.astype(np.float64), {"units": "degrees_east"}),
            (
                grid_variable(variable),
                ("time", "lat", "lon"),
                values.astype(np.float32),
                {"units": units, "_FillValue": np.float32(9.999e20)}
                | ({"calculation": calculation} if calculation else {}),
            ),
        ],
        unlimited="time",
        attributes={"title": "test grid", "numbers": np.array([1, 2, 3], dtype=np.int32)},
        version=version,
    )


@pytest.mark.parametrize("version", [1, 2])
def test_reader_reads_record_and_fixed_variables(tmp_path: Path, version: int) -> None:
    values = np.arange(3 * 2 * 3, dtype=np.float32).reshape(3, 2, 3)
    path = era5_file(
        tmp_path / "grid.nc",
        values,
        version=version,
        latitudes=np.array([-0.5, 0.5]),
        longitudes=np.array([0.0, 1.0, 2.0]),
    )
    header = read_header(path)
    assert header.version == version and header.records == 3
    assert header.dimensions == {"time": 3, "lat": 2, "lon": 3}
    assert header.attributes["title"] == "test grid"
    assert header.attributes["numbers"].tolist() == [1, 2, 3]
    variable = header.variables[VARIABLE]
    assert variable.is_record and variable.shape == (3, 2, 3)
    assert variable.attributes["units"] == "degC"
    assert read_variable(path, header, VARIABLE).tolist() == values.tolist()
    assert read_variable(path, header, "lon").tolist() == [0.0, 1.0, 2.0]
    assert read_variable(path, header, "time").shape == (3,)


def test_reader_reads_a_lone_record_variable_without_padding(tmp_path: Path) -> None:
    # With one record variable, records are not padded to 4 bytes: 3 shorts are 6 bytes.
    values = np.arange(12, dtype=np.int16).reshape(4, 3)
    path = write_netcdf(
        tmp_path / "short.nc",
        {"time": 4, "x": 3},
        [("v", ("time", "x"), values, {})],
        unlimited="time",
    )
    header = read_header(path)
    assert header.record_size == 6
    assert read_variable(path, header, "v").tolist() == values.tolist()


def test_reader_refuses_other_formats(tmp_path: Path) -> None:
    hdf5 = tmp_path / "hdf5.nc"
    hdf5.write_bytes(b"\x89HDF\r\n\x1a\n" + b"\0" * 100)
    with pytest.raises(NetCDFError, match="not a classic NetCDF"):
        read_header(hdf5)
    cdf5 = tmp_path / "cdf5.nc"
    cdf5.write_bytes(b"CDF\x05" + b"\0" * 100)
    with pytest.raises(NetCDFError, match="version 5"):
        read_header(cdf5)


def test_reader_refuses_a_cut_off_file(tmp_path: Path) -> None:
    path = era5_file(tmp_path / "grid.nc", np.zeros((3, 181, 360)))
    header = read_header(path)
    path.write_bytes(path.read_bytes()[:-100])
    with pytest.raises(NetCDFError, match="shorter"):
        read_variable(path, header, VARIABLE)
    path.write_bytes(path.read_bytes()[:40])
    with pytest.raises(NetCDFError, match="ends early"):
        read_header(path)


# --- area weights ----------------------------------------------------------------------


def test_cells_reach_halfway_and_stop_at_the_poles() -> None:
    assert GRID.latitude_edges[0] == -90 and GRID.latitude_edges[-1] == 90
    assert GRID.latitude_edges[1] == -89.5  # the polar cells are half cells
    # The cell centred on −180° runs from 179.5° to 180.5°: it is the last, sorted west to east.
    assert GRID.longitude_edges[0] == -179.5 and GRID.longitude_edges[-1] == 180.5
    assert GRID.column_order[-1] == column_of(-180.0)


def test_grid_from_centres_refuses_uneven_or_partial_grids() -> None:
    with pytest.raises(ValueError, match="evenly spaced"):
        grid_from_centres(np.array([0.0, 1.0, 3.0]), LONGITUDES)
    with pytest.raises(ValueError, match="once around"):
        grid_from_centres(LATITUDES, np.arange(0.0, 180.0))
    with pytest.raises(ValueError, match="do not meet"):
        CellGrid(np.array([[0.0, 1.0], [2.0, 3.0]]), GRID.longitude_bounds)


def test_a_cell_inside_counts_whole_and_a_border_cell_by_its_part() -> None:
    # One whole cell (centre 10° E, 0.5° N... 1° N) and the western half of its neighbour.
    country = shapely.box(9.5, 0.5, 11.0, 1.5)
    weights = weights_by_cell(country)
    whole, half = (row_of(1.0), column_of(10.0)), (row_of(1.0), column_of(11.0))
    assert set(weights) == {whole, half}
    assert weights[whole] == pytest.approx(area_km2(shapely.box(9.5, 0.5, 10.5, 1.5)), rel=1e-9)
    # Not exactly half: the geodesic edges of a cell bulge a little towards the pole.
    assert weights[half] == pytest.approx(weights[whole] / 2, rel=1e-4)


def test_weights_add_up_to_the_country_area() -> None:
    triangle = shapely.Polygon([(5.2, -3.7), (17.9, 2.1), (8.3, 12.6)])
    holed = shapely.Polygon(
        [(30, 40), (45, 40), (45, 52), (30, 52)], [[(34.2, 44.4), (40.3, 44.1), (37.7, 49.9)]]
    )
    for country in (triangle, holed, shapely.MultiPolygon([triangle, holed])):
        # Cut into cells, a long edge becomes straight in degrees, so give it the many
        # vertices a real border has, along which both readings agree.
        country = shapely.segmentize(country, 0.01)
        expected = area_km2(shapely.orient_polygons(country))
        assert cell_weights(country, GRID).total_km2 == pytest.approx(expected, rel=1e-9)


def test_a_country_across_the_antimeridian_meets_the_cell_on_both_sides() -> None:
    east = shapely.box(179.5, 10.5, 180.0, 11.5)
    west = shapely.box(-180.0, 10.5, -179.5, 11.5)
    weights = weights_by_cell(shapely.MultiPolygon([east, west]))
    # Both halves lie in the cell centred on −180°, which reaches from 179.5° to 180.5°.
    assert list(weights) == [(row_of(11.0), column_of(-180.0))]
    assert weights[(row_of(11.0), column_of(-180.0))] == pytest.approx(
        area_km2(shapely.box(0.0, 10.5, 1.0, 11.5)), rel=1e-4
    )


def test_a_grid_from_0_to_360_gives_the_same_weights() -> None:
    other = grid_from_centres(LATITUDES, np.arange(0.0, 360.0))
    country = shapely.Polygon([(-20.3, 40.1), (25.6, 38.2), (3.3, 61.7)])
    ours = weights_by_cell(country)
    theirs = cell_weights(country, other)
    shifted = {
        (int(r), int(column_of((other.longitude_bounds[c].mean() + 180) % 360 - 180))): float(a)
        for r, c, a in zip(theirs.rows, theirs.columns, theirs.area_km2, strict=True)
    }
    assert shifted.keys() == ours.keys()
    for cell, area in ours.items():
        assert shifted[cell] == pytest.approx(area, rel=1e-9)


def test_a_polar_country_uses_the_half_cells_at_the_pole() -> None:
    weights = weights_by_cell(shapely.box(-180.0, -90.0, 180.0, -89.0))
    assert {row for row, _ in weights} == {row_of(-90.0), row_of(-89.0)}
    polar = sum(a for (row, _), a in weights.items() if row == row_of(-90.0))
    one_degree = area_km2(shapely.box(0.0, -90.0, 1.0, -89.5))
    assert polar == pytest.approx(360 * one_degree, rel=1e-6)


# --- the run -----------------------------------------------------------------------------


def field(years: int = 3) -> np.ndarray:
    """Temperature that is 10 °C plus a tenth of the latitude, plus one per year."""
    values = np.repeat(LATITUDES[:, None], len(LONGITUDES), axis=1) / 10 + 10.0
    return np.stack([values + i for i in range(years)])


COUNTRIES = [
    # Two cells: the one at 20° N is fully inside, the one at 21° N half.
    Country("AAA", "AA", "Aland", None, shapely.box(9.5, 19.5, 10.5, 21.0)),
    # Across the antimeridian, at the equator.
    Country(
        "BBB",
        "BB",
        "Bland",
        None,
        shapely.MultiPolygon(
            [
                shapely.box(179.5, -0.5, 180.0, 0.5),
                shapely.box(-180.0, -0.5, -179.5, 0.5),
            ]
        ),
    ),
]


@pytest.fixture
def data_dir(tmp_path: Path) -> Path:
    folder = tmp_path / "out"
    folder.mkdir()
    write_boundaries(COUNTRIES, folder / "boundaries.geojson")
    checksum = hashlib.sha256((folder / "boundaries.geojson").read_bytes()).hexdigest()
    (folder / "stations-report.json").write_text(
        json.dumps({"outputs": {"boundaries.geojson": checksum}}), encoding="utf-8"
    )
    return folder


def series(data_dir: Path, measurement: str = MEAN) -> dict[tuple[str, int], float]:
    table = pl.read_parquet(data_dir / "cckp_era5-country-series.parquet")
    table = table.filter(pl.col("measurement") == measurement)
    assert table["unit"].unique().to_list() == [load_variables()[measurement].unit]
    assert table["uncertainty"].null_count() == table.height
    return {(c, y): v for c, y, v in table.select("country", "year", "value").iter_rows()}


def test_run_writes_the_area_weighted_mean_of_each_country(tmp_path: Path, data_dir: Path) -> None:
    grid = era5_file(tmp_path / "grid.nc", field())
    report = run(data_dir=data_dir, files={MEAN: grid})

    full = area_km2(shapely.box(9.5, 19.5, 10.5, 20.5))
    half = area_km2(shapely.box(9.5, 20.5, 10.5, 21.0))
    expected = (12.0 * full + 12.1 * half) / (full + half)
    values = series(data_dir)
    assert values[("AAA", 2000)] == pytest.approx(expected, rel=1e-6)
    assert values[("AAA", 2002)] == pytest.approx(expected + 2, rel=1e-6)
    assert values[("BBB", 2001)] == pytest.approx(11.0)
    # The world: each country's mean weighted by its area in the grid
    bland = 2 * area_km2(shapely.box(179.5, -0.5, 180.0, 0.5))
    world = (expected * (full + half) + 10.0 * bland) / (full + half + bland)
    assert values[("WLD", 2000)] == pytest.approx(world, rel=1e-6)
    assert values[("WLD", 2002)] == pytest.approx(world + 2, rel=1e-6)
    assert len(values) == 9
    assert report["status"] == "complete" and report["countries"] == 2
    assert report["grids"][MEAN]["world_years"] == 3
    assert list(report["grids"]) == [MEAN]  # only the file given
    assert report["grids"][MEAN]["years"] == {"first": 2000, "last": 2002}
    assert "Copernicus Climate Change Service" in report["credit"]
    assert "CC BY 4.0" in report["licence"] and "qj.3803" in report["citation"]
    assert report["grids"][MEAN]["incomplete_country_years"] == []


def test_a_region_is_the_mean_of_its_own_countries(
    tmp_path: Path, data_dir: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Weighted by their area in the grid, as the world is; a region without a country of
    the boundary file has no rows, and one without all of them complete no value."""

    def region(code: str, *countries: str) -> Region:
        return Region(code, "900", code, SUBREGION, "XTT", frozenset(countries))

    regions = {
        "XAA": region("XAA", "AAA", "ZZZ"),
        "XAB": region("XAB", "AAA", "BBB"),
        "XZZ": region("XZZ", "ZZZ"),
    }
    monkeypatch.setattr("climate_diary.sources.cckp_era5.run.load_regions", lambda: regions)
    values = field()
    values[1, row_of(0.0), column_of(-180.0)] = np.nan  # of BBB
    report = run(data_dir=data_dir, files={MEAN: era5_file(tmp_path / "grid.nc", values)})
    found = series(data_dir)
    assert found[("XAA", 2000)] == pytest.approx(found[("AAA", 2000)], rel=1e-12)
    assert found[("XAB", 2000)] == pytest.approx(found[("WLD", 2000)], rel=1e-12)
    assert ("XAA", 2001) in found and ("XAB", 2001) not in found
    assert not any(code == "XZZ" for code, _ in found)
    assert report["countries"] == 2


def test_run_converts_kelvin(tmp_path: Path, data_dir: Path) -> None:
    run(
        data_dir=data_dir,
        files={MEAN: era5_file(tmp_path / "grid.nc", field() + 273.15, units="K")},
    )
    assert series(data_dir)[("BBB", 2000)] == pytest.approx(10.0, abs=1e-4)


def test_a_missing_cell_leaves_out_that_country_year(tmp_path: Path, data_dir: Path) -> None:
    values = field()
    values[1, row_of(21.0), column_of(10.0)] = 9.999e20
    report = run(data_dir=data_dir, files={MEAN: era5_file(tmp_path / "grid.nc", values)})
    assert report["grids"][MEAN]["incomplete_country_years"] == [{"country": "AAA", "year": 2001}]
    assert ("AAA", 2001) not in series(data_dir) and ("AAA", 2002) in series(data_dir)
    assert ("WLD", 2001) not in series(data_dir) and ("WLD", 2002) in series(data_dir)


def test_run_refuses_implausible_temperatures(tmp_path: Path, data_dir: Path) -> None:
    with pytest.raises(RunFailed, match="implausible"):
        run(data_dir=data_dir, files={MEAN: era5_file(tmp_path / "grid.nc", field() + 273.15)})
    assert not (data_dir / "cckp_era5-report.json").exists()


def test_run_refuses_a_boundary_file_from_another_run(tmp_path: Path, data_dir: Path) -> None:
    (data_dir / "boundaries.geojson").write_text("{}", encoding="utf-8")
    with pytest.raises(RunFailed, match="does not match"):
        run(data_dir=data_dir, files={MEAN: era5_file(tmp_path / "grid.nc", field())})


def precipitation(years: int = 3) -> np.ndarray:
    """500 mm in every cell in the first year and 50 mm more in each later one."""
    return np.stack(
        [np.full((len(LATITUDES), len(LONGITUDES)), 500.0 + 50 * i) for i in range(years)]
    )


def test_run_reads_every_variable(tmp_path: Path, data_dir: Path) -> None:
    rain = precipitation()
    rain[0, row_of(0.0), column_of(-180.0)] = 2000.0  # of BBB
    report = run(
        data_dir=data_dir,
        files={
            MEAN: era5_file(tmp_path / "tas.nc", field()),
            "temperature.max": era5_file(tmp_path / "tasmax.nc", field() + 5, variable="tasmax"),
            "temperature.min": era5_file(tmp_path / "tasmin.nc", field() - 5, variable="tasmin"),
            "precipitation.total": era5_file(
                tmp_path / "pr.nc", rain, variable="pr", units="mm", calculation="sum"
            ),
        },
    )
    mean = series(data_dir)
    for measurement, more in (("temperature.max", 5), ("temperature.min", -5)):
        own = series(data_dir, measurement)
        assert own.keys() == mean.keys() and ("WLD", 2002) in own
        assert own == {key: pytest.approx(value + more, abs=1e-5) for key, value in mean.items()}
    depths = series(data_dir, "precipitation.total")
    assert depths[("AAA", 2002)] == pytest.approx(600.0)
    assert depths[("BBB", 2000)] == pytest.approx(2000.0)
    assert 500 < depths[("WLD", 2000)] < 2000  # weighted by the countries' areas
    assert report["rows"] == 4 * len(mean)
    assert list(report["grids"]) == list(load_variables())
    grid = report["grids"]["precipitation.total"]
    assert grid["variable"] == "timeseries-pr-annual-mean" and grid["world_years"] == 3
    assert grid["version"]["file"] == "pr.nc"


@pytest.mark.parametrize(
    ("change", "error"),
    [
        ({"units": "mm/day"}, "'mm/day', not mm"),
        ({"calculation": "avg"}, "yearly 'avg', not a sum"),
        ({"calculation": None}, "yearly None, not a sum"),
        ({"values": precipitation() - 501}, "implausible"),
        ({"values": precipitation() * 1000}, "implausible"),
        ({"values": precipitation() * np.nan}, "every cell"),
        ({"variable": "tas"}, "no variable 'timeseries-pr-annual-mean'"),
    ],
)
def test_run_refuses_precipitation_that_is_not_a_yearly_sum_in_mm(
    tmp_path: Path, data_dir: Path, change: dict, error: str
) -> None:
    given = {"values": precipitation(), "variable": "pr", "units": "mm", "calculation": "sum"}
    grid = era5_file(tmp_path / "pr.nc", **(given | change))
    with pytest.raises(RunFailed, match=error):
        run(data_dir=data_dir, files={"precipitation.total": grid})
    assert not (data_dir / "cckp_era5-report.json").exists()


def test_no_maximum_or_minimum_where_they_are_sea_air(tmp_path: Path, data_dir: Path) -> None:
    """Under 3 °C between the normals of day and night; the world still counts that land."""
    highest = field() + 1.4
    highest[:, row_of(20.0) - 2 : row_of(20.0) + 3] += 5  # around AAA
    lowest = field() - 1.4
    files = {
        "temperature.max": era5_file(tmp_path / "tasmax.nc", highest, variable="tasmax"),
        "temperature.min": era5_file(tmp_path / "tasmin.nc", lowest, variable="tasmin"),
    }
    report = run(data_dir=data_dir, files={MEAN: era5_file(tmp_path / "t.nc", field()), **files})
    assert report["sea_air"]["BBB"] == 2.8 and not {"AAA", "WLD"} & set(report["sea_air"])
    for measurement in files:
        countries = {code for code, _ in series(data_dir, measurement)}
        assert "BBB" not in countries and countries >= {"AAA", "WLD"}
    assert ("BBB", 2000) in series(data_dir)  # its mean temperature stays
    maximum = series(data_dir, "temperature.max")
    assert maximum[("WLD", 2000)] < maximum[("AAA", 2000)] - 0.1

    with pytest.raises(RunFailed, match="only read together"):
        run(data_dir=data_dir, files={"temperature.max": files["temperature.max"]})


def test_era5_stands_in_where_it_gives_the_world() -> None:
    """The roles of variables.json and the world's rule in method.json say the same."""
    standing = {m for m, variable in load_variables().items() if variable.role == STANDS_IN}
    assert standing == {
        m for m in load_aggregate_method().world_from_gridded if world_source(m) == "cckp_era5"
    }
    kinds, known = load_aggregate_method().measurements, load_measurements()
    for measurement, variable in load_variables().items():
        assert variable.unit == known[measurement].unit
        assert kinds[measurement] == ("difference" if measurement in standing else "ratio")


# --- the bucket and the cached averages ----------------------------------------------------


def test_newest_file_picks_the_last_year(monkeypatch: pytest.MonkeyPatch) -> None:
    variable = load_variables()["temperature.max"]
    folder = FOLDER.format(name="tasmax")

    def item(last: int, kind: str = "timeseries") -> str:
        name = (
            f"{kind}-tasmax-annual-mean_era5-x0.25_era5-x0.25-historical_"
            f"timeseries_mean_1950-{last}.nc"
        )
        return (
            f"<Contents><Key>{folder}{name}</Key><ETag>&quot;e{last}-38&quot;</ETag>"
            f"<Size>{last}</Size></Contents>"
        )

    def answer(inner: str) -> None:
        body = f'<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">{inner}'
        monkeypatch.setattr(
            urllib.request,
            "urlopen",
            lambda url, timeout: io.BytesIO(f"{body}</ListBucketResult>".encode()),
        )

    whole = "<IsTruncated>false</IsTruncated>"
    answer(whole + item(2025) + item(2024) + item(2026, "timeseriessmooth"))
    found = newest_file(variable)
    assert (found.size, found.etag) == (2025, "e2025-38")
    assert found.url == (
        f"{BUCKET_URL}{folder}timeseries-tasmax-annual-mean_era5-x0.25_era5-x0.25-historical_"
        "timeseries_mean_1950-2025.nc"
    )
    answer(whole)
    with pytest.raises(DownloadError, match="no yearly file"):
        newest_file(variable)
    answer("<IsTruncated>true</IsTruncated>")
    with pytest.raises(DownloadError, match="cut short"):
        newest_file(variable)


class Bucket:
    """Serves small grids of all four variables in place of the bucket."""

    def __init__(self, folder: Path, monkeypatch: pytest.MonkeyPatch) -> None:
        self.folder = folder
        self.etags = {v.name: "a" for v in load_variables().values()}
        self.downloaded: list[str] = []
        folder.mkdir()
        more = {"tas": 0, "tasmax": 5, "tasmin": -5}
        for variable in load_variables().values():
            rain = variable.name == "pr"
            era5_file(
                folder / f"{variable.name}.nc",
                precipitation() if rain else field() + more[variable.name],
                variable=variable.name,
                units="mm" if rain else "degC",
                calculation="sum" if rain else None,
            )
        monkeypatch.setattr("climate_diary.sources.cckp_era5.averages.newest_file", self.newest)
        monkeypatch.setattr(download, "fetch_file", self.fetch)

    def newest(self, variable: Variable) -> ListedFile:
        path = self.folder / f"{variable.name}.nc"
        return ListedFile(f"x/{variable.name}.nc", path.stat().st_size, self.etags[variable.name])

    def fetch(self, url: str, folder: Path, name: str, *, max_bytes: int) -> CachedFile:
        folder.mkdir(parents=True, exist_ok=True)
        assert list(folder.iterdir()) == []  # one grid on disk at a time
        self.downloaded.append(name)
        path = Path(shutil.copyfile(self.folder / name, folder / name))
        (folder / f"{name}.json").write_text("{}", encoding="utf-8")
        checksum = hashlib.sha256(path.read_bytes()).hexdigest()
        etag = f'"{self.etags[path.stem]}"'
        modified = "Sun, 28 Jun 2026 22:37:25 GMT"
        size = path.stat().st_size
        return CachedFile(path, url, etag, modified, size, checksum, "2026-12-24T10:00:00+00:00")


ALL = ["tas.nc", "tasmax.nc", "tasmin.nc", "pr.nc"]


def test_run_keeps_the_averages_and_not_the_grids(
    tmp_path: Path, data_dir: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    cache = tmp_path / "cache"
    cache.mkdir()
    for name in ("cckp-era5-tas-annual.nc", "cckp-era5-tas-annual.nc.json", "other.zip"):
        (cache / name).write_bytes(b"kept by an earlier version")
    bucket = Bucket(tmp_path / "bucket", monkeypatch)
    first = run(data_dir=data_dir, cache_dir=cache)
    assert bucket.downloaded == ALL
    assert sorted(p.name for p in cache.iterdir()) == ["cckp-era5", "other.zip"]
    kept = sorted(p.name for p in (cache / "cckp-era5").iterdir() if p.is_file())
    assert kept == sorted(f"{Path(n).stem}.{kind}" for n in ALL for kind in ("json", "parquet"))
    assert list((cache / "cckp-era5" / "download").iterdir()) == []
    table = (data_dir / "cckp_era5-country-series.parquet").read_bytes()

    # Unchanged, or offline: the same table from the cache, and the same version of each grid
    bucket.downloaded.clear()
    for offline in (False, True):
        again = run(data_dir=data_dir, cache_dir=cache, offline=offline)
        assert bucket.downloaded == []
        assert (data_dir / "cckp_era5-country-series.parquet").read_bytes() == table
        assert again["grids"] == first["grids"]
    version = again["grids"]["temperature.max"]["version"]
    assert version["url"].endswith("tasmax.nc") and version["last_modified"].startswith("Sun")

    # Only a grid that changed is read again, and a damaged table is made again
    bucket.etags["pr"] = "b"
    run(data_dir=data_dir, cache_dir=cache)
    assert bucket.downloaded == ["pr.nc"]
    (cache / "cckp-era5" / "tas.parquet").write_bytes(b"cut")
    run(data_dir=data_dir, cache_dir=cache)
    assert bucket.downloaded == ["pr.nc", "tas.nc"]


def test_averages_of_other_boundaries_are_not_used(
    tmp_path: Path, data_dir: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    bucket = Bucket(tmp_path / "bucket", monkeypatch)
    run(data_dir=data_dir, cache_dir=tmp_path / "cache")
    write_boundaries(COUNTRIES[:1], data_dir / "boundaries.geojson")
    checksum = hashlib.sha256((data_dir / "boundaries.geojson").read_bytes()).hexdigest()
    (data_dir / "stations-report.json").write_text(
        json.dumps({"outputs": {"boundaries.geojson": checksum}}), encoding="utf-8"
    )
    with pytest.raises(RunFailed, match="without --offline"):
        run(data_dir=data_dir, cache_dir=tmp_path / "cache", offline=True)
    bucket.downloaded.clear()
    assert run(data_dir=data_dir, cache_dir=tmp_path / "cache")["countries"] == 1
    assert bucket.downloaded == ALL


def test_a_failed_download_keeps_what_was_read_and_the_last_outputs(
    tmp_path: Path, data_dir: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    bucket = Bucket(tmp_path / "bucket", monkeypatch)
    run(data_dir=data_dir, cache_dir=tmp_path / "cache")
    table = (data_dir / "cckp_era5-country-series.parquet").read_bytes()

    def fail_at_the_third(url: str, folder: Path, name: str, *, max_bytes: int) -> CachedFile:
        if name == "tasmin.nc":
            bucket.fetch(url, folder, name, max_bytes=max_bytes)
            bucket.downloaded.remove(name)
            raise DownloadError("connection lost")
        return bucket.fetch(url, folder, name, max_bytes=max_bytes)

    bucket.etags = dict.fromkeys(bucket.etags, "b")  # all four grids are new
    bucket.downloaded.clear()
    with monkeypatch.context() as broken:
        broken.setattr(download, "fetch_file", fail_at_the_third)
        with pytest.raises((RunFailed, DownloadError), match="connection lost"):
            run(data_dir=data_dir, cache_dir=tmp_path / "cache")
    assert (data_dir / "cckp_era5-country-series.parquet").read_bytes() == table
    assert list((tmp_path / "cache" / "cckp-era5" / "download").iterdir()) == []

    read = list(bucket.downloaded)
    bucket.downloaded.clear()
    run(data_dir=data_dir, cache_dir=tmp_path / "cache")
    assert read and sorted(read + bucket.downloaded) == sorted(ALL)  # none is read twice


# --- the comparison ------------------------------------------------------------------


def trend(per_decade: float, half: float) -> dict[str, float]:
    return {"per_decade": per_decade, "low": per_decade - half, "high": per_decade + half}


def test_comparison_ignores_a_constant_offset() -> None:
    years = range(1960, 2021)
    gridded = [(y, 0.03 * (y - 1960) + 0.3 * math.sin(y)) for y in years]
    station = [(y, v + 1.5, y % 5 != 0) for y, v in gridded]
    result = compare_country(station, gridded, trend(0.3, 0.05), trend(0.3, 0.05))
    assert result is not None
    every, shown = result["all_years"], result["shown_years"]
    assert every["years"] == 61 and shown["years"] == 48  # every fifth year hidden
    for close in (every, shown):
        assert close["correlation"] == pytest.approx(1.0)
        assert close["rms_difference"] == pytest.approx(0.0)
        assert close["mean_offset"] == pytest.approx(1.5)
    assert result["trends_differ"] is False


def test_trends_differ_when_apart_by_more_than_both_half_intervals() -> None:
    gridded = [(y, 0.0) for y in range(1960, 2021)]
    station = [(y, 0.0, True) for y in range(1960, 2021)]
    apart = compare_country(station, gridded, trend(0.30, 0.05), trend(0.19, 0.05))
    close = compare_country(station, gridded, trend(0.30, 0.05), trend(0.21, 0.05))
    missing = compare_country(station, gridded, None, trend(0.21, 0.05))
    assert apart["trends_differ"] is True and close["trends_differ"] is False
    assert missing["trends_differ"] is None


def test_comparison_needs_ten_years_in_common() -> None:
    gridded = [(y, 0.0) for y in range(1950, 2026)]
    station = [(y, 0.0, False) for y in range(1950, 1959)]
    assert compare_country(station, gridded, None, None) is None
    result = compare_country([*station, (1959, 0.0, False)], gridded, None, None)
    assert result is not None and result["shown_years"] is None


def test_gridded_trend_uses_the_trends_method_and_window() -> None:
    gridded = [(y, 10.0 + 0.025 * (y - 1950)) for y in range(1950, 2026)]
    result = gridded_trend(gridded, 2025, load_method())
    assert result == {"per_decade": 0.25, "low": 0.25, "high": 0.25}
    # Without the whole 1991-2020 base period there is no anomaly, so no trend.
    assert gridded_trend(gridded[:60], 2025, load_method()) is None
    assert gridded_trend(gridded, None, load_method()) is None


def write_station_series(out: Path) -> None:
    """Yearly station series of both sources, with their reports and trends. GRC and AAA
    have both, GHCN-Monthly 1 °C warmer and ending in 2024; ZZZ has too few GHCN-Monthly
    years, so GSOY stands in for it."""
    write_station_source(out, "gsoy", {"ZZZ": 1, "GRC": 2, "AAA": 3}, range(1960, 2026), 15.0)
    write_station_source(out, "ghcnm", {"GRC": 2, "AAA": 3}, range(1960, 2025), 16.0)
    write_station_source(out, "ghcnm", {"ZZZ": 1}, range(1996, 2025), 16.0, append=True)


def write_station_source(
    out: Path,
    source: str,
    countries: dict[str, int],
    years: range,
    base: float,
    *,
    append: bool = False,
) -> None:
    rows = []
    for country, k in countries.items():
        for year in years:
            anomaly = 0.02 * (year - 2005) + 0.2 * math.cos(year * k)
            rows.append(
                {
                    "source": source,
                    "country": country,
                    "measurement": "temperature.mean",
                    "year": year,
                    "value": base + anomaly,
                    "unit": "°C",
                    "anomaly": anomaly,
                    "anomaly_unit": "°C",
                    "shown": year % 7 != 0,
                }
            )
    table = pl.DataFrame(rows).with_columns(
        pl.lit(None).alias(name) for name in YEARLY_SCHEMA.names() if name not in rows[0]
    )
    table = table.select(YEARLY_SCHEMA.names()).cast(YEARLY_SCHEMA)
    path = out / f"{source}-country-yearly.parquet"
    if append:
        table = pl.concat([pl.read_parquet(path), table])
    table.write_parquet(path)
    checksum = hashlib.sha256(path.read_bytes()).hexdigest()
    (out / f"{source}-country-yearly-report.json").write_text(
        json.dumps({"outputs": {path.name: checksum}}), encoding="utf-8"
    )
    trends_run(out, source=source)


def write_gridded_series(out: Path, offset: float = 2.0) -> None:
    station = pl.read_parquet(out / "gsoy-country-yearly.parquet")
    table = station.select(
        pl.lit("cckp_era5").alias("source"),
        "country",
        "year",
        "measurement",
        (pl.col("value") - offset).alias("value"),
        pl.lit(None, pl.Float64).alias("uncertainty"),
        "unit",
    )
    write_country_series(out, "cckp_era5", table, {})


def test_compare_run_writes_the_reference_countries_first(tmp_path: Path) -> None:
    write_station_series(tmp_path)
    write_gridded_series(tmp_path)

    report = compare_run(tmp_path)["measurements"][MEAN]
    assert list(report["countries"]) == ["GRC", "AAA", "ZZZ"]
    assert report["station_sources"] == ["ghcnm", "gsoy"]
    assert report["trend_window"] == {"first": 1971, "last": {"ghcnm": 2024, "gsoy": 2025}}
    whole = json.loads((tmp_path / "cckp_era5-comparison.json").read_text("utf-8"))
    written = whole["measurements"][MEAN]
    assert list(whole["measurements"]) == [MEAN] and written["unit"] == "°C"
    greece = written["countries"]["GRC"]
    assert greece["station_source"] == "ghcnm"
    assert greece["all_years"]["mean_offset"] == pytest.approx(3.0)
    assert greece["all_years"]["years"] == 65
    stand_in = written["countries"]["ZZZ"]  # 25 shown GHCN-Monthly years
    assert stand_in["station_source"] == "gsoy"
    assert stand_in["all_years"]["mean_offset"] == pytest.approx(2.0)
    assert stand_in["all_years"]["last_year"] == 2025
    # Its trends too are GSOY's, and ERA5's is over GSOY's window, which ends a year later.
    published = pl.read_parquet(tmp_path / "gsoy-country-trends.parquet").filter(
        (pl.col("country") == "ZZZ") & (pl.col("period") == "since_1971")
    )
    assert stand_in["trend_since_1971"]["station"]["per_decade"] == round(published["rate"][0], 3)
    series = pl.read_parquet(tmp_path / "cckp_era5-country-series.parquet").filter(
        pl.col("country") == "ZZZ"
    )
    gridded = list(series.sort("year").select("year", "value").iter_rows())
    era5 = stand_in["trend_since_1971"]["era5"]
    assert era5 == gridded_trend(gridded, 2025, load_method())
    assert era5 != gridded_trend(gridded, 2024, load_method())
    assert written["countries_by_source"] == {"ghcnm": 2, "gsoy": 1}
    trends = greece["trend_since_1971"]
    assert trends["station"]["per_decade"] == pytest.approx(trends["era5"]["per_decade"], abs=0.02)
    assert written["trends_differ"] == []
    assert set(whole["inputs"]) == {
        "ghcnm-country-yearly.parquet",
        "ghcnm-country-trends.parquet",
        "gsoy-country-yearly.parquet",
        "gsoy-country-trends.parquet",
        "cckp_era5-country-series.parquet",
    }


def test_compare_run_refuses_an_input_that_does_not_match_its_report(tmp_path: Path) -> None:
    write_station_series(tmp_path)
    write_gridded_series(tmp_path)
    pl.read_parquet(tmp_path / "cckp_era5-country-series.parquet").head(10).write_parquet(
        tmp_path / "cckp_era5-country-series.parquet"
    )
    with pytest.raises(CompareError, match="does not match"):
        compare_run(tmp_path)
    assert not (tmp_path / "cckp_era5-comparison.json").exists()


def test_precipitation_is_compared_by_percent_of_normal_and_has_no_era5_trend(
    tmp_path: Path,
) -> None:
    write_station_series(tmp_path)
    temperature = pl.read_parquet(tmp_path / "gsoy-country-yearly.parquet")
    rain = temperature.with_columns(
        measurement=pl.lit("precipitation.total"),
        unit=pl.lit("mm"),
        value=pl.lit(None, pl.Float64),  # percent of normal is what the two have in common
        anomaly=100 + 20 * pl.col("anomaly"),
        anomaly_unit=pl.lit("% of normal"),
    )
    path = tmp_path / "gsoy-country-yearly.parquet"
    pl.concat([temperature, rain]).write_parquet(path)
    checksum = hashlib.sha256(path.read_bytes()).hexdigest()
    (tmp_path / "gsoy-country-yearly-report.json").write_text(
        json.dumps({"outputs": {path.name: checksum}}), encoding="utf-8"
    )
    trends_run(tmp_path, source="gsoy")
    gridded = rain.select(
        pl.lit("cckp_era5").alias("source"),
        "country",
        "year",
        "measurement",
        value=8 * pl.col("anomaly"),
        uncertainty=pl.lit(None, pl.Float64),
        unit="unit",
    )
    write_country_series(tmp_path, "cckp_era5", gridded, {})

    report = compare_run(tmp_path)
    assert list(report["measurements"]) == ["precipitation.total"]
    part = report["measurements"]["precipitation.total"]
    assert part["unit"] == "% of normal" and part["station_sources"] == ["gsoy"]
    for result in part["countries"].values():
        close = result["all_years"]
        assert close["years"] == 66 and close["correlation"] == pytest.approx(1)
        assert abs(close["mean_offset"]) < 3  # percent, not millimetres
        assert result["trend_since_1971"]["station"] is not None
        assert result["trend_since_1971"]["era5"] is None and result["trends_differ"] is None


# --- the command line ---------------------------------------------------------------


def test_commands(tmp_path: Path, data_dir: Path, capsys: pytest.CaptureFixture[str]) -> None:
    grid = era5_file(tmp_path / "grid.nc", field())
    assert main(["cckp-era5", "--data-dir", str(data_dir), "--file", f"{MEAN}={grid}"]) == 0
    assert "temperature.mean: 2 countries, 2000 to 2002" in capsys.readouterr().out

    assert main(["compare-era5", "--data-dir", str(data_dir)]) == 1
    assert "FAILED" in capsys.readouterr().err  # no station series yet

    write_station_series(data_dir)
    write_gridded_series(data_dir)
    assert main(["compare-era5", "--data-dir", str(data_dir)]) == 0
    out = capsys.readouterr().out
    assert "temperature.mean: compared 3 countries" in out and "GRC (ghcnm): 65 years" in out
    assert "ARG: not enough years in both" in out

    (data_dir / "boundaries.geojson").write_text("{}", encoding="utf-8")
    assert main(["cckp-era5", "--data-dir", str(data_dir), "--file", f"{MEAN}={grid}"]) == 1
    assert "Nothing was written" in capsys.readouterr().err
