import io
import tarfile
from collections.abc import Callable, Iterable, Iterator
from pathlib import Path

import polars as pl
import pytest

from climate_diary.publish import towns

GSOY_FIXTURES = Path(__file__).parent / "fixtures" / "gsoy"
GSOY_STATIONS = sorted(path.stem for path in GSOY_FIXTURES.glob("*.csv"))


def gsoy_fixture(station: str) -> bytes:
    """The bytes of a real GSOY station file from the fixtures folder."""
    return (GSOY_FIXTURES / f"{station}.csv").read_bytes()


def tar_entry(name: str, data: bytes = b"", **attributes: object) -> tuple[tarfile.TarInfo, bytes]:
    """A tar member with the given name and content; attributes override TarInfo fields."""
    info = tarfile.TarInfo(name)
    info.size = len(data)
    info.mode = 0o644
    for key, value in attributes.items():
        setattr(info, key, value)
    return info, data


def write_archive(path: Path, entries: Iterable[tuple[tarfile.TarInfo, bytes]]) -> Path:
    """Write a gzip-compressed tar archive with exactly these members."""
    with tarfile.open(path, "w:gz", format=tarfile.PAX_FORMAT) as archive:
        for info, data in entries:
            archive.addfile(info, io.BytesIO(data) if info.isreg() else None)
    return path


# Two towns of BIG (tests/publish_fixtures.py): one beside station B1, one far from any
TOWNS = pl.DataFrame(
    [
        (1, "Bigtown", "el:Μεγάλη|fr:Grandeville", 41.1, 11.0, 300.0, "BG", "West", 5000),
        (2, "Farville", None, 44.9, 14.9, 10.0, "BG", None, 9000),
    ],
    schema=towns.TOWN_SCHEMA,
    orient="row",
)


@pytest.fixture(scope="session", autouse=True)
def town_list() -> Iterator[None]:
    """Published sets have two towns, whatever the snapshot of the repository holds."""
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(towns, "read_snapshot", lambda: TOWNS)
        yield


@pytest.fixture
def make_archive(tmp_path: Path) -> Callable[..., Path]:
    """Build a test archive from fixture stations plus any extra members."""

    def make(
        stations: Iterable[str] = GSOY_STATIONS,
        extra: Iterable[tuple[tarfile.TarInfo, bytes]] = (),
        name: str = "gsoy-latest.tar.gz",
    ) -> Path:
        entries = [tar_entry(f"{station}.csv", gsoy_fixture(station)) for station in stations]
        return write_archive(tmp_path / name, [*entries, *extra])

    return make
