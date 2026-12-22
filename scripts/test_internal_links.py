from __future__ import annotations

import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest

from check_internal_links import check_links


class CanonicalLinkTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory(prefix="website-canonical-links-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        content = self.root / "src/content"
        content.mkdir(parents=True)
        (content / "site.json").write_text(json.dumps({"baseUrl": "https://institute.example/"}))
        (self.root / "learning").mkdir()
        (self.root / "learning/index.html").write_text('<h1 id="idea-active-inference">Active Inference</h1>')

    def result(self, href: str) -> int:
        (self.root / "index.html").write_text(f'<a href="{href}">Learn</a>')
        self.errors = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(self.errors):
            return check_links(self.root)

    def test_email_page_links_fail_without_logging_the_destination(self) -> None:
        for href in (
            "reader@example.org",
            "../reader+news%40example.org",
            "/p/reader&#64;example.org",
            "https://institute.example/newsletter/reader@example.org/",
            "https://activeinferenceinstitute.substack.com/p/reader@example.org?src=post",
            "//ACTIVEINFERENCEINSTITUTE.substack.com/p/reader%40example.org#contact",
        ):
            with self.subTest(href=href):
                self.assertEqual(self.result(href), 1)
                self.assertIn("index.html: email address used as a page link", self.errors.getvalue())
                self.assertNotIn("reader", self.errors.getvalue())

    def test_address_shaped_asset_paths_are_not_email(self) -> None:
        (self.root / "assets").mkdir()
        for href in ("assets/icon@2x.png", "assets/icon@3x.png", "report@2x.pdf", "diagram@final.svg"):
            (self.root / href).write_text("x", encoding="utf-8")
            with self.subTest(href=href):
                self.assertEqual(self.result(href), 0)

    def test_plain_address_is_still_email(self) -> None:
        self.assertEqual(self.result("someone@example.org"), 1)
        self.assertNotIn("someone", self.errors.getvalue())

    def test_non_anchor_email_sources_fail_without_logging_the_address(self) -> None:
        for snippet in (
            '<img src="reader@example.org">',
            '<img srcset="reader@example.org 2x">',
            '<video poster="reader@example.org"></video>',
        ):
            with self.subTest(snippet=snippet):
                (self.root / "index.html").write_text(snippet, encoding="utf-8")
                self.errors = io.StringIO()
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(self.errors):
                    self.assertEqual(check_links(self.root), 1)
                self.assertIn("index.html: email address used as a page link", self.errors.getvalue())
                self.assertNotIn("reader", self.errors.getvalue())

    def test_address_shaped_asset_source_is_not_rejected(self) -> None:
        (self.root / "assets").mkdir()
        (self.root / "assets/icon@2x.png").write_text("x", encoding="utf-8")
        (self.root / "index.html").write_text('<img src="assets/icon@2x.png">', encoding="utf-8")
        self.errors = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(self.errors):
            self.assertEqual(check_links(self.root), 0)

    def test_email_guard_ignores_mail_links_profiles_and_non_path_values(self) -> None:
        for href in (
            "mailto:reader@example.org",
            "https://activeinferenceinstitute.substack.com/subscribe",
            "https://activeinferenceinstitute.substack.com/p/start-here?tag=reader@example.org",
            "https://activeinferenceinstitute.substack.com/p/start-here#reader@example.org",
            "https://substack.com/@reader.name",
            "https://other.example/p/reader@example.org",
        ):
            with self.subTest(href=href):
                self.assertEqual(self.result(href), 0)

    def test_absolute_canonical_fragment_resolves(self) -> None:
        self.assertEqual(self.result("https://institute.example/learning/#idea-active-inference"), 0)

    def test_missing_absolute_canonical_fragment_fails(self) -> None:
        self.assertEqual(self.result("https://institute.example/learning/#missing"), 1)

    def test_missing_absolute_canonical_page_fails(self) -> None:
        self.assertEqual(self.result("https://institute.example/missing/"), 1)

    def test_protocol_relative_canonical_fragment_fails(self) -> None:
        self.assertEqual(self.result("//institute.example/learning/#missing"), 1)

    def test_different_origin_remains_network_gate_responsibility(self) -> None:
        self.assertEqual(self.result("https://other.example/learning/#missing"), 0)

    def test_protocol_relative_external_reference_is_not_local(self) -> None:
        self.assertEqual(self.result("//other.example/elsewhere/"), 0)


if __name__ == "__main__":
    unittest.main()
