import gzip
import tarfile
from collections.abc import Callable
from pathlib import Path

import pytest
from conftest import GSOY_STATIONS, gsoy_fixture, tar_entry, write_archive

from climate_diary.sources.gsoy.archive import ArchiveError, read_entries

MakeArchive = Callable[..., Path]


def test_reads_every_station_file_in_memory(make_archive: MakeArchive, tmp_path: Path) -> None:
    path = make_archive()
    before = set(tmp_path.iterdir())
    entries = list(read_entries(path))
    assert [entry.name for entry in entries] == [f"{s}.csv" for s in GSOY_STATIONS]
    assert all(entry.error is None for entry in entries)
    assert entries[0].data == gsoy_fixture(GSOY_STATIONS[0])
    assert set(tmp_path.iterdir()) == before  # nothing extracted to disk


def test_station_ids_with_hyphens_and_lower_case_are_read(make_archive: MakeArchive) -> None:
    # Real GHCN IDs in the archive: BR00A6-0010.csv (1,375 files), US10box_001.csv and more.
    data = gsoy_fixture("USC00506672").replace(b"USC00506672", b"BR00A6-0010")
    other = gsoy_fixture("USC00506672").replace(b"USC00506672", b"US10box_001")
    extra = [tar_entry("BR00A6-0010.csv", data), tar_entry("US10box_001.csv", other)]
    entries = list(read_entries(make_archive(extra=extra)))
    assert all(entry.error is None for entry in entries)
    assert {"BR00A6-0010.csv", "US10box_001.csv"} <= {entry.name for entry in entries}


@pytest.mark.parametrize(
    ("member", "reason"),
    [
        (tar_entry("readme.txt", b"not a station"), "station file"),
        (tar_entry("USC00506672.CSV", b"x"), "station file"),
        (tar_entry("USC0050667.csv", b"x"), "station file"),
        (tar_entry("-SC00506672.csv", b"x"), "station file"),
        (tar_entry("USC00506672.csv.txt", b"x"), "station file"),
        (tar_entry("../USC00506673.csv", b"x"), "station file"),
        (tar_entry("/tmp/USC00506673.csv", b"x"), "station file"),
        (tar_entry("data/USC00506673.csv", b"x"), "station file"),
        (
            tar_entry("USC00506673.csv", type=tarfile.SYMTYPE, linkname="/etc/passwd"),
            "regular file",
        ),
        (
            tar_entry("USC00506673.csv", type=tarfile.LNKTYPE, linkname="USW00012979.csv"),
            "regular file",
        ),
        (tar_entry("USC00506673.csv", type=tarfile.DIRTYPE, mode=0o755), "regular file"),
        (tar_entry("USC00506673.csv", type=tarfile.FIFOTYPE), "regular file"),
        (tar_entry("USW00012979.csv", gsoy_fixture("USW00012979")), "more than once"),
    ],
    ids=[
        "non-csv",
        "upper-case-extension",
        "ten-characters",
        "leading-hyphen",
        "double-extension",
        "parent-path",
        "absolute-path",
        "folder",
        "symlink",
        "hardlink",
        "directory",
        "fifo",
        "duplicate",
    ],
)
def test_unsafe_or_unexpected_entries_are_rejected(
    make_archive: MakeArchive, member: tuple[tarfile.TarInfo, bytes], reason: str
) -> None:
    entries = list(read_entries(make_archive(extra=[member])))
    rejected = [entry for entry in entries if entry.error is not None]
    assert len(rejected) == 1
    assert rejected[0].data is None
    assert reason in rejected[0].error
    assert rejected[0].name == member[0].name
    assert len(entries) == len(GSOY_STATIONS) + 1


def test_oversized_entry_is_rejected_without_reading_it(make_archive: MakeArchive) -> None:
    big = tar_entry("USC00999999.csv", b"x" * 12_000)
    entries = list(read_entries(make_archive(extra=[big]), max_entry_bytes=11_000))
    rejected = [entry for entry in entries if entry.error is not None]
    assert [entry.name for entry in rejected] == ["USC00999999.csv"]
    assert "bytes" in rejected[0].error
    # Entries after an oversized one are still read.
    assert len(entries) == len(GSOY_STATIONS) + 1


def test_decompressed_size_limit_stops_the_run(make_archive: MakeArchive) -> None:
    with pytest.raises(ArchiveError, match="decompress"):
        list(read_entries(make_archive(), max_total_bytes=20_000))


def test_truncated_archive_fails(make_archive: MakeArchive, tmp_path: Path) -> None:
    data = make_archive().read_bytes()
    truncated = tmp_path / "truncated.tar.gz"
    truncated.write_bytes(data[: len(data) // 2])
    with pytest.raises(ArchiveError):
        list(read_entries(truncated))


def test_corrupted_archive_fails(make_archive: MakeArchive, tmp_path: Path) -> None:
    data = bytearray(make_archive().read_bytes())
    data[len(data) // 2] ^= 0xFF
    corrupted = tmp_path / "corrupted.tar.gz"
    corrupted.write_bytes(bytes(data))
    with pytest.raises(ArchiveError):
        list(read_entries(corrupted))


def test_not_a_gzip_file_fails(tmp_path: Path) -> None:
    path = tmp_path / "plain.tar.gz"
    path.write_bytes(b"<html>503 Service Unavailable</html>")
    with pytest.raises(ArchiveError):
        list(read_entries(path))


def test_gzip_of_something_that_is_not_a_tar_fails(tmp_path: Path) -> None:
    path = tmp_path / "notatar.tar.gz"
    path.write_bytes(gzip.compress(b"hello " * 1000))
    with pytest.raises(ArchiveError):
        list(read_entries(path))


def test_tar_cut_short_inside_a_valid_gzip_fails(tmp_path: Path) -> None:
    whole = tmp_path / "whole.tar"
    with tarfile.open(whole, "w", format=tarfile.PAX_FORMAT) as archive:
        archive.add(
            Path(__file__).parent / "fixtures" / "gsoy" / "USW00012979.csv", "USW00012979.csv"
        )
    data = whole.read_bytes()
    path = tmp_path / "short.tar.gz"
    path.write_bytes(gzip.compress(data[:1500]))
    with pytest.raises(ArchiveError):
        list(read_entries(path))


def test_empty_archive_reads_no_entries(tmp_path: Path) -> None:
    assert list(read_entries(write_archive(tmp_path / "empty.tar.gz", []))) == []
