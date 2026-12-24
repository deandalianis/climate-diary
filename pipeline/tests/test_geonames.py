"""The town list from GeoNames: its names, heights and places left out."""

import json
import lzma
import zipfile
from pathlib import Path

import pytest

from climate_diary.sources.download import CachedFile
from climate_diary.sources.geonames import run as geonames

COUNTRY_INFO = "# ISO\tISO3\n" + "\t".join(["GR", "GRC", *["x"] * 13, "el-GR,en,fr", "1", "", ""])


def town(id: str, name: str, *, feature="PPL", elevation="", surface="10", region="ESYE31") -> str:
    row = [id, name, name, "", "37.98", "23.73", "P", feature, "GR", "", region, "", "", ""]
    return "\t".join([*row, "1000", elevation, surface, "Europe/Athens", "2026-01-01"])


def other(id: str, language: str, name: str, *, preferred="", colloquial="", historic="") -> str:
    return "\t".join(["1", id, language, name, preferred, "", colloquial, historic, "", ""])


@pytest.fixture
def files(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> dict[str, Path]:
    monkeypatch.setattr(geonames, "MIN_TOWNS", 1)
    towns = [
        town("30", "Athens", surface="70"),
        town("4", "Port", surface="-9999"),
        town("5", "Quay", surface="-9999", elevation="3"),
        town("6", "Ruin", feature="PPLH"),
        town("7", "Nowhere", region=""),
    ]
    names = [
        other("30", "el", "Athína"),
        other("30", "el", "Αθήνα", preferred="1"),
        other("30", "el", "ΑΘΗΝΑ"),
        other("30", "fr", "Athènes"),
        other("30", "en", "athens"),
        other("30", "de", "Athen"),
        other("30", "", "Atenas"),
        other("30", "fr", "Cité de la Chouette", colloquial="1"),
        other("30", "el", "Κεκροπία", historic="1"),
        other("99", "el", "Αλλού"),
    ]
    for name, lines in ((geonames.TOWNS, towns), (geonames.NAMES, names)):
        with zipfile.ZipFile(tmp_path / name, "w") as archive:
            archive.writestr(name.replace(".zip", ".txt"), "\n".join(lines) + "\n")
    (tmp_path / geonames.REGIONS).write_text("GR.ESYE31\tAttica\tAttica\t1\n", "utf-8")
    (tmp_path / geonames.COUNTRIES).write_text(COUNTRY_INFO + "\n", "utf-8")
    return {name: tmp_path / name for name in geonames.FILES}


def rows(files: dict[str, Path]) -> dict[str, dict[str, str]]:
    listed = geonames.snapshot(files)
    return {row[1]: dict(zip(geonames.COLUMNS, row, strict=True)) for row in listed}


def test_names_in_the_languages_of_the_site_and_the_country_the_preferred_first(files) -> None:
    """Not German, untagged, colloquial or historic ones, nor any a search cannot tell apart."""
    assert rows(files)["Athens"]["other_names"] == "el:Αθήνα|el:Athína|fr:Athènes"


def test_a_town_the_height_model_calls_sea_is_at_sea_level(files) -> None:
    found = rows(files)
    assert [found[name]["height"] for name in ("Athens", "Port", "Quay")] == ["70", "0", "3"]


def test_places_no_longer_there_are_left_out_and_the_rest_sorted_by_id(files) -> None:
    assert list(rows(files)) == ["Port", "Quay", "Nowhere", "Athens"]
    assert [row["region"] for row in rows(files).values()] == ["Attica", "Attica", "", "Attica"]


@pytest.mark.parametrize(
    ("name", "typed"),
    [
        ("Αθήνα", "ΑΘΗΝΑ"),
        ("Βόλος", "βολοσ"),
        ("Saint-Étienne", "saint etienne"),
        ("L’Haÿ-les-Roses", "l'hay les roses"),
        ("Diyarbakır", "diyarbakir"),
        ("İzmir", "izmir"),
        ("Płock", "plock"),
        ("Gießen", "giessen"),
        ("Tromsø", "tromso"),
    ],
)
def test_a_name_is_found_as_a_plain_keyboard_types_it(name: str, typed: str) -> None:
    assert geonames.fold(name) == geonames.fold(typed)


def test_a_list_far_too_short_is_refused(files, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(geonames, "MIN_TOWNS", 100)
    with pytest.raises(geonames.RunFailed, match="fewer than 100"):
        geonames.snapshot(files)


def test_run_writes_the_snapshot_and_where_it_came_from(
    files, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    def cached(cache: Path, name: str) -> CachedFile:
        date = "Wed, 23 Dec 2026 02:57:47 GMT"
        return CachedFile(files[name], f"https://x/{name}", None, date, 1, "a" * 64, "now")

    monkeypatch.setattr(geonames, "cached_file", cached)
    out = tmp_path / "out"
    out.mkdir()
    geonames.run(out, offline=True)
    text = lzma.decompress((out / "towns.tsv.xz").read_bytes()).decode("utf-8")
    assert text.splitlines()[0].split("\t") == list(geonames.COLUMNS)
    report = json.loads((out / "towns.json").read_text("utf-8"))
    assert report["towns"] == 4
    assert [entry["file"] for entry in report["files"]] == list(geonames.FILES)
