"""Rejection cases for the static-site security contract.

``check_static_security`` decides what may ship: SVG assets, parsed HTML and
rendered text are untrusted input. These tests pin the refusals (script and
event-handler injection, protocol-relative links, unvetted hosts, PII echoes)
rather than the wording of individual messages.
"""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from check_static_security import (
    PROJECT_ROOT,
    StaticHtmlParser,
    _redact,
    check_svg,
    external_url,
    find_pii,
    frame_errors,
    jsonld_blocks,
    local_url,
    parse_html,
    vetted_anchor_host,
)


class UrlClassificationTests(unittest.TestCase):
    def test_external_url_only_accepts_http_schemes(self):
        self.assertTrue(external_url("https://example.org/a"))
        self.assertTrue(external_url("http://example.org"))
        for value in ("/about/", "about/", "mailto:x@example.org", "javascript:alert(1)", ""):
            self.assertFalse(external_url(value), value)

    def test_local_url_rejects_protocol_relative_values(self):
        self.assertTrue(local_url("/about/"))
        self.assertTrue(local_url("about/index.html"))
        # A protocol-relative value inherits the page scheme and leaves the site.
        self.assertFalse(local_url("//evil.example/x"))
        self.assertFalse(local_url("https://evil.example/x"))

    def test_vetted_hosts_match_exactly_or_as_a_subdomain(self):
        self.assertTrue(vetted_anchor_host("https://youtube.com/watch"))
        self.assertTrue(vetted_anchor_host("https://www.youtube.com/watch"))
        self.assertTrue(vetted_anchor_host("HTTPS://WWW.YOUTUBE.COM/watch"))
        for value in (
            "https://notyoutube.com/x",
            "https://youtube.com.evil.example/x",
            "https://youtube.co/x",
            "",
        ):
            self.assertFalse(vetted_anchor_host(value), value)


class VideoFrameTests(unittest.TestCase):
    CSP = {"object-src 'none'", "frame-src https://www.youtube-nocookie.com"}
    FRAME = {
        "class": "video-player", "src": "https://www.youtube-nocookie.com/embed/synthetic01",
        "title": "Video player: Demo", "loading": "lazy",
        "referrerpolicy": "strict-origin-when-cross-origin",
        "sandbox": "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation",
        "allow": "fullscreen; picture-in-picture; encrypted-media", "allowfullscreen": "",
    }

    def test_one_player_is_allowed_on_a_video_detail_page_only(self):
        for route in ("video/demo/index.html", "es/video/demo/index.html"):
            self.assertEqual(frame_errors(route, [self.FRAME], self.CSP), [])
            self.assertTrue(frame_errors(route, [self.FRAME] * 2, self.CSP))
        for route in ("index.html", "video/index.html", "es/video/index.html", "about/video/demo/index.html"):
            self.assertTrue(frame_errors(route, [self.FRAME], self.CSP), route)

    def test_frame_sources_open_only_with_the_player(self):
        route = "video/demo/index.html"
        self.assertEqual(frame_errors(route, [], {"object-src 'none'"}), [])
        self.assertTrue(frame_errors(route, [], self.CSP))
        for csp in (
            {"object-src 'none'"}, {"frame-src *"}, self.CSP | {"child-src *"},
            {"frame-src https://www.youtube-nocookie.com https://example.org"},
        ):
            self.assertTrue(frame_errors(route, [self.FRAME], csp), csp)

    def test_other_frames_are_refused(self):
        for change in (
            {"src": "https://www.youtube.com/embed/synthetic01"},
            {"src": "https://www.youtube-nocookie.com.evil.example/embed/synthetic01"},
            {"src": self.FRAME["src"] + "?autoplay=1"}, {"title": " "}, {"srcdoc": "<p>x</p>"},
            {"sandbox": self.FRAME["sandbox"] + " allow-top-navigation"}, {"allow": "autoplay"},
        ):
            with self.subTest(change=change):
                self.assertTrue(frame_errors("video/demo/index.html", [{**self.FRAME, **change}], self.CSP))


