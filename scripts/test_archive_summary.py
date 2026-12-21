"""Offline controls for route and publisher evidence. No live service required."""

import json
import tempfile
import unittest
from pathlib import Path

from check_indexability import Audit, Page, archive_summary, page_url


class ArchiveSummaryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.base = "https://example.org/"
        self.result = Audit()
        self.write("src/content/site.json", {"baseUrl": self.base})
        self.write("src/i18n/locales.json", {
            "locales": [{"code": "en"}, {"code": "es"}], "defaultLocale": "en",
        })
        self.video = {
            "id": "session", "youtubeUrl": "https://www.youtube.com/watch?v=abcdefghijk",
            "date": "2025-06-03", "thumbnailImage": "local.png",
        }
        self.write("src/content/instituteos/videos.json", {"videos": [self.video]})
        self.posts = {
            "snapshot_date": "2026-10-26",
            "records": [
                {"route": "september", "type": "newsletter", "date": "2026-09-30", "tags": ["A"]},
                {"route": "event", "type": "announcement", "date": "2026-10-15"},
            ],
        }
        self.write("src/content/instituteos/newsletter.json", self.posts)

    def write(self, path, data):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(data), encoding="utf-8")

    def page(self, route, canonical, extra=""):
        file = route + "/index.html"
        url = page_url(file, self.base)
        page = Page()
        page.feed(f'<html><head><link rel="canonical" href="{self.base}{canonical}/">{extra}</head></html>')
        page.close()
        self.result.pages[url] = page
        self.result.files[url] = file
        return url

    def test_route_scope_and_gaps(self):
        self.page("video/session", "video/session")
        self.page("es/video/session", "video/session")
        self.page("es/projects/example", "projects/wrong")
        self.page("es/newsletter/september", "newsletter/september")
        self.page("es/newsletter/unlisted", "es/newsletter/unlisted")
        self.page("es/other", "es/other")
        url = self.page("es/video", "es/video", '<link rel="alternate" hreflang="es" href="https://example.org/es/video/">')
        self.result.sitemap.add(url)
        report = archive_summary(self.root, self.result)
        self.assertEqual(report, archive_summary(self.root, self.result))
        self.assertEqual(report["pages"], 6)
        rows = {(r["section"], r["level"], r["locale"]): r for r in report["groups"]}
        index = rows["video", "index", "es"]
        self.assertEqual((index["self"], index["sitemap_loc"], index["hreflang"]), (1, 1, 1))
        self.assertEqual(rows["video", "detail", "es"]["default_language"], 1)
        self.assertEqual(rows["video", "detail", "en"]["self"], 1)
        self.assertEqual(rows["projects", "detail", "es"]["other"], 1)
        self.assertEqual(report["video"]["publication_pairs"], 0)
        self.assertEqual(report["newsletter"]["snapshot_date"], "2026-10-26")
        self.assertEqual(report["newsletter"]["latest_by_type"]["newsletter"], "2026-09-30")
        self.assertEqual(report["newsletter"]["tagged_records"], 1)
        self.assertEqual(report["coverage"]["newsletter"]["es"], {
            "matched": 1, "missing": ["event"], "unlisted": ["unlisted"],
        })
        self.assertEqual(report["coverage"]["newsletter"]["en"]["matched"], 0)

    def test_publication_pair_and_emitted_markup_are_separate(self):
        self.video["youtubePublication"] = {
            "youtubeId": "abcdefghijk", "uploadDate": "2025-07-01T08:00:00Z",
            "thumbnailUrl": "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
        }
        path = "src/content/instituteos/videos.json"
        self.write(path, {"videos": [self.video]})
        self.page("video/session", "video/session")
        report = archive_summary(self.root, self.result)
        self.assertEqual(report["video"]["publication_pairs"], 1)
        self.assertEqual(report["video"]["pages_with_video_object"], 0)
        self.page("video/session", "video/session", '<script type="application/ld+json">'
                  '{"@graph":[{"@type":"VideoObject"}]}</script>')
        report = archive_summary(self.root, self.result)
        self.assertEqual(report["video"]["pages_with_video_object"], 1)
        self.video["youtubePublication"]["youtubeId"] = "abcdefghij0"
        self.write(path, {"videos": [self.video]})
        with self.assertRaises(ValueError):
            archive_summary(self.root, self.result)

    def test_publisher_review_groups_ids_without_copying_evidence_or_guessing_urls(self):
        pair = {
            "youtubeId": "abcdefghijk", "uploadDate": "2025-07-01T08:00:00Z",
            "thumbnailUrl": "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
        }
        rows = [
            self.video, {"id": "other", "youtubeUrl": "https://youtu.be/abcdefghijk", "youtubePublication": pair},
            {"id": "solo", "youtubeUrl": "https://youtu.be/synthetic01"}, {"id": "absent"},
            {"id": "empty", "youtubeUrl": ""}, {"id": "long", "youtubeUrl": "https://youtu.be/abcdefghijkl"},
            {"id": "ambiguous", "youtubeUrl": self.video["youtubeUrl"] + "&v="},
        ]
        path = "src/content/instituteos/videos.json"
        for order in (rows, list(reversed(rows))):
            self.write(path, {"videos": order})
            report = archive_summary(self.root, self.result)["video"]
            self.assertEqual(report["records"], 7)
            self.assertEqual(report["publication_pairs"], 1)
            self.assertEqual(report["identity"], {
                "matched_records": 3, "distinct_ids": 2,
                "shared_ids": {"abcdefghijk": ["other", "session"]},
                "missing_url": ["absent", "empty"], "unsupported_url": ["ambiguous", "long"],
            })

    def test_duplicate_or_invalid_newsletter_routes_do_not_count_as_evidence(self):
        for route in ("september", "../outside"):
            with self.subTest(route=route):
                self.posts["records"][1]["route"] = route
                self.write("src/content/instituteos/newsletter.json", self.posts)
                with self.assertRaises(ValueError):
                    archive_summary(self.root, self.result)

    def test_date_and_tags_must_be_consistent_with_snapshot(self):
        post = self.posts["records"][0]
        for key, value in (("date", "2026-10-27"), ("tags", "not a list")):
            with self.subTest(key=key):
                previous = post[key]
                post[key] = value
                self.write("src/content/instituteos/newsletter.json", self.posts)
                with self.assertRaises(ValueError):
                    archive_summary(self.root, self.result)
                post[key] = previous

    def test_redirect_is_visible_but_does_not_cover_a_detail_route(self):
        self.page("es/video/session", "video/session",
                  '<meta name="robots" content="noindex">'
                  '<meta http-equiv="refresh" content="0; url=/video/session/">'
                  '<section data-redirect-stub="true"></section>')
        report = archive_summary(self.root, self.result)
        row, = report["groups"]
        self.assertEqual((row["redirects"], row["noindex"]), (1, 1))
        self.assertEqual(report["coverage"]["video"]["es"]["missing"], ["session"])
