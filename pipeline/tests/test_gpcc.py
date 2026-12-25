"""GPCC's rain-gauge precipitation, on made-up grids (docs/design/gpcc-precipitation.md)."""

import gzip
import hashlib
import json
import threading
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import replace
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import polars as pl
import pytest
from netcdf_writer import write_netcdf
from shapely.geometry import box

from climate_diary.aggregate.method import load_method as load_aggregate_method
from climate_diary.assign.boundaries import Country, write_boundaries
from climate_diary.measurements import load_measurements
from climate_diary.sources.cckp_era5.grids import GridError
from climate_diary.sources.download import CachedFile, DownloadError, ServedFile, served_file
from climate_diary.sources.gpcc import averages, load_definition
from climate_diary.sources.gpcc.grids import read_years
from climate_diary.sources.gpcc.run import RunFailed, run
from climate_diary.trends.gridded import TOO_FEW_GAUGES
from climate_diary.trends.run import run as trends

# A made-up world of 10° cells. Greece has the four around 5° and 15° E, 35° and 45° N;
# Albania one; Antarctica the southernmost row.
LATITUDES = np.arange(85.0, -90.0, -10.0)
LONGITUDES = np.arange(-175.0, 180.0, 10.0)
COUNTRIES = [
    Country("GRC", "GR", "Greece", None, box(0, 30, 20, 50)),
    Country("ALB", "AL", "Albania", None, box(20, 30, 30, 40)),
    Country("ATA", "AQ", "Antarctica", None, box(-180, -90, 180, -80)),
]
FILL = -99999.99
RAIN = "precipitation.total"


def at(latitude: float, longitude: float) -> tuple[int, int]:
    return int(np.argmin(abs(LATITUDES - latitude))), int(np.argmin(abs(LONGITUDES - longitude)))


NORTH_WEST, SOUTH_EAST = at(45, 5), at(35, 15)
ALBANIA = at(35, 25)

Change = Callable[[np.ndarray, np.ndarray], None]


def package(
    path: Path, first: int, years: int = 5, change: Change | None = None, **attributes: object
) -> Path:
    """A package of 10 mm a month everywhere with two gauges in each cell; Antarctica has
    neither. `change` edits the depths and gauges (month × row × column) in place."""
    months = years * 12
    shape = months, len(LATITUDES), len(LONGITUDES)
    depth, gauges = np.full(shape, 10.0), np.full(shape, 2.0)
    depth[:, -1], gauges[:, -1] = FILL, FILL
    if change:
        change(depth, gauges)
    start = np.datetime64(f"{first}-01", "M")
    hours = (
        np.arange(start, start + np.timedelta64(months, "M")).astype("datetime64[h]")
        - start.astype("M8[h]")
    ).astype(np.float64)
    given = {"units": "mm/month", "time": f"hours since {first}-01-01 00:00:00", **attributes}
    grid = ("time", "lat", "lon")
    fill = {"_FillValue": np.float32(FILL)}
    plain = write_netcdf(
        path.with_name("plain.nc"),
        {"time": months, "lat": len(LATITUDES), "lon": len(LONGITUDES)},
        [
            ("time", ("time",), hours, {"units": given["time"]}),
            ("lat", ("lat",), LATITUDES, {}),
            ("lon", ("lon",), LONGITUDES, {}),
            ("precip_infill", grid, depth.astype(np.float32), {"units": given["units"], **fill}),
            ("gauge", grid, gauges.astype(np.float32), fill),
        ],
        unlimited="time",
    )
    path.write_bytes(gzip.compress(plain.read_bytes(), 1))
    plain.unlink()
    return path


# --- one package ---------------------------------------------------------------------------


