import json
import shutil
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import polars as pl
import pytest

from climate_diary.__main__ import main
from climate_diary.country_series import WORLD
from climate_diary.measurements import load_measurements
from climate_diary.sources.download import CachedFile, DownloadError, fetch_file
from climate_diary.sources.noaa_gml import run as gml_run
from climate_diary.sources.noaa_gml.parse import FileError, parse_annual_file
from climate_diary.sources.noaa_gml.run import SERIES, RunFailed, run

FIXTURES = Path(__file__).parent / "fixtures" / "noaa_gml"
GLOBAL = "co2.concentration.global_marine_surface"
MAUNA_LOA = "co2.concentration.mauna_loa"
HEADER = b"# a comment\nyear,mean,unc\n"


def fixture(name: str) -> bytes:
    return (FIXTURES / name).read_bytes()


@pytest.fixture
def files(tmp_path: Path) -> Path:
    """A folder holding copies of the real files, which a test may change."""
    folder = tmp_path / "files"
    shutil.copytree(FIXTURES, folder, ignore=shutil.ignore_patterns("*.md"))
    return folder


def test_parses_the_real_global_file() -> None:
    rows = parse_annual_file(fixture("co2_annmean_gl.csv"))
    assert rows[0] == (1979, 336.85, 0.10)
    assert rows[-1] == (2025, 425.63, 0.05)
    assert [year for year, _, _ in rows] == list(range(1979, 2026))


def test_parses_the_real_mauna_loa_file() -> None:
    rows = parse_annual_file(fixture("co2_annmean_mlo.csv"))
    assert rows[0] == (1959, 315.98, 0.12)
    assert rows[-1] == (2025, 427.35, 0.12)
    assert len(rows) == 67


def test_crlf_line_endings_are_read() -> None:
    data = fixture("co2_annmean_gl.csv").replace(b"\n", b"\r\n")
    assert parse_annual_file(data) == parse_annual_file(fixture("co2_annmean_gl.csv"))


@pytest.mark.parametrize(
    ("data", "line", "message"),
    [
        (b"", None, "no header"),
        (b"# only comments\n", None, "no header"),
        (HEADER, None, "no data"),
        (b"year,average,unc\n1979,336.85,0.10\n", 1, "header"),
        (b"<html>\n<body>moved</body>\n", 1, "header"),
        (HEADER + b"1979,336.85\n", 3, "3 fields"),
        (HEADER + b"79,336.85,0.10\n", 3, "year"),
        (HEADER + b"1979,,0.10\n", 3, "mean"),
        (HEADER + b"1979,nan,0.10\n", 3, "mean"),
        (HEADER + b"1979,-999.99,0.10\n", 3, "mean"),
        (HEADER + b"1979,3368.5,0.10\n", 3, "mean"),
        (HEADER + b"1979,336.85,-0.99\n", 3, "unc"),
        (HEADER + b"1979,336.85,0.10\n1979,338.91,0.07\n", 4, "follow"),
        (HEADER + b"1979,336.85,0.10\n1981,340.11,0.08\n", 4, "follow"),
        (HEADER + b"1979,336.85,0.10\n\n1980,338.91,0.07\n", 4, "3 fields"),
        (HEADER + b"1979,336.85,0.10\n1980,338.91,0.07", 4, "cut off"),
        (HEADER + "1979,336.85,0.10 µ\n".encode(), None, "ASCII"),
    ],
)
def test_rejects_what_does_not_fit(data: bytes, line: int | None, message: str) -> None:
    with pytest.raises(FileError, match=message) as error:
        parse_annual_file(data)
    assert error.value.line == line


def test_series_use_known_measurements_in_ppm() -> None:
    measurements = load_measurements()
    assert [series.measurement for series in SERIES] == [GLOBAL, MAUNA_LOA]
    assert {measurements[series.measurement].unit for series in SERIES} == {"ppm"}


def test_run_writes_the_country_series_and_report(files: Path, tmp_path: Path) -> None:
    out = tmp_path / "out"
    report = run(out_dir=out, files_dir=files)

    table = pl.read_parquet(out / "noaa_gml-country-series.parquet")
    assert table.schema == {
        "source": pl.String,
        "country": pl.String,
        "year": pl.Int16,
        "measurement": pl.String,
        "value": pl.Float64,
        "uncertainty": pl.Float64,
        "unit": pl.String,
    }
    assert table.height == 47 + 67
    assert table["source"].unique().to_list() == ["noaa_gml"]
    assert table["country"].unique().to_list() == [WORLD]
    assert table["unit"].unique().to_list() == ["ppm"]
    row = table.filter((pl.col("measurement") == MAUNA_LOA) & (pl.col("year") == 2025))
    assert row.select("value", "uncertainty").rows() == [(427.35, 0.12)]

    assert report == json.loads((out / "noaa_gml-report.json").read_text("utf-8"))
    assert report["status"] == "complete"
    assert report["rows"] == 114
    assert "disclaimer" in report["licence"]
    assert list(report["outputs"]) == ["noaa_gml-country-series.parquet"]
    first, second = report["series"]
    assert first["measurement"] == GLOBAL
    assert first["credit"] == "NOAA Global Monitoring Laboratory, Boulder, Colorado, USA"
    assert first["citation"] == "Lan, Tans & Thoning, doi:10.15138/9N0H-ZH07"
    assert first["years"] == {"first": 1979, "last": 2025}
    assert first["version"]["sha256"].startswith("2ede4877d0ab5254")
    assert second["measurement"] == MAUNA_LOA
    assert "NOAA Global Monitoring Laboratory" in second["credit"]
    assert "Scripps" in second["credit"]
    assert second["citation"] is None
    assert list(out.glob(".*")) == []


