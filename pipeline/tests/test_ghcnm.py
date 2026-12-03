import json
from collections.abc import Callable
from pathlib import Path

import polars as pl
import pytest
from conftest import tar_entry, write_archive
from shapely.geometry import box

import climate_diary.assign.run as assign_run
from climate_diary.__main__ import main
from climate_diary.assign.boundaries import Country
from climate_diary.sources.ghcnm.archive import ArchiveError, read_archive
from climate_diary.sources.ghcnm.countries import source_countries
from climate_diary.sources.ghcnm.parse import (
    FileError,
    load_excluded_stations,
    parse_data,
    parse_inventory,
)
from climate_diary.sources.ghcnm.run import RunFailed, run
from climate_diary.sources.gsoy.countries import _extra
from climate_diary.sources.gsoy.run import OBSERVATIONS_SCHEMA as GSOY_OBSERVATIONS
from climate_diary.station_tables import OBSERVATIONS_SCHEMA, STATIONS_SCHEMA

FIXTURES = Path(__file__).parent / "fixtures" / "ghcnm"
DATA = (FIXTURES / "data.dat").read_bytes()
INVENTORY = (FIXTURES / "inventory.inv").read_bytes()
FOLDER = "ghcnm.v4.0.1.20261202"
STEM = "ghcnm.tavg.v4.0.1.20261202.qcf"
MakeArchive = Callable[..., Path]


def line(station: str, year: int) -> bytes:
    start = f"{station}{year}".encode()
    return next(row for row in DATA.splitlines(keepends=True) if row.startswith(start))


def with_month(row: bytes, month: int, value: int | None = None, flags: str | None = None) -> bytes:
    """The data line with one month's value or three flags replaced."""
    at = 19 + 8 * (month - 1)
    new_value = row[at : at + 5] if value is None else f"{value:5d}".encode()
    new_flags = row[at + 5 : at + 8] if flags is None else flags.encode()
    return row[:at] + new_value + new_flags + row[at + 8 :]


@pytest.fixture
def make_ghcnm(tmp_path: Path) -> MakeArchive:
    def make(
        data: bytes = DATA, inventory: bytes = INVENTORY, folder: str = FOLDER, extra=()
    ) -> Path:
        entries = [
            tar_entry(f"./{folder}/{STEM}.dat", data),
            tar_entry(f"./{folder}/{STEM}.inv", inventory),
        ]
        return write_archive(tmp_path / "ghcnm.tar.gz", [*entries, *extra])

    return make


def test_tables_from_the_fixture(make_ghcnm: MakeArchive, tmp_path: Path) -> None:
    report = run(out_dir=tmp_path / "out", archive=make_ghcnm())
    observations = pl.read_parquet(tmp_path / "out" / "ghcnm-observations.parquet")
    stations = pl.read_parquet(tmp_path / "out" / "ghcnm-stations.parquet")

    assert observations.schema == OBSERVATIONS_SCHEMA == GSOY_OBSERVATIONS
    assert stations.schema == STATIONS_SCHEMA
    assert observations.select(
        "source", "measurement", "source_measurement", "unit"
    ).unique().rows() == [("ghcnm", "temperature.mean", "TAVG", "°C")]
    assert dict(observations.group_by("station").len().iter_rows()) == {
        "USC00011069": 19,
        "USC00011288": 13,
        "USC00029653": 16,
        "USW00027516": 20,
    }
    assert stations["station"].to_list() == [
        "USC00011069",
        "USC00011288",
        "USC00029653",
        "USS0019H05S",
        "USW00027516",
    ]
    assert report["status"] == "complete"
    assert report["version"] == {"dataset": "4.0.1", "date": "2026-12-02"}
    assert report["station_years"] == observations.height == 68
    assert report["incomplete_station_years"] == 107 - 68
    assert report["stations"] == 5
    assert report["stations_without_a_year"] == 1
    assert report["months"]["quality_flags"] == {"Q": 2, "X": 51}
    assert report["months"]["flagged_with_a_value"] == 0
    assert "doi:10.7289/V5XW4GTH" in report["citation"]
    assert "version 4.0.1.20261202" in report["citation"]
    assert "No licence stated" in report["licence"]
    assert report["archive"]["sha256"]
    written = json.loads((tmp_path / "out" / "ghcnm-report.json").read_text("utf-8"))
    assert set(written["outputs"]) == {"ghcnm-observations.parquet", "ghcnm-stations.parquet"}


