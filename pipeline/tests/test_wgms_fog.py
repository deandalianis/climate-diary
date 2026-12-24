import csv
import hashlib
import json
from collections.abc import Callable
from datetime import date
from pathlib import Path

import polars as pl
import pytest
from shapely.geometry import box
from wgms_fixture import FOLDER, database_zip

from climate_diary.__main__ import main
from climate_diary.assign.boundaries import Country, write_boundaries
from climate_diary.sources.download import CachedFile, DownloadError
from climate_diary.sources.wgms_fog import BALANCE, GLACIERS, PAGE_URL, REPORT
from climate_diary.sources.wgms_fog import parse as wgms_parse
from climate_diary.sources.wgms_fog import remarks as read
from climate_diary.sources.wgms_fog import run as wgms_run
from climate_diary.sources.wgms_fog.names import display_names, own_name
from climate_diary.sources.wgms_fog.parse import (
    Balance,
    FileError,
    Front,
    Glacier,
    newest_version,
    read_database,
)
from climate_diary.sources.wgms_fog.run import ACCEPTED, RunFailed, run
from climate_diary.sources.wgms_fog.series import leading, stretches

VERSION = "2026-02-10"
URL = f"https://wgms.ch/downloads/DOI-WGMS-FoG-{VERSION}.zip"
COUNTRIES = {
    "AQ": "ATA",
    "CH": "CHE",
    "CN": "CHN",
    "KG": "KGZ",
    "NO": "NOR",
    "PE": "PER",
    "SJ": "SJM",
    "US": "USA",
}
TAKU, RHONE, AUSTDALSBREEN, KRONEBREEN, JOHNSONS, YANAMAREY = 124, 473, 321, 3504, 3366, 226


@pytest.fixture
def data_dir(tmp_path: Path) -> Path:
    folder = tmp_path / "out"
    folder.mkdir()
    write_countries(folder, COUNTRIES)
    return folder


def write_countries(folder: Path, codes: dict[str, str]) -> None:
    path = write_boundaries(
        [
            Country(iso3, iso2, iso3.title(), None, box(i * 10, 0, i * 10 + 5, 5))
            for i, (iso2, iso3) in enumerate(codes.items())
        ],
        folder / "boundaries.geojson",
    )
    report = {"outputs": {path.name: hashlib.sha256(path.read_bytes()).hexdigest()}}
    (folder / "stations-report.json").write_text(json.dumps(report), encoding="utf-8")


def run_zip(data_dir: Path, data: bytes) -> dict:
    file = data_dir.parent / "fog.zip"
    file.write_bytes(data)
    return run(data_dir=data_dir, file=file)


@pytest.fixture
def done(data_dir: Path) -> tuple[Path, dict]:
    return data_dir, run_zip(data_dir, database_zip())


def glacier_row(folder: Path, number: int) -> dict:
    table = pl.read_parquet(folder / GLACIERS)
    return table.row(by_predicate=pl.col("glacier") == number, named=True)


def years_of(folder: Path, number: int) -> dict[int, dict]:
    table = pl.read_parquet(folder / BALANCE).filter(pl.col("glacier") == number)
    return {row["year"]: row for row in table.iter_rows(named=True)}


# The real rows


def test_the_values_are_those_of_the_file(done: tuple[Path, dict]) -> None:
    folder, report = done
    assert (report["version"], report["glaciers"], report["countries"]) == (VERSION, 12, 8)
    assert report["years"] == {"first": 1885, "last": 2025}
    assert report["files"][0]["sha256"] == hashlib.sha256(database_zip()).hexdigest()
    assert VERSION in report["citation"] and "wgms.ch/data_policy" in report["licence"]
    assert report["newer_version_refused"] is None
    assert report["with_gaps"] == 7
    row = years_of(folder, YANAMAREY)[1978]
    assert (row["balance"], row["country"], row["unit"]) == (-1.5, "PER", "m w.e.")
    lines = csv.DictReader((FOLDER / "mass_balance.csv").open(encoding="utf-8"))
    source = {
        (int(line["glacier_id"]), int(line["year"])): (
            float(line["annual_balance"]),
            float(line["annual_balance_unc"]) if line["annual_balance_unc"] else None,
        )
        for line in lines
        if line["annual_balance"]
    }
    table = pl.read_parquet(folder / BALANCE)
    read_back = {
        (g, y): (b, u) for g, y, b, u in table["glacier", "year", "balance", "uncertainty"].rows()
    }
    assert read_back == source and any(u is not None for _, u in source.values())
    for name, checksum in report["outputs"].items():
        assert hashlib.sha256((folder / name).read_bytes()).hexdigest() == checksum
    assert json.loads((folder / REPORT).read_text("utf-8")) == report


