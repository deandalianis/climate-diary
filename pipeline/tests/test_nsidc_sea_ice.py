import json
import shutil
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import polars as pl
import pytest

from climate_diary.__main__ import main
from climate_diary.country_series import ANTARCTIC, ARCTIC
from climate_diary.measurements import load_measurements
from climate_diary.sources.download import CachedFile, DownloadError, fetch_file
from climate_diary.sources.nsidc_sea_ice import run as ice_run
from climate_diary.sources.nsidc_sea_ice.parse import FileError, parse_month_file
from climate_diary.sources.nsidc_sea_ice.run import FILES, RunFailed, run

FIXTURES = Path(__file__).parent / "fixtures" / "nsidc_sea_ice"
MEAN = "sea_ice.extent.mean"
LOWEST = "sea_ice.extent.lowest_month"
HIGHEST = "sea_ice.extent.highest_month"
HEADER = b"year, mo,source_dataset, region, extent,   area\n"


def row(
    year: int | str = 1979,
    month: int | str = 9,
    source: str = "NSIDC-0051",
    region: str = "N",
    extent: str = "7.05",
    area: str = "4.58",
) -> bytes:
    return f"{year},  {month},    {source},      {region},  {extent},   {area}\n".encode()


def fixture(name: str) -> bytes:
    return (FIXTURES / name).read_bytes()


def name_of(region: str, month: int) -> str:
    return f"{region}_{month:02d}_extent_v4.0.csv"


@pytest.fixture
def files(tmp_path: Path) -> Path:
    """A folder holding copies of the real files, which a test may change."""
    folder = tmp_path / "files"
    shutil.copytree(FIXTURES, folder, ignore=shutil.ignore_patterns("*.md"))
    return folder


def drop_last_line(path: Path) -> None:
    path.write_bytes(b"".join(path.read_bytes().splitlines(keepends=True)[:-1]))


def values(out: Path, area: str, year: int) -> dict[str, float]:
    table = pl.read_parquet(out / "nsidc_sea_ice-country-series.parquet")
    chosen = table.filter((pl.col("country") == area) & (pl.col("year") == year))
    return dict(chosen.select("measurement", "value").iter_rows())


def test_parses_a_real_september_file() -> None:
    rows = parse_month_file(fixture(name_of("N", 9)), "N", 9)
    assert rows[0] == (1979, 7.05)
    assert rows[-1] == (2026, 4.81)
    assert [year for year, _ in rows] == list(range(1979, 2027))


def test_the_missing_value_code_is_no_extent() -> None:
    rows = dict(parse_month_file(fixture(name_of("S", 12)), "S", 12))
    assert rows[1987] is None
    assert rows[1986] is not None


def test_a_value_made_from_two_data_sets_is_read() -> None:
    # the May 2024 row of the south names both, quoted
    assert dict(parse_month_file(fixture(name_of("S", 5)), "S", 5))[2024] is not None


def test_a_missing_area_does_not_lose_the_extent() -> None:
    assert dict(parse_month_file(fixture(name_of("N", 8)), "N", 8))[1987] == 7.63


def test_crlf_line_endings_are_read() -> None:
    data = fixture(name_of("N", 9))
    assert parse_month_file(data.replace(b"\n", b"\r\n"), "N", 9) == parse_month_file(data, "N", 9)


@pytest.mark.parametrize(
    ("data", "line", "message"),
    [
        (b"", None, "no header"),
        (HEADER, None, "no data"),
        (b"year, mo, extent\n" + row(), 1, "header"),
        (b"<html>\n<body>moved</body>\n", 1, "header"),
        (HEADER + b"1979,  9, 7.05\n", 2, "6 fields"),
        (HEADER + row(year="79"), 2, "year"),
        (HEADER + row(month=10), 2, "month"),
        (HEADER + row(region="S"), 2, "region"),
        (HEADER + row(source=""), 2, "source_dataset"),
        (HEADER + row(source='"NSIDC-0051,other"'), 2, "source_dataset"),
        (HEADER + row(source='"NSIDC-0051'), 2, "CSV"),
        (HEADER + row(extent=""), 2, "extent"),
        (HEADER + row(extent="nan"), 2, "extent"),
        (HEADER + row(extent="-1.00"), 2, "extent"),
        (HEADER + row(extent="0.00"), 2, "extent"),
        (HEADER + row(extent="705"), 2, "extent"),
        (HEADER + row(area="oops"), 2, "area"),
        (HEADER + row(1979) + row(1979), 3, "follow"),
        (HEADER + row(1979) + row(1981), 3, "follow"),
        (HEADER + row(1979) + b"\n" + row(1980), 3, "6 fields"),
        (HEADER + row().rstrip(b"\n"), 2, "cut off"),
        (HEADER + "1979,  9, µ\n".encode(), None, "ASCII"),
    ],
)
def test_rejects_what_does_not_fit(data: bytes, line: int | None, message: str) -> None:
    with pytest.raises(FileError, match=message) as error:
        parse_month_file(data, "N", 9)
    assert error.value.line == line


