"""One country's yearly series for one measurement, from its stations' values.

The steps are numbered as in docs/design/country-yearly-series.md.
"""

import warnings

import numpy as np
import polars as pl

from climate_diary.aggregate.method import Kind, Method

NOT_APPLICABLE = "threshold never reached"
NEARLY_EVERY_DAY = "threshold reached nearly every day"
MOSTLY_AT_LIMIT = "most years have no freeze before or after summer"
NO_STATION = "no station takes part"
NO_STATION_THIS_YEAR = "no station takes part this year"
NOT_SETTLED = "station normals did not settle"
NO_BASELINE = "no 1991–2020 baseline"
TOO_FEW_STATIONS = "too few stations"
TOO_FEW_BOXES = "too few boxes"

FEWER_YEARS = "fewer than 10 years"
ALL_ZERO = "all zero"
NOT_CONNECTED = "not connected"

ROW_SCHEMA = pl.Schema(
    {
        "year": pl.Int16,
        "value": pl.Float64,
        "anomaly": pl.Float64,
        "anomaly_low": pl.Float64,
        "anomaly_high": pl.Float64,
        "normal": pl.Float64,
        "stations": pl.Int32,
        "boxes": pl.Int32,
        "boxes_ever": pl.Int32,
        "coverage": pl.Float64,
        "station_land_share": pl.Float64,  # of the country's land, in boxes with a station
        "shown": pl.Boolean,
        "reason": pl.String,
    }
)


def split_records(station: np.ndarray, year: np.ndarray, gap_years: int) -> np.ndarray:
    """Step 2: a record number for each value (sorted by station, then year), starting a
    new record at each station and where `gap_years` or more years are missing."""
    start = np.ones(len(year), dtype=bool)
    start[1:] = (station[1:] != station[:-1]) | (np.diff(year) - 1 >= gap_years)
    return np.cumsum(start) - 1


def _components(record: np.ndarray, year: np.ndarray, records: int) -> np.ndarray:
    """For each record, the lowest record number it is joined to through shared years."""
    label = np.arange(records)
    year_slot = year - year.min()
    while True:
        lowest_in_year = np.full(int(year_slot.max()) + 1, records)
        np.minimum.at(lowest_in_year, year_slot, label[record])
        joined = label.copy()
        np.minimum.at(joined, record, lowest_in_year[year_slot])
        while not np.array_equal(joined, joined[joined]):
            joined = joined[joined]
        if np.array_equal(joined, label):
            return label
        label = joined


def take_part(
    record: np.ndarray, year: np.ndarray, value: np.ndarray, kind: Kind, min_years: int
) -> tuple[np.ndarray, dict[str, int]]:
    """Step 3: whether each value's record takes part, and how many records were left out
    why. Of the groups joined by shared years, the one with the most values takes part
    (ties: the group whose first record sorts first)."""
    records = int(record.max()) + 1
    per_record = np.bincount(record, minlength=records)
    short = per_record < min_years
    zero = ~short & (np.bincount(record, np.abs(value), minlength=records) == 0)
    if kind != "ratio":
        zero[:] = False
    candidate = ~short & ~zero
    connected = np.zeros(records, dtype=bool)
    usable = candidate[record]
    if usable.any():
        label = _components(record[usable], year[usable], records)
        sizes = np.bincount(label[record[usable]], minlength=records)
        connected = candidate & (label == int(np.argmax(sizes)))
    left_out = {
        FEWER_YEARS: int(short.sum()),
        ALL_ZERO: int(zero.sum()),
        NOT_CONNECTED: int((candidate & ~connected).sum()),
    }
    return connected[record], {reason: count for reason, count in left_out.items() if count}


