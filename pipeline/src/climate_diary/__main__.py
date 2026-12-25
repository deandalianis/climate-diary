"""Command line entry point: `climate-diary` or `python -m climate_diary`."""

import argparse
import os
import sys
from collections.abc import Sequence
from pathlib import Path

from climate_diary import __version__
from climate_diary.refresh import TOLERANCE
from climate_diary.sources import STATION_SOURCES

MAX_ERRORS_SHOWN = 20
EXIT_FAILED = 1
EXIT_PARTIAL = 2  # outputs written, but some archive files were rejected
EXIT_UNCHANGED = 3  # `check-sources`: no source changed since the live release


def _share(text: str) -> float:
    try:
        value = float(text)
    except ValueError:
        raise argparse.ArgumentTypeError("must be a number between 0 and 1") from None
    if not 0 <= value <= 1:
        raise argparse.ArgumentTypeError("must be a number between 0 and 1")
    return value


def _print_errors(errors: list[dict[str, object]]) -> None:
    for error in errors[:MAX_ERRORS_SHOWN]:
        where = f"{error['entry']}, line {error['line']}" if error["line"] else str(error["entry"])
        print(f"  rejected {where}: {error['message']}", file=sys.stderr)
    if len(errors) > MAX_ERRORS_SHOWN:
        print(f"  ... and {len(errors) - MAX_ERRORS_SHOWN} more", file=sys.stderr)


