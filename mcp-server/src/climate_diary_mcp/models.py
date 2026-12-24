"""The shape of every answer: the output schemas of the tools (docs/design/mcp.md, "What
every answer carries"). The common part comes first, so a cut answer keeps its terms.

A field with a default is left out of an answer that does not have it.
"""

from pydantic import BaseModel, ConfigDict, Field

# As published: a whole number is not turned into one with a decimal point.
Number = int | float


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class Data(Model):
    version: str
    release: str
    note: str | None = None


class LicenceLink(Model):
    name: str
    url: str


class Terms(Model):
    commercial_use: bool
    notice: str | None = None
    non_commercial_licences: list[LicenceLink]
    licences: list[str]


class Source(Model):
    id: str
    name: str
    credit: str


class Answer(Model):
    data: Data
    terms: Terms
    sources: list[Source]
    reference_period: list[int] = Field(description="The years every anomaly is against")
    notes: list[str]


class Region(Model):
    code: str
    name: str


class Match(Model):
    code: str
    name: str
    kind: str
    region: Region | None = None


class FindPlace(Answer):
    matches: list[Match]


class Place(Model):
    code: str
    name: str
    kind: str
    page: str


class Measurement(Model):
    id: str
    name: str
    unit: str
    anomaly_unit: str | None


class ListedMeasurement(Measurement):
    sources: list[str] | None = None
    status: str | None = None
    first_year: int | None = None
    last_year: int | None = None
    source: str | None = None
    commercial_use: bool | None = None


class ListMeasurements(Answer):
    place: Place | None = None
    measurements: list[ListedMeasurement]


class Extreme(Model):
    years: list[int]
    anomaly: Number | None = None
    value: Number | None = None


class Run(Model):
    first_year: int
    last_year: int
    reason: str


class YearlySeries(Answer):
    place: Place
    measurement: Measurement
    status: str
    normal: Number | None
    highest: Extreme | None = None
    lowest: Extreme | None = None
    years_without_a_value: list[Run]
    columns: list[str]
    rows: list[list[Number | None]]


class Trend(Model):
    model_config = ConfigDict(extra="ignore")
    period: str
    first_year: int | None
    last_year: int | None
    years: int | None
    rate: Number | None
    rate_low: Number | None
    rate_high: Number | None
    reason: str | None


class Period(Model):
    model_config = ConfigDict(extra="ignore")
    first_year: int
    last_year: int
    years: int
    value: Number | None
    anomaly: Number | None
    change: Number | None


class Beside(Model):
    source: str
    trends: list[Trend]
    trends_differ: bool | None


class Trends(Answer):
    place: Place
    measurement: Measurement
    status: str
    source: str
    trend_unit: str
    trends: list[Trend]
    decades: list[Period]
    normals: list[Period]
    beside: Beside | None = None


class ComparedTrend(Model):
    model_config = ConfigDict(extra="ignore")
    first_year: int | None
    last_year: int | None
    years: int | None
    rate: Number | None
    rate_low: Number | None
    rate_high: Number | None
    reason: str | None


class Compared(Place):
    source: str
    status: str
    trend: ComparedTrend | None


class Test(Model):
    place: str
    with_: str = Field(alias="with")
    result: str
    rate: Number | None = None
    other_rate: Number | None = None
    difference: Number | None = None
    difference_low: Number | None = None
    difference_high: Number | None = None
    first_year: int | None = None
    last_year: int | None = None
    reason: str | None = None


class Comparison(Answer):
    measurement: Measurement
    trend_unit: str
    places: list[Compared]
    tested: list[Test]
    not_tested: list[list[str]]
    columns: list[str] | None = None
    rows: list[list[Number | None]] | None = None


class Ranking(Answer):
    measurement: Measurement
    trend_unit: str
    first_year: int
    last_year: int
    interval: Number
    rate_source: str
    order: str
    countries: int
    columns: list[str]
    rows: list[list[Number | str | None]]


class Levels(Model):
    columns: list[str]
    rows: list[list[Number]]


class Projections(Answer):
    place: Place
    unit: str
    columns: list[str]
    rows: list[list[Number | str]]
    warming_levels: Levels | None = None


class Licence(Model):
    id: str
    name: str
    url: str
    commercial_use: bool
    conditions: str


class SourceDetail(Model):
    id: str
    date: str | None
    citation: str | None = None
    licences: list[Licence] | None = None
    restricted_licences: list[Licence] | None = None
    licence_ids: list[str] | None = None
    restricted_licence_ids: list[str] | None = None
    has_non_commercial_values: bool | None = None


class Sources(Answer):
    details: list[SourceDetail]
