import hashlib
import io
import json
import math
import zipfile
from collections.abc import Callable
from pathlib import Path

import polars as pl
import pytest
from shapely import segmentize
from shapely.geometry import Polygon, box

from climate_diary.__main__ import main
from climate_diary.assign.boundaries import Country, area_km2, write_boundaries
from climate_diary.measurements import load_measurements
from climate_diary.sources.download import CachedFile, DownloadError
from climate_diary.sources.gwis_burned_area import (
    BURNED_AREA,
    CITATION,
    CREDIT,
    CROPLAND,
    CSV_NAME,
    LAST_YEAR,
    SEASON,
    SHARE,
    URL,
    ZIP_NAME,
)
from climate_diary.sources.gwis_burned_area import run as gwis_run
from climate_diary.sources.gwis_burned_area.parse import (
    PIXEL_HA,
    FileError,
    finished_years,
    parse,
    unzip,
)
from climate_diary.sources.gwis_burned_area.run import (
    NORTH_LIMIT,
    RunFailed,
    mapped_km2,
    run,
    season_length,
)

FIXTURE = (Path(__file__).parent / "fixtures/gwis_burned_area/burned_area.csv").read_bytes()
SERIES = "gwis_burned_area-country-series.parquet"
REPORT = "gwis_burned_area-report.json"
COUNTRIES = {
    "AUS": "Australia",
    "CYP": "Cyprus",
    "ISR": "Israel",
    "MDV": "Maldives",
    "MLT": "Malta",
    "SJM": "Svalbard and Jan Mayen",
    "SYR": "Syria",
}


def lines() -> list[str]:
    return FIXTURE.decode().splitlines()


def joined(rows: list[str]) -> bytes:
    return ("\n".join(rows) + "\n").encode()


def changed(change: Callable[[list[str]], list[str] | None]) -> bytes:
    """The fixture with `change` applied to the fields of every row; None drops the row."""
    head, *rows = lines()
    new = [change(row.split(",")) for row in rows]
    return joined([head, *(",".join(fields) for fields in new if fields is not None)])


def empty_month(year: str, month: str) -> bytes:
    return changed(lambda f: [*f[:6], *["0.0"] * 5] if f[:2] == [year, month] else f)


