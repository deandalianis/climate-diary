"""Stage outputs for the publish tests: small, but written by the real aggregate stage."""

import hashlib
import json
from pathlib import Path

import polars as pl
from shapely.geometry import box
from test_cckp_cmip6_levels import SLOPES, write_model
from wgms_fixture import database_zip

from climate_diary.aggregate.run import run as aggregate
from climate_diary.assign.boundaries import Country, write_boundaries
from climate_diary.country_series import SCHEMA as SERIES_SCHEMA
from climate_diary.country_series import WORLD, write_country_series
from climate_diary.sources.cckp_cmip6.levels.run import run as cckp_levels
from climate_diary.sources.cckp_cmip6.parse import PERCENTILES, PERIODS, SCENARIOS
from climate_diary.sources.cckp_cmip6.run import run as cckp_cmip6
from climate_diary.sources.cckp_era5.compare import run as compare_era5
from climate_diary.sources.wgms_fog import REPORT as GLACIER_REPORT
from climate_diary.sources.wgms_fog.run import run as wgms_fog
from climate_diary.trends.method import load_method
from climate_diary.trends.run import compute
from climate_diary.trends.run import run as trends_run

COUNTRIES = [
    Country("SML", "SM", "Small", None, box(0, 0, 2.5, 2.5)),
    Country("BIG", "BG", "Big", None, box(10, 40, 15, 45)),
    Country("NON", "NN", "No stations", None, box(30, 0, 32, 2)),
]
YEARS = range(1961, 2021)
GSOY_LAST_MODIFIED = "Fri, 28 Nov 2026 06:12:00 GMT"
FLAGS = {"measurement_flag": pl.String}  # else a column of nulls has no type
GHCNM_LAST_MODIFIED = "Thu, 27 Nov 2026 01:16:35 GMT"
GHCNM_SML_YEARS = range(2000, 2021)  # too short for a page series: GSOY stands in
GML_LAST_MODIFIED = "Mon, 01 Jun 2026 10:00:00 GMT"
# BIG mixes restricted and other values: one year of ECA&D at B1, in precipitation and in
# days with a maximum of 0 °C or less, the rest from US networks.
# SML's GHCN-Monthly series has one synoptic month at S1 (not in the US).
RESTRICTED_GSOY = ("B1", 1990)
RESTRICTED_GHCNM = ("S1", 2005)


TABLE_ORDER = {
    "country-series": ["country", "measurement", "source", "year"],
    "country-decadal": ["country", "measurement", "source", "kind", "first_year"],
    "country-trends": ["country", "measurement", "source", "period"],
    "country-smoothed": ["country", "measurement", "source", "year"],
    "station-years": ["station", "year", "measurement", "source"],
}


def read_table(folder: Path, stem: str, *, restricted: bool = False) -> pl.DataFrame:
    """A table of the published set over its sources, sorted by its key: the station sources'
    files, and for the country series every source's."""
    suffix = "-restricted" if restricted else ""
    pattern = "*" if stem == "country-series" else "g*"  # ghcnm, gsoy
    paths = sorted((folder / "tables").glob(f"{pattern}-{stem}{suffix}.parquet"))
    table = pl.concat([pl.read_parquet(path) for path in paths], how="diagonal_relaxed")
    return table.sort(TABLE_ORDER[stem])


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _observation(
    station, year, measurement, value, unit, quality="used", source="gsoy", flag="0", months=None
):
    """One row of a quality table. GSOY gives one source flag; GHCN-Monthly three
    attribute characters a month, the source flag last."""
    row = {
        "source": source,
        "station": station,
        "year": year,
        "measurement": measurement,
        "value": value,
        "unit": unit,
        "measurement_flag": None,
        "quality": quality,
    }
    if source == "gsoy":
        row["source_flag"] = flag
        row["attributes"] = flag
    else:
        months = months or [flag] * 12
        row["source_flag"] = months[0] if len(set(months)) == 1 else None
        row["attributes"] = "".join(f"  {month}" for month in months)
    return row


def _write_json(path: Path, document: object) -> None:
    path.write_text(json.dumps(document, indent=2), encoding="utf-8")