def fit_normals(
    record_index: np.ndarray,
    year_index: np.ndarray,
    values: np.ndarray,
    kind: Kind,
    method: Method,
) -> tuple[np.ndarray | None, int]:
    """Step 4: each record's normal by alternating means, and the rounds it took; None if
    they did not settle within the method's rounds.

    Alternating means close in on the solution geometrically, so a small step can still
    leave a large error when the steps shrink slowly (records chained by single shared
    years). The fit stops when the error left, estimated from how fast the steps shrink,
    is within the tolerance in two rounds running. Normals start at each record's mean, and
    the first round's step, which carries the move from that start, gives no rate."""
    records = int(record_index.max()) + 1
    years = int(year_index.max()) + 1
    per_record = np.bincount(record_index, minlength=records)
    per_year = np.bincount(year_index, minlength=years)
    ratio = kind == "ratio"
    effect = np.ones(years) if ratio else np.zeros(years)
    record_totals = np.bincount(record_index, weights=values, minlength=records)
    normal = record_totals / per_record
    previous = 0.0
    settled = 0
    for rounds in range(1, method.fit_max_rounds + 1):
        if ratio:
            new_normal = record_totals / np.bincount(
                record_index, weights=effect[year_index], minlength=records
            )
            new_effect = np.bincount(
                year_index, weights=values / new_normal[record_index], minlength=years
            ) / np.maximum(per_year, 1)
        else:
            new_normal = (
                np.bincount(record_index, weights=values - effect[year_index], minlength=records)
                / per_record
            )
            new_effect = np.bincount(
                year_index, weights=values - new_normal[record_index], minlength=years
            ) / np.maximum(per_year, 1)
        change = max(np.abs(new_normal - normal).max(), np.abs(new_effect - effect).max())
        normal, effect = new_normal, new_effect
        shrink = change / previous if previous and rounds > 2 else np.inf
        previous = change
        if change == 0:
            return normal, rounds
        if shrink < 1 and change * shrink / (1 - shrink) <= method.fit_tolerance:
            settled += 1
            if settled == 2:
                return normal, rounds
        else:
            settled = 0
    return None, method.fit_max_rounds