def zipped(data: bytes, name: str = CSV_NAME) -> bytes:
    file = io.BytesIO()
    with zipfile.ZipFile(file, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(name, data)
    return file.getvalue()


def land(i: int) -> Polygon:
    """The made-up shape of a country, large enough for what burned in Australia."""
    return box(i * 10, 0, i * 10 + 5, 30)


def boundaries(folder: Path, countries: dict[str, str]) -> None:
    path = write_boundaries(
        [
            Country(code, None, name, None, land(i))
            for i, (code, name) in enumerate(countries.items())
        ],
        folder / "boundaries.geojson",
    )
    report = {"outputs": {path.name: hashlib.sha256(path.read_bytes()).hexdigest()}}
    (folder / "stations-report.json").write_text(json.dumps(report), encoding="utf-8")


@pytest.fixture
def data_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """The outputs of `assign`; the run expects the 8 areas of the fixture, not all 228."""
    monkeypatch.setattr(gwis_run, "AREAS", 8)
    monkeypatch.setattr(gwis_run, "REGIONS", 51)
    folder = tmp_path / "out"
    folder.mkdir()
    boundaries(folder, COUNTRIES)
    return folder


@pytest.fixture
def run_on(tmp_path: Path, data_dir: Path) -> Callable[[bytes], dict[str, object]]:
    """Runs the stage on the zip of these CSV bytes."""

    def run_it(data: bytes = FIXTURE) -> dict[str, object]:
        file = tmp_path / "file.zip"
        file.write_bytes(zipped(data))
        return run(data_dir=data_dir, file=file)

    return run_it


def values(data_dir: Path, code: str, measurement: str) -> dict[int, float]:
    table = pl.read_parquet(data_dir / SERIES)
    rows = table.filter((pl.col("country") == code) & (pl.col("measurement") == measurement))
    return dict(rows.select("year", "value").iter_rows())


def summed(codes: set[str], year: int, columns: slice = slice(6, 11)) -> float:
    """What the rows of the fixture add up to, worked out without the parser."""
    rows = [row.split(",") for row in lines()[1:]]
    return sum(sum(map(float, f[columns])) for f in rows if f[0] == str(year) and f[2] in codes)


def test_parses_every_row() -> None:
    rows = parse(FIXTURE)
    assert rows.height == 51 * 36
    assert rows["total"].sum() == pytest.approx(
        sum(summed({"AUS", "CYP", "ISR", "MLT", "SYR", "XNC"}, year) for year in range(2023, 2026))
    )
    assert finished_years(rows) == ([2023, 2024, 2025], [])


@pytest.mark.parametrize(
    ("data", "message"),
    [
        (b"<html>moved</html>\n", "line 1: expected the header"),
        (FIXTURE.replace(b"other", b"barren", 1), "line 1: expected the header"),
        (joined(lines()[:1]), "no data rows"),
        (FIXTURE[:-1], "cut off"),
        (FIXTURE[: FIXTURE.rindex(b",")] + b"\n", "empty field"),
        (FIXTURE + b"2025,1,AUS\n", "empty field"),
        (joined([*lines(), lines()[-1] + ",1"]), "does not parse"),
        (joined([*lines(), lines()[1]]), "a month twice"),
        (joined(lines()[:-1]), "50 of the 51 regions"),
        (changed(lambda f: [f[0], "13", *f[2:]] if f[1] == "12" else f), "not a month"),
        (changed(lambda f: [*f[:10], "-21.5"]), "neither 0 nor a pixel"),
        (changed(lambda f: [*f[:10], "nan"]), "neither 0 nor a pixel"),
        # Square kilometres instead of hectares
        (changed(lambda f: [*f[:10], "0.21466"]), "neither 0 nor a pixel"),
        (changed(lambda f: [*f[:10], "none"]), "does not parse"),
        (
            changed(lambda f: [*f[:2], "XXX", *f[3:]] if (f[2], f[1]) == ("MLT", "1") else f),
            "belongs to two areas",
        ),
    ],
)
def test_a_broken_file_is_refused(data: bytes, message: str) -> None:
    with pytest.raises(FileError, match=message):
        parse(data)


def test_a_broken_zip_is_refused() -> None:
    assert unzip(zipped(FIXTURE)) == FIXTURE
    with pytest.raises(FileError, match="not only"):
        unzip(zipped(FIXTURE, "other.csv"))
    with pytest.raises(FileError, match="not a readable zip"):
        unzip(zipped(FIXTURE)[:-100])
    broken = bytearray(zipped(FIXTURE))
    broken[2000] ^= 0xFF
    with pytest.raises(FileError, match="not a readable zip"):
        unzip(bytes(broken))


@pytest.mark.parametrize(
    "data",
    [
        changed(lambda f: None if f[0] == "2025" and int(f[1]) > 9 else f),
        empty_month("2025", "12"),
        # A tenth of the areas of a month, as if only a part of the world had been made
        changed(
            lambda f: (
                [*f[:6], *(str(float(x) / 10 if float(x) > 500 else 0.0) for x in f[6:])]
                if f[:2] == ["2025", "6"]
                else f
            )
        ),
    ],
)
def test_an_unfinished_newest_year_is_left_out(
    data: bytes, run_on: Callable, data_dir: Path
) -> None:
    report = run_on(data)
    assert report["unfinished_years"] == [2025]
    assert report["years"] == {"first": 2023, "last": 2024}
    assert set(values(data_dir, "SYR", BURNED_AREA)) == {2023, 2024}


@pytest.mark.parametrize(
    "data",
    [
        empty_month("2024", "3"),
        changed(lambda f: None if f[:2] == ["2024", "3"] else f),
    ],
)
def test_a_gap_before_the_newest_year_stops_the_run(data: bytes, run_on: Callable) -> None:
    with pytest.raises(RunFailed, match="2024-03 is missing or 0"):
        run_on(data)


def test_years_after_the_limit_are_held_back(run_on: Callable, data_dir: Path) -> None:
    later = changed(lambda f: [str(int(f[0]) + 1), *f[1:]])
    report = run_on(later)
    assert LAST_YEAR == 2025
    assert report["held_back_years"] == [2026]
    assert report["edition"] == {"first_year": 2024, "last_year": 2026}
    assert max(values(data_dir, "AUS", BURNED_AREA)) == 2025


def test_adds_regions_months_and_land_cover(run_on: Callable, data_dir: Path) -> None:
    report = run_on()
    assert values(data_dir, "AUS", BURNED_AREA) == {
        year: pytest.approx(summed({"AUS"}, year)) for year in (2023, 2024, 2025)
    }
    croplands = slice(9, 10)
    assert values(data_dir, "AUS", CROPLAND)[2025] == pytest.approx(
        summed({"AUS"}, 2025, croplands)
    )
    table = pl.read_parquet(data_dir / SERIES)
    assert dict(table.select("measurement", "unit").unique().iter_rows()) == {
        BURNED_AREA: "hectares",
        CROPLAND: "hectares",
        SEASON: "months",
        SHARE: "% of land",
    }
    assert report == json.loads((data_dir / REPORT).read_text("utf-8"))
    assert (report["credit"], report["citation"]) == (CREDIT, CITATION)
    assert report["licence"].startswith("CC BY 4.0")
    assert report["files"][0]["file"] == ZIP_NAME
    assert len(report["files"][0]["sha256"]) == 64


def test_values_do_not_depend_on_the_order_of_the_sums(run_on: Callable, data_dir: Path) -> None:
    head, *rows = lines()
    run_on(FIXTURE)
    first = (data_dir / SERIES).read_bytes()
    run_on(joined([head, *reversed(rows)]))
    assert (data_dir / SERIES).read_bytes() == first


def test_zero_is_a_value_and_missing_has_no_row(run_on: Callable, data_dir: Path) -> None:
    report = run_on()
    # Malta: in the file with 0 everywhere, so nothing was seen to burn
    assert values(data_dir, "MLT", BURNED_AREA) == {2023: 0.0, 2024: 0.0, 2025: 0.0}
    assert values(data_dir, "MLT", SEASON) == {}
    # Svalbard: 0 in the file too, but the product does not cover it. The Maldives: not in it
    codes = set(pl.read_parquet(data_dir / SERIES)["country"])
    assert codes == {"AUS", "CYP", "ISR", "MLT", "SYR"}
    assert report["not_mapped"] == [{"code": "SJM", "name": "Svalbard and Jan Mayen"}]
    assert [entry["code"] for entry in report["without_values"]] == ["MDV", "SJM"]


def test_a_value_where_the_product_did_not_look_stops_the_run(run_on: Callable) -> None:
    with pytest.raises(RunFailed, match="SJM"):
        run_on(changed(lambda f: [*f[:10], "42.9"] if f[2] == "SJM" else f))


def test_areas_go_to_the_country_the_map_draws_them_in(run_on: Callable, data_dir: Path) -> None:
    report = run_on()
    golan = sum(
        sum(map(float, f[6:]))
        for f in (row.split(",") for row in lines()[1:])
        if f[0] == "2024" and f[5] == "Golan"
    )
    assert golan > 0
    assert values(data_dir, "SYR", BURNED_AREA)[2024] == pytest.approx(
        summed({"SYR"}, 2024) + golan
    )
    assert values(data_dir, "ISR", BURNED_AREA)[2024] == pytest.approx(
        summed({"ISR"}, 2024) - golan
    )
    assert values(data_dir, "CYP", BURNED_AREA)[2024] == pytest.approx(
        summed({"CYP", "XNC", "XAD"}, 2024)
    )
    assert [(m["from"], m["name"], m["to"]) for m in report["moved"]] == [
        ("ISR", "Golan", "SYR"),
        ("XAD", "Akrotiri and Dhekelia", "CYP"),
        ("XNC", "Northern Cyprus", "CYP"),
    ]
    assert report["not_in_boundaries"] == []


def test_lists_an_area_the_boundaries_lack(run_on: Callable, data_dir: Path) -> None:
    boundaries(data_dir, {code: name for code, name in COUNTRIES.items() if code != "AUS"})
    report = run_on()
    (entry,) = report["not_in_boundaries"]
    assert (entry["code"], entry["name"]) == ("AUS", "Australia")
    assert entry["hectares"] == pytest.approx(
        sum(summed({"AUS"}, year) for year in (2023, 2024, 2025)), abs=1
    )
    assert values(data_dir, "AUS", BURNED_AREA) == {}


def test_other_regions_than_expected_stop_the_run(run_on: Callable) -> None:
    with pytest.raises(RunFailed, match="7 areas with 46 regions"):
        run_on(changed(lambda f: None if f[2] == "MLT" else f))
    with pytest.raises(RunFailed, match=r"ISR\.1_1"):
        run_on(changed(lambda f: [*f[:5], "Elsewhere", *f[6:]] if f[5] == "Golan" else f))


def test_season_length() -> None:
    def year(*pixels: int) -> list[float]:
        return [PIXEL_HA * count for count in pixels] + [0.0] * (12 - len(pixels))

    assert season_length(year(800, 200)) == 1  # exactly 80 %
    assert season_length(year(799, 201)) == 2
    assert season_length(year(400, 0, 0, 0, 100, 400, 100)) == 2  # not next to each other
    assert season_length(year(*[100] * 12)) == 10
    assert season_length(year(465)) is None  # 9,982 ha
    assert season_length(year(466)) == 1  # 10,003 ha
    assert season_length([0.0] * 12) is None


def test_season_only_where_enough_burned(run_on: Callable, data_dir: Path) -> None:
    run_on()
    area, season = (values(data_dir, "CYP", name) for name in (BURNED_AREA, SEASON))
    assert {year for year, value in area.items() if value >= 10_000} == set(season) == {2025}
    assert season == {2025: 1.0}
    assert set(values(data_dir, "AUS", SEASON)) == {2023, 2024, 2025}


def test_a_bad_file_keeps_the_old_outputs(run_on: Callable, data_dir: Path) -> None:
    run_on()
    before = {path.name: path.read_bytes() for path in data_dir.iterdir()}
    with pytest.raises(RunFailed, match="line 1"):
        run_on(b"moved\n")
    assert {path.name: path.read_bytes() for path in data_dir.iterdir()} == before


def test_downloads_through_the_cache(
    data_dir: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The shared download asks only for a changed file; its own tests are elsewhere."""
    data, asked = zipped(FIXTURE), []

    def fetch(url: str, cache_dir: Path, name: str, **options: object) -> CachedFile:
        asked.append((url, options))
        cache_dir.mkdir(exist_ok=True)
        info = CachedFile(
            path=cache_dir / name,
            url=url,
            etag='"5b41"',
            last_modified="Tue, 25 Aug 2026 12:18:25 GMT",
            size=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
            downloaded_at="2026-12-24T00:00:00+00:00",
            changed=True,
        )
        info.path.write_bytes(data)
        (cache_dir / f"{name}.json").write_text(json.dumps(info.metadata()), encoding="utf-8")
        return info

    monkeypatch.setattr(gwis_run, "fetch_file", fetch)
    cache = tmp_path / "cache"
    with pytest.raises(DownloadError):
        run(data_dir=data_dir, cache_dir=cache, offline=True)
    report = run(data_dir=data_dir, cache_dir=cache)
    assert [url for url, _ in asked] == [URL]
    assert asked[0][1].get("conditional", True) is True
    (file,) = report["files"]
    assert (file["url"], file["etag"], file["changed"]) == (URL, '"5b41"', True)
    assert file["last_modified"] == "Tue, 25 Aug 2026 12:18:25 GMT"

    offline = run(data_dir=data_dir, cache_dir=cache, offline=True)
    assert len(asked) == 1
    assert offline["files"][0]["changed"] is False


def test_command(data_dir: Path, tmp_path: Path, capsys: pytest.CaptureFixture) -> None:
    file = tmp_path / "file.zip"
    file.write_bytes(zipped(FIXTURE))
    arguments = ["gwis-burned-area", "--data-dir", str(data_dir), "--file", str(file)]
    assert main(arguments) == 0
    out = capsys.readouterr().out
    assert "5 countries, 2023 to 2025" in out
    assert "Golan to SYR" in out
    file.write_bytes(b"moved")
    assert main(arguments) != 0
    assert "Nothing was written" in capsys.readouterr().err


def test_only_the_share_has_a_map() -> None:
    known = load_measurements()
    assert [m.id for m in known.values() if not m.map] == [BURNED_AREA, CROPLAND, SEASON]
    assert known[SHARE].map


def test_the_share_is_of_the_country_the_map_draws(run_on: Callable, data_dir: Path) -> None:
    run_on()
    shapes = {code: land(i) for i, code in enumerate(COUNTRIES)}
    # Cyprus and Syria with the parts added to them, Israel without the Golan: the areas of
    # the same shapes that say whose the burned area is
    for code in ("AUS", "CYP", "ISR", "SYR"):
        km2 = area_km2(shapes[code])
        area = values(data_dir, code, BURNED_AREA)
        assert values(data_dir, code, SHARE) == {
            year: pytest.approx(100 * (hectares / 100) / km2) for year, hectares in area.items()
        }
    assert values(data_dir, "MLT", SHARE) == {2023: 0.0, 2024: 0.0, 2025: 0.0}
    # Neither watched nor in the file: no share, not 0
    assert values(data_dir, "SJM", SHARE) == values(data_dir, "MDV", SHARE) == {}


def test_land_the_product_does_not_map_is_not_counted(run_on: Callable, data_dir: Path) -> None:
    # A point every 0.1°, so that the edges follow the parallels
    south, north, whole = (
        segmentize(box(-50, low, -20, high), 0.1)
        for low, high in ((60, NORTH_LIMIT), (NORTH_LIMIT, 80), (60, 80))
    )
    # The part of a sphere between two parallels; the ellipsoid differs a little
    zone = math.sin(math.radians(70)) - math.sin(math.radians(60))
    assert mapped_km2(whole) == pytest.approx(6371.0072**2 * math.radians(30) * zone, rel=0.01)
    assert mapped_km2(whole) == pytest.approx(area_km2(south), rel=1e-6)
    assert mapped_km2(south) == area_km2(south)
    assert mapped_km2(north) == pytest.approx(0, abs=1)

    countries = [Country("AUS", None, "Australia", None, whole)]
    path = write_boundaries(countries, data_dir / "boundaries.geojson")
    checksum = hashlib.sha256(path.read_bytes()).hexdigest()
    (data_dir / "stations-report.json").write_text(
        json.dumps({"outputs": {path.name: checksum}}), encoding="utf-8"
    )
    report = run_on()
    hectares = values(data_dir, "AUS", BURNED_AREA)[2024]
    assert values(data_dir, "AUS", SHARE)[2024] == pytest.approx(hectares / mapped_km2(whole))
    assert report["partly_mapped"] == {
        "north_limit": 70,
        "countries": [
            {
                "code": "AUS",
                "name": "Australia",
                "mapped_km2": round(mapped_km2(whole)),
                "land_km2": round(area_km2(whole)),
            }
        ],
    }


def test_more_burned_than_there_is_land_stops_the_run(run_on: Callable, data_dir: Path) -> None:
    path = write_boundaries(
        [Country("AUS", None, "Australia", None, box(0, 0, 0.01, 0.01))],
        data_dir / "boundaries.geojson",
    )
    checksum = hashlib.sha256(path.read_bytes()).hexdigest()
    (data_dir / "stations-report.json").write_text(
        json.dumps({"outputs": {path.name: checksum}}), encoding="utf-8"
    )
    with pytest.raises(RunFailed, match="more burned than the mapped land of AUS"):
        run_on()