def test_a_gap_starts_the_total_again(done: tuple[Path, dict]) -> None:
    folder, _ = done
    rows = years_of(folder, RHONE)
    assert len(rows) == 48 and 1910 not in rows
    first = [row for row in rows.values() if row["stretch"] == 1]
    assert [row["year"] for row in first] == list(range(1885, 1910))
    summed = 0.0
    for row in first:
        summed += row["balance"]
        assert row["total"] == pytest.approx(summed)
    # Each later stretch before the lake formed starts from zero too
    after = [min(r["year"] for r in rows.values() if r["stretch"] == n) for n in (2, 3)]
    for year in after:
        assert rows[year]["total"] in (rows[year]["balance"], None)


def test_a_glacier_that_ends_in_water_has_values_but_no_total(done: tuple[Path, dict]) -> None:
    folder, report = done
    rhone = glacier_row(folder, RHONE)
    assert (rhone["front"], rhone["front_year"], rhone["calving"]) == ("lake", 2023, "not_stated")
    assert (rhone["lead_first_year"], rhone["lead_last_year"]) == (2007, 2025)
    assert rhone["lead_total"] is None and rhone["lead_no_total"] == "ends_in_water"
    recent = years_of(folder, RHONE)[2025]
    assert recent["balance"] is not None and recent["total"] is None
    assert {"glacier": RHONE, "name": "Rhonegletscher", "why": "ends_in_water"} in report[
        "qualifying"
    ]["without_total"]


def test_calving_in_the_values_gives_a_glacier_at_a_lake_its_total(
    done: tuple[Path, dict],
) -> None:
    row = glacier_row(done[0], AUSTDALSBREEN)
    assert (row["front"], row["calving"], row["lead_calving"]) == ("lake", "included", "included")
    assert (row["lead_total_from"], row["lead_no_total"]) == (1988, None)
    balances = [r["balance"] for r in years_of(done[0], AUSTDALSBREEN).values()]
    assert row["lead_total"] == pytest.approx(sum(balances))


@pytest.mark.parametrize("number", [KRONEBREEN, JOHNSONS])
def test_calving_left_out_of_the_values_leaves_no_total(
    done: tuple[Path, dict], number: int
) -> None:
    row = glacier_row(done[0], number)
    assert row["calving"] == "left_out"
    assert (row["lead_total"], row["lead_no_total"]) == (None, "calving_left_out")


def test_a_total_starts_once_the_glacier_ends_on_land(done: tuple[Path, dict]) -> None:
    row, rows = glacier_row(done[0], TAKU), years_of(done[0], TAKU)
    assert (row["front"], row["front_year"], row["front_year_uncertainty"]) == ("land", 1948, 0)
    assert (row["lead_first_year"], row["lead_total_from"]) == (1946, 1949)
    assert rows[1948]["total"] is None and rows[1948]["no_total"] == "ends_in_water"
    assert rows[1948]["total_from"] is None
    assert rows[1949]["total"] == rows[1949]["balance"] and rows[1949]["no_total"] is None
    assert row["lead_total"] == pytest.approx(
        sum(r["balance"] for y, r in rows.items() if y >= 1949)
    )


def test_statuses_and_methods(done: tuple[Path, dict]) -> None:
    folder, report = done
    rows = years_of(folder, AUSTDALSBREEN)
    assert [rows[year]["status"] for year in (2023, 2024, 2025)] == [
        "reported",
        "reported",
        "preliminary",
    ]
    assert [rows[year]["total_open"] for year in (2024, 2025)] == [False, True]
    assert years_of(folder, RHONE)[2025]["status"] == "recent"
    assert {y for y, r in years_of(folder, YANAMAREY).items() if r["method"] == "spread"} == set(
        range(1978, 1989)
    )
    assert report["methods"] == {"spread": 11}
    assert report["statuses"]["preliminary"] == sum(
        len(years) for entry in report["remarks"]["status"] for years in entry["years"].values()
    )