def test_annual_value_is_the_mean_of_twelve_months() -> None:
    values, _ = parse_data(line("USC00011069", 1958))
    [row] = values.iter_rows(named=True)

    assert row["value"] == pytest.approx(20718 / 12 / 100)
    assert row["source_flag"] == "0"
    assert row["attributes"] == "  0" * 12


@pytest.mark.parametrize(
    "month",
    [
        {"value": -9999, "flags": "   "},
        {"value": -9999, "flags": " X0"},
        {"flags": " O0"},  # a value that failed a check is not used even if it is there
        {"flags": "E 0"},  # estimated values fill nothing in
    ],
)
def test_a_year_needs_all_twelve_months(month: dict[str, object]) -> None:
    values, counts = parse_data(with_month(line("USC00011069", 1958), 7, **month))

    assert values.is_empty()
    assert counts["station_years"] == 1


@pytest.mark.parametrize("flags", [" A0", "c 0"])
def test_adjusted_and_days_missing_flags_count(flags: str) -> None:
    values, _ = parse_data(with_month(line("USC00011069", 1958), 7, flags=flags))

    assert values.height == 1


def test_a_present_flagged_value_is_counted_in_the_report() -> None:
    _, counts = parse_data(with_month(line("USC00011069", 1958), 7, flags=" O0"))

    assert counts["months"]["flagged_with_a_value"] == 1


def test_mixed_sources_give_no_source_flag() -> None:
    values, _ = parse_data(with_month(line("USC00011069", 1958), 7, flags="  6"))

    assert values["source_flag"].to_list() == [None]


def test_inventory_columns() -> None:
    stations = parse_inventory(INVENTORY)
    rows = {row["station"]: row for row in stations.iter_rows(named=True)}

    assert rows["USW00027516"] == {
        "source": "ghcnm",
        "station": "USW00027516",
        "name": "BARROW_4_ENE",
        "latitude": 71.3214,
        "longitude": -156.6111,
        "elevation": 4.6,
    }
    assert rows["USC00029653"]["elevation"] is None


@pytest.mark.parametrize(
    "data",
    [
        pytest.param(line("USC00011069", 1958)[:-9] + b"\n", id="short line"),
        pytest.param(line("USC00011069", 1958).replace(b"TAVG", b"TMAX"), id="other element"),
        pytest.param(line("USC00011069", 1958) * 2, id="station-year twice"),
        pytest.param(line("USC00011069", 1958)[:-1], id="no final newline"),
        pytest.param(with_month(line("USC00011069", 1958), 3, flags="z 0"), id="unknown flag"),
        pytest.param(line("USC00011069", 1958).replace(b"  575  ", b" 5 75  "), id="not a number"),
        pytest.param(b"", id="empty"),
    ],
)
def test_a_damaged_data_file_fails(data: bytes) -> None:
    with pytest.raises(FileError):
        parse_data(data)


@pytest.mark.parametrize(
    "inventory",
    [
        pytest.param(INVENTORY * 2, id="station twice"),
        pytest.param(INVENTORY.replace(b" 31.5833", b" 91.5833"), id="latitude"),
        pytest.param(INVENTORY.replace(b" -86.2667", b"         "), id="no longitude"),
        pytest.param(INVENTORY[:30], id="cut off"),
        pytest.param(b"", id="empty"),
    ],
)
def test_a_damaged_station_list_fails(inventory: bytes) -> None:
    with pytest.raises(FileError):
        parse_inventory(inventory)


def test_ships_give_no_values(make_ghcnm: MakeArchive, tmp_path: Path) -> None:
    ship = "XXXLT207184"
    ship_line = line("USC00011069", 1958).replace(b"USC00011069", ship.encode())
    listed = INVENTORY.splitlines(keepends=True)[0].replace(b"USC00011069", ship.encode())

    report = run(
        out_dir=tmp_path / "out",
        archive=make_ghcnm(data=DATA + ship_line, inventory=INVENTORY + listed),
    )

    observations = pl.read_parquet(tmp_path / "out" / "ghcnm-observations.parquet")
    assert ship not in observations["station"]
    assert observations.height == report["station_years"] == 68
    assert report["excluded"] == {"stations": [ship], "station_years": 1}
    assert report["incomplete_station_years"] == 107 - 68
    assert len(load_excluded_stations()) == 13


def test_prefixes_that_name_no_country() -> None:
    countries = [
        Country("USA", "US", "United States", "US", box(-170, 25, -80, 75)),
        *[
            Country(iso3, iso3[:2], iso3, None, box(100 + i, 0, 100.5 + i, 0.5))
            for i, iso3 in enumerate(sorted(set(_extra().values()) - {"USA"}))
        ],
    ]

    assert source_countries(["XXXLT584589", "USC00011069", "NTM00078988"], countries) == [
        ("XX", None),
        ("US", "USA"),
        ("NT", None),
    ]