def write_stage_outputs(
    out: Path,
    *,
    gsoy_last_modified: str | None = GSOY_LAST_MODIFIED,
    since_given: bool = False,
    restricted_big: bool = False,
    emissions: bool = False,
    more_era5: bool = False,
    gpcc: bool = False,
) -> Path:
    """gsoy, ghcnm, quality, assign, aggregate, trends and other source outputs with their
    reports; the ERA5 trends and the comparison by the real stages. `since_given` gives the
    station series a trend since 1971 too, `restricted_big` makes BIG's GHCN-Monthly
    series restricted; `emissions` adds CO2 emissions of BIG and NON; `more_era5` adds maximum
    temperature to BIG's stations and to ERA5, and precipitation to ERA5; `gpcc` adds the rain
    gauges' precipitation of BIG and the world."""
    out.mkdir(parents=True, exist_ok=True)
    rows, monthly = [], []
    for year in YEARS:
        warm = 0.02 * (year - 1961) + 0.004321 * (year % 3)
        rows.append(_observation("S1", year, "temperature.mean", 25.0 + warm, "°C"))
        rows.append(_observation("S1", year, "snowfall.total", 0.0, "mm"))
        adjusted = [("B1", 10.5), ("B2", 11.5), ("B3", 12.5)]
        if year in GHCNM_SML_YEARS:
            adjusted.append(("S1", 25.5))
        monthly += [
            _observation(
                station,
                year,
                "temperature.mean",
                base + warm,
                "°C",
                source="ghcnm",
                flag="W",
                # One month of a synoptic summary outside the United States
                months=["W"] * 5 + ["S"] + ["W"] * 6
                if (station, year) == RESTRICTED_GHCNM
                or (restricted_big and (station, year) == ("B1", RESTRICTED_GHCNM[1]))
                else None,
            )
            for station, base in adjusted
        ]
        for i, station in enumerate(("B1", "B2", "B3")):
            rows.append(_observation(station, year, "temperature.mean", 10.0 + i + warm, "°C"))
            rows.append(
                _observation(
                    station,
                    year,
                    "precipitation.total",
                    500.0 * (i + 1) + year % 7,
                    "mm",
                    flag="E" if (station, year) == RESTRICTED_GSOY else "0",
                )
            )
            rows.append(_observation(station, year, "days.min_at_most_-17.8c", 0.0, "days"))
            # The world's series of it is a mean of country series
            rows.append(
                _observation(
                    station,
                    year,
                    "days.max_at_most_0c",
                    30.0 + year % 7,
                    "days",
                    flag="E" if (station, year) == RESTRICTED_GSOY else "0",
                )
            )
            if more_era5:
                rows.append(_observation(station, year, "temperature.max", 15.0 + i + warm, "°C"))
            if year >= 1995:  # too short a record for a page series
                rows.append(
                    _observation(station, year, "degree_days.heating", 2000.0 + year % 5, "°C days")
                )
    rows.append(_observation("S1", 2021, "temperature.mean", 99.0, "°C", "out_of_bounds"))
    # Restricted, at a station with no country: in the restricted station years only
    rows.append(_observation("X1", 2001, "temperature.mean", 9.0, "°C", flag="E"))
    pl.DataFrame(rows, schema_overrides=FLAGS).write_parquet(out / "gsoy-quality.parquet")
    _write_json(
        out / "gsoy-report.json",
        {
            "source": "gsoy",
            "status": "complete",
            "archive": {
                "url": "https://www.ncei.noaa.gov/data/gsoy/archive/gsoy-latest.tar.gz",
                "etag": '"abc"',
                "last_modified": gsoy_last_modified,
                "size": 123,
                "sha256": "1" * 64,
                "downloaded_at": "2026-12-01T00:00:00Z",
                "file": "gsoy-latest.tar.gz",
            },
            "outputs": {"gsoy-observations.parquet": "2" * 64, "gsoy-stations.parquet": "3" * 64},
        },
    )
    _write_json(
        out / "gsoy-quality-report.json",
        {
            "input": {
                "file": "gsoy-observations.parquet",
                "sha256": "2" * 64,
                "status": "complete",
            },
            "outputs": {"gsoy-quality.parquet": sha256(out / "gsoy-quality.parquet")},
        },
    )
    pl.DataFrame(monthly, schema_overrides=FLAGS).write_parquet(out / "ghcnm-quality.parquet")
    _write_json(
        out / "ghcnm-report.json",
        {
            "source": "ghcnm",
            "status": "complete",
            "licence": "No licence stated",
            "citation": "Menne et al. (2017), doi:10.7289/V5XW4GTH",
            "archive": {
                "url": "https://www.ncei.noaa.gov/pub/data/ghcn/v4/ghcnm.tavg.latest.qcf.tar.gz",
                "etag": None,
                "last_modified": GHCNM_LAST_MODIFIED,
                "size": 45,
                "sha256": "7" * 64,
                "file": "ghcnm.tavg.latest.qcf.tar.gz",
            },
            "outputs": {"ghcnm-observations.parquet": "8" * 64},
        },
    )
    _write_json(
        out / "ghcnm-quality-report.json",
        {
            "input": {
                "file": "ghcnm-observations.parquet",
                "sha256": "8" * 64,
                "status": "complete",
            },
            "outputs": {"ghcnm-quality.parquet": sha256(out / "ghcnm-quality.parquet")},
        },
    )
    pl.DataFrame(
        {
            "source": ["gsoy"] * 4 + ["ghcnm"] * 4,
            "station": ["S1", "B1", "B2", "B3"] * 2,
            "name": ["SMALL TOWN", "BIG CITY", "BIG HILL", "BIG BAY"]
            + ["SMALL_TOWN", "BIG_CITY", "BIG_HILL", "BIG_BAY"],
            "elevation": [12.0, 340.5, None, 0.0] * 2,
            "latitude": [1.0, 41.0, 41.0, 43.0] * 2,
            "longitude": [1.0, 11.0, 13.0, 11.0] * 2,
            "country_iso3": ["SML", "BIG", "BIG", "BIG"] * 2,
        }
    ).write_parquet(out / "stations.parquet")
    write_boundaries(COUNTRIES, out / "boundaries.geojson")
    _write_json(
        out / "stations-report.json",
        {
            "inputs": {
                "gsoy": {"files": {"gsoy-observations.parquet": "2" * 64}},
                "ghcnm": {"files": {"ghcnm-observations.parquet": "8" * 64}},
            },
            "natural_earth": {
                "ne_10m_admin_0_countries_iso.zip": {
                    "url": "https://naciscdn.org/naturalearth/10m/cultural/x.zip",
                    "size": 10,
                    "sha256": "4" * 64,
                }
            },
            "outputs": {
                name: sha256(out / name) for name in ("stations.parquet", "boundaries.geojson")
            },
        },
    )
    for source in ("gsoy", "ghcnm"):
        aggregate(out, source=source)
        write_trends(out, source, since_given=since_given)
    gml = pl.DataFrame(
        [
            (
                "noaa_gml",
                WORLD,
                year,
                "co2.concentration.mauna_loa",
                315.0 + 1.4567 * i,
                0.12,
                "ppm",
            )
            for i, year in enumerate(range(1959, 2026))
        ],
        schema=SERIES_SCHEMA,
        orient="row",
    )
    write_country_series(
        out,
        "noaa_gml",
        gml,
        {
            "source": "noaa_gml",
            "status": "complete",
            "licence": "Public domain",
            "series": [
                {
                    "file": "co2_annmean_mlo.csv",
                    "credit": "NOAA GML and Scripps",
                    "citation": None,
                    "version": {
                        "url": "https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_mlo.csv",
                        "etag": None,
                        "last_modified": GML_LAST_MODIFIED,
                        "size": 5,
                        "sha256": "5" * 64,
                    },
                }
            ],
        },
    )
    if emissions:
        write_emissions(out)
    places = (("BIG", 9.0), ("NON", 26.0), ("WLD", 14.0))
    offsets = {"temperature.mean": 0.0} | ({"temperature.max": 5.0} if more_era5 else {})
    era5_rows = [
        ("cckp_era5", code, year, measurement, base + more + 0.03 * (year - 1950), None, "°C")
        for measurement, more in offsets.items()
        for code, base in places
        for year in range(1950, 2026)
    ]
    if more_era5:
        era5_rows += [
            ("cckp_era5", code, year, "precipitation.total", 40 * base + year % 5, None, "mm")
            for code, base in places
            for year in range(1950, 2026)
        ]
    era5 = pl.DataFrame(
        era5_rows,
        schema=SERIES_SCHEMA,
        orient="row",
    )
    write_country_series(
        out,
        "cckp_era5",
        era5,
        {
            "source": "cckp_era5",
            "status": "complete",
            "licence": "CC BY 4.0",
            "credit": "World Bank Climate Change Knowledge Portal; ERA5, Copernicus",
            "citation": "Hersbach et al. (2020), doi:10.1002/qj.3803",
            "grids": {
                measurement: {
                    "variable": f"timeseries-{name}-annual-mean",
                    "version": {
                        "url": f"https://example.org/{name}.nc",
                        "last_modified": "Tue, 01 Sep 2026 00:00:00 GMT",
                        "etag": None,
                        "size": 1,
                        "sha256": digit * 64,
                    },
                }
                for measurement, name, digit in (
                    ("temperature.mean", "tas", "6"),
                    ("temperature.max", "tasmax", "a"),
                    ("precipitation.total", "pr", "b"),
                )
                if measurement in set(era5["measurement"])
            },
        },
    )
    write_era5_stages(out)
    if gpcc:
        write_gpcc(out)
    return out


