"""Run every test suite in the repository.

Exit codes:
  0  all suites passed and at least one test ran
  1  a test failed, or no tests ran at all
  2  a suite could not be started (missing tool, broken setup)

Suites are found on their own:
  - Python: a top-level folder whose `tests/` folder holds `.py` files. Run with
    `uv run pytest` when the folder has a `pyproject.toml` (uv must be installed),
    else `python -m pytest`.
  - Node: a top-level folder whose `package.json` has a `test` script. Run with
    `npm test`; `node_modules` must exist (run `npm ci` once in a new worktree).
  - End-to-end: a top-level folder whose `package.json` has a `test:e2e` script. Run
    with `npm run test:e2e`; it also needs Playwright's browser (run
    `npx playwright install --only-shell chromium` there once).

Usage: python tools/run_tests.py [--list]
"""

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP = {".git", "node_modules", ".venv", "tools", "docs"}

PASSED, FAILED, NONE_RAN, BROKEN = "passed", "failed", "no tests", "could not start"


def find_suites():
    suites = []
    for folder in sorted(p for p in ROOT.iterdir() if p.is_dir() and p.name not in SKIP):
        tests = folder / "tests"
        if tests.is_dir() and next(tests.rglob("*.py"), None):
            suites.append(("python", folder))
        package = folder / "package.json"
        if package.is_file():
            try:
                scripts = json.loads(package.read_text(encoding="utf-8")).get("scripts", {})
            except (OSError, ValueError):
                scripts = {}
            if "test" in scripts:
                suites.append(("node", folder))
            if "test:e2e" in scripts:
                suites.append(("e2e", folder))
    return suites


def run_python(folder):
    if (folder / "pyproject.toml").is_file():
        if not shutil.which("uv"):
            print(f"{folder.name}: uv not found, install uv to run this suite")
            return BROKEN
        command = ["uv", "run", "pytest"]
    else:
        command = [sys.executable, "-m", "pytest"]
    try:
        code = subprocess.call(command, cwd=folder)
    except OSError as error:
        print(f"{folder.name}: {error}")
        return BROKEN
    # pytest: 0 passed, 1 failed, 5 no tests collected, anything else could not run
    return {0: PASSED, 1: FAILED, 5: NONE_RAN}.get(code, BROKEN)


def run_node(folder, script="test"):
    npm = shutil.which("npm")
    if not npm:
        print(f"{folder.name}: npm not found")
        return BROKEN
    if not (folder / "node_modules").is_dir():
        print(f"{folder.name}: node_modules missing, run `npm ci` in {folder.name}/ first")
        return BROKEN
    env = dict(os.environ, CI="1")
    try:
        code = subprocess.call([npm, "run", script], cwd=folder, env=env)
    except OSError as error:
        print(f"{folder.name}: {error}")
        return BROKEN
    return PASSED if code == 0 else FAILED


def main():
    suites = find_suites()
    if "--list" in sys.argv:
        for kind, folder in suites:
            print(f"{kind}: {folder.name}")
        return 0
    if not suites:
        print("No test suites found.")
        return 1

    results = []
    for kind, folder in suites:
        print(f"\n=== {kind}: {folder.name}", flush=True)
        if kind == "python":
            results.append((folder.name, run_python(folder)))
        elif kind == "node":
            results.append((folder.name, run_node(folder)))
        else:
            results.append((f"{folder.name} end-to-end", run_node(folder, "test:e2e")))

    print("\n=== Summary")
    for name, result in results:
        print(f"{name}: {result}")

    outcomes = {result for _, result in results}
    if BROKEN in outcomes:
        return 2
    if FAILED in outcomes or PASSED not in outcomes:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