def test_months_become_years(tmp_path: Path) -> None:
    def change(depth: np.ndarray, gauges: np.ndarray) -> None:
        depth[0, *NORTH_WEST] = 34.0  # January of the first year
        depth[14, *SOUTH_EAST] = FILL  # one month of the second year
        gauges[12:17, *NORTH_WEST] = 0  # five months of the second year

    grids = read_years(package(tmp_path / "a.nc.gz", 1951, 2, change), tmp_path)

    assert grids.years.tolist() == [1951, 1952]
    assert grids.depth[:, *NORTH_WEST].tolist() == [144.0, 120.0]
    assert grids.depth[0, *SOUTH_EAST] == 120.0 and np.isnan(grids.depth[1, *SOUTH_EAST])
    assert grids.gauged_months[:, *NORTH_WEST].tolist() == [12, 7]
    assert np.isnan(grids.depth[:, -1]).all() and not grids.gauged_months[:, -1].any()
    assert [p.name for p in tmp_path.iterdir()] == ["a.nc.gz"]  # nothing unpacked is left


@pytest.mark.parametrize(
    ("given", "message"),
    [
        ({"units": "mm/day"}, "not mm/month"),
        ({"time": "days since 1951-01-01"}, "hours since"),
        ({"time": "hours since 1951-02-01 00:00:00"}, "twelve months"),
        ({"change": lambda depth, _: depth.fill(20_000)}, "implausibly high"),
        ({"change": lambda depth, _: depth.fill(FILL)}, "empty"),
        ({"change": lambda depth, _: depth.fill(-1)}, "below zero"),
    ],
)
def test_a_package_that_is_not_what_it_should_be_is_refused(
    tmp_path: Path, given: dict, message: str
) -> None:
    path = package(tmp_path / "a.nc.gz", 1951, 1, **given)
    with pytest.raises(GridError, match=message):
        read_years(path, tmp_path)


def test_a_cut_package_is_refused(tmp_path: Path) -> None:
    path = package(tmp_path / "a.nc.gz", 1951, 1)
    path.write_bytes(path.read_bytes()[:-200])
    with pytest.raises(GridError, match="not a complete gzip"):
        read_years(path, tmp_path)
    assert [p.name for p in tmp_path.iterdir()] == ["a.nc.gz"]


# --- averages over areas -------------------------------------------------------------------


def averaged(tmp_path: Path, change: Change, **definition: object) -> dict[str, dict]:
    """The averages of 1951 by area."""
    boundaries = tmp_path / "boundaries.geojson"
    write_boundaries(COUNTRIES, boundaries)
    averager = averages.Averager(
        replace(load_definition(), **definition), boundaries, "sha", tmp_path, True, print
    )
    table = averager.average(package(tmp_path / "a.nc.gz", 1951, 1, change))
    return {row["country"]: row for row in table.iter_rows(named=True)}


def test_cells_count_by_their_land(tmp_path: Path) -> None:
    def change(depth: np.ndarray, gauges: np.ndarray) -> None:
        depth[:, *NORTH_WEST] = 20.0  # 240 mm in the year, 120 elsewhere
        gauges[:, *NORTH_WEST] = 0
        gauges[:7, *SOUTH_EAST] = 0  # five months: not enough
        gauges[:6, *ALBANIA] = 0  # six are

    found = averaged(tmp_path, change)
    north, south = (np.sin(np.radians(b)) - np.sin(np.radians(b - 10)) for b in (50, 40))
    share = north / (2 * north + 2 * south)
    assert found["GRC"]["value"] == pytest.approx(120 + 120 * share, rel=1e-4)
    gauged = (north + south) / (2 * north + 2 * south)
    assert found["GRC"]["gauged_share"] == pytest.approx(gauged, rel=1e-4)
    assert found["ALB"]["gauged_share"] == found["ALB"]["valued_share"] == pytest.approx(1)
    # The world is all its land with data: both countries, and not Antarctica
    assert set(found) >= {"GRC", "ALB", "WLD", "XEU", "XUE"} and "ATA" not in found
    world = 120 + 120 * north / (2 * north + 3 * south)
    for area in ("WLD", "XEU", "XUE"):
        assert found[area]["value"] == pytest.approx(world, rel=1e-4)