def write_gpcc(out: Path, areas: tuple[str, ...] = ()) -> None:
    """The rain gauges' precipitation as the gpcc command writes it, for the world, BIG and
    `areas`; too little of the world has a gauge before 1955. Its trends by the real stage."""
    rows = [
        ("gpcc", code, year, "precipitation.total", 800.0 + year % 5 + base, None, "mm")
        + (0.2 if code == WORLD and year < 1955 else 0.654321,)
        for base, code in enumerate(("BIG", *areas, WORLD))
        for year in range(1951, 2020)
    ]
    write_country_series(
        out,
        "gpcc",
        pl.DataFrame(rows, schema={**SERIES_SCHEMA, "coverage": pl.Float64}, orient="row"),
        {
            "source": "gpcc",
            "status": "complete",
            "licence": "CC BY 4.0",
            "credit": "Deutscher Wetterdienst (DWD), GPCC",
            "citation": "Rustemeier et al. (2025), doi:10.5676/DWD_GPCC/MONTHLY_V2025_100",
            "files": [
                {
                    "url": "https://example.org/gpcc_1951_2020.nc.gz",
                    "etag": '"9"',
                    "last_modified": "Mon, 01 Sep 2025 00:00:00 GMT",
                    "size": 9,
                    "sha256": "9" * 64,
                }
            ],
            "inputs": {
                name: sha256(out / name)
                for name in ("boundaries.geojson", "gsoy-country-yearly.parquet")
            },
        },
    )
    trends_run(out, source="gpcc")


