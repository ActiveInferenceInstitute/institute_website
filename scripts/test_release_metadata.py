"""Real-file controls for the release ledger and annotated-tag validator."""

from __future__ import annotations

import copy
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

from check_release_metadata import check_tags, check_working_tree, load_ledger

ROOT = Path(__file__).resolve().parent.parent


def _git(root: Path, *args: str) -> str:
    proc = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, check=True)
    return proc.stdout.strip()


def _write_metadata(root: Path, version: str, citation_version: str | None = None, citation_date: str = "2026-12-01") -> None:
    citation_version = citation_version or version
    (root / "package.json").write_text(json.dumps({"version": version}), encoding="utf-8")
    (root / "package-lock.json").write_text(
        json.dumps({"version": version, "packages": {"": {"version": version}}}), encoding="utf-8"
    )
    (root / "version.json").write_text(json.dumps({"site_version": version}), encoding="utf-8")
    (root / "CITATION.cff").write_text(
        f'version: "{citation_version}"\ndate-released: "{citation_date}"\n', encoding="utf-8"
    )
    (root / "CHANGELOG.md").write_text(f"## v{version} — {citation_date}\n\n- Change.\n", encoding="utf-8")


class ReleaseLedgerTests(unittest.TestCase):
    def test_current_repository_metadata_and_tags_are_reconciled(self) -> None:
        self.assertEqual(check_working_tree(ROOT), [])
        self.assertEqual(check_tags(ROOT), [])
        self.assertIn('version: "4.0.5"', (ROOT / "CITATION.cff").read_text(encoding="utf-8"))

    def test_ledger_detects_a_tampered_tag_object(self) -> None:
        ledger = copy.deepcopy(load_ledger(ROOT))
        tagged = next(entry for entry in ledger["entries"] if entry["status"] == "tagged")
        tagged["tag_object"] = "0" * 40
        self.assertTrue(any("object ID" in error for error in check_tags(ROOT, ledger)))

    def test_working_tree_detects_stale_citation_and_lock_metadata(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            _write_metadata(root, "1.0.0")
            ledger = {
                "schema": "release-ledger/v1",
                "entries": [
                    {
                        "version": "1.0.0",
                        "status": "untagged",
                        "changelog_date": "2026-12-01",
                        "release_date": "2026-12-01",
                        "package_version": "1.0.0",
                        "version_json": "1.0.0",
                        "citation_version": "1.0.0",
                    }
                ],
            }
            self.assertEqual(check_working_tree(root, ledger), [])
            _write_metadata(root, "1.0.0", citation_version="0.9.0", citation_date="2026-11-01")
            errors = check_working_tree(root, ledger)
            self.assertTrue(any("CITATION.cff version" in error for error in errors))
            self.assertTrue(any("date-released" in error for error in errors))

    def test_future_annotated_tag_must_be_recorded_and_lightweight_tags_fail(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            _write_metadata(root, "1.0.0")
            _git(root, "init", "-q")
            _git(root, "add", ".")
            _git(root, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-q", "-m", "release")
            commit = _git(root, "rev-parse", "HEAD")
            _git(root, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "tag", "-a", "v1.0.0", "-m", "v1.0.0")
            tag_object = _git(root, "rev-parse", "refs/tags/v1.0.0")
            entry = {
                "version": "1.0.0",
                "status": "tagged",
                "changelog_date": "2026-12-01",
                "release_date": "2026-12-01",
                "tag": "v1.0.0",
                "tag_object": tag_object,
                "tag_commit": commit,
                "package_version": "1.0.0",
                "version_json": "1.0.0",
                "citation_version": "1.0.0",
            }
            ledger = {"schema": "release-ledger/v1", "entries": [entry]}
            self.assertEqual(check_tags(root, ledger), [])
            missing = {"schema": "release-ledger/v1", "entries": []}
            self.assertTrue(any("not recorded" in error for error in check_tags(root, missing)))

            _git(root, "tag", "-d", "v1.0.0")
            _git(root, "tag", "v1.0.0")
            lightweight_ledger = {"schema": "release-ledger/v1", "entries": [dict(entry, tag_object=None, tag_commit=None)]}
            self.assertTrue(any("not an annotated tag" in error for error in check_tags(root, lightweight_ledger)))

    def test_empty_ledger_is_rejected(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            _write_metadata(root, "2.0.0")
            ledger = {
                "schema": "release-ledger/v1",
                "entries": [],
            }
            errors = check_working_tree(root, ledger)
            self.assertTrue(any("entries must be a non-empty list" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