def test_land_without_data_is_left_out_and_too_much_of_it_gives_no_value(tmp_path: Path) -> None:
    def change(depth: np.ndarray, gauges: np.ndarray) -> None:
        depth[:, *NORTH_WEST] = 20.0
        depth[3, *SOUTH_EAST] = FILL

    found = averaged(tmp_path, change)
    assert found["GRC"]["value"] is None and found["GRC"]["valued_share"] < 0.9
    assert found["ALB"]["value"] == pytest.approx(120)
    found = averaged(tmp_path, change, min_valued_share=0.7)
    north, south = (np.sin(np.radians(b)) - np.sin(np.radians(b - 10)) for b in (50, 40))
    expected = 120 + 120 * north / (2 * north + south)
    assert found["GRC"]["value"] == pytest.approx(expected, rel=1e-4)
    assert found["GRC"]["gauged_share"] < 1  # a cell without data is not gauged land either


# --- the stage -----------------------------------------------------------------------------


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_inputs(data: Path, shown: dict[str, int]) -> None:
    """The boundaries, and the stations' yearly table with so many shown years by country."""
    data.mkdir(parents=True, exist_ok=True)
    write_boundaries(COUNTRIES, data / "boundaries.geojson")
    pl.DataFrame(
        [(c, 1951 + i, RAIN, i < n) for c, n in shown.items() for i in range(60)],
        schema=["country", "year", "measurement", "shown"],
        orient="row",
    ).write_parquet(data / "gsoy-country-yearly.parquet")
    for name, report in (
        ("boundaries.geojson", "stations-report.json"),
        ("gsoy-country-yearly.parquet", "gsoy-country-yearly-report.json"),
    ):
        (data / report).write_text(json.dumps({"outputs": {name: sha256(data / name)}}), "utf-8")