def write_emissions(out: Path) -> None:
    """CO2 emissions as the gcb-fossil-co2 command writes them: BIG's totals from 1900 with a
    gap in 1903, NON's from 1950, and values per person from 1950."""
    total, per_person = "co2.emissions.fossil", "co2.emissions.fossil_per_person"
    rows = [
        ("gcb_fossil_co2", code, year, total, 0.12345 + year - first, None, "million tonnes")
        for code, first in (("BIG", 1900), ("NON", 1950))
        for year in range(first, 2026)
        if (code, year) != ("BIG", 1903)
    ]
    rows += [
        ("gcb_fossil_co2", code, year, per_person, 1.98765, None, "tonnes per person")
        for code in ("BIG", "NON")
        for year in range(1950, 2026)
    ]
    write_country_series(
        out,
        "gcb_fossil_co2",
        pl.DataFrame(rows, schema=SERIES_SCHEMA, orient="row"),
        {
            "source": "gcb_fossil_co2",
            "status": "complete",
            "licence": "CC BY 4.0",
            "credit": "Global Carbon Project",
            "citation": "Andrew & Peters (2026)",
            "files": [
                {
                    "file": "GCB2026v11_MtCO2_flat.csv",
                    "url": "https://zenodo.org/records/1/files/GCB2026v11_MtCO2_flat.csv",
                    "etag": None,
                    "last_modified": "Mon, 26 Oct 2026 14:12:43 GMT",
                    "size": 7,
                    "sha256": "7" * 64,
                }
            ],
            "not_in_boundaries": [{"name": "Global", "code": "WLD", "years": None}],
        },
    )