def test_the_files_are_every_month_of_both_hemispheres() -> None:
    assert len(FILES) == 24
    assert FILES[0].name == "N_01_extent_v4.0.csv"
    assert FILES[0].path == "north/monthly/data/N_01_extent_v4.0.csv"
    assert FILES[-1].path == "south/monthly/data/S_12_extent_v4.0.csv"
    assert sorted(file.name for file in FILES) == sorted(p.name for p in FIXTURES.glob("*.csv"))


def test_measurements_are_in_million_square_kilometres() -> None:
    measurements = load_measurements()
    assert {measurements[key].unit for key in (MEAN, LOWEST, HIGHEST)} == {"million km²"}


def test_run_writes_yearly_extent_for_both_polar_regions(files: Path, tmp_path: Path) -> None:
    out = tmp_path / "out"
    report = run(out_dir=out, files_dir=files)

    table = pl.read_parquet(out / "nsidc_sea_ice-country-series.parquet")
    assert table["source"].unique().to_list() == ["nsidc_sea_ice"]
    assert sorted(table["country"].unique()) == sorted([ARCTIC, ANTARCTIC])
    assert (ARCTIC, ANTARCTIC) == ("XAR", "XAN")
    assert table["uncertainty"].null_count() == table.height
    # 1979 to 2025 without 1987 and 1988, three measurements, two regions
    assert table.height == 45 * 3 * 2
    assert sorted(table["year"].unique()) == [y for y in range(1979, 2026) if y not in (1987, 1988)]

    # worked out from the twelve monthly files outside this code
    assert values(out, ARCTIC, 1979) == pytest.approx({MEAN: 12.35, LOWEST: 7.05, HIGHEST: 16.34})
    assert values(out, ARCTIC, 2012) == pytest.approx({MEAN: 10.42, LOWEST: 3.57, HIGHEST: 15.20})
    assert values(out, ANTARCTIC, 2025) == pytest.approx(
        {MEAN: 10.585, LOWEST: 2.22, HIGHEST: 17.64}
    )

    assert report == json.loads((out / "nsidc_sea_ice-report.json").read_text("utf-8"))
    assert report["status"] == "complete"
    assert report["rows"] == 270
    assert "data-use-and-copyright" in report["licence"]
    assert len(report["series"]) == 6
    first = report["series"][0]
    assert (first["country"], first["measurement"], first["rows"]) == (ARCTIC, MEAN, 45)
    assert first["years"] == {"first": 1979, "last": 2025}
    for series in report["series"]:
        assert "Fetterer" in series["citation"]
        assert "(2025)" in series["citation"]
        assert "doi:10.7265/a98x-0f50" in series["citation"]
        assert "National Snow and Ice Data Center" in series["credit"]
    arctic = [gap for gap in report["incomplete_years"] if gap["country"] == ARCTIC]
    assert arctic == [
        {"country": ARCTIC, "year": 1978, "missing_months": list(range(1, 11))},
        {"country": ARCTIC, "year": 1987, "missing_months": [12]},
        {"country": ARCTIC, "year": 1988, "missing_months": [1]},
        {"country": ARCTIC, "year": 2026, "missing_months": [12]},
    ]
    assert len(report["files"]) == 24
    assert report["files"][0]["file"] == "N_01_extent_v4.0.csv"
    assert report["files"][0]["version"]["size"] == 2352
    assert list(out.glob(".*")) == []


@pytest.mark.parametrize(
    ("month", "message"),
    [
        # a file that lost its last year leaves a hole before the following months
        (3, "no row for 2026-03"),
        # November 2026 is the newest month: without it nothing is missing
        (11, None),
    ],
)
def test_a_hole_in_the_record_is_refused(
    month: int, message: str | None, files: Path, tmp_path: Path
) -> None:
    drop_last_line(files / name_of("N", month))
    if message is None:
        assert run(out_dir=tmp_path / "out", files_dir=files)["rows"] == 270
        return
    with pytest.raises(RunFailed, match=message):
        run(out_dir=tmp_path / "out", files_dir=files)
    assert not (tmp_path / "out").exists()