def test_names_and_parents(done: tuple[Path, dict]) -> None:
    folder, _ = done
    names = {number: glacier_row(folder, number)["name"] for number in (76, 156, 805, 813, 853)}
    assert names == {
        76: "Columbia Glacier (WGMS 76)",
        156: "Columbia Glacier (WGMS 156)",
        805: "Sary Tor Glacier",
        813: "Kara-Batkak Glacier",
        853: "Urumqi Glacier No. 1",
    }
    branch = glacier_row(folder, 1511)
    assert (branch["parent"], branch["parent_name"]) == (853, "Urumqi Glacier No. 1")


def test_a_glacier_of_an_unknown_country_is_listed_and_left_out(data_dir: Path) -> None:
    write_countries(data_dir, {k: v for k, v in COUNTRIES.items() if k != "SJ"})
    report = run_zip(data_dir, database_zip())
    assert report["not_in_boundaries"] == [
        {"glacier": KRONEBREEN, "name": "Kronebreen", "country": "SJ"}
    ]
    assert KRONEBREEN not in pl.read_parquet(data_dir / GLACIERS)["glacier"]
    assert KRONEBREEN not in pl.read_parquet(data_dir / BALANCE)["glacier"]


# Stretches and totals


def rows_of(years: list[int], remarks: str = "", balance: float = -0.5) -> list[Balance]:
    return [Balance(1, year, balance, None, remarks) for year in years]


SPREAD = "Multi-annual observation (-1000 mm w.e.) evenly distributed to corresponding years."


def test_ten_years_in_a_row_qualify_and_the_latest_such_stretch_leads() -> None:
    def lead(years: list[int]) -> int | None:
        return leading(stretches(rows_of(years), 2026, "", []))

    assert lead(list(range(2000, 2009))) is None
    assert lead(list(range(2000, 2010))) == 0
    assert lead([*range(1990, 1995), *range(2000, 2005)]) is None  # ten, but not in a row
    assert lead([*range(1900, 1950), *range(1960, 1970), *range(2000, 2005)]) == 1


def test_spread_years_do_not_count_towards_the_ten() -> None:
    years = rows_of(list(range(2000, 2009))) + rows_of([2009], SPREAD)
    assert leading(stretches(years, 2026, "", [])) is None
    years = rows_of([1999]) + years
    found = stretches(years, 2026, "", [])
    assert leading(found) == 0
    assert found[0].total == pytest.approx(-0.5 * 11)  # they are in the total


def test_a_total_says_what_is_known_of_calving_in_its_years() -> None:
    said = "Mass balance includes estimates for frontal calving."
    (part,) = stretches(rows_of([2001, 2002], said) + rows_of([2003]), 2026, "", [])
    assert [year.total_calving for year in part.years] == ["included", "included", "not_stated"]
    assert part.calving == "not_stated" and part.total == -1.5


def front(day: str, kind: str, days: float = 0) -> Front:
    return Front(date.fromisoformat(day), days, kind)


@pytest.mark.parametrize(
    ("fronts", "total_from", "why"),
    [
        ([], 2000, None),
        ([front("1990-01-01", "land")], 2000, None),
        ([front("1990-01-01", "cliff")], 2000, None),
        ([front("1990-01-01", "marine")], None, "ends_in_water"),
        ([front("2015-01-01", "shelf")], None, "ends_in_water"),  # and before, for all we know
        ([front("1990-01-01", "land"), front("2005-01-01", "lake")], None, "ends_in_water"),
        ([front("1990-01-01", "land"), front("2010-01-01", "lake")], 2000, None),
        ([front("1990-01-01", "lake"), front("1999-07-01", "land")], 2000, None),
        ([front("1990-01-01", "lake"), front("2003-07-01", "land")], 2004, None),
        # The day is the middle of a range: it may have been in water until its end
        ([front("1990-01-01", "lake"), front("2003-07-01", "land", 800)], 2006, None),
        ([front("1990-01-01", "lake"), front("2009-07-01", "land")], None, "ends_in_water"),
    ],
)
def test_when_a_total_is_given_by_the_front(
    fronts: list[Front], total_from: int | None, why: str | None
) -> None:
    (part,) = stretches(rows_of(list(range(2000, 2010))), 2026, "", fronts)
    assert (part.total_from, part.no_total) == (total_from, why)
    expected = None if total_from is None else -0.5 * (2010 - total_from)
    assert part.total == expected


# Remarks, as the source words them