def test_one_bad_file_writes_nothing_and_keeps_old_outputs(files: Path, tmp_path: Path) -> None:
    out = tmp_path / "out"
    run(out_dir=out, files_dir=files)
    before = {path.name: path.read_bytes() for path in out.iterdir()}
    (files / "co2_annmean_mlo.csv").write_bytes(HEADER + b"1959,oops,0.12\n")
    with pytest.raises(RunFailed, match="co2_annmean_mlo.csv: line 3"):
        run(out_dir=out, files_dir=files)
    assert {path.name: path.read_bytes() for path in out.iterdir()} == before


@pytest.mark.parametrize("first", [1958, 1990])
def test_a_series_that_starts_elsewhere_is_refused(first: int, files: Path, tmp_path: Path) -> None:
    (files / "co2_annmean_mlo.csv").write_bytes(HEADER + f"{first},354.45,0.12\n".encode())
    with pytest.raises(RunFailed, match="starts in"):
        run(out_dir=tmp_path / "out", files_dir=files)
    assert not (tmp_path / "out").exists()


def test_two_files_share_the_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Through the real downloader: a first run, an unchanged one and an offline one."""

    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, format: str, *args: object) -> None:
            pass

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(FIXTURES)))
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    monkeypatch.setattr(gml_run, "BASE_URL", f"http://127.0.0.1:{httpd.server_address[1]}/")
    monkeypatch.setattr(gml_run, "fetch_file", partial(fetch_file, allowed_schemes=("http",)))
    cache = tmp_path / "cache"
    try:
        first = run(out_dir=tmp_path / "out", cache_dir=cache)
        second = run(out_dir=tmp_path / "out", cache_dir=cache)
    finally:
        httpd.shutdown()
        httpd.server_close()
    offline = run(out_dir=tmp_path / "out", cache_dir=cache, offline=True)

    def changed(report: dict) -> list[bool]:
        return [series["version"]["changed"] for series in report["series"]]

    assert changed(first) == [True, True]
    assert changed(second) == [False, False]
    assert changed(offline) == [False, False]
    assert offline["rows"] == 114
    assert sorted(path.name for path in cache.iterdir()) == [
        "co2_annmean_gl.csv",
        "co2_annmean_gl.csv.json",
        "co2_annmean_mlo.csv",
        "co2_annmean_mlo.csv.json",
    ]


def test_run_downloads_both_files(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    asked: list[tuple[str, str]] = []

    def fake_fetch(url: str, cache_dir: Path, name: str, **options: object) -> CachedFile:
        asked.append((url, name))
        data = fixture(name)
        path = cache_dir / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return CachedFile(path, url, '"tag"', None, len(data), "abc", "now", changed=True)

    monkeypatch.setattr(gml_run, "fetch_file", fake_fetch)
    report = run(out_dir=tmp_path / "out", cache_dir=tmp_path / "cache")
    base = "https://gml.noaa.gov/webdata/ccgg/trends/co2/"
    assert asked == [
        (base + "co2_annmean_gl.csv", "co2_annmean_gl.csv"),
        (base + "co2_annmean_mlo.csv", "co2_annmean_mlo.csv"),
    ]
    version = report["series"][0]["version"]
    assert version["etag"] == '"tag"'
    assert version["changed"] is True


def test_offline_without_a_cache_fails(tmp_path: Path) -> None:
    with pytest.raises(DownloadError, match="no cached"):
        run(out_dir=tmp_path / "out", cache_dir=tmp_path / "cache", offline=True)


def test_cli_writes_outputs(files: Path, tmp_path: Path, capsys: pytest.CaptureFixture) -> None:
    out = tmp_path / "out"
    assert main(["noaa-gml", "--files", str(files), "--out", str(out)]) == 0
    assert "1959 to 2025" in capsys.readouterr().out
    assert (out / "noaa_gml-country-series.parquet").is_file()


@pytest.mark.parametrize("missing", ["file", "cache"])
def test_cli_reports_a_failure(
    missing: str, files: Path, tmp_path: Path, capsys: pytest.CaptureFixture
) -> None:
    out = tmp_path / "out"
    if missing == "file":
        (files / "co2_annmean_gl.csv").unlink()
        arguments = ["--files", str(files)]
    else:
        arguments = ["--offline", "--cache-dir", str(tmp_path / "cache")]
    assert main(["noaa-gml", *arguments, "--out", str(out)]) == 1
    assert "FAILED" in capsys.readouterr().err
    assert not out.exists()
