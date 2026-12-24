"""Parse the Zenodo record and the two CSV files of a Global Carbon Budget edition.

Anything that does not fit raises `FileError`, so a changed layout stops the run instead
of publishing part of the data.
"""

import csv
import io
import json
import math
import re
from dataclasses import dataclass
from datetime import datetime

from climate_diary.sources.gcb_fossil_co2 import LICENCE_ID

EMISSIONS_HEADER = [
    "Country",
    "ISO 3166-1 alpha-3",
    "UN M49",
    "Year",
    "Total",
    "Coal",
    "Oil",
    "Gas",
    "Cement",
    "Flaring",
    "Other",
    "Per Capita",
]
POPULATION_HEADER = ["CountryName", "ISO3", "UNcode", "Year", "Population"]
EMISSIONS_FILE = re.compile(r"GCB([0-9]{4}v[0-9]+)_MtCO2_flat\.csv")
POPULATION_FILE = re.compile(r"GCB([0-9]{4}v[0-9]+)_population_flat\.csv")
FUELS = [EMISSIONS_HEADER.index(name) for name in ("Coal", "Oil", "Gas")]
NUMBER = re.compile(r"[0-9]+(?:\.[0-9]+)?")  # no sign: an emission is never negative
YEAR = re.compile(r"[0-9]{4}")
CODE = re.compile(r"[A-Z]{3}")
MD5 = re.compile(r"md5:([0-9a-f]{32})")
MAX_TOTAL_MT = 100_000.0  # over twice the world's: a unit error
MAX_POPULATION = 20e9


class FileError(Exception):
    """A file that cannot be read completely."""


@dataclass(frozen=True)
class RecordFile:
    name: str
    md5: str


@dataclass(frozen=True)
class Edition:
    """One edition of the dataset, as its Zenodo record describes it."""

    record: int
    version: str
    doi: str
    title: str
    creators: tuple[str, ...]
    published: str
    created: datetime
    emissions: RecordFile
    population: RecordFile

    def citation(self) -> str:
        people = []
        for creator in self.creators:  # "Andrew, Robbie M." is cited as "Andrew, R. M."
            family, _, given = (part.strip() for part in creator.partition(","))
            initials = " ".join(f"{name[0]}." for name in given.split())
            people.append(f"{family}, {initials}" if initials else family)
        return (
            f"{' & '.join(people)} ({self.published[:4]}). {self.title} ({self.version}) "
            f"[Data set]. Zenodo. doi:{self.doi}"
        )


@dataclass(frozen=True)
class Entity:
    """One country, or other entry, of a file: its yearly values, a year without one left out."""

    name: str
    code: str | None
    values: dict[int, float]
    per_person: dict[int, float]  # the emissions file's own column; empty for population


def parse_record(data: bytes) -> Edition:
    """The edition a record's JSON describes, refusing another licence than CC BY 4.0."""
    try:
        record = json.loads(data)
        metadata = record["metadata"]
        licence = metadata["license"]["id"]
        if licence != LICENCE_ID:
            raise FileError(f"the record's licence is {licence!r}, not {LICENCE_ID}")
        found = {}
        for role, pattern in (("emissions", EMISSIONS_FILE), ("population", POPULATION_FILE)):
            matches = [
                (match[1], file)
                for file in record["files"]
                if (match := pattern.fullmatch(file["key"]))
            ]
            if len(matches) != 1:
                raise FileError(f"the record has {len(matches)} {role} files instead of one")
            version, file = matches[0]
            if version != metadata["version"]:
                raise FileError(f"{file['key']} is not of the edition {metadata['version']}")
            checksum = MD5.fullmatch(file["checksum"])
            if not checksum:
                raise FileError(f"{file['key']} has no MD5 checksum")
            found[role] = RecordFile(file["key"], checksum[1])
        created = datetime.fromisoformat(record["created"])
        if created.tzinfo is None:
            raise FileError("the record's time has no time zone")
        return Edition(
            record=int(record["id"]),
            version=metadata["version"],
            doi=record["doi"],
            title=metadata["title"],
            creators=tuple(creator["name"] for creator in metadata["creators"]),
            published=metadata["publication_date"],
            created=created,
            **found,
        )
    except (KeyError, TypeError, ValueError) as error:
        raise FileError(f"unexpected layout: {type(error).__name__} {error}") from None


def _rows(data: bytes, header: list[str]):
    """(line, fields) of every data row, after the header is checked."""
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise FileError("the file is not UTF-8") from None
    if not text.endswith("\n"):
        raise FileError("the last line has no newline, so the file may be cut off")
    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    try:
        found = next(reader, [])
        if found != header:
            raise FileError(f"line 1: expected the header {header}, found {str(found)[:80]}")
        for fields in reader:
            if len(fields) != len(header):
                raise FileError(
                    f"line {reader.line_num}: expected {len(header)} fields, found {len(fields)}"
                )
            yield reader.line_num, fields
    except csv.Error as error:
        raise FileError(f"line {reader.line_num}: {error}") from None


def _number(line: int, column: str, text: str, high: float) -> float | None:
    if text == "":
        return None
    if NUMBER.fullmatch(text) and float(text) <= high:
        return float(text)
    raise FileError(f"line {line}: {column} {text[:20]!r} is not a number from 0 to {high:g}")


def _is_filled(value: float | None, fields: list[str]) -> bool:
    """Whether a total of 0 stands for "no data". Where the source knows nothing of a year it
    can still fill cement or flaring with 0, which gives a total of 0 beside blank fuels
    (Antarctica from 2008). A real 0 has a fuel's 0 beside it."""
    return value == 0 and not any(fields[at] for at in FUELS)


def _entities(
    data: bytes, header: list[str], column: str, high: float, own_column: str | None
) -> list[Entity]:
    """The entities of a file in file order; their years must follow each other one by one."""
    entities: list[Entity] = []
    codes: set[str] = set()
    names: set[str] = set()
    last_year = 0
    at = header.index(column)
    own = header.index(own_column) if own_column else None
    for line, fields in _rows(data, header):
        name, code, year_text = fields[0], fields[1] or None, fields[3]
        if not YEAR.fullmatch(year_text):
            raise FileError(f"line {line}: year {year_text[:20]!r} is not four digits")
        year = int(year_text)
        if not entities or (entities[-1].name, entities[-1].code) != (name, code):
            if not name or name in names or (code and code in codes):
                raise FileError(f"line {line}: {name or 'a row without a name'} appears twice")
            if code and not CODE.fullmatch(code):
                raise FileError(f"line {line}: {code[:20]!r} is not a three-letter code")
            names.add(name)
            if code:
                codes.add(code)
            entities.append(Entity(name, code, {}, {}))
        elif year != last_year + 1:
            raise FileError(f"line {line}: year {year} does not follow {last_year}")
        last_year = year
        value = _number(line, column, fields[at], high)
        filled = own is not None and _is_filled(value, fields)
        if value is not None and not filled:
            entities[-1].values[year] = value
        if own is not None and not filled:
            per_person = _number(line, str(own_column), fields[own], math.inf)
            if per_person is not None:
                entities[-1].per_person[year] = per_person
    if not any(entity.values for entity in entities):
        raise FileError("no data rows")
    return entities


def parse_emissions(data: bytes) -> list[Entity]:
    """Total emissions in million tonnes of CO2, and the file's own values per person."""
    return _entities(data, EMISSIONS_HEADER, "Total", MAX_TOTAL_MT, "Per Capita")


def parse_population(data: bytes) -> list[Entity]:
    """People, by country and year."""
    return _entities(data, POPULATION_HEADER, "Population", MAX_POPULATION, None)