@pytest.mark.parametrize(
    ("remark", "reading"),
    [
        ("Homogenized | [flag] SUMMER_BALANCE/ANNUAL_BALANCE: Include calving", "included"),
        ("[flag] SUMMER_BALANCE/ANNUAL_BALANCE: Include -120 mm from calving", "included"),
        ("[flag] summer_balance/annual_balance: Includes 0.1 m w.e. calving", "included"),
        ("Mass balance includes estimates for frontal calving.", "included"),
        ("Includes only surface mass balance. Calving flux is excluded (and so on)", "left_out"),
        ("Ba + calving: -1220 mm w.e.", "left_out"),
        ("Net + calving = -420 mm w.e.", "left_out"),
        ("Balances exclude calving", "left_out"),
        ("Reported mass balance does not include calving", "left_out"),
        ("*_BALANCE: Excludes calving", "left_out"),
        ("annual_balance: Ignores mass loss from calving at coastal cliffs", "left_out"),
        ("calving", "not_stated"),
        ("Glacier influenced by dry calving.", "not_stated"),
        ("Frontal break-off of ice attributed to two lowermost elev. bands", "not_stated"),
        ("annual_balance: -1.48 m including nonsurface mass loss", "not_stated"),
        ("Area excludes the tongue | calving", "not_stated"),  # two remarks
        ("", "not_stated"),
    ],
)
def test_calving_is_read_only_where_it_is_said(remark: str, reading: str) -> None:
    assert read.calving(remark) == reading


@pytest.mark.parametrize(
    ("remark", "method"),
    [
        (SPREAD, "spread"),
        ("[flag] annual_balance: Half of two-year balance (-0.658 m w.e.)", "spread"),
        ("[flag] ANNUAL_BALANCE: Half of the total balance 2019-2021", "spread"),
        ("[flag] annual_balance: Half of 2019\N{EN DASH}2021 balance.", "spread"),
        ("D.O. Burgess: average value inferred from measurements over two years", "spread"),
        ("inferred average balance of the measurements taken in 1975 and 1980.", "spread"),
        ("2011-12 Ba was obtained from the 2010-12 mass balance (Ba(2010-12) =", "spread"),
        ("Estimated from geodetic mass balance measured between 2023-04-18 and", "spread"),
        ("were estimated using the two-year balance [-1160 mm w.e.] and", "spread"),
        ("annual balance = reconstructed | Bs calculated", "reconstructed"),
        ("annual balance and winter balance = reconstructed", "reconstructed"),
        ("winter balance and annual balance = reconstructed", "reconstructed"),
        ("winter balance = reconstructed", None),
        ("Glacier-averaged balance - based on spring observations", None),
    ],
)
def test_how_a_value_was_made_is_read_from_fixed_words(remark: str, method: str | None) -> None:
    assert read.method(remark) == method


def test_preliminary_remarks() -> None:
    assert read.is_preliminary("[flag] Preliminary results")
    assert read.is_preliminary("provisional value")
    assert not read.is_preliminary("Final, no longer to be improved")


def test_the_report_lists_the_remarks_behind_each_reading(done: tuple[Path, dict]) -> None:
    calving = done[1]["remarks"]["calving"]
    assert {entry["read_as"] for entry in calving} == {"included", "left_out", "not_stated"}
    excluded = next(e for e in calving if e["remark"].startswith("Balances exclude calving"))
    assert excluded["years"] == {str(KRONEBREEN): [2019, 2020]}
    assert done[1]["remarks"]["calving_of_glaciers"][0]["glacier"] == JOHNSONS


# Names


def glacier(short: str, *full: str, number: int = 1, iso2: str = "AT") -> Glacier:
    return Glacier(number, iso2, short, full, 47.0, 11.0, None, "")


@pytest.mark.parametrize(
    ("short", "full", "name"),
    [
        ("HOCHJOCH F.", ("Hochjochferner", "Hochjoch Ferner"), "Hochjoch Ferner"),
        ("GRAAFJELLSBREA", ("Gråfjellsbreen", "Gråfjellsbrea"), "Gråfjellsbrea"),
        ("HOCHKOENIG", ("Übergossene Alm", "Hochköniggletscher"), "Hochköniggletscher"),
        ("KAINDY (AKSHIYRAK)", ("Koyandy Glacier", "Kaindy Glacier"), "Kaindy Glacier"),
        ("SEDOV", ("Ледник Кирова", "Kirov Glacier"), "Kirov Glacier"),  # noqa: RUF001
        ("NO NAME", (), "NO NAME"),
        ("NAME", ("Ледник",), "NAME"),  # noqa: RUF001
    ],
)
def test_the_name_a_glacier_is_shown_by(short: str, full: tuple[str, ...], name: str) -> None:
    assert own_name(glacier(short, *full)) == name


