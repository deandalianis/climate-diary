import hashlib
import json
import socket
import threading
from collections.abc import Iterator
from pathlib import Path

import polars as pl
import pytest

from climate_diary.__main__ import main
from climate_diary.publish.site import site_series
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
    source: str = "ghcnm",
) -> list[dict[str, object]]:
    return [
        {
            "source": source,
            "country": country,
            "measurement": measurement,
            "year": year,
            "anomaly": value,
            "shown": year not in hidden,
        }
        for year, value in anomalies.items()
    ]


def write_station_table(data_dir: Path, rows: list[dict[str, object]], source: str) -> str:
    data_dir.mkdir(parents=True, exist_ok=True)
    table = data_dir / f"{source}-country-yearly.parquet"
    pl.DataFrame(rows).write_parquet(table)
    checksum = hashlib.sha256(table.read_bytes()).hexdigest()
    (data_dir / f"{source}-country-yearly-report.json").write_text(
        json.dumps({"outputs": {table.name: checksum}}), "utf-8"
    )
    return checksum


def ghcnm() -> list[dict[str, object]]:
    """The primary station source. Shown years of 1995-2014, and in all: GRC and FRA 20 and
    40 or more, a country page series; ARG 14 and 14, too few for one; TCD 13 and 13."""
    baseline = range(1995, 2015)
    earlier = {year: 9.0 for year in range(1970, 1995)}  # outside the CCKP baseline
    grc = {year: -0.5 if year < 2005 else -0.1 for year in baseline}
    grc |= earlier | {2015: 9.0}
    hidden = tuple(range(1995, 2001))
    return [
        *yearly_rows("GRC", grc),
        *yearly_rows("ARG", {year: -0.2 for year in baseline}, hidden=hidden),
        *yearly_rows("TCD", {year: -0.2 for year in baseline}, hidden=(*hidden, 2001)),
        *yearly_rows("GRC", {year: 100.0 for year in baseline}, measurement="temperature.max"),
        *yearly_rows("FRA", earlier | {year: -0.3 for year in baseline}),
    ]


def gsoy() -> list[dict[str, object]]:
    """The next station source: a page series for GRC (where GHCN-Monthly wins) and for ARG
    (where it stands in), none for TCD."""
    years = range(1970, 2015)
    return [
        row
        for country, value in (("GRC", 7.0), ("ARG", -0.15))
        for row in yearly_rows(country, {year: value for year in years}, source="gsoy")
    ]


def era5() -> list[dict[str, object]]:
    """ERA5 has every year for each country; its offsets differ from the stations'."""
    years = range(1950, 2026)
    return [
        row
        for country, value in (("ARG", -0.05), ("FRA", 0.1), ("GRC", 0.2), ("TCD", 0.3))
        for row in yearly_rows(country, {year: value for year in years}, source="cckp_era5")
    ]


def write_era5_tables(data_dir: Path, rows: list[dict[str, object]]) -> str:
    """The ERA5 series, its run report, the yearly table `trends` makes of it and the
    trends report; returns the yearly table's SHA-256."""
    data_dir.mkdir(parents=True, exist_ok=True)
    series = data_dir / "cckp_era5-country-series.parquet"
    yearly = data_dir / "cckp_era5-country-yearly.parquet"
    pl.DataFrame(rows).drop("anomaly").write_parquet(series)
    pl.DataFrame(rows).write_parquet(yearly)
    series_sha, yearly_sha = (
        hashlib.sha256(path.read_bytes()).hexdigest() for path in (series, yearly)
    )
    (data_dir / "cckp_era5-report.json").write_text(
        json.dumps(
            {"credit": "Contains modified Copernicus", "outputs": {series.name: series_sha}}
        ),
        "utf-8",
    )
    (data_dir / "cckp_era5-country-trends-report.json").write_text(
        json.dumps({"inputs": {series.name: series_sha}, "outputs": {yearly.name: yearly_sha}}),
        "utf-8",
    )
    return yearly_sha


def write_station_tables(data_dir: Path) -> dict[str, str]:
    """Both station sources' yearly tables with their reports; returns their SHA-256."""
    return {
        f"{source}-country-yearly.parquet": write_station_table(data_dir, rows, source)
        for source, rows in (("ghcnm", ghcnm()), ("gsoy", gsoy()))
    }


