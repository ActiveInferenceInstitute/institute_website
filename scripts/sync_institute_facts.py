#!/usr/bin/env python3
"""Publish the Institute's public facts as one data file.

The Institute keeps its facts (legal name, EIN, address, officers, programs, and
links) in a private settings register. Each setting has a visibility. This
script accepts a reviewed capture of the settings marked Public and writes
``data/institute-facts.json``. It refuses any other visibility, a repeated key
or a blank value.

    python3 scripts/sync_institute_facts.py --input capture.json
    python3 scripts/sync_institute_facts.py --check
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
    mode.add_argument("--check", action="store_true", help="validate the committed file")
    args = parser.parse_args(argv)
    try:
        if args.check:
            payload = json.loads(FACTS_PATH.read_text(encoding="utf-8"))
            check_payload(payload)
        else:
            payload = build_payload(json.loads(args.input.read_text(encoding="utf-8")))
            FACTS_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (FactsError, KeyError, OSError, json.JSONDecodeError) as exc:
        print(f"Institute facts failed: {exc}", file=sys.stderr)
        return 1
    print(f"Institute facts: {payload['count']} public facts, exported {payload['exportedAt']}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