def test_only_glaciers_of_one_country_need_their_number() -> None:
    same = {
        1: glacier("LEWIS", "Lewis Glacier", number=1, iso2="US"),
        2: glacier("LEWIS (WA)", "Lewis Glacier", number=2, iso2="US"),
        3: glacier("LEWIS", "Lewis Glacier", number=3, iso2="KE"),
    }
    assert display_names(same) == {
        1: "Lewis Glacier (WGMS 1)",
        2: "Lewis Glacier (WGMS 2)",
        3: "Lewis Glacier",
    }


# Broken files


def swapped(old: str, new: str) -> Callable[[str], str]:
    return lambda text: text.replace(old, new, 1)


def balance_line(**fields: str) -> Callable[[str], str]:
    row = {"country": "PE", "glacier_name": "YANAMAREY", "glacier_id": "226", "year": "1950"}
    row |= {"annual_balance": "-0.1", "annual_balance_unc": "", "remarks": ""} | fields
    return lambda text: text + ",".join(row.values()) + "\n"


BROKEN = {
    "no balances": ({"mass_balance": None}, "no such file"),
    "terms": ({"package": swapped("Open access", "No access")}, "terms of use changed"),
    "unit": ({"package": swapped('"units": "m w.e."', '"units": "mm w.e."')}, "not 'm w.e.'"),
    "column": ({"package": swapped('"annual_balance"', '"balance"')}, "no column annual_balance"),
    "header": ({"mass_balance": swapped("annual_balance,", "balance,")}, "does not parse"),
    "citation": ({"package": swapped("https://doi.org/10.5904/wgms-fog-2026", "x")}, "citation"),
    "twice": ({"mass_balance": balance_line(year="1978")}, "1978 is there twice"),
    "text": ({"mass_balance": balance_line(annual_balance="n/a")}, "not a number"),
    "nan": ({"mass_balance": balance_line(annual_balance="nan")}, "not between"),
    "millimetres": ({"mass_balance": balance_line(annual_balance="-1500")}, "not between"),
    "year": ({"mass_balance": balance_line(year="2027")}, "not between 1500 and 2026"),
    "no glacier": ({"mass_balance": balance_line(glacier_id="")}, "not a number"),
    "unknown glacier": ({"mass_balance": balance_line(glacier_id="9")}, "glacier 9 has a balance"),
    "uncertainty": ({"mass_balance": balance_line(annual_balance_unc="-1")}, "uncertainty"),
    "front": ({"state": swapped(",marine", ",volcano")}, "volcano"),
    "date": ({"state": swapped("1947-07-02", "1947")}, "front of '1947'"),
    "place": ({"glacier": swapped("46.619999", "146.619999")}, "latitude of glacier 473"),
}


@pytest.mark.parametrize("case", BROKEN)
def test_a_broken_file_stops_the_run_and_writes_nothing(data_dir: Path, case: str) -> None:
    changes, message = BROKEN[case]
    with pytest.raises(RunFailed, match=message):
        run_zip(data_dir, database_zip(**changes))
    assert not list(data_dir.glob("*wgms*"))


@pytest.mark.parametrize("damage", [b"not a zip", b""])
def test_what_is_no_zip_is_refused(damage: bytes) -> None:
    with pytest.raises(FileError, match="not a readable zip"):
        read_database(damage)


def test_a_zip_with_a_wrong_offset_is_refused() -> None:
    data = bytearray(database_zip())
    end = data.rfind(b"PK\x05\x06")
    data[end + 16 : end + 20] = (2**32 - 2).to_bytes(4, "little")  # of the list of members
    with pytest.raises(FileError, match="not a readable zip"):
        read_database(bytes(data))


def test_a_description_nested_too_deep_is_refused() -> None:
    with pytest.raises(FileError, match="unexpected layout"):
        read_database(database_zip(package=lambda _: "[" * 200_000))


def test_fronts_are_put_in_order_and_need_a_glacier() -> None:
    def turned(text: str) -> str:
        head, *rows = text.splitlines()
        return "\n".join([head, "AQ,,,9,2001-01-01,0,marine", *reversed(rows)]) + "\n"

    assert read_database(database_zip(state=turned)).fronts == read_database(database_zip()).fronts


