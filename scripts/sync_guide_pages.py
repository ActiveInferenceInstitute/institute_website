#!/usr/bin/env python3
"""Publish the page list of the public Institute guide as one data file.

The guide at guide.activeinference.institute builds its pages in the browser and
has no sitemap of its own. This script accepts a reviewed capture of its visible
pages and writes ``data/guide-pages.json``. The build turns that file into
``sitemap-guide.xml``, one line of ``llms.txt`` and the guide links on the field
pages. It refuses a hidden or repeated page and a blank title or description.

    python3 scripts/sync_guide_pages.py --input capture.json
    python3 scripts/sync_guide_pages.py --check
    python3 scripts/sync_guide_pages.py --compare capture.json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]
PAGES_PATH = PROJECT_ROOT / "data" / "guide-pages.json"
SCHEMA_VERSION = 1
GUIDE_URL = "https://guide.activeinference.institute/"
ENVELOPE = ("schemaVersion", "title", "description", "publisher", "url", "guideUrl", "license", "exportedAt", "count", "pages")
FIELDS = ("number", "title", "description", "section", "url")
CAPTURE_FIELDS = ("number", "title", "description", "section", "hidden")
FIXED = {
    "schemaVersion": SCHEMA_VERSION,
    "title": "Active Inference Institute Guide: page list",
    "description": (
        "Every visible page of the public guide, with its title, description, section, and address. The number at "
        "the end of an address identifies the page and stays the same when the page is renamed."
    ),
    "publisher": "Active Inference Institute",
    "url": "https://activeinference.institute/data/guide-pages.json",
    "guideUrl": GUIDE_URL,
    "license": "CC-BY-4.0",
}


class GuidePagesError(ValueError):
    """The capture or the published file breaks the page-list contract."""


def page_url(title: str, number: int) -> str:
    """Return the address the guide's host gives a page."""
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return f"{GUIDE_URL}{slug}-{number}"


def check_pages(pages: list[dict[str, Any]]) -> None:
    """Reject wrong fields, blank text, repeated numbers and wrong addresses."""
    if not pages:
        raise GuidePagesError("no pages")
    seen: set[int] = set()
    for index, page in enumerate(pages):
        if tuple(page) != FIELDS:
            raise GuidePagesError(f"page {index} must have exactly these fields: {', '.join(FIELDS)}")
        number = page["number"]
        if type(number) is not int or number < 1:
            raise GuidePagesError(f"page {index} has an invalid number")
        if number in seen:
            raise GuidePagesError(f"page number {number} repeats")
        seen.add(number)
        for field in ("title", "description"):
            if not isinstance(page[field], str) or not page[field].strip():
                raise GuidePagesError(f"page {number} has a blank {field}")
        if not isinstance(page["section"], str):
            raise GuidePagesError(f"page {number} has an invalid section")
        if page["url"] != page_url(page["title"], number):
            raise GuidePagesError(f"page {number} has an address that does not match its title and number")


def build_payload(capture: dict[str, Any]) -> dict[str, Any]:
    """Project a reviewed capture onto the public contract, in guide order."""
    pages = []
    for index, row in enumerate(capture["pages"]):
        if set(row) != set(CAPTURE_FIELDS):
            raise GuidePagesError(f"captured page {index} must have exactly these fields: {', '.join(CAPTURE_FIELDS)}")
        if row["hidden"] is not False:
            raise GuidePagesError(f"captured page {index} is hidden")
        title = row["title"].strip()
        pages.append(
            {
                "number": row["number"],
                "title": title,
                "description": row["description"].strip(),
                "section": row["section"].strip(),
                "url": page_url(title, row["number"]),
            }
        )
    payload = {**FIXED, "exportedAt": capture["exportedAt"], "count": len(pages), "pages": pages}
    payload = {field: payload[field] for field in ENVELOPE}
    check_payload(payload)
    return payload


def check_payload(payload: dict[str, Any]) -> None:
    """Verify the committed file without access to the guide."""
    if tuple(payload) != ENVELOPE:
        raise GuidePagesError(f"the file must have exactly these fields: {', '.join(ENVELOPE)}")
    for field, value in FIXED.items():
        if payload[field] != value:
            raise GuidePagesError(f"{field} does not match the contract")
    try:
        date.fromisoformat(payload["exportedAt"])
    except (TypeError, ValueError) as exc:
        raise GuidePagesError("exportedAt must be an ISO date") from exc
    check_pages(payload["pages"])
    if payload["count"] != len(payload["pages"]):
        raise GuidePagesError("count does not match the number of pages")


def check_capture(payload: dict[str, Any], capture: dict[str, Any]) -> None:
    """Compare only the public projection. Reading an unchanged guide later is fine."""
    current = build_payload(capture)
    before = {row["number"]: row for row in payload["pages"]}
    after = {row["number"]: row for row in current["pages"]}
    missing = sorted(after.keys() - before.keys())
    withdrawn = sorted(before.keys() - after.keys())
    stale = sorted(n for n in before.keys() & after.keys() if before[n] != after[n])
    if missing or withdrawn or stale:
        raise GuidePagesError(f"missing {missing}, withdrawn {withdrawn}, out of date {stale}")
    if list(before) != list(after):
        raise GuidePagesError("the reading order has changed")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--input", type=Path, help="reviewed capture of the guide's visible pages")
    mode.add_argument("--check", action="store_true", help="validate the committed file")
    mode.add_argument("--compare", type=Path, help="check against a fresh visible-page capture without writing")
    args = parser.parse_args(argv)
    try:
        if args.check or args.compare:
            payload = json.loads(PAGES_PATH.read_text(encoding="utf-8"))
            check_payload(payload)
            if args.compare:
                check_capture(payload, json.loads(args.compare.read_text(encoding="utf-8")))
        else:
            payload = build_payload(json.loads(args.input.read_text(encoding="utf-8")))
            PAGES_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (GuidePagesError, KeyError, OSError, json.JSONDecodeError) as exc:
        print(f"Guide pages failed: {exc}", file=sys.stderr)
        return 1
    print(f"Guide pages: {payload['count']} visible pages, exported {payload['exportedAt']}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
