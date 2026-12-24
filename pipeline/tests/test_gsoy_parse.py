import pytest
from conftest import gsoy_fixture

from climate_diary.measurements import load_measurements
from climate_diary.sources.gsoy.parse import (
    FileError,
    ParsedStation,
    load_gsoy_measurements,
    parse_station_file,
)

MAPPING = load_gsoy_measurements()
SEASON = "days.frost_free_season"


def parse(station: str, data: bytes | None = None) -> ParsedStation:
    return parse_station_file(
        f"{station}.csv", gsoy_fixture(station) if data is None else data, MAPPING
    )


def observation(parsed: ParsedStation, year: int, code: str) -> dict[str, object]:
    matches = [
        row
        for row in parsed.observation_rows()
        if row["year"] == year and row["source_measurement"] == code
    ]
    assert len(matches) == 1, f"{code} {year}: {matches}"
    return matches[0]


def years_of(parsed: ParsedStation, code: str) -> list[int]:
    return sorted(
        row["year"] for row in parsed.observation_rows() if row["source_measurement"] == code
    )


# --- the measurement list is data -------------------------------------------------------


def test_every_gsoy_code_maps_to_a_defined_measurement_with_a_unit() -> None:
    measurements = load_measurements()
    assert MAPPING, "the GSOY measurement list is empty"
    for code, entry in MAPPING.items():
        assert entry.code == code
        assert entry.measurement in measurements
        assert entry.unit == measurements[entry.measurement].unit
        assert entry.layout in {"S", "M,S", "S,MMDD,d", "M,S,MMDD,d"}


def test_the_methodology_measurements_are_listed() -> None:
    assert MAPPING["TAVG"].measurement == "temperature.mean"
    assert MAPPING["TAVG"].unit == "°C"
    assert MAPPING["PRCP"].unit == "mm"
    assert MAPPING["DX90"].unit == "days"


# --- a normal station -------------------------------------------------------------------


def test_normal_station_metadata() -> None:
    parsed = parse("USW00012979")
    assert parsed.station == "USW00012979"
    assert parsed.name == "SAN MARCOS MUNICIPAL AIRPORT, TX US"
    assert parsed.latitude == pytest.approx(29.89083)
    assert parsed.longitude == pytest.approx(-97.86444)
    assert parsed.elevation == pytest.approx(182.0)
    assert parsed.row_count == 10


def test_normal_station_values_are_stripped_and_numeric() -> None:
    parsed = parse("USW00012979")
    tavg = observation(parsed, 2019, "TAVG")
    assert tavg["value"] == pytest.approx(20.69)
    assert tavg["measurement"] == "temperature.mean"
    assert tavg["unit"] == "°C"
    assert tavg["source_flag"] == "W"
    assert tavg["attributes"] == "W"
    assert observation(parsed, 2019, "PRCP")["value"] == pytest.approx(555.8)


def test_every_listed_value_becomes_one_row() -> None:
    parsed = parse("USW00012979")
    rows = [row for row in parsed.observation_rows() if row["measurement"] != SEASON]
    keys = [(row["year"], row["source_measurement"]) for row in rows]
    assert len(keys) == len(set(keys))
    # Counted independently from the file: every non-empty listed value is one row.
    import csv
    import io

    expected = 0
    for row in csv.DictReader(io.StringIO(gsoy_fixture("USW00012979").decode())):
        expected += sum(1 for code in MAPPING if (row.get(code) or "").strip())
    assert len(rows) == expected


# --- missing values ---------------------------------------------------------------------


def test_missing_values_are_absent_rows_not_zeros() -> None:
    parsed = parse("USW00012979")
    # TAVG is empty in 6 of the 10 years while other measurements are present.
    assert years_of(parsed, "TAVG") == [2019, 2020, 2023, 2025]
    assert observation(parsed, 2021, "HTDD")["value"] == pytest.approx(942.8)