def _gsoy(args: argparse.Namespace) -> int:
    # Imported here so `--version` and `--help` do not load Polars.
    from climate_diary.sources.gsoy import ARCHIVE_URL
    from climate_diary.sources.gsoy.download import DownloadError
    from climate_diary.sources.gsoy.run import RunFailed, run

    try:
        report = run(
            out_dir=args.out,
            archive=args.archive,
            cache_dir=args.cache_dir,
            url=args.url or ARCHIVE_URL,
            offline=args.offline,
            max_failed_share=args.max_failed_share,
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except RunFailed as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        _print_errors(error.errors)
        return EXIT_FAILED
    except OSError as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return EXIT_FAILED

    files = report["files"]
    years = report["years"]
    print(
        f"GSOY: read {files['read']} station files, {report['station_years']} station-years, "
        f"{report['observations']} observations, {years['first']} to {years['last']}, "
        f"in {report['seconds']} s. Written to {args.out}."
    )
    if report["status"] != "complete":
        print(
            f"PARTIAL: {files['rejected']} of {files['entries']} archive entries were rejected "
            f"(limit {report['max_failed_share']:.3%}); see {args.out / 'gsoy-report.json'}."
        )
        _print_errors(report["errors"])
        return EXIT_PARTIAL
    return 0


def _ghcnm(args: argparse.Namespace) -> int:
    from climate_diary.sources.download import DownloadError
    from climate_diary.sources.ghcnm import ARCHIVE_URL
    from climate_diary.sources.ghcnm.run import RunFailed, run

    try:
        report = run(
            out_dir=args.out,
            archive=args.archive,
            cache_dir=args.cache_dir,
            url=args.url or ARCHIVE_URL,
            offline=args.offline,
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    version = report["version"]
    years = report["years"]
    print(
        f"GHCN-Monthly {version['dataset']}.{version['date'].replace('-', '')}: "
        f"{report['stations']} stations, {report['station_years']} complete station-years, "
        f"{years['first']} to {years['last']}, in {report['seconds']} s. Written to {args.out}."
    )
    return 0


def _noaa_gml(args: argparse.Namespace) -> int:
    from climate_diary.sources.download import DownloadError
    from climate_diary.sources.noaa_gml.run import RunFailed, run

    try:
        report = run(
            out_dir=args.out,
            files_dir=args.files,
            cache_dir=args.cache_dir,
            offline=args.offline,
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return EXIT_FAILED

    for series in report["series"]:
        years = series["years"]
        print(f"NOAA GML: {series['measurement']}, {years['first']} to {years['last']}")
    print(f"Written {report['rows']} rows to {args.out}.")
    return 0


def _nsidc_sea_ice(args: argparse.Namespace) -> int:
    from climate_diary.sources.download import DownloadError
    from climate_diary.sources.nsidc_sea_ice.run import RunFailed, run

    try:
        report = run(
            out_dir=args.out,
            files_dir=args.files,
            cache_dir=args.cache_dir,
            offline=args.offline,
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return EXIT_FAILED

    for series in report["series"]:
        years = series["years"]
        print(
            f"NSIDC sea ice: {series['country']} {series['measurement']}, "
            f"{years['first']} to {years['last']}, {series['rows']} years"
        )
    print(f"Written {report['rows']} rows to {args.out}.")
    return 0


def _gcb_fossil_co2(args: argparse.Namespace) -> int:
    from climate_diary.sources.download import DownloadError
    from climate_diary.sources.gcb_fossil_co2.run import RunFailed, run

    try:
        report = run(
            data_dir=args.data_dir,
            files_dir=args.files,
            cache_dir=args.cache_dir,
            offline=args.offline,
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    years = report["years"]
    print(
        f"Global Carbon Budget {report['edition']['version']}: {report['countries']} countries, "
        f"{years['first']} to {years['last']}, {report['rows']} rows. Written to {args.data_dir}."
    )
    unmatched = ", ".join(entry["name"] for entry in report["not_in_boundaries"])
    print(f"  not in the boundaries, left out: {unmatched or 'none'}")
    without = ", ".join(entry["name"] for entry in report["without_emissions"])
    print(f"  countries without emissions: {without or 'none'}")
    return 0


def _gwis_burned_area(args: argparse.Namespace) -> int:
    from climate_diary.sources.download import DownloadError
    from climate_diary.sources.gwis_burned_area.run import RunFailed, run

    try:
        report = run(
            data_dir=args.data_dir,
            file=args.file,
            cache_dir=args.cache_dir,
            offline=args.offline,
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    years = report["years"]
    print(
        f"GWIS burned area: {report['countries']} countries, {years['first']} to "
        f"{years['last']}, {report['rows']} rows. Written to {args.data_dir}."
    )

    def names(key: str) -> str:
        return ", ".join(entry["name"] for entry in report[key]) or "none"

    moved = ", ".join(f"{entry['name']} to {entry['to']}" for entry in report["moved"])
    print(f"  added to the country the map draws them in: {moved or 'none'}")
    print(f"  not in the boundaries, left out: {names('not_in_boundaries')}")
    print(f"  not covered by the product, left out: {names('not_mapped')}")
    print(f"  countries without values: {names('without_values')}")
    for key, reason in (("unfinished_years", "unfinished"), ("held_back_years", "held back")):
        if report[key]:
            print(f"  years left out, {reason}: {', '.join(map(str, report[key]))}")
    return 0


def _wgms_fog(args: argparse.Namespace) -> int:
    from climate_diary.sources.wgms_fog.run import RunFailed, run

    try:
        report = run(
            data_dir=args.data_dir,
            file=args.file,
            cache_dir=args.cache_dir,
            previous=args.previous,
            offline=args.offline,
        )
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    years, qualifying = report["years"], report["qualifying"]
    print(
        f"WGMS glaciers, version {report['version']}: {report['glaciers']} glaciers in "
        f"{report['countries']} countries, {years['first']} to {years['last']}, "
        f"{report['rows']} rows. Written to {args.data_dir}."
    )
    print(
        f"  with {qualifying['min_years']} years or more in a row: {qualifying['glaciers']} in "
        f"{qualifying['countries']} countries"
    )
    without = ", ".join(entry["name"] for entry in qualifying["without_total"])
    print(f"  of these without a running total: {without or 'none'}")
    unmatched = ", ".join(
        f"{entry['name']} ({entry['country']})" for entry in report["not_in_boundaries"]
    )
    print(f"  not in the boundaries, left out: {unmatched or 'none'}")
    if refused := report["newer_version_refused"]:
        warning = f"the newest WGMS version was not used, but {report['version']}: {refused}"
        # GitHub shows such a line on the page of the workflow run
        prefix = "::warning::" if os.environ.get("GITHUB_ACTIONS") == "true" else "WARNING: "
        print(prefix + " ".join(warning.split()))
    return 0


def _towns(args: argparse.Namespace) -> int:
    from climate_diary.sources.download import DownloadError
    from climate_diary.sources.geonames.run import RunFailed, run

    try:
        report = run(out_dir=args.out, cache_dir=args.cache_dir, offline=args.offline)
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED
    print(f"GeoNames: {report['towns']} towns. Written to {args.out / report['file']}.")
    return 0


def _cckp_era5(args: argparse.Namespace) -> int:
    from climate_diary.sources.cckp_era5.run import RunFailed, run
    from climate_diary.sources.download import DownloadError

    try:
        report = run(
            data_dir=args.data_dir,
            cache_dir=args.cache_dir,
            files=dict(args.file) if args.file else None,
            offline=args.offline,
            log=lambda text: print(text, flush=True),
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    print(
        f"ERA5 (CCKP): {report['countries']} countries, {report['rows']} rows in "
        f"{report['seconds']} s. Written to {args.data_dir}."
    )
    for measurement, grid in report["grids"].items():
        years = grid["years"]
        print(
            f"  {measurement}: {grid['countries']} countries, {years['first']} to "
            f"{years['last']}, {grid['world_years']} years of the world"
        )
        if grid["incomplete_country_years"]:
            count = len(grid["incomplete_country_years"])
            print(f"    {count} country-years left out for missing grid cells")
        if grid["countries_without_cells"]:
            print(f"    no grid cells: {', '.join(grid['countries_without_cells'])}")
    if report["sea_air"]:
        print(f"  no maximum or minimum, only sea air: {', '.join(report['sea_air'])}")
    return 0


def _measurement_file(text: str) -> tuple[str, Path]:
    """`temperature.mean=grid.nc` as a measurement and a path."""
    measurement, separator, path = text.partition("=")
    if not separator or not measurement or not path:
        raise argparse.ArgumentTypeError(f"{text!r} is not MEASUREMENT=PATH")
    return measurement, Path(path)


def _cckp_cmip6(args: argparse.Namespace) -> int:
    from climate_diary.sources.cckp_cmip6.run import RunFailed, run
    from climate_diary.sources.download import DownloadError

    try:
        report = run(
            data_dir=args.data_dir,
            cache_dir=args.cache_dir,
            files_dir=args.files,
            offline=args.offline,
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    used = ", ".join(f"{count} with {source}" for source, count in report["offset_sources"].items())
    print(
        f"CMIP6 projections (CCKP): {report['countries']} countries (re-based: {used}), "
        f"{report['rows']} values, "
        f"{len(report['era5_offset_in_place_of_station_series'])} with ERA5 in place of a "
        "station series short in 1995–2014, "
        f"{len(report['countries_without_projection'])} without a projection. "
        f"Written to {args.data_dir}."
    )
    return 0


def _cckp_cmip6_levels(args: argparse.Namespace) -> int:
    from climate_diary.sources.cckp_cmip6.levels.run import RunFailed, run
    from climate_diary.sources.download import DownloadError

    try:
        report = run(
            data_dir=args.data_dir,
            cache_dir=args.cache_dir,
            files_dir=args.files,
            offline=args.offline,
            scenarios=tuple(args.scenarios.split(",")),
            log=lambda line: print(line, flush=True),
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    reached = ", ".join(
        f"+{level} °C {counts['models']}" for level, counts in report["levels_reached"].items()
    )
    print(
        f"CMIP6 at global warming levels (CCKP): {len(report['models'])} models "
        f"(reaching {reached}), {report['countries']} countries, {report['rows']} values, "
        f"{len(report['countries_without_value'])} countries without a value at some level. "
        f"Written to {args.data_dir}."
    )
    return 0


def _gpcc(args: argparse.Namespace) -> int:
    from climate_diary.sources.download import DownloadError
    from climate_diary.sources.gpcc.run import RunFailed, run

    try:
        report = run(
            data_dir=args.data_dir,
            cache_dir=args.cache_dir,
            offline=args.offline,
            log=lambda text: print(text, flush=True),
        )
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED
    years = report["years"]
    print(
        f"GPCC: the world, its regions and {report['countries']} countries, {years['first']} to "
        f"{years['last']}, {report['rows']} rows in {report['seconds']} s. "
        f"Written to {args.data_dir}."
    )
    return 0


def _compare_era5(args: argparse.Namespace) -> int:
    from climate_diary.sources.cckp_era5.compare import CompareError, run

    try:
        report = run(args.data_dir)
    except (CompareError, OSError) as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return EXIT_FAILED

    for part in report["measurements"].values():
        _print_comparison(part)
    return 0


def _print_comparison(part: dict) -> None:
    """One measurement of the ERA5 comparison: the reference countries and which trends differ."""
    window = part["trend_window"]
    used = ", ".join(f"{count} {name}" for name, count in part["countries_by_source"].items())
    print(
        f"{part['measurement']}: compared {part['countries_compared']} countries' station and "
        f"ERA5 series ({used})."
    )
    for country in part["reference_countries"]:
        result = part["countries"].get(country)
        if result is None:
            print(f"  {country}: not enough years in both")
            continue
        source = result["station_source"]
        close = result["all_years"]
        trends = result["trend_since_1971"]
        print(
            f"  {country} ({source}): {close['years']} years, "
            f"correlation {close['correlation']}, "
            f"RMS difference {close['rms_difference']} {part['unit']}; trend {window['first']}-"
            f"{window['last'][source]} "
            + " vs ".join(
                f"{name} {t['per_decade']:+.2f} ({t['low']:+.2f} to {t['high']:+.2f})"
                if t
                else f"{name} not given"
                for name, t in trends.items()
            )
        )
    if part["trends_differ"]:
        print(f"  Trends differ by more than their intervals: {', '.join(part['trends_differ'])}")


def _quality(args: argparse.Namespace) -> int:
    from climate_diary.quality.rules import QualityError
    from climate_diary.quality.run import run

    try:
        report = run(args.data_dir, source=args.source)
    except (QualityError, OSError) as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return EXIT_FAILED

    dropped = report["dropped"]
    total = report["observations"] - report["used"]
    print(
        f"Quality: {report['observations']} {report['source']} values, {report['used']} used, "
        f"{total} dropped. Written to {args.data_dir}."
    )
    for reason, counts in dropped.items():
        print(f"  {reason}: {sum(counts.values())}")
        for measurement, count in counts.items():
            print(f"    {measurement}: {count}")
    if report["input"]["status"] != "complete":
        print(f"PARTIAL: the {report['source']} run that wrote the input rejected some files.")
        return EXIT_PARTIAL
    return 0


def _assign(args: argparse.Namespace) -> int:
    from climate_diary.assign.boundaries import BuildError
    from climate_diary.assign.naturalearth import DownloadError
    from climate_diary.assign.run import OUTPUT_NAMES, RunFailed, run

    try:
        report = run(out_dir=args.out, cache_dir=args.cache_dir, offline=args.offline)
    except DownloadError as error:
        print(f"FAILED: download: {error}", file=sys.stderr)
        return EXIT_FAILED
    except (RunFailed, BuildError, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    counts = report["counts"]
    print(
        f"Stations: {counts['stations']} stations, {counts['inside']} inside a country, "
        f"{counts['within_25_km']} within 25 km of one, {counts['offshore']} offshore; "
        f"{counts['coordinates_corrected']} coordinates corrected, {counts['review']} for review; "
        f"{counts['countries_with_stations']} of {counts['countries']} countries have stations, "
        f"in {report['seconds']} s. Written to {args.out}."
    )
    unassigned = report["unassigned"]
    for station in unassigned[:MAX_ERRORS_SHOWN]:
        print(f"  unassigned {station['station']} ({station['name']}): {station['reason']}")
    if len(unassigned) > MAX_ERRORS_SHOWN:
        print(f"  ... and {len(unassigned) - MAX_ERRORS_SHOWN} more")
    print(
        f"Unassigned: {len(unassigned)} stations"
        + (f"; see {args.out / OUTPUT_NAMES['report']}." if unassigned else ".")
    )
    return 0


def _aggregate(args: argparse.Namespace) -> int:
    from climate_diary.aggregate.method import AggregateError
    from climate_diary.aggregate.run import run

    try:
        report = run(args.data_dir, source=args.source)
    except (AggregateError, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    print(
        f"Country series: {report['rows']} rows of {report['countries']} countries, the "
        f"world and its regions, {report['shown']} shown, in {report['seconds']} s. "
        f"Written to {args.data_dir}."
    )
    for measurement, counts in report["measurements"].items():
        world, regions = counts["world_shown_years"], counts["regions_with_30_shown_years"]
        print(
            f"  {measurement}: {counts['countries']} countries, {counts['shown']} of "
            f"{counts['country_years']} years shown, {counts['countries_with_30_shown_years']} "
            "countries with 30 or more; the world: "
            + ("from a gridded source" if world is None else f"{world} years shown")
            + ("" if regions is None else f"; {len(regions)} regions with 30 or more")
        )
    if report["inputs"]["status"] != "complete":
        print(f"PARTIAL: the {args.source} run that wrote the input rejected some files.")
        return EXIT_PARTIAL
    return 0


def _source_argument(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--source", choices=STATION_SOURCES, default="gsoy", help="station source (default: gsoy)"
    )


def _trends(args: argparse.Namespace) -> int:
    from climate_diary.trends.method import TrendsError
    from climate_diary.trends.run import run

    try:
        report = run(args.data_dir, source=args.source)
    except (TrendsError, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    print(
        f"Decades and trends: {report['decadal_rows']} periods and {report['trend_rows']} "
        f"trends, in {report['seconds']} s. Written to {args.data_dir}."
    )
    for measurement, counts in report["measurements"].items():
        given = counts["trends_given"]
        since = next(period for period in given if period.startswith("since"))
        print(
            f"  {measurement}: {counts['series']} series, trends {since.replace('_', ' ')} "
            f"for {given[since]}, "
            f"over the record for {given['record']}"
        )
    return 0


def _publish(args: argparse.Namespace) -> int:
    from climate_diary.publish.inputs import PublishError
    from climate_diary.publish.run import run

    try:
        summary = run(args.data_dir, args.out, version=args.version)
    except (PublishError, OSError) as error:
        print(f"FAILED: {error}. Nothing was written.", file=sys.stderr)
        return EXIT_FAILED

    for entry in summary["files"]:
        gzipped = f", {entry['gzip_bytes']:>11,} gzipped" if entry["gzip_bytes"] is not None else ""
        print(f"  {entry['bytes']:>13,} bytes{gzipped}  {entry['path']}")
    largest = summary["largest_map"]
    print(
        f"Published data version {summary['version']}: {len(summary['files'])} files, "
        f"{summary['series']} series and {summary['maps']} map files, in {summary['seconds']} s. "
        f"Written to {summary['folder']}."
    )
    if summary["projections"]:
        print(f"Projections of {summary['projections']} countries.")
    else:
        print("No CMIP6 projections in the stage outputs; the set is published without them.")
    print(f"Like-for-like series of {summary['compared']} places to compare.")
    print(f"Lifetime comparisons of {summary['lifetimes']} countries.")
    for measurement, codes in summary["lifetime_short"].items():
        print(f"  {measurement}: too few of the latest ten years for {', '.join(codes)}")
    print(f"Towns with a weather station in {summary['towns']} countries.")
    if largest:
        print(f"Largest map file: {largest['path']}, {largest['gzip_bytes']:,} bytes gzipped.")
    return 0


def _release(args: argparse.Namespace) -> int:
    from climate_diary.publish.inputs import PublishError
    from climate_diary.publish.release import release

    try:
        done = release(args.folder, repo=args.repo, dry_run=args.dry_run)
    except (PublishError, OSError) as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return EXIT_FAILED

    if done.status == "exists":
        print(f"Release {done.tag} already exists with this data; nothing to do.")
    elif done.status == "dry run":
        print(f"Dry run: would create release {done.tag} with:")
        for asset in done.assets:
            print(f"  {asset}")
        print("Notes:")
        print(done.notes)
    else:
        print(f"Created release {done.tag} with {len(done.assets)} assets.")
    return 0


def _check_sources(args: argparse.Namespace) -> int:
    from climate_diary.refresh import RefreshError, changed_sources, read_json

    try:
        changes = changed_sources(args.data_dir, read_json(args.previous))
    except RefreshError as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return EXIT_FAILED
    for change in changes:
        print(f"  {change.source}: {'changed' if change.changed else 'unchanged'}, {change.why}")
    if any(change.changed for change in changes):
        print("Sources changed since the live release.")
        return 0
    print("No source changed since the live release.")
    return EXIT_UNCHANGED


def _check_drop(args: argparse.Namespace) -> int:
    from climate_diary.refresh import RefreshError, drop_problems, summary

    try:
        for line in summary(args.folder, args.previous):
            print(f"  {line}")
        problems = drop_problems(args.folder, args.previous, args.tolerance)
    except RefreshError as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return EXIT_FAILED
    for problem in problems:
        print(f"  DROP {problem}", file=sys.stderr)
    if problems:
        print(
            f"FAILED: {len(problems)} drops beyond {args.tolerance:.0%} from the live data",
            file=sys.stderr,
        )
        return EXIT_FAILED
    print(f"No drop beyond {args.tolerance:.0%} from the live data.")
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="climate-diary",
        description="Build the Climate Diary data files.",
    )
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")
    commands = parser.add_subparsers(dest="command", title="commands")

    gsoy = commands.add_parser(
        "gsoy",
        help="download NOAA GSOY if it changed and write the station tables",
        description="Download the NOAA GSOY archive if it changed, and write one row per "
        "station, year and measurement, a station table and a run report.",
    )
    gsoy.add_argument(
        "--out", type=Path, default=Path("data/out"), help="output folder (default: data/out)"
    )
    gsoy.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    gsoy.add_argument("--archive", type=Path, help="read this local .tar.gz instead of downloading")
    gsoy.add_argument("--url", help="archive URL (default: NCEI's gsoy-latest.tar.gz)")
    gsoy.add_argument(
        "--offline", action="store_true", help="use the cached archive without asking NCEI"
    )
    gsoy.add_argument(
        "--max-failed-share",
        type=_share,
        default=0.001,
        help="fail if more than this share of archive entries is rejected (default: 0.001)",
    )
    gsoy.set_defaults(handler=_gsoy)

    ghcnm = commands.add_parser(
        "ghcnm",
        help="download NOAA GHCN-Monthly if it changed and write the station tables",
        description="Download the adjusted mean temperature of NOAA GHCN-Monthly v4 if it "
        "changed, and write one row per station and complete year, a station table and a "
        "run report.",
    )
    ghcnm.add_argument(
        "--out", type=Path, default=Path("data/out"), help="output folder (default: data/out)"
    )
    ghcnm.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    ghcnm.add_argument(
        "--archive", type=Path, help="read this local .tar.gz instead of downloading"
    )
    ghcnm.add_argument("--url", help="archive URL (default: NCEI's latest QCF mean temperature)")
    ghcnm.add_argument(
        "--offline", action="store_true", help="use the cached archive without asking NCEI"
    )
    ghcnm.set_defaults(handler=_ghcnm)

    gml = commands.add_parser(
        "noaa-gml",
        help="download NOAA GML atmospheric CO2 if it changed and write the yearly series",
        description="Download NOAA GML's yearly global and Mauna Loa CO2 files if they "
        "changed, and write the country-series table and a run report.",
    )
    gml.add_argument(
        "--out", type=Path, default=Path("data/out"), help="output folder (default: data/out)"
    )
    gml.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    gml.add_argument("--files", type=Path, help="read the CSV files from this folder instead")
    gml.add_argument(
        "--offline", action="store_true", help="use the cached files without asking NOAA"
    )
    gml.set_defaults(handler=_noaa_gml)

    ice = commands.add_parser(
        "nsidc-sea-ice",
        help="download NSIDC sea ice extent if it changed and write the yearly series",
        description="Download the NSIDC Sea Ice Index monthly extent files if they changed, "
        "and write yearly Arctic and Antarctic extent as a country-series table with a run "
        "report.",
    )
    ice.add_argument(
        "--out", type=Path, default=Path("data/out"), help="output folder (default: data/out)"
    )
    ice.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    ice.add_argument("--files", type=Path, help="read the 24 CSV files from this folder instead")
    ice.add_argument(
        "--offline", action="store_true", help="use the cached files without asking NSIDC"
    )
    ice.set_defaults(handler=_nsidc_sea_ice)

    gcb = commands.add_parser(
        "gcb-fossil-co2",
        help="download the Global Carbon Budget's fossil CO2 emissions per country",
        description="Download the newest edition of the Global Carbon Project's national "
        "fossil CO2 emissions and population from Zenodo if it changed, and write the yearly "
        "totals and values per person of the countries of the last `assign` run as a "
        "country-series table with a run report, which lists the countries without a match.",
    )
    gcb.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the assign outputs, written to as well (default: data/out)",
    )
    gcb.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    gcb.add_argument(
        "--files", type=Path, help="read record.json and the two CSV files from this folder"
    )
    gcb.add_argument(
        "--offline", action="store_true", help="use the cached files without asking Zenodo"
    )
    gcb.set_defaults(handler=_gcb_fossil_co2)

    gwis = commands.add_parser(
        "gwis-burned-area",
        help="download the burned area per country from GWIS and work out the fire seasons",
        description="Download the monthly burned area of the Global Wildfire Information "
        "System (MODIS MCD64A1) if it changed, and write the yearly burned area, its cropland "
        "part, its share of the land and the length of the fire season of the countries of the "
        "last `assign` run as a country-series table with a run report, which lists the areas "
        "without a match.",
    )
    gwis.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the assign outputs, written to as well (default: data/out)",
    )
    gwis.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    gwis.add_argument("--file", type=Path, help="read this zip instead of downloading it")
    gwis.add_argument(
        "--offline", action="store_true", help="use the cached file without asking GWIS"
    )
    gwis.set_defaults(handler=_gwis_burned_area)

    wgms = commands.add_parser(
        "wgms-fog",
        help="download the yearly mass balance of glaciers from WGMS and add it up",
        description="Find the newest Fluctuations of Glaciers database of the World Glacier "
        "Monitoring Service, download it if it changed, and write the yearly mass balances and "
        "running totals of the glaciers in the countries of the last `assign` run, with a run "
        "report. A version that cannot be used is refused, with a warning, and the last "
        "accepted one used.",
    )
    wgms.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the assign outputs, written to as well (default: data/out)",
    )
    wgms.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    wgms.add_argument("--file", type=Path, help="read this zip instead of downloading it")
    wgms.add_argument(
        "--previous",
        type=Path,
        help="manifest of the live release, whose version is used when the newest cannot be "
        "and the cache holds none",
    )
    wgms.add_argument(
        "--offline", action="store_true", help="use the cached file without asking WGMS"
    )
    wgms.set_defaults(handler=_wgms_fog)

    towns = commands.add_parser(
        "towns",
        help="renew the town list of the repository from GeoNames",
        description="Download the GeoNames towns of 1,000 people or more if they changed and "
        "write the snapshot that `publish` reads (docs/design/lifetime.md). Not part of a "
        "refresh: run it when towns are missing or misnamed, and commit the two files.",
    )
    towns.add_argument(
        "--out",
        type=Path,
        default=Path("src/climate_diary/publish"),
        help="folder for the snapshot (default: src/climate_diary/publish)",
    )
    towns.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    towns.add_argument(
        "--offline", action="store_true", help="use the cached files without asking GeoNames"
    )
    towns.set_defaults(handler=_towns)

    era5 = commands.add_parser(
        "cckp-era5",
        help="average ERA5 yearly temperatures and precipitation over every country",
        description="Download the newest ERA5 yearly grids (mean, maximum and minimum "
        "temperature, precipitation) from the World Bank Climate Change Knowledge Portal, "
        "those that changed, average each over the country shapes of the last `assign` run "
        "(area of each cell inside the country) and write the country-series table and a "
        "run report. The averages are cached; the grids are not kept.",
    )
    era5.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the assign outputs, written to as well (default: data/out)",
    )
    era5.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    era5.add_argument(
        "--file",
        type=_measurement_file,
        action="append",
        metavar="MEASUREMENT=PATH",
        help="read this local NetCDF file instead, such as temperature.mean=grid.nc; may be "
        "given once per measurement, and only those measurements are then written",
    )
    era5.add_argument(
        "--offline",
        action="store_true",
        help="use the cached averages without asking the World Bank",
    )
    era5.set_defaults(handler=_cckp_era5)

    gpcc = commands.add_parser(
        "gpcc",
        help="average GPCC's rain-gauge precipitation over the world and its regions",
        description="Download the monthly 1-degree rain-gauge analysis of the Global "
        "Precipitation Climatology Centre (14 files of 15 to 19 MB, each deleted once read; only "
        "the averages are kept in the cache) and average its yearly precipitation over the "
        "world, its regions and the countries whose stations make a precipitation series. Run "
        "`assign` and `aggregate` first.",
    )
    gpcc.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the assign and aggregate outputs, written to as well (default: data/out)",
    )
    gpcc.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="folder for the cached averages (default: data/cache)",
    )
    gpcc.add_argument(
        "--offline",
        action="store_true",
        help="use the cached averages without asking the server",
    )
    gpcc.set_defaults(handler=_gpcc)

    cmip6 = commands.add_parser(
        "cckp-cmip6",
        help="fetch CMIP6 temperature projections per country, re-based to 1991-2020",
        description="Fetch CMIP6 mean temperature anomalies per country from the World Bank "
        "Climate Change Knowledge Portal (four 20-year periods, five scenarios, median and "
        "10th and 90th percentile), re-base them to 1991-2020 with the 1995-2014 mean of the "
        "series each country shows (its headline station series, GHCN-Monthly or GSOY in its "
        "place, else ERA5; run `aggregate` for both station sources and `trends --source "
        "cckp_era5` first) and write the projections table and a run report.",
    )
    cmip6.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the aggregate outputs, written to as well (default: data/out)",
    )
    cmip6.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache (default: data/cache)",
    )
    cmip6.add_argument("--files", type=Path, help="read the four saved answers from this folder")
    cmip6.add_argument(
        "--offline",
        action="store_true",
        help="use the cached answers without asking the World Bank",
    )
    cmip6.set_defaults(handler=_cckp_cmip6)

    levels = commands.add_parser(
        "cckp-cmip6-levels",
        help="compute CMIP6 temperature per country at +1.5, +2, +3 and +4 °C of global warming",
        description="Stream CCKP's per-model yearly CMIP6 grids (about 57 GB, one file at a "
        "time, none kept), find when each model reaches each global warming level, and write "
        "every country's temperature there across models, re-based to 1991-2020 with the "
        "offsets of the scenario values (run `assign` and `cckp-cmip6` first).",
    )
    levels.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the assign and cckp-cmip6 outputs, written to as well "
        "(default: data/out)",
    )
    levels.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache"),
        help="download cache; keeps a small summary of each file read (default: data/cache)",
    )
    levels.add_argument(
        "--files", type=Path, help="read the yearly files from this folder, laid out as the bucket"
    )
    levels.add_argument(
        "--offline", action="store_true", help="use only the cached summaries of the files"
    )
    levels.add_argument(
        "--scenarios",
        default="ssp126,ssp245,ssp370,ssp585",
        help="scenarios to read, comma-separated (default: ssp126,ssp245,ssp370,ssp585)",
    )
    levels.set_defaults(handler=_cckp_cmip6_levels)

    compare = commands.add_parser(
        "compare-era5",
        help="compare each country's station and ERA5 series",
        description="Compare the station and ERA5 yearly series of every country that has "
        "both, for every measurement ERA5 gives (correlation, RMS difference and, but for "
        "precipitation, trends since 1971 by the trends "
        "stage's method) and write cckp_era5-comparison.json. The station series is each "
        "country's headline one: GHCN-Monthly, or GSOY where it stands in.",
    )
    compare.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the aggregate, trends and cckp-era5 outputs (default: data/out)",
    )
    compare.set_defaults(handler=_compare_era5)

    quality = commands.add_parser(
        "quality",
        help="mark which station values are good enough to use",
        description="Give every value of a station source's observation table a quality status and "
        "print how many each rule dropped, per measurement.",
    )
    quality.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the source's outputs, written to as well (default: data/out)",
    )
    _source_argument(quality)
    quality.set_defaults(handler=_quality)

    assign = commands.add_parser(
        "assign",
        help="give every station a country and write the station inventory",
        description="Build the country boundary file from Natural Earth and give every "
        "station of the station tables in --out a country; write the station inventory, "
        "the boundary file and a report.",
    )
    assign.add_argument(
        "--out",
        type=Path,
        default=Path("data/out"),
        help="folder with the station tables, and for the outputs (default: data/out)",
    )
    assign.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/cache/naturalearth"),
        help="Natural Earth download cache (default: data/cache/naturalearth)",
    )
    assign.add_argument(
        "--offline", action="store_true", help="use the cached Natural Earth files only"
    )
    assign.set_defaults(handler=_assign)

    aggregate = commands.add_parser(
        "aggregate",
        help="compute every country's yearly series from the station values",
        description="Combine the used station values of each country into one yearly series "
        "per measurement (station normals, 2.5° grid boxes, coverage, 1991–2020 anomalies "
        "and a bootstrap band) and write the table and a report.",
    )
    aggregate.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the quality and assign outputs, written to as well (default: data/out)",
    )
    _source_argument(aggregate)
    aggregate.set_defaults(handler=_aggregate)

    trend = commands.add_parser(
        "trends",
        help="compute decadal values, trends and smoothed lines of every country series",
        description="From the country yearly series, write decadal and 30-year means of the "
        "shown years and trends per decade (since 1971 and over the whole record, OLS with a "
        "95 %% interval widened for persistence, and Theil-Sen), and the smoothed (LOWESS) "
        "line, with a report. For the ERA5 series (--source cckp_era5) first write its yearly "
        "anomalies against 1991-2020; its window since 1971 ends where the trends of the "
        "primary station source (GHCN-Monthly) end, so run `trends --source ghcnm` first.",
    )
    trend.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the aggregate (or cckp-era5 and trends) outputs, written to as well "
        "(default: data/out)",
    )
    trend.add_argument(
        "--source",
        default="gsoy",
        help="source whose country series to read: a station source, cckp_era5 or gpcc "
        "(default: gsoy)",
    )
    trend.set_defaults(handler=_trends)

    publish = commands.add_parser(
        "publish",
        help="write one versioned output set for the site and the downloads",
        description="Check the stage outputs in --data-dir, round them and write the JSON "
        "files, Parquet tables and manifest of one data version into --out/<version>/; print "
        "every file's size.",
    )
    publish.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the stage outputs (default: data/out)",
    )
    publish.add_argument(
        "--out",
        type=Path,
        default=Path("data/publish"),
        help="folder for the output sets (default: data/publish)",
    )
    publish.add_argument(
        "--version",
        help="data version YYYY.MM.DD[.N] (default: the date of the newest source file)",
    )
    publish.set_defaults(handler=_publish)

    release = commands.add_parser(
        "release",
        help="publish one output set as a GitHub release (needs gh)",
        description="Check an output set against its manifest, pack its JSON files into "
        "site-data.zip and create the GitHub release data-<version> with the GitHub CLI, "
        "unless it already exists with the same data.",
    )
    release.add_argument("folder", type=Path, help="the output set, data/publish/<version>")
    release.add_argument("--repo", help="OWNER/REPO (default: the repository gh finds)")
    release.add_argument(
        "--dry-run", action="store_true", help="check and pack, print the release, create nothing"
    )
    release.set_defaults(handler=_release)

    sources = commands.add_parser(
        "check-sources",
        help="say whether the source files differ from those of the live release",
        description="Compare the SHA-256 of every file in the run reports of gsoy, ghcnm, "
        "noaa-gml and nsidc-sea-ice with the sources of a release's manifest. Exit code 0: "
        "a source changed; 3: none did.",
    )
    sources.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/out"),
        help="folder with the source run reports (default: data/out)",
    )
    sources.add_argument(
        "--previous", type=Path, required=True, help="manifest.json of the live release"
    )
    sources.set_defaults(handler=_check_sources)

    drop = commands.add_parser(
        "check-drop",
        help="refuse an output set with a sudden drop from the live one",
        description="Compare an output set with the live one: stations, shown series per "
        "measurement, and series whose last year moved back. Exit code 1 if any drops by "
        "more than the tolerance.",
    )
    drop.add_argument("folder", type=Path, help="the new output set, data/publish/<version>")
    drop.add_argument("--previous", type=Path, required=True, help="folder of the live output set")
    drop.add_argument(
        "--tolerance",
        type=_share,
        default=TOLERANCE,
        help="largest drop allowed, as a share (default: 0.05)",
    )
    drop.set_defaults(handler=_check_drop)

    args = parser.parse_args(argv)
    if args.command is None:
        parser.print_help()
        return 0
    return args.handler(args)


if __name__ == "__main__":
    raise SystemExit(main())