def test_a_damaged_member_is_refused() -> None:
    data = bytearray(database_zip())
    start = data.find(b"data/mass_balance.csv") + 400
    data[start : start + 40] = bytes(40)
    with pytest.raises(FileError, match="not a readable zip"):
        read_database(bytes(data))


def test_a_member_too_large_to_read_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(wgms_parse.MEMBERS, "data/state.csv", 100)
    with pytest.raises(FileError, match=r"state\.csv is larger than 100 bytes"):
        read_database(database_zip())


def test_the_zip_must_hold_the_version_asked_for() -> None:
    assert read_database(database_zip(), VERSION).version == VERSION
    with pytest.raises(FileError, match="holds 2026-02-10"):
        read_database(database_zip(), "2027-02")


# The newest version


def page(current: str, *linked: str) -> bytes:
    links = "".join(
        f'<p>10.5904/wgms-fog-{v} <a href="https://wgms.ch/downloads/DOI-WGMS-FoG-{v}.zip">zip</a>'
        for v in linked
    )
    return f'<a href="https://doi.org/10.5904/wgms-fog-{current}">DOI</a>{links}'.encode()


def test_the_newest_version_is_the_current_one_of_the_page() -> None:
    assert newest_version(page(VERSION, VERSION, "2025-02b", "2025-02", "2024-01")) == (
        VERSION,
        URL,
    )
    assert newest_version(page("2025-02b", "2025-02b", "2025-02"))[0] == "2025-02b"


@pytest.mark.parametrize(
    ("text", "message"),
    [
        (b"<html>Moved</html>", "names no database version"),
        (page(VERSION), "links no zip"),
        (page(VERSION, "2025-02"), "links no zip of its current version"),
        (page("2025-02", VERSION, "2025-02"), "but links 2026-02-10"),
    ],
)
def test_a_page_without_a_clear_newest_version_is_refused(text: bytes, message: str) -> None:
    with pytest.raises(FileError, match=message):
        newest_version(text)


class Wgms:
    """Stands in for the site of WGMS: what it serves, and what was asked of it."""

    def __init__(self) -> None:
        self.files = {PAGE_URL: page(VERSION, VERSION), URL: database_zip()}
        self.downloads: list[str] = []
        self.options: dict[str, dict] = {}

    def fetch(self, url: str, cache_dir: Path, name: str, **options: object) -> CachedFile:
        self.options[url] = options
        if url not in self.files:
            raise DownloadError(f"{url}: HTTP 404")
        cache_dir.mkdir(parents=True, exist_ok=True)
        data, path = self.files[url], cache_dir / name
        checksum = hashlib.sha256(data).hexdigest()
        described = path.with_name(f"{name}.json")
        if path.exists() and described.exists():
            known = json.loads(described.read_text("utf-8"))
            if known["url"] == url and known["sha256"] == checksum:
                return CachedFile(path=path, **known)
        self.downloads.append(url)
        path.write_bytes(data)
        info = CachedFile(
            path=path,
            url=url,
            etag='"1"',
            last_modified="Tue, 10 Feb 2026 09:00:00 GMT",
            size=len(data),
            sha256=checksum,
            downloaded_at="2026-12-24T00:00:00+00:00",
            changed=True,
        )
        described.write_text(json.dumps(info.metadata()), encoding="utf-8")
        return info


@pytest.fixture
def wgms(monkeypatch: pytest.MonkeyPatch) -> Wgms:
    site = Wgms()
    monkeypatch.setattr(wgms_run, "fetch_file", site.fetch)
    return site


def test_the_zip_is_downloaded_only_when_it_changed(
    data_dir: Path, tmp_path: Path, wgms: Wgms
) -> None:
    cache = tmp_path / "cache"
    first = run(data_dir=data_dir, cache_dir=cache)
    assert first["files"][0]["url"] == URL and first["files"][0]["changed"] is True
    second = run(data_dir=data_dir, cache_dir=cache)
    assert second["files"][0]["changed"] is False
    assert wgms.downloads.count(URL) == 1
    assert wgms.options[URL] == {"max_bytes": wgms_run.MAX_ZIP_BYTES}  # asked for a change only
    assert wgms.options[PAGE_URL]["conditional"] is False
    assert run(data_dir=data_dir, cache_dir=cache, offline=True)["version"] == VERSION
    assert sorted(p.name for p in cache.glob("*.zip*")) == [ACCEPTED, f"{ACCEPTED}.json"]