def test_year_with_tmin_but_no_tmax_or_tavg() -> None:
    parsed = parse("SFM00068591")
    assert observation(parsed, 2001, "TMIN")["value"] == pytest.approx(18.14)
    assert 2001 not in years_of(parsed, "TMAX")
    assert 2001 not in years_of(parsed, "TAVG")


def test_unquoted_empty_elevation_is_null() -> None:
    parsed = parse("USC00506672")
    assert parsed.elevation is None
    assert parsed.latitude == pytest.approx(58.98388)
    assert observation(parsed, 1905, "HTDD")["value"] == pytest.approx(6319.9)


# --- the frost-free season (docs/design/frost-free-season.md) ----------------------------


def test_the_frost_free_season_lies_between_the_freeze_dates() -> None:
    parsed = parse("USW00012953")
    assert parsed.skipped.keys().isdisjoint({"FZF5", "FZF0"})
    season = observation(parsed, 2013, "FZF5+FZF0")  # last freeze 3 March, first 28 November
    assert (season["measurement"], season["unit"], season["value"]) == (SEASON, "days", 269.0)
    assert (season["measurement_flag"], season["source_flag"]) == (None, "W")
    assert season["attributes"] == "W,0303;W,1128;W"


def test_a_side_without_a_freeze_ends_with_the_year() -> None:
    parsed = parse("USC00047866")
    whole = observation(parsed, 1904, "FZF5+FZF0")  # no day reached 0 °C in a leap year
    assert (whole["value"], whole["measurement_flag"], whole["attributes"]) == (366.0, "L", ";;6")
    after = observation(parsed, 1903, "FZF5+FZF0")  # last freeze 15 February, no other
    assert (after["value"], after["measurement_flag"]) == (365.0 - 46, "L")


def test_dates_from_another_supplier_give_no_season() -> None:
    parsed = parse("USW00012979")  # in 2025 FZF5 has the flag W, FZF0 and DT32 the flag 1
    assert years_of(parsed, "FZF5+FZF0") == [2019, 2020, 2021, 2023]


def test_a_southern_season_needs_the_year_before() -> None:
    parsed = parse("SFM00068591")  # complete in 2001, 2007, 2009, 2014, 2015, 2017, 2018, ...
    assert years_of(parsed, "FZF5+FZF0") == [2015, 2018, 2022]


def test_an_impossible_freeze_date_rejects_the_file() -> None:
    data = gsoy_fixture("USW00012953").replace(b'"W,0303"', b'"W,0230"')
    with pytest.raises(FileError, match="FZF5"):
        parse("USW00012953", data)


def test_a_freeze_on_an_unknown_day_gives_no_season_and_keeps_the_rest() -> None:
    data = gsoy_fixture("USW00012953").replace(b'"W,0303"', b'"W,0399"')
    parsed = parse("USW00012953", data)
    assert 2013 not in years_of(parsed, "FZF5+FZF0")
    assert 2013 in years_of(parsed, "DT32")


# --- attributes -------------------------------------------------------------------------


def test_extreme_attributes_give_source_date_and_repeat() -> None:
    parsed = parse("USW00012979")
    emxt = observation(parsed, 2019, "EMXT")
    assert emxt["value"] == pytest.approx(39.4)
    assert (emxt["source_flag"], emxt["extreme_month"], emxt["extreme_day"]) == ("W", 8, 13)
    assert emxt["extreme_repeated"] is True
    assert emxt["attributes"] == "W,0813,+"
    emnt = observation(parsed, 2019, "EMNT")
    assert (emnt["extreme_month"], emnt["extreme_day"], emnt["extreme_repeated"]) == (12, 19, False)


def test_trace_flag_on_precipitation() -> None:
    parsed = parse("USW00012979")
    prcp = observation(parsed, 2021, "PRCP")
    assert prcp["value"] == 0.0
    assert prcp["measurement_flag"] == "T"
    assert prcp["source_flag"] == "W"
    wettest = observation(parsed, 2021, "EMXP")
    assert (wettest["measurement_flag"], wettest["extreme_month"], wettest["extreme_day"]) == (
        "T",
        12,
        31,
    )
    assert observation(parsed, 2019, "PRCP")["measurement_flag"] is None