def _country_means(
    draws: np.ndarray,
    anomalies: np.ndarray,
    present: np.ndarray,
    station_box: np.ndarray,
    weights: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    """Step 7 for each draw (a row of how often each station counts): the area-weighted
    mean of box means, per year (NaN without a box), and the number of boxes."""
    filled = np.where(present, anomalies, 0.0)
    total = np.zeros((draws.shape[0], anomalies.shape[1]))
    weight_sum = np.zeros_like(total)
    boxes = np.zeros_like(total)
    for box in np.unique(station_box):
        members = station_box == box
        sums = draws[:, members] @ filled[members]
        counts = draws[:, members] @ present[members]
        reporting = counts > 0
        mean = np.divide(sums, counts, out=np.zeros_like(sums), where=reporting)
        total += weights[box] * mean
        weight_sum += weights[box] * reporting
        boxes += reporting
    with np.errstate(invalid="ignore", divide="ignore"):
        return np.where(weight_sum > 0, total / weight_sum, np.nan), boxes


def days_in_year(years: np.ndarray) -> np.ndarray:
    """365 or 366, the most a count of days can reach."""
    leap = (years % 4 == 0) & ((years % 100 != 0) | (years % 400 == 0))
    return np.where(leap, 366.0, 365.0)


def _rows(columns: dict[str, object]) -> pl.DataFrame:
    return pl.DataFrame(columns, schema=ROW_SCHEMA)


def country_series(
    values: pl.DataFrame,
    *,
    kind: Kind,
    box_weights: dict[int, float],
    small: bool,
    method: Method,
    never_below_zero: bool = False,
) -> tuple[pl.DataFrame, dict[str, object]]:
    """One row per year with a value in `values` (columns station, year, value, box, and
    `at_limit` where a value can be cut off at the end of its year).

    `box_weights` gives each box's area in the country, `small` whether the country is
    small enough for the one-station rule, `never_below_zero` whether the measurement is a
    count or total (its value, anomaly and band are then floored at zero, and those of a
    count of days end at the days of the year). Returns the rows (`ROW_SCHEMA`) and what
    the report needs: records taking part, records left out by reason, fitting rounds.
    """
    station_names, station_all = np.unique(values["station"].to_numpy(), return_inverse=True)
    year_all = values["year"].to_numpy().astype(np.int64)
    order = np.lexsort((year_all, station_all))
    station_all, year_all = station_all[order], year_all[order]
    value_all = values["value"].to_numpy()[order]
    box_all = values["box"].to_numpy().astype(np.int64)[order]
    all_years = np.unique(year_all)
    n_years = len(all_years)
    record_all = split_records(station_all, year_all, method.gap_split_years)
    taking_part, left_out = take_part(
        record_all, year_all, value_all, kind, method.record_min_years
    )
    record_ids, record_index = np.unique(record_all[taking_part], return_inverse=True)
    info: dict[str, object] = {"records": len(record_ids), "left_out": left_out, "rounds": 0}
    nulls = [None] * n_years
    not_applicable = kind == "count" and not (value_all != 0).any()

    def without_series(reason: str) -> pl.DataFrame:
        return _rows(
            {
                "year": all_years,
                **{column: nulls for column in ("value", "anomaly", "anomaly_low")},
                **{column: nulls for column in ("anomaly_high", "normal")},
                **{column: [0] * n_years for column in ("stations", "boxes", "boxes_ever")},
                "coverage": [0.0] * n_years,
                "station_land_share": [0.0] * n_years,
                "shown": [False] * n_years,
                "reason": [NOT_APPLICABLE if not_applicable else reason] * n_years,
            }
        )

    if not taking_part.any():
        return without_series(NO_STATION), info

    # Step 4 and 5: normals and station anomalies.
    year_index = np.searchsorted(all_years, year_all[taking_part])
    raw = value_all[taking_part]
    record_box_of_value = box_all[taking_part]
    normals, info["rounds"] = fit_normals(record_index, year_index, raw, kind, method)
    if normals is None:
        info["not_settled"] = True
        return without_series(NOT_SETTLED), info
    record_normal = normals[record_index]
    station_anomaly = raw / record_normal if kind == "ratio" else raw - record_normal

    # A station has one record in a given year, so the anomaly table is per station.
    stations, station_index = np.unique(station_all[taking_part], return_inverse=True)
    anomalies = np.zeros((len(stations), n_years))
    present = np.zeros((len(stations), n_years))
    anomalies[station_index, year_index] = station_anomaly
    present[station_index, year_index] = 1.0
    station_box = np.zeros(len(stations), dtype=np.int64)
    station_box[station_index] = record_box_of_value
    boxes_ever = np.unique(station_box)
    weights = np.zeros(int(boxes_ever.max()) + 1)
    for box in boxes_ever:
        weights[box] = box_weights[int(box)]

    # Steps 7 and 8: the country anomaly in the fit's own zero, and coverage.
    country, boxes = _country_means(
        np.ones((1, len(stations))), anomalies, present, station_box, weights
    )
    country, boxes = country[0], boxes[0].astype(np.int64)
    reporting = present.sum(axis=0).astype(np.int64)
    coverage = boxes / len(boxes_ever)
    # `coverage` counts only boxes that ever had a station; this is of all the country's land
    has_station = np.array([present[station_box == box].any(axis=0) for box in boxes_ever])
    station_land_share = weights[boxes_ever] @ has_station / sum(box_weights.values())
    min_stations = method.min_stations_small_country if small else method.min_stations
    enough_boxes = coverage >= method.coverage_min_share
    enough_stations = reporting >= min_stations
    covered = enough_boxes & enough_stations

    # Step 9: the 1991-2020 baseline. Without any 1991-2020 value there is no anomaly.
    in_base = (all_years >= method.base_first) & (all_years <= method.base_last)
    has_baseline = int((in_base & covered).sum()) >= method.baseline_min_years
    base_years = in_base & covered if has_baseline else in_base & ~np.isnan(country)
    base = float(country[base_years].mean()) if base_years.any() else None

    # Step 10: the country normal, from the mean record normal in each box ever used.
    record_box = np.zeros(len(record_ids), dtype=np.int64)
    record_box[record_index] = record_box_of_value
    box_normal = np.array([normals[record_box == box].mean() for box in boxes_ever])
    box_weight = weights[boxes_ever]
    mean_normal = float((box_normal * box_weight).sum() / box_weight.sum())

    # Step 11: resample stations, normals and baseline fixed.
    rng = np.random.default_rng(method.seed)
    draws = rng.multinomial(
        len(stations), np.full(len(stations), 1 / len(stations)), size=method.resamples
    ).astype(float)
    resampled, _ = _country_means(draws, anomalies, present, station_box, weights)
    # The band is the spread of the resamples around their own mean, put around the
    # estimate: resampling drops single-station boxes, which moves the resamples' centre.
    tail = (1 - method.interval) / 2 * 100
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # a year no resample has a value in
        centre = np.nanmean(resampled, axis=0)
        low = country + np.nanpercentile(resampled, tail, axis=0) - centre
        high = country + np.nanpercentile(resampled, 100 - tail, axis=0) - centre
    one_station = reporting < 2  # nothing to resample: no band rather than a zero-width one
    low[one_station] = np.nan
    high[one_station] = np.nan

    def scaled(series: np.ndarray) -> np.ndarray:
        if base is None:
            return np.full(n_years, np.nan)
        return series / base * 100 if kind == "ratio" else series - base

    # Step 10: the value does not depend on the baseline; the normal and anomalies do.
    anomaly, anomaly_low, anomaly_high = scaled(country), scaled(low), scaled(high)
    value = mean_normal * country if kind == "ratio" else mean_normal + country
    normal = (
        None if base is None else (mean_normal * base if kind == "ratio" else mean_normal + base)
    )
    if never_below_zero:
        # A country value of a count or total cannot be negative, though normal + anomaly
        # can be when only some stations report (Dean, 2026-12-03).
        value = np.maximum(value, 0.0)
        if normal is not None:
            floor = 0.0 if kind == "ratio" else -normal
            anomaly, anomaly_low, anomaly_high = (
                np.maximum(series, floor) for series in (anomaly, anomaly_low, anomaly_high)
            )
        if kind == "count":
            # Nor can a count of days pass the length of its year: normal + anomaly can,
            # where nearly every day counts (days of 21.1 °C in the tropics).
            most = days_in_year(all_years)
            value = np.minimum(value, most)
            if normal is not None:
                anomaly, anomaly_low, anomaly_high = (
                    np.minimum(series, most - normal)
                    for series in (anomaly, anomaly_low, anomaly_high)
                )

    # A count near the length of the year has nowhere to go but down: what moves it is the
    # days its stations miss, not the weather.
    nearly_every_day = kind == "count" and (
        (mean_normal if normal is None else normal) > method.count_max_normal
    )

    # A season cut off on a side by the end of its year says only "at least this long". Where
    # most are, the limit makes the series (docs/design/frost-free-season.md).
    mostly_at_limit = False
    if "at_limit" in values.columns:
        at_limit = values["at_limit"].to_numpy()[order][taking_part]
        years = year_all[taking_part]
        based = (years >= method.base_first) & (years <= method.base_last)
        judged = at_limit[based] if based.any() else at_limit
        mostly_at_limit = float(judged.mean()) > method.count_max_limit_share

    reasons: list[str | None] = []
    for i in range(n_years):
        if not_applicable:
            reasons.append(NOT_APPLICABLE)
        elif nearly_every_day:
            reasons.append(NEARLY_EVERY_DAY)
        elif mostly_at_limit:
            reasons.append(MOSTLY_AT_LIMIT)
        elif reporting[i] == 0:
            reasons.append(NO_STATION_THIS_YEAR)
        elif not enough_stations[i]:
            reasons.append(TOO_FEW_STATIONS)
        elif not enough_boxes[i]:
            reasons.append(TOO_FEW_BOXES)
        elif not has_baseline:
            reasons.append(NO_BASELINE)
        else:
            reasons.append(None)

    def column(series: np.ndarray) -> list[float | None]:
        return [None if np.isnan(item) else float(item) for item in series]

    return _rows(
        {
            "year": all_years,
            "value": column(value),
            "anomaly": column(anomaly),
            "anomaly_low": column(anomaly_low),
            "anomaly_high": column(anomaly_high),
            "normal": [normal] * n_years,
            "stations": reporting,
            "boxes": boxes,
            "boxes_ever": [len(boxes_ever)] * n_years,
            "coverage": coverage,
            "station_land_share": station_land_share,
            "shown": [reason is None for reason in reasons],
            "reason": reasons,
        }
    ), info
