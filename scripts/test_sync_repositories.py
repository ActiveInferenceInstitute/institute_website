"""Tests for the refresh of the listed repositories."""

from __future__ import annotations

import unittest

from sync_repositories import RepositoriesError, refresh


def row(name: str, **values):
    base = {"fullName": name, "summary": "By hand", "language": "", "stars": 1, "updatedAt": "2026-01-01", "archived": False}
    return {**base, **values}


def item(name: str, **values):
    base = {"full_name": name, "private": False, "language": None, "stargazers_count": 1, "archived": False}
    return {**base, "updated_at": "2026-01-01", "pushed_at": "2025-12-01", **values}


class RefreshTests(unittest.TestCase):
    def test_carries_over_only_what_github_owns(self):
        listing = {"checkedAt": "old", "count": 2, "repositories": [row("org/a"), row("org/b")]}
        live = item("org/a", language="Python", stargazers_count=5, pushed_at="2026-02-02", archived=True)
        updated, changes = refresh(listing, [{"items": [live]}, {"items": [item("org/b"), item("org/new")]}], "2026-03-03")
        expected = row("org/a", language="Python", stars=5, updatedAt="2026-02-02", archived=True)
        self.assertEqual(updated["repositories"], [expected, row("org/b")])
        self.assertEqual((updated["checkedAt"], updated["count"]), ("2026-03-03T00:00:00Z", 2))
        self.assertEqual(changes, ["org/a: language, stars, updatedAt, archived"])

    def test_stops_on_a_missing_private_or_partial_answer(self):
        listing = {"repositories": [row("org/a")]}
        for page, message in (
            ({"items": [item("org/renamed")]}, "org/a"),
            ({"items": [item("org/a", private=True)]}, "not public"),
            ({"items": [item("org/a")], "incomplete_results": True}, "incomplete"),
        ):
            with self.subTest(message), self.assertRaisesRegex(RepositoriesError, message):
                refresh(listing, [page], "2026-03-03")


if __name__ == "__main__":
    unittest.main()
