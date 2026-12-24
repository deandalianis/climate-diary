"""The frost-free season of a station's years, from GSOY's freeze dates.

GSOY gives the last freeze of spring (FZF5) and the first of autumn (FZF0) as dates in the
attributes. The season is the days between them within a year that runs from midwinter to
midwinter; docs/design/frost-free-season.md says why, and what each case means.
"""

from collections.abc import Iterator, Mapping
from dataclasses import dataclass
from datetime import date, timedelta

FREEZE_DAYS, LAST_FREEZE, FIRST_FREEZE = "DT32", "FZF5", "FZF0"
READ_CODES = (LAST_FREEZE, FIRST_FREEZE)
CODE = f"{LAST_FREEZE}+{FIRST_FREEZE}"
MEASUREMENT = "days.frost_free_season"
AT_LIMIT = "L"  # the measurement flag of a season that a side without a freeze cuts off
ONE_DAY = timedelta(days=1)


@dataclass(frozen=True)
class Freeze:
    """A freeze date with its source flag and the raw attribute string."""

    day: date | None  # None where the source does not know it
    source_flag: str | None
    attributes: str


@dataclass(frozen=True)
class FreezeYear:
    """What a row of GSOY says about freezing. Only a complete year has `freeze_days`."""

    freeze_days: float
    source_flag: str | None
    last: Freeze | None
    first: Freeze | None


@dataclass(frozen=True)
class Season:
    year: int
    days: int
    at_limit: bool
    source_flag: str | None
    attributes: str  # last freeze; first freeze; source flags of all the station's years


def _source_flags(row: FreezeYear) -> set[str | None]:
    return {row.source_flag, *(freeze.source_flag for freeze in (row.last, row.first) if freeze)}


def _agrees(row: FreezeYear) -> bool:
    """Whether the count of freezing days and the dates say the same."""
    return (row.freeze_days > 0) == (row.last is not None or row.first is not None)


def seasons(latitude: float, years: Mapping[int, FreezeYear]) -> Iterator[Season]:
    """A season for every year that has what it needs: the year itself, and south of the
    equator the one before it too, where the southern spring lies.

    Every season names the source flags of all the station's years, also of those without a
    season: one supplier's terms can hold for the whole station (publish/restricted.py)."""
    station_flags = "".join(sorted({f for row in years.values() for f in _source_flags(row) if f}))
    for year, row in sorted(years.items()):
        if latitude >= 0:
            spring, start, middle, end = row, date(year, 1, 1), date(year, 8, 1), date(year, 12, 31)
        else:
            before = years.get(year - 1)
            if before is None:
                continue
            spring, start, middle, end = (
                before,
                date(year - 1, 8, 1),
                date(year, 1, 1),
                date(year, 7, 31),
            )
        last, first = spring.last, row.first
        flags = _source_flags(FreezeYear(0, spring.source_flag, last, None))
        flags |= _source_flags(FreezeYear(0, row.source_flag, None, first))
        if len(flags) > 1 or not (_agrees(spring) and _agrees(row)):
            continue
        if any(freeze is not None and freeze.day is None for freeze in (last, first)):
            continue
        if (last and not start <= last.day < middle) or (first and not middle <= first.day <= end):
            continue
        after = last.day if last else start - ONE_DAY
        before_day = first.day if first else end + ONE_DAY
        yield Season(
            year=year,
            days=(before_day - after).days - 1,
            at_limit=last is None or first is None,
            source_flag=row.source_flag,
            attributes=";".join(
                [*(freeze.attributes if freeze else "" for freeze in (last, first)), station_flags]
            ),
        )