def write_tables(data_dir: Path) -> dict[str, str]:
    """The station and ERA5 yearly tables with their reports; returns their SHA-256."""
    checksums = write_station_tables(data_dir)
    return checksums | {"cckp_era5-country-yearly.parquet": write_era5_tables(data_dir, era5())}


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
    offsets, without = cmip6.offsets(pl.DataFrame(ghcnm()))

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


def span(
    country: str, first: int, last: int, value: float, source: str, hidden: tuple[int, ...] = ()
) -> list[dict[str, object]]:
    anomalies = {year: value for year in range(first, last + 1)}
    return yearly_rows(country, anomalies, hidden=hidden, source=source)


def headline_case() -> tuple[dict[str, pl.DataFrame], pl.DataFrame]:
    """One country per way a headline series is picked; 29 shown years are one short of a
    country page series."""
    primary = [
        *span("AAA", 1985, 2014, -0.2, "ghcnm"),
        *span("BBB", 1986, 2014, -0.2, "ghcnm"),
        *span("CCC", 1986, 2014, -0.2, "ghcnm"),
        *span("DDD", 1986, 2014, -0.2, "ghcnm"),
        *span("GGG", 1950, 2014, 0.0, "ghcnm", hidden=tuple(range(1995, 2002))),
        *span("HHH", 2000, 2000, 0.1, "ghcnm", hidden=(2000,)),
    ]
    second = [
        *span("AAA", 1985, 2014, -0.1, "gsoy"),
        *span("BBB", 1985, 2014, -0.1, "gsoy"),
        *span("CCC", 1986, 2014, -0.1, "gsoy"),
        *span("DDD", 1986, 2014, -0.1, "gsoy"),
        *span("FFF", 1986, 2014, -0.1, "gsoy"),
        *span("GGG", 1950, 2014, -0.1, "gsoy"),
    ]
    gridded = [
        row
        # WLD, XUE: the ERA5 series of the world and a region, which give no country an offset
        for country in ("AAA", "BBB", "CCC", "EEE", "GGG", "WLD", "XUE")
        for row in span(country, 1950, 2025, 0.4, "cckp_era5")
    ]
    stations = {"ghcnm": pl.DataFrame(primary), "gsoy": pl.DataFrame(second)}
    return stations, pl.DataFrame(gridded)


def test_the_offset_comes_from_the_headline_series() -> None:
    found, without, era5_in_place = cmip6.headline_offsets(*headline_case())

    assert found == {
        "AAA": cmip6.Offset(pytest.approx(-0.2), 20, "ghcnm"),  # the primary source
        "BBB": cmip6.Offset(pytest.approx(-0.1), 20, "gsoy"),  # GSOY stands in
        "CCC": cmip6.Offset(pytest.approx(0.4), 20, "cckp_era5"),  # no page series
        "DDD": cmip6.Offset(pytest.approx(-0.2), 20, "ghcnm"),  # nor ERA5: first with rows
        "EEE": cmip6.Offset(pytest.approx(0.4), 20, "cckp_era5"),
        "FFF": cmip6.Offset(pytest.approx(-0.1), 20, "gsoy"),
        # The station series has too little of 1995-2014: ERA5's, not GSOY's, stands in
        "GGG": cmip6.Offset(pytest.approx(0.4), 20, "cckp_era5"),
    }
    assert era5_in_place == {"GGG": {"series": "ghcnm", "reason": cmip6.TOO_FEW, "shown_years": 13}}
    # Nothing stands in where ERA5 does not have the country
    assert without == {"HHH": {"series": "ghcnm", "reason": cmip6.NO_SHOWN, "shown_years": 0}}


def test_an_era5_series_without_a_baseline_gives_no_offset() -> None:
    gridded = yearly_rows("AAA", {2000: 0.1}, hidden=(2000,), source="cckp_era5")

    found, without, era5_in_place = cmip6.headline_offsets(
        {"ghcnm": pl.DataFrame(yearly_rows("AAA", {2000: 0.1}))}, pl.DataFrame(gridded)
    )

    assert found == {}
    assert era5_in_place == {}
    assert without == {"AAA": {"series": "cckp_era5", "reason": cmip6.NO_SHOWN, "shown_years": 0}}