def test_source_change_is_kept_per_year() -> None:
    parsed = parse("USW00012979")
    assert observation(parsed, 2023, "TAVG")["source_flag"] == "W"
    assert observation(parsed, 2025, "TAVG")["source_flag"] == "1"


def test_value_with_empty_attributes_has_null_attribute_columns() -> None:
    parsed = parse("USW00012979")
    # The 2026 HTDD has attribute "1"; build a case with an empty attribute string instead.
    data = gsoy_fixture("USC00506672").replace(b'"    6319.9","6"', b'"    6319.9",""')
    row = observation(parse("USC00506672", data), 1905, "HTDD")
    assert row["source_flag"] is None
    assert row["attributes"] is None
    assert observation(parsed, 2026, "HTDD")["source_flag"] == "1"


def test_cocorahs_wettest_day_form_is_valid() -> None:
    # Undocumented CoCoRaHS form (33 rows in the real archive): month only, digit at the end.
    data = gsoy_fixture("USW00012979").replace(b'" ,W,1024, "', b'" ,N,10  ,2"')
    emxp = observation(parse("USW00012979", data), 2019, "EMXP")
    assert (emxp["source_flag"], emxp["extreme_month"], emxp["extreme_day"]) == ("N", 10, None)
    assert emxp["extreme_repeated"] is None
    assert emxp["attributes"] == " ,N,10  ,2"


def test_unknown_day_99_keeps_the_month() -> None:
    # Found in the real archive (110 rows, Australian stations): day 99 for "day not known".
    data = gsoy_fixture("USW00012979").replace(b'"W,0813,+"', b'"a,0899,+"')
    emxt = observation(parse("USW00012979", data), 2019, "EMXT")
    assert (emxt["source_flag"], emxt["extreme_month"], emxt["extreme_day"]) == ("a", 8, None)
    assert emxt["extreme_repeated"] is True
    assert emxt["attributes"] == "a,0899,+"


def test_columns_not_in_the_list_are_counted_not_read() -> None:
    parsed = parse("USW00012979")
    assert "DYTS" not in {row["source_measurement"] for row in parsed.observation_rows()}
    assert "HDSD" not in {row["source_measurement"] for row in parsed.observation_rows()}
    assert parsed.skipped["DYTS"] == 10
    assert parsed.skipped["AWND"] == 6


# --- years ------------------------------------------------------------------------------


def test_years_before_1900_and_1970_are_kept() -> None:
    parsed = parse("USC00047866")
    years = {row["year"] for row in parsed.observation_rows()}
    # The 1894 row holds only a thunder-day count, which is not a listed measurement.
    assert min(years) == 1895
    assert observation(parsed, 1895, "TAVG")["value"] == pytest.approx(14.52)
    assert {1941, 1921, 1900} <= years


# --- malformed files and rows -----------------------------------------------------------


def lines(station: str) -> list[bytes]:
    return gsoy_fixture(station).split(b"\n")