def newer(wgms: Wgms, data: bytes | None) -> None:
    """A version of 2027 on the page; `data` is its zip, None for one that is not there."""
    wgms.files[PAGE_URL] = page("2027-02-09", "2027-02-09", VERSION)
    if data is not None:
        wgms.files[URL.replace(VERSION, "2027-02-09")] = data


def cut() -> bytes:
    """A zip of 2027 whose table of balances ends early, at the end of a row."""

    def first_rows(text: str) -> str:
        return "".join(text.splitlines(keepends=True)[:180])

    return database_zip(
        package=lambda text: text.replace(VERSION, "2027-02-09"), mass_balance=first_rows
    )


def test_a_good_new_version_takes_the_place_of_the_old(
    data_dir: Path, tmp_path: Path, wgms: Wgms
) -> None:
    run(data_dir=data_dir, cache_dir=tmp_path / "cache")
    newer(wgms, database_zip(package=lambda text: text.replace(VERSION, "2027-02-09")))
    report = run(data_dir=data_dir, cache_dir=tmp_path / "cache")
    assert (report["version"], report["newer_version_refused"]) == ("2027-02-09", None)
    assert years_of(data_dir, RHONE)[2025]["status"] == "reported"  # no longer the newest
    assert run(data_dir=data_dir, cache_dir=tmp_path / "cache", offline=True)["version"] == (
        "2027-02-09"
    )


@pytest.mark.parametrize("what", ["page gone", "page changed", "zip gone", "zip broken", "zip cut"])
def test_a_new_version_that_cannot_be_used_leaves_the_last_good_one(
    data_dir: Path, tmp_path: Path, wgms: Wgms, what: str, monkeypatch, capsys
) -> None:
    monkeypatch.delenv("GITHUB_ACTIONS", raising=False)  # where the warning is worded otherwise
    cache = tmp_path / "cache"
    before = run(data_dir=data_dir, cache_dir=cache)
    if what == "page gone":
        del wgms.files[PAGE_URL]
    elif what == "page changed":
        wgms.files[PAGE_URL] = b"<html></html>"
    elif what == "zip cut":  # readable, but most glaciers are gone
        newer(wgms, cut())
    else:
        newer(wgms, None if what == "zip gone" else database_zip())  # holds the old version
    args = ["wgms-fog", "--data-dir", str(data_dir), "--cache-dir", str(cache)]
    assert main(args) == 0
    assert (
        "WARNING: the newest WGMS version was not used, but 2026-02-10" in capsys.readouterr().out
    )
    report = json.loads((data_dir / REPORT).read_text("utf-8"))
    assert report["version"] == VERSION and report["newer_version_refused"]
    assert report["outputs"] == before["outputs"]
    assert not (cache / wgms_run.CANDIDATE).exists()


def test_a_warning_is_shown_on_the_workflow_run(
    data_dir: Path, tmp_path: Path, wgms: Wgms, monkeypatch, capsys
) -> None:
    run(data_dir=data_dir, cache_dir=tmp_path / "cache")
    del wgms.files[PAGE_URL]
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    main(["wgms-fog", "--data-dir", str(data_dir), "--cache-dir", str(tmp_path / "cache")])
    assert "\n::warning::the newest WGMS version" in capsys.readouterr().out


def live_manifest(folder: Path, url: str = URL, *, by_file: bool = False) -> Path:
    """The manifest of a release made from the zip at `url`, or from a local copy of it."""
    path = folder / "manifest.json"
    version = url.removesuffix(".zip").split("FoG-")[1]
    source = {
        "id": "wgms_fog",
        "files": [{"name": "x.zip", "url": None if by_file else url}],
        "citation": f"WGMS: FoG Database. https://doi.org/10.5904/wgms-fog-{version}.",
    }
    path.write_text(json.dumps({"sources": [source]}), "utf-8")
    return path


def test_without_a_cache_the_version_of_the_live_release_is_the_last_good_one(
    data_dir: Path, tmp_path: Path, wgms: Wgms
) -> None:
    wgms.files[PAGE_URL] = b"<html></html>"
    report = run(data_dir=data_dir, cache_dir=tmp_path / "cache", previous=live_manifest(tmp_path))
    assert report["version"] == VERSION and "names no database" in report["newer_version_refused"]


NEXT = URL.replace(VERSION, "2027-02-09")


