"""Decadal values and trends of one country's series for one measurement.

Both read the rows the aggregate stage writes (year, value, anomaly, shown) and use only
the shown years, as docs/design/methodology.md, "Decades and trends", says.
"""

import numpy as np
import polars as pl

from climate_diary.trends.method import Method, load_method
from climate_diary.trends.stats import ols_trend, theil_sen

DECADE_SCHEMA = pl.Schema(
    {
        "kind": pl.String,
        "first_year": pl.Int16,
        "last_year": pl.Int16,
        "years": pl.Int16,
        "value": pl.Float64,
        "anomaly": pl.Float64,
        "change": pl.Float64,
        "given": pl.Boolean,
        "reason": pl.String,
    }
)
TREND_SCHEMA = pl.Schema(
    {
        "period": pl.String,
        "first_year": pl.Int16,
        "last_year": pl.Int16,
        "years": pl.Int16,
        "rate": pl.Float64,
        "rate_low": pl.Float64,
        "rate_high": pl.Float64,
        "theil_sen": pl.Float64,
        "mean_year": pl.Float64,
        "mean_anomaly": pl.Float64,
        "r1": pl.Float64,
        "n_eff": pl.Float64,
        "given": pl.Boolean,
        "reason": pl.String,
    }
)
SINCE = "since_{year}"
RECORD = "record"
PER_DECADE = 10

NO_SHOWN_YEARS = "no shown years"
NO_FIRST_DECADE = "no shown year in the first decade"
NO_LAST_DECADE = "no shown year in the last decade"
TOO_SPARSE = "under {share} % of the years shown"
TOO_SHORT = "fewer than {years} shown years"
TOO_PERSISTENT = "too much year-to-year persistence for an interval"
FEW_IN_PERIOD = "fewer than {need} of {length} years shown"


def _shown(rows: pl.DataFrame) -> pl.DataFrame:
    return rows.filter(pl.col("shown")).select("year", "value", "anomaly").sort("year")


def _period(shown: pl.DataFrame, kind: str, first: int, last: int, need: int) -> dict:
    part = shown.filter(pl.col("year").is_between(first, last))
    given = part.height >= need
    return {
        "kind": kind,
        "first_year": first,
        "last_year": last,
        "years": part.height,
        "value": part["value"].mean() if given else None,
        "anomaly": part["anomaly"].mean() if given else None,
        "given": given,
        "reason": None if given else FEW_IN_PERIOD.format(need=need, length=last - first + 1),
    }


def decades(rows: pl.DataFrame, method: Method | None = None) -> pl.DataFrame:
    """One row per decade (1991–2000 style) from the series' first to its last year, and
    one per 30-year normal period. A period is given when enough of its years are shown;
    `change` is its anomaly minus that of the period of the same kind just before it, when
    both are given."""
    method = method or load_method()
    shown = _shown(rows)
    size = method.decade_years
    periods: list[dict] = []
    if rows.height:
        start = (int(rows["year"].min()) - 1) // size * size + 1
        for first in range(start, int(rows["year"].max()) + 1, size):
            periods.append(
                _period(shown, "decade", first, first + size - 1, method.decade_min_shown)
            )
    for first, last in method.normals:
        periods.append(_period(shown, "normal", first, last, method.normal_min_shown))
    previous: dict[str, dict] = {}
    for period in periods:
        before = previous.get(period["kind"])
        period["change"] = (
            period["anomaly"] - before["anomaly"]
            if period["given"] and before is not None and before["given"]
            else None
        )
        previous[period["kind"]] = period
    return pl.DataFrame(periods, schema=DECADE_SCHEMA)


def window_trend(
    shown: pl.DataFrame, period: str, first: int | None, last: int | None, method: Method
) -> dict[str, object]:
    """One trend of the anomalies in `shown` over `first` to `last`, by the rules of `trends`."""
    row: dict[str, object] = dict.fromkeys(TREND_SCHEMA.names())
    row.update(period=period, first_year=first, last_year=last, given=False)
    if first is None or last is None:
        row.update(years=0, reason=NO_SHOWN_YEARS)
        return row
    years = shown.filter(pl.col("year").is_between(first, last))
    row["years"] = years.height
    length = last - first + 1
    reason = None
    if years.is_empty():
        reason = NO_SHOWN_YEARS
    elif years["year"].min() > first + method.decade_years - 1:
        reason = NO_FIRST_DECADE
    elif years["year"].max() < last - method.decade_years + 1:
        reason = NO_LAST_DECADE
    elif years.height < method.min_share * length:
        reason = TOO_SPARSE.format(share=round(method.min_share * 100))
    elif years.height < method.min_years:
        reason = TOO_SHORT.format(years=method.min_years)
    if reason is not None:
        row["reason"] = reason
        return row
    x = years["year"].to_numpy().astype(np.float64)
    y = years["anomaly"].to_numpy()
    fit = ols_trend(x, y, method.interval)
    row.update(r1=fit.r1, n_eff=fit.n_eff)
    if fit.low is None or fit.high is None:
        row["reason"] = TOO_PERSISTENT
        return row
    row.update(
        rate=fit.slope * PER_DECADE,
        rate_low=fit.low * PER_DECADE,
        rate_high=fit.high * PER_DECADE,
        theil_sen=theil_sen(x, y) * PER_DECADE,
        # Least squares puts the line through this point, and the interval turns about it.
        mean_year=float(x.mean()),
        mean_anomaly=float(y.mean()),
        given=True,
    )
    return row


def trends(rows: pl.DataFrame, end_year: int | None, method: Method | None = None) -> pl.DataFrame:
    """Two trends of the shown anomalies, in their unit per decade: since 1971, ending at
    `end_year` (the same for every country: the last year shown anywhere), and over the
    whole shown record. A trend is given only when its window has a shown year in its
    first and last decade, at least 70 % of its years shown and at least 30 shown years;
    otherwise `reason` says which rule failed first."""
    method = method or load_method()
    shown = _shown(rows).filter(pl.col("anomaly").is_not_null())
    since = method.since if end_year is not None else None
    record = (int(shown["year"].min()), int(shown["year"].max())) if shown.height else (None, None)
    return pl.DataFrame(
        [
            window_trend(shown, SINCE.format(year=method.since), since, end_year, method),
            window_trend(shown, RECORD, *record, method),
        ],
        schema=TREND_SCHEMA,
    )