def test_row_cut_short_is_reported_with_its_line() -> None:
    content = lines("USW00012979")
    content[3] = content[3][: len(content[3]) // 2]
    content[3] = content[3][: content[3].rfind(b",")]
    with pytest.raises(FileError) as error:
        parse("USW00012979", b"\n".join(content))
    assert error.value.line == 4
    assert "fields" in error.value.message


@pytest.mark.parametrize(
    ("old", "new", "message"),
    [
        (b'"     20.69"', b'"     2O.69"', "TAVG"),
        (b'"     20.69"', b'"nan"', "TAVG"),
        (b'"   39.4","W,0813,+"', b'"   39.4","W,0813"', "EMXT_ATTRIBUTES"),
        (b'"   39.4","W,0813,+"', b'"   39.4","W,1313,+"', "EMXT_ATTRIBUTES"),
        (b'"   39.4","W,0813,+"', b'"   39.4","W,0832,+"', "EMXT_ATTRIBUTES"),
        (b'"   39.4","W,0813,+"', b'"   39.4","W,0813,x"', "EMXT_ATTRIBUTES"),
        (b'"     20.69","W"', b'"","W"', "TAVG"),
    ],
)
def test_bad_value_or_attribute_is_reported(old: bytes, new: bytes, message: str) -> None:
    data = gsoy_fixture("USW00012979")
    assert data.count(old) == 1
    with pytest.raises(FileError) as error:
        parse("USW00012979", data.replace(old, new))
    assert error.value.line == 4  # the 2019 row
    assert message in error.value.message


def test_bad_year_is_reported() -> None:
    content = lines("USC00506672")
    content[2] = content[2].replace(b'"1905"', b'"19O5"')
    with pytest.raises(FileError) as error:
        parse("USC00506672", b"\n".join(content))
    assert error.value.line == 3
    assert "DATE" in error.value.message


def test_duplicate_year_is_reported() -> None:
    content = lines("USC00506672")
    content[2] = content[2].replace(b'"1905"', b'"1902"')
    with pytest.raises(FileError) as error:
        parse("USC00506672", b"\n".join(content))
    assert error.value.line == 3
    assert "1902" in error.value.message


def test_station_id_must_match_the_file_name() -> None:
    with pytest.raises(FileError) as error:
        parse_station_file("USC00000000.csv", gsoy_fixture("USC00506672"), MAPPING)
    assert error.value.line == 2


def test_station_metadata_must_not_change_between_rows() -> None:
    content = lines("USC00506672")
    content[2] = content[2].replace(b'"58.98388"', b'"58.98389"')
    with pytest.raises(FileError) as error:
        parse("USC00506672", b"\n".join(content))
    assert error.value.line == 3


@pytest.mark.parametrize(
    ("data", "line"),
    [
        (b"", 1),
        (b"\xff\xfe not a csv", 1),
        (b'"STATION","DATE"\n', 1),
        (b'"STATION","DATE","LATITUDE","LONGITUDE","ELEVATION","NAME","TAVG"\n', 1),
        (
            b'"STATION","DATE","LATITUDE","LONGITUDE","ELEVATION","NAME","TAVG","TMAX_ATTRIBUTES"\n',
            1,
        ),
        (
            b'"STATION","DATE","LATITUDE","LONGITUDE","ELEVATION","NAME","TAVG","TAVG_ATTRIBUTES"\n',
            1,
        ),
        (
            b'"STATION","DATE","LATITUDE","LONGITUDE","ELEVATION","NAME","TAVG","TAVG_ATTRIBUTES"\n'
            b'"USC00506672","1902","95.0","-158.4",,"X","     1.00","W"\n',
            2,
        ),
        (
            b'"STATION","DATE","LATITUDE","LONGITUDE","ELEVATION","NAME","TAVG","TAVG_ATTRIBUTES"\n'
            b'"USC00506672","1902","","-158.4",,"X","     1.00","W"\n',
            2,
        ),
        (
            b'"STATION","DATE","LATITUDE","LONGITUDE","ELEVATION","NAME","TAVG","TAVG_ATTRIBUTES"\n'
            b'"USC00506672","1902","58.9","-158.4",,"X","     1.00","W\n',
            2,
        ),
    ],
    ids=[
        "empty",
        "not-ascii",
        "short-header",
        "unpaired-column",
        "wrong-attribute-column",
        "header-only",
        "latitude-out-of-range",
        "latitude-missing",
        "unterminated-quote",
    ],
)
def test_malformed_files_are_rejected(data: bytes, line: int) -> None:
    with pytest.raises(FileError) as error:
        parse("USC00506672", data)
    assert error.value.line == line
    assert error.value.message
