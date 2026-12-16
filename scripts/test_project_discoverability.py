"""Regression tests for the public project feed's page and identity checks."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from check_project_discoverability import NO_PAGE_EXPECTED


class ProjectDiscoverabilityTests(unittest.TestCase):
    def check_feed(self, *rows):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            script = root / "scripts" / "check_project_discoverability.py"
            script.parent.mkdir()
            shutil.copyfile(Path(__file__).with_name(script.name), script)
            pages = root / "src" / "content" / "pages" / "projects"
            pages.mkdir(parents=True)
            for slug in ("project-one", "project-two"):
                (pages / f"{slug}.json").write_text(json.dumps({"slug": slug}), encoding="utf-8")
            (root / "data").mkdir()
            exempt = [{"id": key} for key in sorted(NO_PAGE_EXPECTED)]
            (root / "data" / "projects.json").write_text(
                json.dumps({"projects": [*exempt, *rows]}), encoding="utf-8"
            )
            return subprocess.run([sys.executable, str(script)], capture_output=True, text=True)

    def test_distinct_projects_cannot_claim_one_page(self):
        result = self.check_feed(
            {"id": "one", "website_slug": "project-one", "status": "active"},
            {"id": "two", "website_slug": "project-one", "status": "archived"},
        )
        self.assertEqual(result.returncode, 1)
        self.assertIn("'one' and 'two' share website_slug 'project-one'", result.stderr)

    def test_duplicate_id_with_distinct_pages_fails(self):
        result = self.check_feed(
            {"id": "one", "website_slug": "project-one"},
            {"id": "one", "website_slug": "project-two"},
        )
        self.assertEqual(result.returncode, 1)
        self.assertIn("Duplicate project ID 'one'", result.stderr)

    def test_missing_slugs_remain_advisory(self):
        result = self.check_feed(
            {"id": "one", "website_slug": "project-one"},
            {"id": "two", "website_slug": "project-two"},
            {"id": "three"},
            {"id": "four", "website_slug": ""},
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("three: no website_slug", result.stderr)
        self.assertIn("four: no website_slug", result.stderr)
