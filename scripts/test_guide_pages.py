#!/usr/bin/env python3
"""Offline contract tests for the published page list of the public guide."""

from __future__ import annotations

import json
import unittest

import sync_guide_pages as pages


def capture(**changes: object) -> dict[str, object]:
    row = {"number": 89, "title": "Children's Books", "description": "Stories", "section": "A › B", "hidden": False}
    row.update(changes)
    return {"exportedAt": "2026-12-24", "pages": [row]}


class GuidePagesTests(unittest.TestCase):
    def test_committed_file_is_valid(self) -> None:
        pages.check_payload(json.loads(pages.PAGES_PATH.read_text(encoding="utf-8")))

    def test_address_follows_the_host_rule(self) -> None:
        payload = pages.build_payload(capture())
        self.assertEqual(payload["pages"][0]["url"], "https://guide.activeinference.institute/children-s-books-89")
        self.assertEqual(payload["count"], 1)

    def test_rejects_hidden_blank_and_malformed_pages(self) -> None:
        for change in ({"hidden": True}, {"title": " "}, {"description": ""}, {"number": 0}, {"number": True}):
            with self.subTest(change=change), self.assertRaises(pages.GuidePagesError):
                pages.build_payload(capture(**change))

    def test_rejects_extra_fields_and_repeated_numbers(self) -> None:
        with self.assertRaises(pages.GuidePagesError):
            pages.build_payload(capture(pageId="section-1"))
        repeated = capture()
        repeated["pages"] = [*repeated["pages"], *repeated["pages"]]
        with self.assertRaises(pages.GuidePagesError):
            pages.build_payload(repeated)

    def test_rejects_a_changed_address(self) -> None:
        payload = pages.build_payload(capture())
        payload["pages"][0]["url"] = "https://guide.activeinference.institute/other-89"
        with self.assertRaises(pages.GuidePagesError):
            pages.check_payload(payload)


if __name__ == "__main__":
    unittest.main()