def test_data_for_an_unlisted_station_fails(make_ghcnm: MakeArchive, tmp_path: Path) -> None:
    archive = make_ghcnm(inventory=b"".join(INVENTORY.splitlines(keepends=True)[1:]))

    with pytest.raises(RunFailed, match="USC00011069"):
        run(out_dir=tmp_path / "out", archive=archive)
    assert not (tmp_path / "out").exists()


def test_no_complete_year_fails(make_ghcnm: MakeArchive, tmp_path: Path) -> None:
    archive = make_ghcnm(data=line("USW00027516", 2026))

    with pytest.raises(RunFailed, match="no station-year"):
        run(out_dir=tmp_path / "out", archive=archive)


@pytest.mark.parametrize(
    "entries",
    [
        pytest.param([tar_entry("../escape.dat", DATA)], id="path outside"),
        pytest.param([tar_entry(f"./{FOLDER}/{STEM}.dat", DATA)], id="twice"),
        pytest.param(
            [tar_entry("./ghcnm.v4.0.1.20261101/ghcnm.tavg.v4.0.1.20261101.qcf.inv", INVENTORY)],
            id="other version",
        ),
    ],
)
def test_unexpected_members_fail(make_ghcnm: MakeArchive, entries) -> None:
    with pytest.raises(ArchiveError):
        read_archive(make_ghcnm(extra=entries))


def test_the_unadjusted_archive_is_refused(tmp_path: Path) -> None:
    archive = write_archive(
        tmp_path / "qcu.tar.gz",
        [
            tar_entry(f"./{FOLDER}/{STEM.replace('qcf', 'qcu')}.dat", DATA),
            tar_entry(f"./{FOLDER}/{STEM.replace('qcf', 'qcu')}.inv", INVENTORY),
        ],
    )

    with pytest.raises(ArchiveError):
        read_archive(archive)


def test_a_missing_file_or_a_cut_off_archive_fails(make_ghcnm: MakeArchive, tmp_path: Path) -> None:
    only_data = write_archive(tmp_path / "one.tar.gz", [tar_entry(f"./{FOLDER}/{STEM}.dat", DATA)])
    with pytest.raises(ArchiveError, match="no station list"):
        read_archive(only_data)
    archive = make_ghcnm()
    archive.write_bytes(archive.read_bytes()[:-200])
    with pytest.raises(ArchiveError):
        read_archive(archive)


def test_the_common_stages_run_on_these_tables(
    make_ghcnm: MakeArchive,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    # One square for the United States, and somewhere for every ISO code fips.json names.
    countries = [
        Country("USA", "US", "United States", "US", box(-170, 25, -80, 75)),
        *[
            Country(iso3, iso3[:2], iso3, None, box(100 + i, 0, 100.5 + i, 0.5))
            for i, iso3 in enumerate(sorted(set(_extra().values()) - {"USA"}))
        ],
    ]
    monkeypatch.setattr(
        assign_run, "load_countries", lambda cache_dir, offline=False: (countries, [], {})
    )
    out = tmp_path / "out"

    assert main(["ghcnm", "--out", str(out), "--archive", str(make_ghcnm())]) == 0
    assert "GHCN-Monthly 4.0.1.20261202" in capsys.readouterr().out
    assert main(["quality", "--data-dir", str(out), "--source", "ghcnm"]) == 0
    assert main(["assign", "--out", str(out), "--cache-dir", str(tmp_path / "cache")]) == 0
    assert main(["aggregate", "--data-dir", str(out), "--source", "ghcnm"]) == 0

    inventory = pl.read_parquet(out / "stations.parquet")
    assert inventory["country_iso3"].unique().to_list() == ["USA"]
    table = pl.read_parquet(out / "ghcnm-country-yearly.parquet")
    assert table.select("source", "country", "measurement").unique().rows() == [
        ("ghcnm", "USA", "temperature.mean")
    ]
    report = json.loads((out / "ghcnm-country-yearly-report.json").read_text("utf-8"))
    assert report["inputs"]["status"] == "complete"


def test_a_failed_run_says_so(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    broken = tmp_path / "broken.tar.gz"
    broken.write_bytes(b"not an archive")

    assert main(["ghcnm", "--out", str(tmp_path / "out"), "--archive", str(broken)]) == 1
    assert "FAILED" in capsys.readouterr().err