class Publisher:
    """Stands in for the publisher's server, with packages made when asked for."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch, change: Change | None = None) -> None:
        self.fetched: list[str] = []
        self.version = "v1"
        self.change = change
        monkeypatch.setattr(averages, "served_file", self.served)
        monkeypatch.setattr(averages, "temporary_download", self.download)

    def served(self, url: str) -> ServedFile:
        return ServedFile(1000, self.version, "Mon, 01 Sep 2025 00:00:00 GMT")

    @contextmanager
    def download(self, url: str, folder: Path, name: str, *, size: int, etag: str, max_bytes: int):
        self.fetched.append(name)
        folder.mkdir(parents=True, exist_ok=True)
        path = package(folder / name, int(name.split("_")[4]), 5, self.change)
        yield CachedFile(
            path=path,
            url=url,
            etag=f'"{etag}"',
            last_modified="Mon, 01 Sep 2025 00:00:00 GMT",
            size=size,
            sha256="0" * 64,
            downloaded_at="2026-12-01T00:00:00Z",
        )
        path.unlink()


def test_the_stage_and_its_trends(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    def change(depth: np.ndarray, gauges: np.ndarray) -> None:
        gauges[:, *ALBANIA] = 0

    data, cache = tmp_path / "out", tmp_path / "cache"
    write_inputs(data, {"GRC": 45, "ALB": 45, "ATA": 45})
    server = Publisher(monkeypatch, change)
    report = run(data_dir=data, cache_dir=cache)

    assert server.fetched == load_definition().names() and len(server.fetched) == 14
    table = pl.read_parquet(data / "gpcc-country-series.parquet")
    years = table.filter(pl.col("country") == "WLD")["year"].to_list()
    assert years == list(range(1951, 2020))  # 2020 is in the last package and not used
    assert "ATA" not in set(table["country"])
    assert table["value"].to_list() == pytest.approx([120.0] * table.height)
    assert (report["countries"], len(report["files"])) == (2, 14)
    assert "CC BY 4.0" in report["licence"] and "10.5676/DWD_GPCC" in report["credit"]

    trends(data, source="gpcc")
    yearly = pl.read_parquet(data / "gpcc-country-yearly.parquet")
    greece, albania = (yearly.filter(pl.col("country") == c) for c in ("GRC", "ALB"))
    assert greece["shown"].all() and set(greece["anomaly_unit"]) == {"% of normal"}
    assert greece["normal"].to_list() == pytest.approx([120.0] * 69)
    assert not albania["shown"].any() and set(albania["reason"]) == {TOO_FEW_GAUGES}
    rates = pl.read_parquet(data / "gpcc-country-trends.parquet")
    window = rates.filter((pl.col("country") == "WLD") & (pl.col("period") == "since_1971"))
    assert window.select("first_year", "last_year", "years").row(0) == (1971, 2019, 49)
    hidden = rates.filter(pl.col("country") == "ALB")
    assert hidden["rate"].null_count() == hidden.height == 2


def test_only_countries_with_a_shown_station_series_are_compared(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data = tmp_path / "out"
    write_inputs(data, {"GRC": 45, "ALB": 1})
    Publisher(monkeypatch)
    run(data_dir=data, cache_dir=tmp_path / "cache")
    countries = set(pl.read_parquet(data / "gpcc-country-series.parquet")["country"])
    assert "GRC" in countries and "ALB" not in countries and "WLD" in countries


def test_averages_are_kept_until_the_package_or_the_boundaries_change(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data, cache = tmp_path / "out", tmp_path / "cache"
    write_inputs(data, {"GRC": 45})
    server = Publisher(monkeypatch)

    def fetched(**options: bool) -> int:
        server.fetched.clear()
        run(data_dir=data, cache_dir=cache, **options)
        return len(server.fetched)

    assert fetched() == 14
    first = (data / "gpcc-country-series.parquet").read_bytes()
    assert fetched() == 0 and fetched(offline=True) == 0
    assert (data / "gpcc-country-series.parquet").read_bytes() == first
    assert not list((cache / "gpcc").glob("**/*.nc*"))  # no package is kept

    def down(url: str) -> ServedFile:
        raise DownloadError(f"{url}: HTTP 503")

    with monkeypatch.context() as outage:
        outage.setattr(averages, "served_file", down)
        assert fetched() == 0  # the publisher does not answer: the last averages stay
        with pytest.raises(DownloadError, match="503"):
            run(data_dir=data, cache_dir=tmp_path / "empty")
    with monkeypatch.context() as moved:
        moved.setattr(averages, "load_regions", lambda: {})
        assert fetched() == 14  # the averages hold the regions' too
    assert fetched() == 14
    broken = next((cache / "gpcc").glob("*1961_1965*.parquet"))
    broken.write_bytes(b"cut")
    assert fetched() == 1
    server.version = "v2"
    assert fetched() == 14
    write_boundaries([*COUNTRIES[:1], COUNTRIES[2]], data / "boundaries.geojson")
    with pytest.raises(RunFailed, match="climate-diary assign"):
        fetched()
    sha = sha256(data / "boundaries.geojson")
    report = {"outputs": {"boundaries.geojson": sha}}
    (data / "stations-report.json").write_text(json.dumps(report), "utf-8")
    with pytest.raises(DownloadError, match="without --offline"):
        fetched(offline=True)
    assert fetched() == 14


class Headers(BaseHTTPRequestHandler):
    """A server that answers HEAD requests only."""

    def do_HEAD(self) -> None:
        self.send_response(404 if self.path == "/gone" else 200)
        if self.path == "/file":
            self.send_header("Content-Length", "1234")
            self.send_header("ETag", '"abc"')
        self.end_headers()

    def log_message(self, *args: object) -> None:
        pass


def test_the_served_version_is_read_without_the_file() -> None:
    server = ThreadingHTTPServer(("127.0.0.1", 0), Headers)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}"
    try:
        served = served_file(f"{url}/file", allowed_schemes=("http",))
        assert served == ServedFile(1234, "abc", None)
        assert served.same_as({"size": 1234, "etag": '"abc"', "last_modified": None})
        assert not served.same_as({"size": 1234, "etag": '"abd"', "last_modified": None})
        for path, message in (("gone", "HTTP 404"), ("endless", "no Content-Length")):
            with pytest.raises(DownloadError, match=message):
                served_file(f"{url}/{path}", allowed_schemes=("http",))
        with pytest.raises(DownloadError):
            served_file(f"{url}/file")  # https only
    finally:
        server.shutdown()
        server.server_close()


def test_the_definition_fits_the_measurement_and_the_world_s_rule() -> None:
    definition = load_definition()
    assert definition.measurement in load_aggregate_method().world_from_gridded
    assert definition.unit == load_measurements()[definition.measurement].unit
    names = definition.names()
    assert "_1951_1955_" in names[0] and "_2016_2020_" in names[-1]
