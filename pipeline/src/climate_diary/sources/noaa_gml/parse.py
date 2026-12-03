"""Parse a GML annual-mean CSV: `#` comment lines, then `year,mean,unc` and one row a year.

Anything that does not fit raises `FileError` with the line, so a changed layout stops the
run instead of publishing part of a series or a missing-value code as a value.
"""

import re

HEADER = "year,mean,unc"
NUMBER = re.compile(r"[0-9]+(?:\.[0-9]+)?")  # no sign: GML marks missing values as negative
YEAR = re.compile(r"[0-9]{4}")
MEAN_PPM = (200.0, 1000.0)  # far outside anything measured since 1958
MAX_UNCERTAINTY_PPM = 10.0


class FileError(Exception):
    """A file that cannot be read completely. `line` is 1-based, or None."""

    def __init__(self, line: int | None, message: str) -> None:
        super().__init__(f"line {line}: {message}" if line else message)
        self.line = line
        self.message = message


def _number(line: int, column: str, text: str, low: float, high: float) -> float:
    if NUMBER.fullmatch(text) and low <= float(text) <= high:
        return float(text)
    raise FileError(line, f"{column} {text[:20]!r} is not a number from {low:g} to {high:g}")


def parse_annual_file(data: bytes) -> list[tuple[int, float, float]]:
    """(year, mean in ppm, uncertainty in ppm) for every row of the file."""
    try:
        text = data.decode("ascii")
    except UnicodeDecodeError:
        raise FileError(None, "the file is not ASCII") from None
    lines = text.split("\n")
    complete = lines[-1] == ""
    if complete:
        lines.pop()

    rows: list[tuple[int, float, float]] = []
    header_seen = False
    for number, line in enumerate(lines, start=1):
        line = line.removesuffix("\r")
        if not header_seen:
            if line.startswith("#"):
                continue
            if line != HEADER:
                raise FileError(number, f"expected the header {HEADER!r}, found {line[:40]!r}")
            header_seen = True
            continue
        fields = line.split(",")
        if len(fields) != 3:
            raise FileError(number, f"expected 3 fields, found {line[:40]!r}")
        if not YEAR.fullmatch(fields[0]):
            raise FileError(number, f"year {fields[0][:20]!r} is not four digits")
        year = int(fields[0])
        if rows and year != rows[-1][0] + 1:
            raise FileError(number, f"year {year} does not follow {rows[-1][0]}")
        mean = _number(number, "mean", fields[1], *MEAN_PPM)
        uncertainty = _number(number, "unc", fields[2], 0, MAX_UNCERTAINTY_PPM)
        rows.append((year, mean, uncertainty))

    if not header_seen:
        raise FileError(None, "no header line")
    if not rows:
        raise FileError(None, "no data rows")
    if not complete:
        raise FileError(len(lines), "the last line has no newline, so the file may be cut off")
    return rows
