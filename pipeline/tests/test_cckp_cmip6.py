import hashlib
import json
import socket
import threading
from collections.abc import Iterator
from pathlib import Path

import polars as pl
import pytest

from climate_diary.__main__ import main
from climate_diary.sources.cckp_cmip6 import run as cmip6
from climate_diary.sources.cckp_cmip6.parse import (
    PERCENTILES,
    PERIODS,
    SCENARIOS,
    FileError,
    cckp_path,
    parse_response,
)
from climate_diary.sources.download import CachedFile, DownloadError, fetch_file

FIXTURES = Path(__file__).parent / "fixtures" / "cckp_cmip6"


def fixture_name(first: int) -> str:
    return f"tas-anomaly-{first}-{first + 19}.json"


def answer(first: int = 2040) -> dict:
    return json.loads((FIXTURES / fixture_name(first)).read_text("utf-8"))


def encode(content: dict) -> bytes:
    return json.dumps(content).encode()


def yearly_rows(
    country: str,
    anomalies: dict[int, float],
    *,
    hidden: tuple[int, ...] = (),
    measurement: str = "temperature.mean",
) -> list[dict[str, object]]:
    return [
        {
            "source": "gsoy",
            "country": country,
            "measurement": measurement,
            "year": year,
            "anomaly": value,
            "shown": year not in hidden,
        }
        for year, value in anomalies.items()
    ]


def write_station_table(data_dir: Path, rows: list[dict[str, object]], source: str = "gsoy") -> str:
    data_dir.mkdir(parents=True, exist_ok=True)
    table = data_dir / f"{source}-country-yearly.parquet"
    pl.DataFrame(rows).write_parquet(table)
    checksum = hashlib.sha256(table.read_bytes()).hexdigest()
    (data_dir / f"{source}-country-yearly-report.json").write_text(
        json.dumps({"outputs": {table.name: checksum}}), "utf-8"
    )
    return checksum


def stations() -> list[dict[str, object]]:
    """GRC: every year of 1995-2014 shown; ARG: 14 of them; TCD: 13."""
    baseline = range(1995, 2015)
    grc = {year: -0.5 if year < 2005 else -0.1 for year in baseline}
    grc |= {1994: 9.0, 2015: 9.0}  # outside the CCKP baseline
    return [
        *yearly_rows("GRC", grc),
        *yearly_rows("ARG", {year: -0.2 for year in baseline}, hidden=tuple(range(1995, 2001))),
        *yearly_rows("TCD", {year: -0.2 for year in baseline}, hidden=tuple(range(1995, 2002))),
        *yearly_rows("GRC", {year: 100.0 for year in baseline}, measurement="temperature.max"),
        *yearly_rows("FRA", {year: -0.3 for year in baseline}),
    ]


# --- paths and parsing ---


def test_path_names_every_scenario_percentile_and_all_countries() -> None:
    assert cckp_path((2040, 2059)) == (
        "cmip6-x0.25_climatology_tas_anomaly_annual_2040-2059_median,p10,p90_"
        "ssp119,ssp126,ssp245,ssp370,ssp585_ensemble_all_mean/all_countries"
    )
    assert PERIODS == ((2020, 2039), (2040, 2059), (2060, 2079), (2080, 2099))
    assert SCENARIOS == ("ssp119", "ssp126", "ssp245", "ssp370", "ssp585")
    assert PERCENTILES == ("median", "p10", "p90")


def test_parses_a_saved_answer() -> None:
    values = parse_response((FIXTURES / fixture_name(2040)).read_bytes(), (2040, 2059))

    assert sorted(values) == ["ARG", "GRC", "TCD", "XKX"]
    assert len(values["GRC"]) == 15
    assert values["GRC"]["ssp245", "median"] == 1.59
    assert values["GRC"]["ssp245", "p10"] == 1.13
    assert values["GRC"]["ssp245", "p90"] == 2.31
    assert values["XKX"]["ssp585", "p90"] == 3.08  # Kosovo, KSV in CCKP


