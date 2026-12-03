"""Parse a Sea Ice Index monthly CSV: a header, then one row a year for one month.

Anything that does not fit raises `FileError` with the line, so a changed layout stops the
run instead of publishing part of a series or the missing-value code as a value.
"""

import csv
import re

HEADER = ["year", "mo", "source_dataset", "region", "extent", "area"]
MISSING = "-9999"
YEAR = re.compile(r"[0-9]{4}")
# one data set, or two quoted together where a month was made from both
DATASETS = re.compile(r"NSIDC-[0-9]{4}(?:,NSIDC-[0-9]{4})*")
NUMBER = re.compile(r"[0-9]+(?:\.[0-9]+)?")
MAX_MILLION_KM2 = 25.0  # the largest monthly extent so far is about 20


class FileError(Exception):
    """A file that cannot be read completely. `line` is 1-based, or None."""

    def __init__(self, line: int | None, message: str) -> None:
        super().__init__(f"line {line}: {message}" if line else message)
        self.line = line
        self.message = message


def _size(line: int, column: str, text: str) -> float | None:
    """An extent or area in million km2, or None for the missing-value code."""
    if text == MISSING:
        return None
    if NUMBER.fullmatch(text) and 0 < float(text) <= MAX_MILLION_KM2:
        return float(text)
    raise FileError(
        line, f"{column} {text[:20]!r} is not above 0 up to {MAX_MILLION_KM2:g}, or {MISSING}"
    )


def _fields(number: int, line: str) -> list[str]:
    try:
        row = next(csv.reader([line.removesuffix("\r")], skipinitialspace=True, strict=True), [])
    except csv.Error as error:
        raise FileError(number, f"not a CSV line ({error}): {line[:60]!r}") from None
    return [field.strip() for field in row]


def parse_month_file(data: bytes, region: str, month: int) -> list[tuple[int, float | None]]:
    """(year, extent in million km2 or None) for every row of the file of `region` and `month`."""
    try:
        text = data.decode("ascii")
    except UnicodeDecodeError:
        raise FileError(None, "the file is not ASCII") from None
    lines = text.split("\n")
    complete = lines[-1] == ""
    if complete:
        lines.pop()
    if not lines:
        raise FileError(None, "no header line")

    rows: list[tuple[int, float | None]] = []
    for number, line in enumerate(lines, start=1):
        fields = _fields(number, line)
        if number == 1:
            if fields != HEADER:
                expected = ",".join(HEADER)
                raise FileError(number, f"expected the header {expected!r}, found {line[:60]!r}")
            continue
        if len(fields) != len(HEADER):
            raise FileError(number, f"expected {len(HEADER)} fields, found {line[:60]!r}")
        year_text, month_text, dataset, region_text, extent, area = fields
        if not YEAR.fullmatch(year_text):
            raise FileError(number, f"year {year_text[:20]!r} is not four digits")
        year = int(year_text)
        if rows and year != rows[-1][0] + 1:
            raise FileError(number, f"year {year} does not follow {rows[-1][0]}")
        if month_text != str(month):
            raise FileError(number, f"month {month_text[:20]!r} in the file of month {month}")
        if dataset != MISSING and not DATASETS.fullmatch(dataset):
            raise FileError(number, f"source_dataset {dataset[:20]!r} is not an NSIDC data set")
        if region_text != region:
            raise FileError(number, f"region {region_text[:20]!r} in a file of region {region}")
        # The area is not published here, but a column that holds something else means the
        # layout changed.
        _size(number, "area", area)
        rows.append((year, _size(number, "extent", extent)))

    if not rows:
        raise FileError(None, "no data rows")
    if not complete:
        raise FileError(len(lines), "the last line has no newline, so the file may be cut off")
    return rows
