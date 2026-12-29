"""Contract tests for the public facts file."""

from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from sync_institute_facts import (
    FACTS_PATH,
    READ_FIELDS,
    FactsError,
    build_payload,
    capture_from_pages,
    check_payload,
    compare,
)


def setting(**changes: str) -> dict[str, str]:
    row = {
        "key": "org/name",
        "setting": "Name",
        "category": "Identity",
        "type": "Name",
        "value": "Example Institute",
        "lastVerified": "2026-12-24",
        "visibility": "Public",
    }
    return {**row, **changes}


def capture(*rows: dict[str, str]) -> dict[str, object]:
    return {"exportedAt": "2026-12-24", "settings": list(rows)}


class CommittedFacts(unittest.TestCase):
    def test_committed_file_meets_the_contract(self) -> None:
        payload = json.loads(FACTS_PATH.read_text(encoding="utf-8"))
        check_payload(payload)
        values = {fact["key"]: fact["value"] for fact in payload["facts"]}
        self.assertEqual(values["org/name"], "Active Inference Institute")
        self.assertNotIn("visibility", payload["facts"][0])


class CaptureContract(unittest.TestCase):
    def test_output_is_sorted_and_counted(self) -> None:
        payload = build_payload(capture(setting(), setting(key="address/city", value="Exampleville")))
        self.assertEqual([fact["key"] for fact in payload["facts"]], ["address/city", "org/name"])
        self.assertEqual(payload["count"], 2)
        check_payload(payload)

    def test_refuses_settings_that_are_not_public(self) -> None:
        for visibility in ("Institute", "Officers", "", "public"):
            with self.subTest(visibility=visibility), self.assertRaisesRegex(FactsError, "not Public"):
                build_payload(capture(setting(visibility=visibility)))

    def test_refuses_blank_repeated_or_malformed_settings(self) -> None:
        cases = {
            "blank value": capture(setting(value="  ")),
            "repeats": capture(setting(), setting()),
            "malformed key": capture(setting(key="Name")),
            "ISO date": capture(setting(lastVerified="yesterday")),
            "no facts": capture(),
            "exactly these fields": capture({**setting(), "notes": "private"}),
        }
        for message, value in cases.items():
            with self.subTest(message=message), self.assertRaisesRegex(FactsError, message):
                build_payload(value)

    def test_check_refuses_a_changed_file(self) -> None:
        good = build_payload(capture(setting()))
        for change in ({"count": 2}, {"license": "other"}, {"extra": 1}):
            bad = {**copy.deepcopy(good), **change}
            with self.subTest(change=change), self.assertRaises(FactsError):
                check_payload(bad)


class SavedPages(unittest.TestCase):
    """The pages that a table read returns: option cells, link cells and date cells."""

    def page(self, total: int = 1, **changes: object) -> dict[str, object]:
        cells: dict[str, object] = {
            "key": "links/video",
            "setting": "Video",
            "category": {"name": "Links"},
            "type": {"name": "URL"},
            "value": {"name": "", "url": "https://video.example.org/"},
            "lastVerified": {"type": "dt", "epoch": 1798156800, "input": "2026-12-25"},
            "visibility": {"name": "Public"},
            "check": "OK",
            **changes,
        }
        values = {field: {"value": cells[field]} for field in READ_FIELDS}
        return {"result": {"totalRows": total, "rows": [{"rowId": "row", "values": values}]}}

    def test_reads_options_links_and_dates(self) -> None:
        payload = build_payload(capture_from_pages([self.page()], list(READ_FIELDS), "2026-12-26"))
        self.assertEqual(payload["exportedAt"], "2026-12-26")
        self.assertEqual(
            payload["facts"],
            [
                {
                    "key": "links/video",
                    "setting": "Video",
                    "category": "Links",
                    "type": "URL",
                    "value": "https://video.example.org/",
                    "lastVerified": "2026-12-25",
                }
            ],
        )

    def test_refuses_partial_failing_or_mislabelled_reads(self) -> None:
        cases = {
            "read 1 rows of": ([self.page(total=2)], list(READ_FIELDS)),
            "own check": ([self.page(check="Empty value")], list(READ_FIELDS)),
            "--columns": ([self.page()], ["key"]),
        }
        for message, (pages, columns) in cases.items():
            with self.subTest(message=message), self.assertRaisesRegex(FactsError, message):
                capture_from_pages(pages, columns, "2026-12-26")

    def test_compares_two_exports(self) -> None:
        before = build_payload(capture(setting(), setting(key="address/city", value="Exampleville")))
        after = build_payload(capture(setting(value="New name"), setting(key="address/zip", value="1")))
        self.assertEqual(
            compare(before, after), {"added": ["address/zip"], "removed": ["address/city"], "changed": ["org/name"]}
        )


if __name__ == "__main__":
    unittest.main()
