"""Contract tests for the public facts file."""

from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from sync_institute_facts import FACTS_PATH, FactsError, build_payload, check_payload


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


if __name__ == "__main__":
    unittest.main()
