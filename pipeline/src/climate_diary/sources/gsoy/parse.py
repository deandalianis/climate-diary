"""Parse one GSOY station file into observation columns.

The layout is described in docs/research/gsoy-archive.md: six fixed columns, then a value
and an `_ATTRIBUTES` column per measurement, values padded with spaces inside their quotes.
Anything that does not fit raises `FileError` with the line, so the caller can reject the
whole file instead of keeping part of a station's series.
"""

import csv
import io
import json
import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import date
from functools import cache
from importlib.resources import files

from climate_diary.measurements import load_measurements
from climate_diary.sources.gsoy import season

FIXED_COLUMNS = ("STATION", "DATE", "LATITUDE", "LONGITUDE", "ELEVATION", "NAME")
ATTRIBUTE_SUFFIX = "_ATTRIBUTES"
LAYOUTS = {"S", "M,S", "S,MMDD,d", "M,S,MMDD,d"}

NUMBER = re.compile(r"-?[0-9]+(?:\.[0-9]+)?")
YEAR = re.compile(r"[0-9]{4}")
CODE = re.compile(r"[A-Z0-9]+")
FLAG = re.compile(r"[A-Za-z0-9]?")


@dataclass(frozen=True)
class GsoyMeasurement:
    """A GSOY column the pipeline reads, and the common measurement it maps to."""

    code: str
    measurement: str
    unit: str
    layout: str


@cache
def load_gsoy_measurements() -> dict[str, GsoyMeasurement]:
    """The GSOY measurement list from `measurements.json` next to this module."""
    measurements = load_measurements()
    raw = json.loads(files(__package__).joinpath("measurements.json").read_text("utf-8"))
    mapping = {}
    for code, entry in raw.items():
        measurement = measurements[entry["measurement"]]
        if entry["attributes"] not in LAYOUTS:
            raise ValueError(f"{code}: unknown attribute layout {entry['attributes']!r}")
        mapping[code] = GsoyMeasurement(code, measurement.id, measurement.unit, entry["attributes"])
    return mapping


class FileError(Exception):
    """A station file that cannot be read completely. `line` is 1-based, or None."""

    def __init__(self, line: int | None, message: str) -> None:
        super().__init__(f"line {line}: {message}" if line else message)
        self.line = line
        self.message = message


@dataclass
class ParsedStation:
    """One station: its metadata, and one tuple per observation in `rows`."""

    station: str
    name: str
    latitude: float
    longitude: float
    elevation: float | None
    row_count: int = 0
    rows: list[tuple[object, ...]] = field(default_factory=list)
    skipped: Counter[str] = field(default_factory=Counter)

    OBSERVATION_COLUMNS = (
        "year",
        "source_measurement",
        "measurement",
        "unit",
        "value",
        "measurement_flag",
        "source_flag",
        "extreme_month",
        "extreme_day",
        "extreme_repeated",
        "attributes",
    )

    def observation_rows(self) -> list[dict[str, object]]:
        """The observations as one dict per row (for tests and inspection)."""
        return [dict(zip(self.OBSERVATION_COLUMNS, row, strict=True)) for row in self.rows]


# measurement flag, source flag, extreme month, extreme day, extreme repeated, raw string
Attributes = tuple[str | None, str | None, int | None, int | None, bool | None, str | None]
NO_ATTRIBUTES: Attributes = (None, None, None, None, None, None)