def test_no_offset_where_era5_also_has_too_few_years() -> None:
    gridded = span("AAA", 1950, 2025, 0.4, "cckp_era5", hidden=tuple(range(1995, 2002)))

    found, without, era5_in_place = cmip6.headline_offsets(
        {
            "ghcnm": pl.DataFrame(
                span("AAA", 1950, 2014, 0.0, "ghcnm", hidden=tuple(range(1995, 2002)))
            )
        },
        pl.DataFrame(gridded),
    )

    assert found == {}
    assert era5_in_place == {}
    assert without == {
        "AAA": {
            "series": "ghcnm",
            "reason": cmip6.TOO_FEW,
            "shown_years": 13,
            "era5": {"reason": cmip6.TOO_FEW, "shown_years": 13},
        }
    }


def test_the_offset_series_is_the_one_publish_shows() -> None:
    stations, gridded = headline_case()
    series = pl.DataFrame(
        [{**row, "stations": 3, "reason": None} for t in stations.values() for row in t.to_dicts()]
        + [{**row, "stations": None, "reason": None} for row in gridded.to_dicts()],
        infer_schema_length=None,
        schema_overrides={"reason": pl.String},
    )

    found, without, era5_in_place = cmip6.headline_offsets(stations, gridded)

    shown = site_series(series).select("country", "source").unique().iter_rows()
    looked_at = {country: offset.source for country, offset in found.items()}
    looked_at |= {country: why["series"] for country, why in without.items()}
    looked_at |= {country: why["series"] for country, why in era5_in_place.items()}
    # Every country's, and not the world's, which has no projections
    assert looked_at == {code: source for code, source in shown if code not in ("WLD", "XUE")}


def test_writes_the_rebased_table_and_report(tmp_path: Path) -> None:
    checksums = write_tables(tmp_path)

    report = cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)

    table_path = tmp_path / "cckp_cmip6-country-projections.parquet"
    table = pl.read_parquet(table_path)
    assert table.schema == cmip6.SCHEMA
    assert table.height == 3 * 4 * 5 * 3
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
        "offset_source": "ghcnm",
        "offset_years": 20,
        "cckp_path": cckp_path((2040, 2059)),
    }

    saved = json.loads((tmp_path / "cckp_cmip6-report.json").read_text("utf-8"))
    assert saved == report
    assert report["outputs"] == {
        table_path.name: hashlib.sha256(table_path.read_bytes()).hexdigest()
    }
    for country, source, offset in (("ARG", "gsoy", -0.15), ("TCD", "cckp_era5", 0.3)):
        rows = table.filter(pl.col("country") == country)
        assert rows["offset_source"].unique().to_list() == [source]
        assert rows["offset"].unique().to_list() == [pytest.approx(offset)]
        difference = rows["value"] - rows["cckp_anomaly"]
        assert difference.to_list() == [pytest.approx(offset)] * rows.height
    assert report["inputs"] == checksums
    assert report["offset_sources"] == {"cckp_era5": 1, "ghcnm": 1, "gsoy": 1}
    assert report["station_sources"] == ["ghcnm", "gsoy"]
    assert report["baseline"]["station_headline_min_shown_years"] == 30
    assert "Contains modified Copernicus" in report["credit"]
    assert "doi:10.1002/qj.3803" in report["citation"]
    assert report["fetched"] is None  # read from a folder
    assert [item["path"] for item in report["files"]] == [cckp_path(p) for p in PERIODS]
    assert report["files"][0]["version"]["sha256"] == (
        "e5b7f81090e90f3296af00a0a88814241b490a6683b47354297b6daaa0d3983e"
    )
    assert report["countries"] == 3
    assert report["countries_without_projection"] == [
        {
            "country": "XKX",
            "series": None,
            "reason": "no mean temperature series",
            "shown_years": 0,
        },
    ]
    assert report["countries_not_in_cckp"] == ["FRA"]
    assert report["era5_offset_in_place_of_station_series"] == []
    for words in ("World Bank Climate Change Knowledge Portal", "CC BY 4.0", "NEX-GDDP-CMIP6",
                  "World Climate Research Programme", "CMIP6", "1991–2020"):  # fmt: skip
        assert words in report["credit"]
    assert "CC BY 4.0" in report["licence"]
    assert report["citation"]