class PiiFindingTests(unittest.TestCase):
    def test_allowlisted_public_address_is_not_reported(self):
        self.assertEqual(find_pii("write to blanket@activeinference.institute"), [])

    def test_file_specific_email_is_allowed_only_with_its_list(self) -> None:
        text = "write to wg-liaison@activeinference.institute"
        self.assertEqual(len(find_pii(text)), 1)
        self.assertEqual(find_pii(text, frozenset({"wg-liaison@activeinference.institute"})), [])

    def test_other_addresses_are_reported_verbatim(self):
        self.assertEqual(
            find_pii("mail someone@example.org please"),
            [("email", "someone@example.org")],
        )

    def test_phone_numbers_are_reported(self):
        self.assertEqual(find_pii("call 555-867-5309"), [("phone", "555-867-5309")])

    def test_doi_suffix_is_not_mistaken_for_a_phone_number(self):
        self.assertEqual(find_pii("doi s42003-021-02994-2"), [])

    def test_redaction_never_echoes_the_value(self):
        value = "someone@example.org"
        redacted = _redact(value)
        self.assertNotIn(value, redacted)
        self.assertNotIn("example.org", redacted)
        self.assertIn(f"len={len(value)}", redacted)
        self.assertEqual(redacted, _redact(value))


class HtmlParsingTests(unittest.TestCase):
    def parse(self, markup: str) -> StaticHtmlParser:
        with tempfile.TemporaryDirectory(prefix="website-security-") as directory:
            path = Path(directory) / "page.html"
            path.write_text(markup, encoding="utf-8")
            return parse_html(path)

    def test_executable_inline_scripts_are_collected(self):
        page = self.parse('<html><body><script>alert(1)</script></body></html>')
        self.assertIn("alert(1)", page.inline_script_chunks)

    def test_scripts_with_src_and_jsonld_data_are_not_inline_scripts(self):
        page = self.parse(
            '<html><head>'
            '<script src="/app.js"></script>'
            '<script type="application/ld+json">{"@type": "Organization"}</script>'
            "</head><body></body></html>"
        )
        self.assertEqual(page.inline_script_chunks, [])
        # Structured data is not prose either.
        self.assertNotIn('{"@type": "Organization"}', page.text_chunks)

    def test_visible_text_excludes_script_and_style_bodies(self):
        page = self.parse(
            "<html><head><style>.x{color:red}</style></head>"
            "<body><p>Readable copy</p><script>window.x = 1</script></body></html>"
        )
        joined = " ".join(page.text_chunks)
        self.assertIn("Readable copy", joined)
        self.assertNotIn("window.x", joined)
        self.assertNotIn("color:red", joined)

    def test_attribute_names_are_lowercased(self):
        page = self.parse('<html><body><A HREF="/x" REL="noopener">x</A></body></html>')
        self.assertEqual(page.anchors[0]["href"], "/x")
        self.assertEqual(page.anchors[0]["rel"], "noopener")


class SvgContractTests(unittest.TestCase):
    """``check_svg`` reports paths relative to the repository root."""

    def setUp(self) -> None:
        self.directory = tempfile.TemporaryDirectory(prefix="website-svg-", dir=PROJECT_ROOT)
        self.addCleanup(self.directory.cleanup)

    def svg(self, body: str) -> Path:
        path = Path(self.directory.name) / "asset.svg"
        path.write_text(body, encoding="utf-8")
        return path

    def test_clean_svg_passes(self):
        self.assertEqual(
            check_svg(
                self.svg(
                    '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>'
                )
            ),
            [],
        )

    def test_script_foreign_object_and_event_handlers_are_refused(self):
        cases = {
            "script": '<svg xmlns="http://www.w3.org/2000/svg"><SCRIPT>alert(1)</SCRIPT></svg>',
            "foreign": '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div/></foreignObject></svg>',
            "handler": '<svg xmlns="http://www.w3.org/2000/svg" ONLOAD="alert(1)"/>',
        }
        for name, body in cases.items():
            errors = check_svg(self.svg(body))
            self.assertTrue(errors, name)

    def test_malformed_svg_is_refused(self):
        self.assertTrue(check_svg(self.svg('<svg xmlns="http://www.w3.org/2000/svg"><rect></svg>')))


class JsonLdBlockTests(unittest.TestCase):
    def test_blocks_are_returned_with_offsets_in_order(self):
        markup = (
            '<script type="application/ld+json">{"a": 1}</script>'
            "<p>between</p>"
            '<script type="application/ld+json" data-x="1">{"b": 2}</script>'
        )
        with tempfile.TemporaryDirectory(prefix="website-jsonld-") as directory:
            path = Path(directory) / "page.html"
            path.write_text(markup, encoding="utf-8")
            blocks = jsonld_blocks(path)
        self.assertEqual([json.loads(body) for _, body in blocks], [{"a": 1}, {"b": 2}])
        self.assertLess(blocks[0][0], blocks[1][0])


if __name__ == "__main__":
    unittest.main()
