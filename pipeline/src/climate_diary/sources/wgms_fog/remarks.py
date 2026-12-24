"""What the free-text remarks of the database say of a value.

The source has no columns for these, so each rule rests on its own wordings. They were read
against all remarks of version 2026-02-10 (docs/design/glaciers.md); the run report lists the
remarks each rule matched, so that a new wording can be seen.
"""

import re

PRELIMINARY, RECENT, REPORTED = "preliminary", "recent", "reported"
SPREAD, RECONSTRUCTED = "spread", "reconstructed"
INCLUDED, LEFT_OUT, NOT_STATED = "included", "left_out", "not_stated"

_PRELIMINARY = re.compile(r"\b(prelim|provis)", re.IGNORECASE)
_SPREAD = re.compile(
    r"multi-?annual observation"
    r"|two-year balance"
    r"|half of (the total|\d{4}\s*[-–]\s*\d{4}) balance"  # noqa: RUF001
    r"|average value inferred from measurements over two years"
    r"|inferred average balance"
    r"|obtained from the \d{4}[-–]\d{2} mass balance"  # noqa: RUF001
    r"|estimated from geodetic mass balance measured between",
    re.IGNORECASE,
)
_RECONSTRUCTED = re.compile(
    r"annual balance( and winter balance)?\s*=\s*reconstructed", re.IGNORECASE
)
# Read in one remark, up to the next `|`
_LEFT_OUT = re.compile(
    r"\bexclud\w*\b[^|]*\bcalving"
    r"|\bcalving\b[^|]*\bexclud"
    r"|\bnot includ\w*\b[^|]*\bcalving"
    r"|\bignor\w*\b[^|]*\bcalving"
    r"|\b(ba|net)\s*\+\s*calving",  # a second number, beside the value
    re.IGNORECASE,
)
_INCLUDED = re.compile(r"\binclud\w*\b[^|]*\bcalving", re.IGNORECASE)
_NAMES_LOSS = re.compile(
    r"calv|break-?off|surface mass balance|\bSMB\b|non-?surface", re.IGNORECASE
)


def is_preliminary(remarks: str) -> bool:
    return bool(_PRELIMINARY.search(remarks))


def method(remarks: str) -> str | None:
    """How a value was made, where the remarks say it was not measured in its year."""
    if _SPREAD.search(remarks):
        return SPREAD
    return RECONSTRUCTED if _RECONSTRUCTED.search(remarks) else None


def calving(remarks: str) -> str:
    """Whether the remarks say that ice lost by calving is in the value."""
    if _LEFT_OUT.search(remarks):
        return LEFT_OUT
    return INCLUDED if _INCLUDED.search(remarks) else NOT_STATED


def names_loss(remarks: str) -> bool:
    """Whether the remarks name calving or what else a balance can leave out."""
    return bool(_NAMES_LOSS.search(remarks))


def together(values: list[str]) -> str:
    """What `calving` is of several years: left out if in any, included only if in all."""
    if LEFT_OUT in values:
        return LEFT_OUT
    return INCLUDED if values and set(values) == {INCLUDED} else NOT_STATED