def live_release(folder: Path, url: str, *, count: int, last_year: int) -> Path:
    """The manifest of a live release with `count` glaciers up to `last_year`."""
    (folder / "glaciers").mkdir(parents=True)
    glacier = {"first_year": last_year - 9, "balance": [-0.5] * 10}
    document = json.dumps({"glaciers": [glacier] * count})
    (folder / "glaciers" / "BIG.json").write_text(document, "utf-8")
    return live_manifest(folder, url)


@pytest.mark.parametrize(
    ("count", "last_year", "why"),
    [
        (11, 2025, "glaciers with enough years, the live release 11"),
        (1, 2026, "ends in 2025, the live release in 2026"),
    ],
)
def test_a_first_version_is_compared_with_the_live_release(
    data_dir: Path, tmp_path: Path, wgms: Wgms, count: int, last_year: int, why: str
) -> None:
    live = live_release(tmp_path / "live", URL, count=count, last_year=last_year)
    newer(wgms, cut())
    if last_year == 2026:  # then the version of the live release falls short too
        with pytest.raises(RunFailed, match=why):
            run(data_dir=data_dir, cache_dir=tmp_path / "cache", previous=live)
        return
    report = run(data_dir=data_dir, cache_dir=tmp_path / "cache", previous=live)
    assert report["version"] == VERSION and why in report["newer_version_refused"]


@pytest.mark.parametrize("page_there", [True, False])
@pytest.mark.parametrize("by_file", [True, False])
def test_a_drop_a_person_published_is_not_held_up_by_the_cached_version(
    data_dir: Path, tmp_path: Path, wgms: Wgms, by_file: bool, page_there: bool
) -> None:
    cache = tmp_path / "cache"
    run(data_dir=data_dir, cache_dir=cache)
    newer(wgms, cut())
    assert run(data_dir=data_dir, cache_dir=cache)["version"] == VERSION
    shown = run_zip(data_dir, cut())["qualifying"]["glaciers"]
    live = live_release(tmp_path / "live", NEXT, count=shown, last_year=2025)
    if by_file:  # a run with --file leaves no address in the manifest
        live_manifest(live.parent, NEXT, by_file=True)
    if not page_there:
        del wgms.files[PAGE_URL]
    report = run(data_dir=data_dir, cache_dir=cache, previous=live)
    assert report["version"] == "2027-02-09"
    assert (report["newer_version_refused"] is None) == page_there


def test_a_version_older_than_the_live_release_is_not_used(
    data_dir: Path, tmp_path: Path, wgms: Wgms
) -> None:
    cache = tmp_path / "cache"
    run(data_dir=data_dir, cache_dir=cache)
    newer(wgms, database_zip(package=lambda text: text.replace(VERSION, "2027-02-09")))
    wgms.files[PAGE_URL] = b"<html></html>"
    live = live_manifest(tmp_path, NEXT)
    assert run(data_dir=data_dir, cache_dir=cache, previous=live)["version"] == "2027-02-09"


def test_a_version_without_a_glacier_of_the_site_is_not_accepted(
    data_dir: Path, tmp_path: Path, wgms: Wgms
) -> None:
    cache = tmp_path / "cache"
    run(data_dir=data_dir, cache_dir=cache)
    write_countries(data_dir, {"FR": "FRA"})
    with pytest.raises(RunFailed, match="no glacier with enough years"):
        run(data_dir=data_dir, cache_dir=cache)
    assert (cache / ACCEPTED).exists()


def test_without_any_good_version_the_run_fails(
    data_dir: Path, tmp_path: Path, wgms: Wgms, capsys: pytest.CaptureFixture[str]
) -> None:
    wgms.files[PAGE_URL] = b"<html></html>"
    empty = tmp_path / "live.json"
    empty.write_text('{"sources": []}', "utf-8")
    for previous, message in (
        (None, "holds no accepted version"),
        (empty, "has no glaciers"),
    ):
        with pytest.raises(RunFailed, match=message):
            run(data_dir=data_dir, cache_dir=tmp_path / "cache", previous=previous)
    args = ["wgms-fog", "--data-dir", str(data_dir), "--cache-dir", str(tmp_path / "cache")]
    assert main(args) == 1
    assert "Nothing was written" in capsys.readouterr().err
    assert not list(data_dir.glob("*wgms*"))


def test_the_assign_outputs_are_needed(tmp_path: Path) -> None:
    file = tmp_path / "fog.zip"
    file.write_bytes(database_zip())
    with pytest.raises(RunFailed, match="run `climate-diary assign`"):
        run(data_dir=tmp_path, file=file)
