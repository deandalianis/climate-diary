"""The stretches, running totals and marks of one glacier (docs/design/glaciers.md)."""

import math
from dataclasses import dataclass
from datetime import date, timedelta

from climate_diary.sources.wgms_fog import MIN_YEARS
from climate_diary.sources.wgms_fog import remarks as read
from climate_diary.sources.wgms_fog.parse import Balance, Front

IN_WATER = {"lake", "marine", "shelf"}
CALVING_LEFT_OUT, ENDS_IN_WATER = "calving_left_out", "ends_in_water"  # why there is no total


@dataclass(frozen=True)
class Year:
    row: Balance
    status: str
    method: str | None
    calving: str
    total: float | None = None
    total_calving: str | None = None
    total_open: bool | None = None


@dataclass(frozen=True)
class Stretch:
    """Years without a gap, with their running total where there is one."""

    years: list[Year]
    total_from: int | None
    no_total: str | None  # why there is no total

    @property
    def first_year(self) -> int:
        return self.years[0].row.year

    @property
    def last_year(self) -> int:
        return self.years[-1].row.year

    @property
    def total(self) -> float | None:
        return self.years[-1].total

    @property
    def calving(self) -> str:
        """Of the years in the total, or of the whole stretch without one."""
        return self.years[-1].total_calving or read.together([y.calving for y in self.years])

    @property
    def qualifies(self) -> bool:
        return sum(year.method != read.SPREAD for year in self.years) >= MIN_YEARS


def _years(front: Front) -> tuple[int, int]:
    """The first and last year the front can be of."""

    def shifted(days: float) -> int:
        try:
            return (front.day + timedelta(days=days)).year
        except OverflowError:
            return date.min.year if days < 0 else date.max.year

    days = int(front.uncertainty)  # half days would reach into the year beside a whole one
    return shifted(-days), shifted(days)


def front_year_uncertainty(front: Front) -> int:
    """How many years the front can be from the year of its date."""
    first, last = _years(front)
    return max(front.day.year - first, last - front.day.year)


def water_years(fronts: list[Front]) -> list[tuple[float, float]]:
    """The first and last years of each time the glacier may have ended in water: a front
    holds until the next one, and the first one also before it."""
    spans: list[tuple[float, float]] = []
    for i, front in enumerate(fronts):
        if front.kind not in IN_WATER:
            continue
        first = -math.inf if i == 0 else _years(front)[0]
        last = math.inf if i == len(fronts) - 1 else _years(fronts[i + 1])[1]
        spans.append((first, last))
    return spans


def _total_start(years: list[Year], water: list[tuple[float, float]]) -> tuple[int | None, str]:
    """The first year of the total, or None and why there is none."""
    if any(year.calving == read.LEFT_OUT for year in years):
        return None, CALVING_LEFT_OUT
    first, last = years[0].row.year, years[-1].row.year
    if all(year.calving == read.INCLUDED for year in years):
        return first, ""
    until = max((end for start, end in water if start <= last and end >= first), default=None)
    if until is None:
        return first, ""
    return (None, ENDS_IN_WATER) if until >= last else (int(until) + 1, "")


def _summed(years: list[Year], water: list[tuple[float, float]]) -> Stretch:
    start, reason = _total_start(years, water)
    if start is None:
        return Stretch(years, None, reason)
    done, values, calving, is_open = [], [], [], False
    for year in years:
        if year.row.year < start:
            done.append(year)
            continue
        values.append(year.row.balance)
        calving.append(year.calving)
        is_open = is_open or year.status != read.REPORTED
        done.append(
            Year(
                year.row,
                year.status,
                year.method,
                year.calving,
                math.fsum(values),
                read.together(calving),
                is_open,
            )
        )
    return Stretch(done, start, None)


def _status(row: Balance, release_year: int) -> str:
    if read.is_preliminary(row.remarks):
        return read.PRELIMINARY
    return read.RECENT if row.year >= release_year - 1 else read.REPORTED


def _calving(row: Balance, glacier_remarks: str) -> str:
    """What the remarks on the year say, or else those on the glacier."""
    own, general = read.calving(row.remarks), read.calving(glacier_remarks)
    if read.LEFT_OUT in (own, general):
        return read.LEFT_OUT
    return own if own != read.NOT_STATED else general


def stretches(
    rows: list[Balance], release_year: int, glacier_remarks: str, fronts: list[Front]
) -> list[Stretch]:
    """The stretches of one glacier's years, which are given in order."""
    parts: list[list[Year]] = []
    for row in rows:
        year = Year(
            row,
            _status(row, release_year),
            read.method(row.remarks),
            _calving(row, glacier_remarks),
        )
        if parts and parts[-1][-1].row.year == row.year - 1:
            parts[-1].append(year)
        else:
            parts.append([year])
    water = water_years(fronts)
    return [_summed(years, water) for years in parts]


def leading(found: list[Stretch]) -> int | None:
    """The place of the stretch a page leads with: the latest that qualifies."""
    return max((i for i, stretch in enumerate(found) if stretch.qualifies), default=None)