@pytest.mark.parametrize("empty", [[], {}, None])
def test_empty_data_is_a_failure(empty: object) -> None:
    content = {"metadata": {"status": "success"}, "data": empty}

    with pytest.raises(FileError, match="empty"):
        parse_response(encode(content), (2040, 2059))


@pytest.mark.parametrize(
    "data",
    [b"<html>busy</html>", b'{"metadata": {"status": "error"}, "data": {}}', b"[1]", b"\xff"],
)
def test_an_answer_that_is_not_a_successful_json_answer_is_a_failure(data: bytes) -> None:
    with pytest.raises(FileError):
        parse_response(data, (2040, 2059))


def test_an_answer_for_another_period_is_a_failure() -> None:
    with pytest.raises(FileError, match="2060-07"):
        parse_response((FIXTURES / fixture_name(2040)).read_bytes(), (2060, 2079))


@pytest.mark.parametrize(
    "break_it",
    [
        lambda data: data.pop("p90"),
        lambda data: data["median"].pop("ssp370"),
        lambda data: data["p10"]["ssp119"].pop("GRC"),
        lambda data: data["median"]["ssp245"]["GRC"].update({"2040-07": None}),
        lambda data: data["median"]["ssp245"]["GRC"].update({"2040-07": "1.59"}),
        lambda data: data["median"]["ssp245"]["GRC"].update({"2040-07": float("nan")}),
        lambda data: data["p90"]["ssp245"]["GRC"].update({"2040-07": 99.0}),
        lambda data: data["p10"]["ssp245"]["GRC"].update({"2040-07": 2.0}),  # above median
        lambda data: data["p90"]["ssp245"]["GRC"].update({"2040-07": 1.0}),  # below median
    ],
)
def test_an_incomplete_or_implausible_answer_is_a_failure(break_it) -> None:
    content = answer()
    break_it(content["data"])

    with pytest.raises(FileError):
        parse_response(encode(content), (2040, 2059))


# --- the re-base ---


def test_offset_is_the_mean_shown_anomaly_of_1995_to_2014() -> None:
    offsets, without = cmip6.offsets(pl.DataFrame(stations()))

    assert offsets["GRC"] == (pytest.approx(-0.3), 20)
    assert offsets["ARG"] == (pytest.approx(-0.2), 14)
    assert "TCD" not in offsets
    assert without["TCD"] == {
        "reason": "fewer than 14 shown years in 1995–2014",
        "shown_years": 13,
    }


def test_reasons_for_having_no_offset() -> None:
    rows = [
        *yearly_rows("AAA", {2000: 0.1}, hidden=(2000,)),
        *yearly_rows("BBB", {2000: 0.1}, measurement="temperature.max"),
        *yearly_rows("CCC", {2020: 0.1}),
    ]

    offsets, without = cmip6.offsets(pl.DataFrame(rows))

    assert offsets == {}
    assert without["AAA"]["reason"] == "no shown years"
    assert "BBB" not in without  # no mean temperature row at all
    assert without["CCC"] == {"reason": "fewer than 14 shown years in 1995–2014", "shown_years": 0}