def write_fires(out: Path) -> None:
    """Fires as the gwis-burned-area command writes them: BIG burned enough for a season
    except in 2003, NON never burned."""
    area, cropland, share, season = (
        "fires.burned_area",
        "fires.burned_area.cropland",
        "fires.burned_share",
        "fires.season_length",
    )
    rows = []
    for year in range(2002, 2026):
        burned = 21.466 if year == 2003 else 12345.678
        for code, value in (("BIG", burned), ("NON", 0.0)):
            rows += [
                ("gwis_burned_area", code, year, area, value, None, "hectares"),
                ("gwis_burned_area", code, year, cropland, value / 2, None, "hectares"),
                ("gwis_burned_area", code, year, share, value / 15_000_000, None, "% of land"),
            ]
        if year != 2003:
            rows.append(("gwis_burned_area", "BIG", year, season, 3.0, None, "months"))
    write_country_series(
        out,
        "gwis_burned_area",
        pl.DataFrame(rows, schema=SERIES_SCHEMA, orient="row"),
        {
            "source": "gwis_burned_area",
            "status": "complete",
            "licence": "CC BY 4.0",
            "credit": "GWIS",
            "citation": "European Commission, Joint Research Centre (2026)",
            "files": [
                {
                    "file": "MCD64A1_burned_area_full_dataset_2002_2025.zip",
                    "url": "https://example.org/MCD64A1_burned_area_full_dataset_2002_2025.zip",
                    "etag": '"5b41"',
                    "last_modified": "Tue, 25 Aug 2026 12:18:25 GMT",
                    "size": 8,
                    "sha256": "8" * 64,
                }
            ],
        },
    )


def write_glaciers(out: Path, work: Path) -> None:
    """The outputs of `wgms-fog`, written by the real stage from the fixture. Its glaciers of
    Norway, Peru and Switzerland are put in BIG, those of Kyrgyzstan and the United States in
    NON; the others have no country here."""

    def moved(text: str) -> str:
        for real, made_up in (("NO", "BG"), ("PE", "BG"), ("CH", "BG"), ("KG", "NN"), ("US", "NN")):
            text = text.replace(f"\n{real},", f"\n{made_up},")
        return text

    file = work / "DOI-WGMS-FoG-2026-02-10.zip"
    file.write_bytes(database_zip(glacier=moved))
    wgms_fog(data_dir=out, file=file)
    report = json.loads((out / GLACIER_REPORT).read_text("utf-8"))
    # As a download has it
    report["files"][0] |= {
        "url": f"https://wgms.ch/downloads/{file.name}",
        "last_modified": "Tue, 10 Feb 2026 09:00:00 GMT",
    }
    _write_json(out / GLACIER_REPORT, report)


# CCKP anomaly of each percentile at the first period, SSP1-1.9; each later period and
# scenario adds to it, so every value says where it came from.
ANOMALY = {"median": 1.0, "p10": 0.5, "p90": 1.75}
CCKP_COUNTRIES = {"SML": 0.0, "BIG": 0.2, "NON": 0.4}
SCENARIO_STEP, PERIOD_STEP = 0.1, 0.5


def cckp_anomaly(country: str, scenario: str, period: int, percentile: str) -> float:
    """The made-up anomaly of the answers `write_projections` saves."""
    return round(
        ANOMALY[percentile]
        + CCKP_COUNTRIES[country]
        + SCENARIO_STEP * SCENARIOS.index(scenario)
        + PERIOD_STEP * period,
        4,
    )


def write_projections(out: Path, work: Path, *, levels: bool = False) -> Path:
    """The outputs of `cckp-cmip6`, and with `levels` of `cckp-cmip6-levels`, written by
    the real stages into `out`, from saved answers and small grids made in `work`."""
    answers = work / "cckp-answers"
    answers.mkdir(parents=True, exist_ok=True)
    for index, (first, last) in enumerate(PERIODS):
        data = {
            percentile: {
                scenario: {
                    code: {f"{first}-07": cckp_anomaly(code, scenario, index, percentile)}
                    for code in CCKP_COUNTRIES
                }
                for scenario in SCENARIOS
            }
            for percentile in PERCENTILES
        }
        _write_json(
            answers / f"tas-anomaly-{first}-{last}.json",
            {"metadata": {"status": "success"}, "data": data},
        )
    cckp_cmip6(data_dir=out, files_dir=answers)
    if levels:
        grids = work / "cckp-grids"
        for model, slope in SLOPES.items():
            write_model(grids, model, slope)
        cckp_levels(data_dir=out, files_dir=grids)
    return out


def write_era5_stages(out: Path) -> None:
    """`trends --source cckp_era5` and `compare-era5`, from the tables in `out`."""
    trends_run(out, source="cckp_era5")
    compare_era5(out)


