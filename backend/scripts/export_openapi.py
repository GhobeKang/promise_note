"""Export the FastAPI OpenAPI contract deterministically.

Usage: ``uv run --project backend python backend/scripts/export_openapi.py``.
Pass ``--check`` to fail when the committed contract is stale.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from promise_archive.main import app


def _canonical_contract() -> str:
    return (
        json.dumps(app.openapi(), indent=2, sort_keys=True, ensure_ascii=False) + "\n"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="check for drift only")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).parents[2] / "contracts" / "openapi.json",
    )
    args = parser.parse_args()
    output_path: Path = args.output.resolve()
    expected = _canonical_contract()
    actual = output_path.read_text(encoding="utf-8") if output_path.exists() else ""
    if args.check:
        if actual != expected:
            print(f"OpenAPI drift detected: {output_path}", file=sys.stderr)
            return 1
        print(f"OpenAPI contract is up to date: {output_path}")
        return 0
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(expected, encoding="utf-8")
    print(f"Exported deterministic OpenAPI contract: {output_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