def test_writes_the_rebased_table_and_report(tmp_path: Path) -> None:
    checksum = write_station_table(tmp_path, stations())

    report = cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)

    table_path = tmp_path / "cckp_cmip6-country-projections.parquet"
    table = pl.read_parquet(table_path)
    assert table.schema == cmip6.SCHEMA
    assert table.height == 2 * 4 * 5 * 3  # GRC and ARG
    assert sorted(table["country"].unique()) == ["ARG", "GRC"]
    row = table.filter(
        (pl.col("country") == "GRC")
        & (pl.col("scenario") == "ssp245")
        & (pl.col("period") == "2040-2059")
        & (pl.col("percentile") == "median")
    ).to_dicts()[0]
    assert row == {
        "source": "cckp_cmip6",
        "country": "GRC",
        "measurement": "temperature.mean",
        "scenario": "ssp245",
        "period": "2040-2059",
        "first_year": 2040,
        "last_year": 2059,
        "percentile": "median",
        "value": pytest.approx(1.59 - 0.3),
        "unit": "°C",
        "cckp_anomaly": 1.59,
        "offset": pytest.approx(-0.3),
        "offset_years": 20,
        "cckp_path": cckp_path((2040, 2059)),
    }

    saved = json.loads((tmp_path / "cckp_cmip6-report.json").read_text("utf-8"))
    assert saved == report
    assert report["outputs"] == {
        table_path.name: hashlib.sha256(table_path.read_bytes()).hexdigest()
    }
    assert report["inputs"] == {"gsoy-country-yearly.parquet": checksum}
    assert report["station_source"] == "gsoy"
    assert report["fetched"] is None  # read from a folder
    assert [item["path"] for item in report["files"]] == [cckp_path(p) for p in PERIODS]
    assert report["files"][0]["version"]["sha256"] == (
        "e5b7f81090e90f3296af00a0a88814241b490a6683b47354297b6daaa0d3983e"
    )
    assert report["countries"] == 2
    assert report["countries_without_projection"] == [
        {"country": "TCD", "reason": "fewer than 14 shown years in 1995–2014", "shown_years": 13},
        {"country": "XKX", "reason": "no mean temperature series", "shown_years": 0},
    ]
    assert report["countries_not_in_cckp"] == ["FRA"]
    for words in ("World Bank Climate Change Knowledge Portal", "CC BY 4.0", "NEX-GDDP-CMIP6",
                  "World Climate Research Programme", "CMIP6", "1991–2020"):  # fmt: skip
        assert words in report["credit"]
    assert "CC BY 4.0" in report["licence"]
    assert report["citation"]


def test_a_failed_run_keeps_the_last_outputs(tmp_path: Path) -> None:
    data_dir, files = tmp_path / "out", tmp_path / "answers"
    write_station_table(data_dir, stations())
    cmip6.run(data_dir=data_dir, files_dir=FIXTURES)
    before = {path.name: path.read_bytes() for path in data_dir.iterdir()}
    files.mkdir()
    for first, _ in PERIODS:
        (files / fixture_name(first)).write_bytes((FIXTURES / fixture_name(first)).read_bytes())
    (files / fixture_name(2080)).write_text('{"metadata":{"status":"success"},"data":[]}')

    with pytest.raises(cmip6.RunFailed, match="empty"):
        cmip6.run(data_dir=data_dir, files_dir=files)

    assert {path.name: path.read_bytes() for path in data_dir.iterdir()} == before


def test_periods_must_cover_the_same_countries(tmp_path: Path) -> None:
    files = tmp_path / "answers"
    files.mkdir()
    for first, _ in PERIODS:
        content = answer(first)
        if first == 2060:
            for scenarios in content["data"].values():
                for countries in scenarios.values():
                    del countries["TCD"]
        (files / fixture_name(first)).write_bytes(encode(content))
    write_station_table(tmp_path, stations())

    with pytest.raises(cmip6.RunFailed, match="TCD"):
        cmip6.run(data_dir=tmp_path, files_dir=files)


def test_fails_when_no_country_has_an_offset(tmp_path: Path) -> None:
    write_station_table(tmp_path, yearly_rows("GRC", {2000: 0.1}))

    with pytest.raises(cmip6.RunFailed, match="no country"):
        cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)


def test_fails_when_the_station_table_does_not_match_its_report(tmp_path: Path) -> None:
    write_station_table(tmp_path, stations())
    (tmp_path / "gsoy-country-yearly.parquet").write_bytes(b"changed")

    with pytest.raises(cmip6.RunFailed, match="aggregate"):
        cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)


def test_reads_the_station_source_asked_for(tmp_path: Path) -> None:
    rows = [{**row, "source": "other"} for row in stations()]
    checksum = write_station_table(tmp_path, rows, source="other")

    report = cmip6.run(data_dir=tmp_path, files_dir=FIXTURES, station_source="other")

    assert report["inputs"] == {"other-country-yearly.parquet": checksum}


