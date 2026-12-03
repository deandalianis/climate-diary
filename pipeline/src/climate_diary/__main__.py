"""Command line entry point: `climate-diary` or `python -m climate_diary`."""

import argparse
from collections.abc import Sequence

from climate_diary import __version__


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="climate-diary",
        description="Build the Climate Diary data files.",
    )
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")
    parser.parse_args(argv)
    parser.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