@pytest.mark.parametrize("month", [1, 11])
def test_a_file_that_starts_elsewhere_is_refused(month: int, files: Path, tmp_path: Path) -> None:
    path = files / name_of("S", month)
    lines = path.read_bytes().splitlines(keepends=True)
    path.write_bytes(b"".join([lines[0], *lines[2:]]))
    with pytest.raises(RunFailed, match="starts in"):
        run(out_dir=tmp_path / "out", files_dir=files)


def test_one_bad_file_writes_nothing_and_keeps_old_outputs(files: Path, tmp_path: Path) -> None:
    out = tmp_path / "out"
    run(out_dir=out, files_dir=files)
    before = {path.name: path.read_bytes() for path in out.iterdir()}
    (files / name_of("S", 12)).write_bytes(HEADER + row(1978, 12, region="S", extent="oops"))
    with pytest.raises(RunFailed, match="S_12_extent_v4.0.csv: line 2"):
        run(out_dir=out, files_dir=files)
    assert {path.name: path.read_bytes() for path in out.iterdir()} == before


def test_the_files_share_the_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Through the real downloader: a first run, an unchanged one and an offline one."""
    served = tmp_path / "served"
    for file in FILES:
        (served / file.path).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(FIXTURES / file.name, served / file.path)

    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, format: str, *args: object) -> None:
            pass

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(served)))
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    monkeypatch.setattr(ice_run, "BASE_URL", f"http://127.0.0.1:{httpd.server_address[1]}/")
    monkeypatch.setattr(ice_run, "fetch_file", partial(fetch_file, allowed_schemes=("http",)))
    cache = tmp_path / "cache"
    try:
        first = run(out_dir=tmp_path / "out", cache_dir=cache)
        second = run(out_dir=tmp_path / "out", cache_dir=cache)
    finally:
        httpd.shutdown()
        httpd.server_close()
    offline = run(out_dir=tmp_path / "out", cache_dir=cache, offline=True)

    def changed(report: dict) -> set[bool]:
        return {file["version"]["changed"] for file in report["files"]}

    assert changed(first) == {True}
    assert changed(second) == {False}
    assert changed(offline) == {False}
    assert offline["rows"] == 270
    assert len(list(cache.iterdir())) == 48


def test_run_downloads_from_nsidc(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    asked: list[str] = []

    def fake_fetch(url: str, cache_dir: Path, name: str, **options: object) -> CachedFile:
        asked.append(url)
        data = fixture(name)
        path = cache_dir / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return CachedFile(path, url, '"tag"', None, len(data), "abc", "now", changed=True)

    monkeypatch.setattr(ice_run, "fetch_file", fake_fetch)
    run(out_dir=tmp_path / "out", cache_dir=tmp_path / "cache")
    base = "https://noaadata.apps.nsidc.org/NOAA/G02135/"
    assert len(asked) == 24
    assert asked[0] == base + "north/monthly/data/N_01_extent_v4.0.csv"
    assert asked[-1] == base + "south/monthly/data/S_12_extent_v4.0.csv"


def test_offline_without_a_cache_fails(tmp_path: Path) -> None:
    with pytest.raises(DownloadError, match="no cached"):
        run(out_dir=tmp_path / "out", cache_dir=tmp_path / "cache", offline=True)


def test_cli_writes_outputs(files: Path, tmp_path: Path, capsys: pytest.CaptureFixture) -> None:
    out = tmp_path / "out"
    assert main(["nsidc-sea-ice", "--files", str(files), "--out", str(out)]) == 0
    assert "1979 to 2025" in capsys.readouterr().out
    assert (out / "nsidc_sea_ice-country-series.parquet").is_file()


@pytest.mark.parametrize("missing", ["file", "cache"])
def test_cli_reports_a_failure(
    missing: str, files: Path, tmp_path: Path, capsys: pytest.CaptureFixture
) -> None:
    out = tmp_path / "out"
    if missing == "file":
        (files / name_of("N", 1)).unlink()
        arguments = ["--files", str(files)]
    else:
        arguments = ["--offline", "--cache-dir", str(tmp_path / "cache")]
    assert main(["nsidc-sea-ice", *arguments, "--out", str(out)]) == 1
    assert "FAILED" in capsys.readouterr().err
    assert not out.exists()