def test_fetches_each_period_and_can_run_offline_afterwards(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    write_station_table(tmp_path, stations())
    cache = tmp_path / "cache"
    urls: list[str] = []

    def fake_fetch(url: str, cache_dir: Path, name: str, **options: object) -> CachedFile:
        urls.append(url)
        assert options["allow_chunked"] is True
        assert str(options["user_agent"]).startswith("climate-diary/")
        data = (FIXTURES / name.removeprefix("cckp-cmip6-")).read_bytes()
        cache_dir.mkdir(parents=True, exist_ok=True)
        (cache_dir / name).write_bytes(data)
        info = CachedFile(
            path=cache_dir / name,
            url=url,
            etag=None,
            last_modified=None,
            size=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
            downloaded_at="2026-12-03T10:00:00+00:00",
            changed=True,
        )
        (cache_dir / f"{name}.json").write_text(json.dumps(info.metadata()), "utf-8")
        return info

    monkeypatch.setattr(cmip6, "fetch_file", fake_fetch)

    online = cmip6.run(data_dir=tmp_path, cache_dir=cache)
    offline = cmip6.run(data_dir=tmp_path, cache_dir=cache, offline=True)

    assert urls == [
        f"https://cckpapi.worldbank.org/cckp/v1/{cckp_path(period)}?_format=json"
        for period in PERIODS
    ]
    assert online["fetched"] == offline["fetched"] == "2026-12-03"
    assert "accessed 2026-12-03" in offline["credit"]
    assert online["outputs"] == offline["outputs"]


def test_command_line(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    write_station_table(tmp_path, stations())

    assert main(["cckp-cmip6", "--data-dir", str(tmp_path), "--files", str(FIXTURES)]) == 0

    out = capsys.readouterr().out
    assert "2 countries" in out
    assert "2 without a projection" in out


def test_command_line_failure(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["cckp-cmip6", "--data-dir", str(tmp_path), "--files", str(FIXTURES)]) == 1

    assert "FAILED" in capsys.readouterr().err


# --- downloading an answer sent in chunks ---


def serve_once(response: bytes) -> Iterator[str]:
    listener = socket.create_server(("127.0.0.1", 0))

    def answer_one() -> None:
        connection, _ = listener.accept()
        with connection:
            connection.recv(65536)
            connection.sendall(response)

    thread = threading.Thread(target=answer_one, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{listener.getsockname()[1]}/answer"
    finally:
        thread.join(timeout=5)
        listener.close()


CHUNKED = b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n"
COMPLETE = CHUNKED + b"5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n"


def fetch(url: str, cache: Path, **options: object) -> CachedFile:
    return fetch_file(url, cache, "answer", max_bytes=1000, allowed_schemes=("http",), **options)


def test_a_complete_chunked_answer_is_stored_when_allowed(tmp_path: Path) -> None:
    for url in serve_once(COMPLETE):
        info = fetch(url, tmp_path, allow_chunked=True)

    assert info.path.read_bytes() == b"hello world"
    assert info.size == 11


@pytest.mark.parametrize(
    "response",
    [
        CHUNKED + b"5\r\nhello\r\n",  # no last chunk
        CHUNKED + b"5\r\nhel",  # broken inside a chunk
        CHUNKED + b"0\r\n\r\n",  # nothing
        CHUNKED + b"7d0\r\n" + b"x" * 2000 + b"\r\n0\r\n\r\n",  # too large
        b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\nhello",  # ends when the line drops
    ],
)
def test_a_cut_off_or_unframed_answer_is_refused(tmp_path: Path, response: bytes) -> None:
    for url in serve_once(response):
        with pytest.raises(DownloadError):
            fetch(url, tmp_path, allow_chunked=True)

    assert list(tmp_path.iterdir()) == []


def test_chunked_answers_are_refused_unless_allowed(tmp_path: Path) -> None:
    for url in serve_once(COMPLETE):
        with pytest.raises(DownloadError, match="Content-Length"):
            fetch(url, tmp_path)