def test_a_failed_run_keeps_the_last_outputs(tmp_path: Path) -> None:
    data_dir, files = tmp_path / "out", tmp_path / "answers"
    write_tables(data_dir)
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
    write_tables(tmp_path)

    with pytest.raises(cmip6.RunFailed, match="TCD"):
        cmip6.run(data_dir=tmp_path, files_dir=files)


def test_era5_stands_in_where_the_station_series_misses_the_baseline(tmp_path: Path) -> None:
    write_tables(tmp_path)
    # GRC keeps a country page series (37 shown years) but has 11 of 1995-2014
    rows = [row for row in ghcnm() if row["country"] != "GRC"]
    anomalies = {year: 9.0 for year in range(1970, 1995)} | {y: -0.5 for y in range(1995, 2016)}
    rows += yearly_rows("GRC", anomalies, hidden=tuple(range(1995, 2004)))
    write_station_table(tmp_path, rows, "ghcnm")

    report = cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)

    table = pl.read_parquet(tmp_path / "cckp_cmip6-country-projections.parquet")
    grc = table.filter(pl.col("country") == "GRC")
    assert grc["offset_source"].unique().to_list() == ["cckp_era5"]
    assert grc["offset"].unique().to_list() == [pytest.approx(0.2)]
    assert grc["offset_years"].unique().to_list() == [20]
    assert report["era5_offset_in_place_of_station_series"] == [
        {"country": "GRC", "series": "ghcnm", "reason": cmip6.TOO_FEW, "shown_years": 11}
    ]
    assert report["offset_sources"] == {"cckp_era5": 2, "gsoy": 1}
    assert "Contains modified Copernicus" in report["credit"]


def test_fails_when_no_country_has_an_offset(tmp_path: Path) -> None:
    for source in ("ghcnm", "gsoy"):
        write_station_table(tmp_path, yearly_rows("GRC", {2000: 0.1}, source=source), source)
    write_era5_tables(tmp_path, yearly_rows("GRC", {2000: 0.1}, source="cckp_era5"))

    with pytest.raises(cmip6.RunFailed, match="no country"):
        cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)


@pytest.mark.parametrize("source", ["ghcnm", "gsoy"])
def test_fails_when_a_station_table_does_not_match_its_report(tmp_path: Path, source: str) -> None:
    write_tables(tmp_path)
    (tmp_path / f"{source}-country-yearly.parquet").write_bytes(b"changed")

    with pytest.raises(cmip6.RunFailed, match=f"{source}-country-yearly.parquet.*aggregate"):
        cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)


def test_fails_without_the_era5_yearly_table(tmp_path: Path) -> None:
    write_station_tables(tmp_path)

    with pytest.raises(cmip6.RunFailed, match="trends --source cckp_era5"):
        cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)


def test_fails_when_the_era5_yearly_table_does_not_match_its_report(tmp_path: Path) -> None:
    write_tables(tmp_path)
    (tmp_path / "cckp_era5-country-yearly.parquet").write_bytes(b"changed")

    with pytest.raises(cmip6.RunFailed, match="trends --source cckp_era5"):
        cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)


def test_fails_when_the_era5_series_is_newer_than_its_yearly_table(tmp_path: Path) -> None:
    write_tables(tmp_path)
    (tmp_path / "cckp_era5-report.json").write_text(
        json.dumps({"credit": "x", "outputs": {"cckp_era5-country-series.parquet": "newer"}}),
        "utf-8",
    )

    with pytest.raises(cmip6.RunFailed, match="trends --source cckp_era5"):
        cmip6.run(data_dir=tmp_path, files_dir=FIXTURES)


def test_fetches_each_period_and_can_run_offline_afterwards(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    write_tables(tmp_path)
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
    write_tables(tmp_path)

    assert main(["cckp-cmip6", "--data-dir", str(tmp_path), "--files", str(FIXTURES)]) == 0

    out = capsys.readouterr().out
    assert "3 countries" in out
    assert "re-based: 1 with cckp_era5, 1 with ghcnm, 1 with gsoy" in out
    assert "1 without a projection" in out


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