@cache
def parse_attributes(raw: str, layout: tuple[str, ...]) -> Attributes:
    """Split an `_ATTRIBUTES` string by its layout; raise ValueError if it does not fit.

    Cached: the same few thousand strings make up the archive's 25 million attributes.
    """
    if not raw.strip():
        return NO_ATTRIBUTES
    parts = raw.split(",")
    if len(parts) != len(layout):
        raise ValueError(f"expected the layout {','.join(layout)}")
    measurement_flag = source_flag = month = day = repeated = None
    for kind, part in zip(layout, parts, strict=True):
        text = part.strip()
        if kind in ("M", "S"):
            if not FLAG.fullmatch(text):
                raise ValueError(f"{kind} is not a single letter or digit")
            if kind == "M":
                measurement_flag = text or None
            else:
                source_flag = text or None
        elif kind == "MMDD":
            month, day = parse_month_day(part)
        else:  # "d": "+" if the extreme occurred more than once
            if text == "+":
                repeated = True
            elif text == "":
                repeated = False
            elif not text.isdigit():
                # CoCoRaHS stations put an undocumented digit here; keep it in the raw string.
                raise ValueError("the repeat mark is not '+', blank or a digit")
    return measurement_flag, source_flag, month, day, repeated, raw


def parse_month_day(part: str) -> tuple[int | None, int | None]:
    if not part.strip():
        return None, None
    if len(part) != 4 or not part[:2].isdigit():
        raise ValueError("the date is not MMDD")
    month = int(part[:2])
    if not 1 <= month <= 12:
        raise ValueError(f"month {month} is out of range")
    if not part[2:].strip():  # CoCoRaHS form: month only
        return month, None
    if not part[2:].isdigit():
        raise ValueError("the date is not MMDD")
    if part[2:] == "99":  # day not known (148 rows, mostly Australian, in the real archive)
        return month, None
    day = int(part[2:])
    if not 1 <= day <= 31:
        raise ValueError(f"day {day} is out of range")
    return month, day


def parse_freeze(code: str, year: int, value: str, raw: str, line: int) -> season.Freeze | None:
    """The date in the attributes of a freeze column (`S,MMDD`); None without a freeze."""
    if not value.strip():
        if raw.strip():
            raise FileError(line, f"{code} is empty but has attributes {raw!r}")
        return None
    try:
        _, source_flag, month, day, _, _ = parse_attributes(raw, ("S", "MMDD"))
        if month is None or day is None:
            raise ValueError("no date of the freeze")
        return season.Freeze(date(year, month, day), source_flag, raw)
    except ValueError as error:
        raise FileError(line, f"{code}{ATTRIBUTE_SUFFIX} {raw!r}: {error}") from None


def parse_coordinate(text: str, label: str, limit: float, line: int) -> float:
    if not NUMBER.fullmatch(text):
        raise FileError(line, f"{label} is not a number: {text!r}")
    value = float(text)
    if not -limit <= value <= limit:
        raise FileError(line, f"{label} {value} is out of range")
    return value


def check_header(header: list[str]) -> list[str]:
    """Return the measurement codes of a header, in order; raise FileError if malformed."""
    if tuple(header[: len(FIXED_COLUMNS)]) != FIXED_COLUMNS:
        raise FileError(1, f"header does not start with {','.join(FIXED_COLUMNS)}")
    rest = header[len(FIXED_COLUMNS) :]
    if len(rest) % 2:
        raise FileError(1, "header has a value column without its attributes column")
    codes = rest[0::2]
    for code, attribute in zip(codes, rest[1::2], strict=True):
        if not CODE.fullmatch(code) or attribute != code + ATTRIBUTE_SUFFIX:
            raise FileError(1, f"header has {code!r} followed by {attribute!r}")
    if len(set(codes)) != len(codes):
        raise FileError(1, "header repeats a measurement")
    return codes