def write_trends(out: Path, source: str = "gsoy", *, since_given: bool = False) -> None:
    """Decadal and trend tables in the layout CLIMATEDIARY-17 writes, from the yearly table,
    and the smoothed lines as the trends stage computes them."""
    every_year = pl.read_parquet(out / f"{source}-country-yearly.parquet")
    compute(every_year, load_method())[2].write_parquet(out / f"{source}-country-smoothed.parquet")
    yearly = every_year.filter(pl.col("shown"))
    keys = ["source", "country", "measurement", "unit", "anomaly_unit"]
    decades = (
        yearly.with_columns(
            kind=pl.lit("decade"),
            first_year=((pl.col("year") - 1) // 10 * 10 + 1).cast(pl.Int16),
        )
        .with_columns(last_year=(pl.col("first_year") + 9).cast(pl.Int16))
        .group_by(*keys, "kind", "first_year", "last_year")
        .agg(
            value=pl.col("value").mean(),
            anomaly=pl.col("anomaly").mean(),
            years=pl.len().cast(pl.Int16),
        )
    )
    normals = pl.concat(
        [
            yearly.filter(pl.col("year").is_between(first, first + 29))
            .group_by(*keys)
            .agg(
                value=pl.col("value").mean(),
                anomaly=pl.col("anomaly").mean(),
                years=pl.len().cast(pl.Int16),
            )
            .with_columns(
                kind=pl.lit("normal"),
                first_year=pl.lit(first, dtype=pl.Int16),
                last_year=pl.lit(first + 29, dtype=pl.Int16),
            )
            for first in (1961, 1991)
        ],
        how="diagonal",
    )
    decadal = (
        pl.concat([decades, normals], how="diagonal")
        .with_columns(
            given=pl.when(pl.col("kind") == "decade")
            .then(pl.col("years") >= 7)
            .otherwise(pl.col("years") >= 21)
        )
        .sort("country", "measurement", "kind", "first_year")
        .with_columns(
            change=(pl.col("anomaly") - pl.col("anomaly").shift(1)).over(
                "country", "measurement", "kind"
            ),
            reason=pl.when(pl.col("given"))
            .then(None)
            .otherwise(pl.lit("fewer than 7 of 10 years shown")),
        )
        .select(
            "source",
            "country",
            "measurement",
            "kind",
            "first_year",
            "last_year",
            "years",
            "value",
            "unit",
            "anomaly",
            "anomaly_unit",
            "change",
            "given",
            "reason",
        )
    )
    decadal.write_parquet(out / f"{source}-country-decadal.parquet")
    series_keys = yearly.select("source", "country", "measurement", "anomaly_unit").unique()
    trends = pl.concat(
        [
            series_keys.with_columns(
                period=pl.lit(period),
                first_year=pl.lit(first, dtype=pl.Int16),
                last_year=pl.lit(2020, dtype=pl.Int16),
                years=pl.lit(2021 - first, dtype=pl.Int16),
                rate=pl.lit(0.123456 if given else None, dtype=pl.Float64),
                rate_low=pl.lit(-0.0001 if given else None, dtype=pl.Float64),
                rate_high=pl.lit(0.25 if given else None, dtype=pl.Float64),
                theil_sen=pl.lit(0.12 if given else None, dtype=pl.Float64),
                mean_year=pl.lit((first + 2020) / 2 if given else None, dtype=pl.Float64),
                mean_anomaly=pl.lit(-0.054321 if given else None, dtype=pl.Float64),
                r1=pl.lit(0.123456 if given else None, dtype=pl.Float64),
                n_eff=pl.lit(41.2345 if given else None, dtype=pl.Float64),
                given=pl.lit(given),
                reason=pl.lit(None if given else "fewer than 30 shown years", dtype=pl.String),
            )
            for period, first, given in (("record", 1961, True), ("since_1971", 1971, since_given))
        ]
    ).sort("country", "measurement", "period")
    trends = trends.select(
        "source",
        "country",
        "measurement",
        "period",
        "first_year",
        "last_year",
        "years",
        "anomaly_unit",
        "rate",
        "rate_low",
        "rate_high",
        "theil_sen",
        "mean_year",
        "mean_anomaly",
        "r1",
        "n_eff",
        "given",
        "reason",
    )
    trends.write_parquet(out / f"{source}-country-trends.parquet")
    _write_json(
        out / f"{source}-country-trends-report.json",
        {
            "inputs": {
                f"{source}-country-yearly.parquet": sha256(out / f"{source}-country-yearly.parquet")
            },
            # The ERA5 "since 1971" window ends where the primary station source's does
            "measurements": {
                measurement: {"end_year": 2020}
                for measurement in sorted(set(yearly["measurement"]))
            },
            "outputs": {
                name: sha256(out / name)
                for name in (
                    f"{source}-country-decadal.parquet",
                    f"{source}-country-trends.parquet",
                    f"{source}-country-smoothed.parquet",
                )
            },
        },
    )
