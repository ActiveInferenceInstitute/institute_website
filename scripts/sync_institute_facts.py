#!/usr/bin/env python3
"""Publish the Institute's public facts as one data file.

The Institute keeps its facts (legal name, EIN, address, officers, programs, and
links) in a private settings register. Each setting has a visibility. This
script accepts a reviewed capture of the settings marked Public and writes
``data/institute-facts.json``. It refuses any other visibility, a repeated key
or a blank value.

    python3 scripts/sync_institute_facts.py --input capture.json
    python3 scripts/sync_institute_facts.py --check

It can also take the saved pages of one read of the register's public rows:

    python3 scripts/sync_institute_facts.py --read-on 2027-01-12 \\
        --columns KEY,SETTING,CATEGORY,TYPE,VALUE,VERIFIED,VISIBILITY,CHECK \\
        --pages PAGE.json ...

--columns takes the register's eight column IDs in that order. A partial read, a
row whose own check fails, or a key that disappeared stops the command. Use
--drop KEY for a fact that is withdrawn on purpose.

Then run ``node scripts/apply_institute_facts.mjs``, which carries the new
addresses to the links of the site.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]
FACTS_PATH = PROJECT_ROOT / "data" / "institute-facts.json"
SCHEMA_VERSION = 1
TITLE = "Active Inference Institute public facts"
DESCRIPTION = (
    "Facts that the Active Inference Institute publishes about itself: legal identity, mailing address, "
    "officers, programs, brand, and links. Look a fact up by its key. Keys stay the same when values change."
)
PUBLISHER = "Active Inference Institute"
LICENSE = "CC-BY-4.0"
PUBLIC_URL = "https://activeinference.institute/data/institute-facts.json"
ENVELOPE = ("schemaVersion", "title", "description", "publisher", "url", "license", "exportedAt", "count", "facts")
FIELDS = ("key", "setting", "category", "type", "value", "lastVerified")
CAPTURE_FIELDS = (*FIELDS, "visibility")
READ_FIELDS = ("key", "setting", "category", "type", "value", "lastVerified", "visibility", "check")
KEY_RE = re.compile(r"[a-z0-9_]+(?:/[a-z0-9_]+)+")


class FactsError(ValueError):
    """The capture or the published file breaks the facts contract."""


def iso_date(value: Any, label: str) -> str:
    try:
        return date.fromisoformat(value).isoformat()
    except (TypeError, ValueError) as exc:
        raise FactsError(f"{label} must be an ISO date") from exc


def check_facts(facts: list[dict[str, Any]]) -> None:
    """Reject wrong fields, blank text, malformed or repeated keys and bad dates."""
    seen: set[str] = set()
    for index, fact in enumerate(facts):
        if tuple(fact) != FIELDS:
            raise FactsError(f"fact {index} must have exactly these fields: {', '.join(FIELDS)}")
        key = fact["key"]
        for field in FIELDS:
            if not isinstance(fact[field], str) or not fact[field].strip():
                raise FactsError(f"fact {index} ({key!r}) has a blank {field}")
        if not KEY_RE.fullmatch(key):
            raise FactsError(f"fact {index} has a malformed key {key!r}")
        if key in seen:
            raise FactsError(f"key {key!r} repeats")
        seen.add(key)
        iso_date(fact["lastVerified"], f"{key} lastVerified")
    if not facts:
        raise FactsError("no facts")
    if [fact["key"] for fact in facts] != sorted(seen):
        raise FactsError("facts must be sorted by key")


def build_payload(capture: dict[str, Any]) -> dict[str, Any]:
    """Project a reviewed capture onto the public contract."""
    facts = []
    for index, row in enumerate(capture["settings"]):
        if set(row) != set(CAPTURE_FIELDS):
            raise FactsError(f"captured setting {index} must have exactly these fields: {', '.join(CAPTURE_FIELDS)}")
        if row["visibility"] != "Public":
            raise FactsError(f"captured setting {index} is not Public")
        facts.append({field: row[field].strip() if isinstance(row[field], str) else row[field] for field in FIELDS})
    facts.sort(key=lambda fact: str(fact["key"]))
    check_facts(facts)
    return {
        "schemaVersion": SCHEMA_VERSION,
        "title": TITLE,
        "description": DESCRIPTION,
        "publisher": PUBLISHER,
        "url": PUBLIC_URL,
        "license": LICENSE,
        "exportedAt": iso_date(capture["exportedAt"], "exportedAt"),
        "count": len(facts),
        "facts": facts,
    }


def cell_value(cell: Any, field: str) -> str:
    """Return the plain text of one saved cell: text, a named option, a link or a date."""
    value = cell.get("value") if isinstance(cell, dict) else None
    if isinstance(value, dict):
        if field == "lastVerified" and "epoch" in value:
            return datetime.fromtimestamp(value["epoch"], tz=UTC).date().isoformat()
        value = value.get("name") or value.get("url")
    return value if isinstance(value, str) else ""


def capture_from_pages(pages: list[dict[str, Any]], columns: list[str], read_on: str) -> dict[str, Any]:
    """Turn the saved pages of one complete read into a capture, or refuse them."""
    if len(columns) != len(READ_FIELDS):
        raise FactsError(f"--columns must name {len(READ_FIELDS)} columns: {', '.join(READ_FIELDS)}")
    results = [page.get("result", page) for page in pages]
    totals = {result["totalRows"] for result in results}
    rows = {row["rowId"]: row["values"] for result in results for row in result["rows"]}
    if totals != {len(rows)}:
        raise FactsError(f"read {len(rows)} rows of {sorted(totals)}; read every page of one table again")
    settings = []
    for values in rows.values():
        row = {field: cell_value(values[column], field) for field, column in zip(READ_FIELDS, columns, strict=True)}
        if (check := row.pop("check")) != "OK":
            raise FactsError(f"{row['key']} does not pass its own check: {check}")
        settings.append(row)
    return {"exportedAt": read_on, "settings": settings}


def compare(before: dict[str, Any], after: dict[str, Any]) -> dict[str, list[str]]:
    """List the keys that were added, removed, or have a new value."""
    old = {fact["key"]: fact["value"] for fact in before["facts"]}
    new = {fact["key"]: fact["value"] for fact in after["facts"]}
    return {
        "added": sorted(new.keys() - old.keys()),
        "removed": sorted(old.keys() - new.keys()),
        "changed": sorted(key for key in old.keys() & new.keys() if old[key] != new[key]),
    }


def check_payload(payload: dict[str, Any]) -> None:
    """Verify the committed file without access to the private register."""
    if tuple(payload) != ENVELOPE:
        raise FactsError(f"the file must have exactly these fields: {', '.join(ENVELOPE)}")
    expected = {
        "schemaVersion": SCHEMA_VERSION,
        "title": TITLE,
        "description": DESCRIPTION,
        "publisher": PUBLISHER,
        "url": PUBLIC_URL,
        "license": LICENSE,
    }
    for field, value in expected.items():
        if payload[field] != value:
            raise FactsError(f"{field} does not match the contract")
    iso_date(payload["exportedAt"], "exportedAt")
    check_facts(payload["facts"])
    if payload["count"] != len(payload["facts"]):
        raise FactsError("count does not match the number of facts")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--input", type=Path, help="reviewed capture of the settings marked Public")
    mode.add_argument("--pages", nargs="+", type=Path, help="saved pages of one read of the public rows")
    mode.add_argument("--check", action="store_true", help="validate the committed file")
    parser.add_argument("--columns", default="", help="with --pages: the register's eight column IDs")
    parser.add_argument("--read-on", default="", help="with --pages: the date of the read")
    parser.add_argument("--drop", action="append", default=[], metavar="KEY", help="a fact withdrawn on purpose")
    args = parser.parse_args(argv)
    try:
        if args.check:
            payload = json.loads(FACTS_PATH.read_text(encoding="utf-8"))
            check_payload(payload)
        else:
            if args.pages:
                pages = [json.loads(path.read_text(encoding="utf-8")) for path in args.pages]
                capture = capture_from_pages(pages, args.columns.split(","), args.read_on)
            else:
                capture = json.loads(args.input.read_text(encoding="utf-8"))
            payload = build_payload(capture)
            changes = compare(json.loads(FACTS_PATH.read_text(encoding="utf-8")), payload)
            if gone := sorted(set(changes["removed"]) - set(args.drop)):
                raise FactsError(f"facts disappeared from the register: {', '.join(gone)}")
            for label, keys in changes.items():
                print(f"{len(keys)} {label}{': ' + ', '.join(keys) if keys else ''}")
            FACTS_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (FactsError, KeyError, OSError, json.JSONDecodeError) as exc:
        print(f"Institute facts failed: {exc}", file=sys.stderr)
        return 1
    print(f"Institute facts: {payload['count']} public facts, exported {payload['exportedAt']}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