def parse_station_file(
    name: str, data: bytes, mapping: dict[str, GsoyMeasurement]
) -> ParsedStation:
    """Parse the file `name` (`<station>.csv`) of the archive; raise FileError if malformed."""
    expected_station = name.removesuffix(".csv")
    try:
        text = data.decode("ascii")
    except UnicodeDecodeError as error:
        raise FileError(data.count(b"\n", 0, error.start) + 1, "not ASCII text") from None

    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    try:
        line = 1
        header = next(reader, None)
        if header is None:
            raise FileError(1, "empty file")
        codes = check_header(header)
        offset = len(FIXED_COLUMNS)
        listed = [
            (
                mapping[code],
                offset + 2 * i,
                offset + 2 * i + 1,
                tuple(mapping[code].layout.split(",")),
                (code, mapping[code].measurement, mapping[code].unit),
            )
            for i, code in enumerate(codes)
            if code in mapping
        ]
        columns = {code: offset + 2 * i for i, code in enumerate(codes)}
        unlisted = [
            (code, index)
            for code, index in columns.items()
            if code not in mapping and code not in season.READ_CODES
        ]
        freeze_years: dict[int, season.FreezeYear] = {}

        parsed: ParsedStation | None = None
        metadata: tuple[str, ...] = ()
        years: set[int] = set()
        line = 1
        while True:
            # A record can span lines (a stray quote); report the line it starts on.
            line = reader.line_num + 1
            row = next(reader, None)
            if row is None:
                break
            if len(row) != len(header):
                raise FileError(line, f"{len(row)} fields, but the header has {len(header)}")
            station, date, latitude, longitude, elevation, station_name = (
                field.strip() for field in row[:offset]
            )
            if station != expected_station:
                raise FileError(line, f"STATION {station!r} does not match the file name")
            if parsed is None:
                metadata = (latitude, longitude, elevation, station_name)
                parsed = ParsedStation(
                    station=station,
                    name=station_name,
                    latitude=parse_coordinate(latitude, "LATITUDE", 90, line),
                    longitude=parse_coordinate(longitude, "LONGITUDE", 180, line),
                    elevation=None
                    if not elevation
                    else parse_coordinate(elevation, "ELEVATION", 10_000, line),
                )
            elif (latitude, longitude, elevation, station_name) != metadata:
                raise FileError(
                    line, "station name, coordinates or elevation differ from the first row"
                )

            if not YEAR.fullmatch(date):
                raise FileError(line, f"DATE is not a year: {date!r}")
            year = int(date)
            if year in years:
                raise FileError(line, f"year {year} occurs twice")
            years.add(year)
            parsed.row_count += 1

            add = parsed.rows.append
            for entry, value_index, attribute_index, layout, names in listed:
                value = row[value_index].strip()
                raw_attributes = row[attribute_index]
                if not value:
                    if raw_attributes.strip():
                        raise FileError(
                            line, f"{entry.code} is empty but has attributes {raw_attributes!r}"
                        )
                    continue
                if not NUMBER.fullmatch(value):
                    raise FileError(line, f"{entry.code} is not a number: {row[value_index]!r}")
                try:
                    attributes = parse_attributes(raw_attributes, layout)
                except ValueError as error:
                    raise FileError(
                        line, f"{entry.code}{ATTRIBUTE_SUFFIX} {raw_attributes!r}: {error}"
                    ) from None
                add((year, *names, float(value), *attributes))
            last, first = (
                parse_freeze(code, year, row[columns[code]], row[columns[code] + 1], line)
                if code in columns
                else None
                for code in season.READ_CODES
            )
            if season.FREEZE_DAYS in columns:
                index = columns[season.FREEZE_DAYS]
                if row[index].strip():
                    flag = parse_attributes(row[index + 1], ("S",))[1]
                    freeze_years[year] = season.FreezeYear(float(row[index]), flag, last, first)
            for code, value_index in unlisted:
                if row[value_index].strip():
                    parsed.skipped[code] += 1
    except csv.Error as error:
        raise FileError(line, f"not valid CSV: {error}") from None

    if parsed is None:
        raise FileError(1, "no data rows")
    unit = load_measurements()[season.MEASUREMENT].unit
    parsed.rows.extend(
        (
            found.year,
            season.CODE,
            season.MEASUREMENT,
            unit,
            float(found.days),
            season.AT_LIMIT if found.at_limit else None,
            found.source_flag,
            None,
            None,
            None,
            found.attributes,
        )
        for found in season.seasons(parsed.latitude, freeze_years)
    )
    return parsed
