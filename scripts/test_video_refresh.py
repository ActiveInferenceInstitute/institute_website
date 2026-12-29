"""Controls for the two scripts that bring new recordings to the website."""

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import hold_video_titles as titles
import sync_youtube_publication as sync

COLUMNS = ("video", "status", "published", "thumbnail")
DAY = 86400
JAN_5_2027 = 20823 * DAY


def cells(video_id, status="Public", epoch=JAN_5_2027, thumbnail=None):
    address = f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg" if thumbnail is None else thumbnail
    published = {"type": "dt", "epoch": epoch} if epoch else ""
    values = (video_id, status, published, address)
    return {column: {"value": value} for column, value in zip(COLUMNS, values, strict=True)}


class ScriptCase(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.out = self.enterContext(redirect_stdout(StringIO()))
        self.err = self.enterContext(redirect_stderr(StringIO()))


class YouTubePublicationTests(ScriptCase):
    def setUp(self):
        super().setUp()
        self.target = self.root / "list.json"
        self.target.write_text(json.dumps({"description": "d", "asOf": "2026-12-24", "videos": {}}))
        self.enterContext(patch.object(sync, "PUBLICATION_JSON", self.target))

    def run_sync(self, *rows, total=None, options=()):
        page = self.root / "page.json"
        listed = [{"rowId": f"i-{index}", "values": row} for index, row in enumerate(rows)]
        page.write_text(json.dumps({"result": {"rows": listed, "totalRows": len(rows) if total is None else total}}))
        return sync.main(["--read-on", "2027-01-05", "--columns", ",".join(COLUMNS), *options, str(page)])

    def listed(self):
        return json.loads(self.target.read_text())

    def test_only_public_videos_with_a_past_date_are_listed(self):
        before = self.target.read_bytes()
        rows = (
            cells("publicvid01"),
            cells("unlistedv01", "Unlisted"),
            cells("privatevid1", "Private"),
            cells("undatedvid1", epoch=None),
            cells("tomorrowv01", epoch=JAN_5_2027 + DAY),
        )
        self.assertEqual(self.run_sync(*rows, options=("--check",)), 1)
        self.assertEqual(self.target.read_bytes(), before)
        self.assertEqual(self.run_sync(*rows), 0)
        entry = {"uploadDate": "2027-01-05", "thumbnailUrl": "https://i.ytimg.com/vi/publicvid01/hqdefault.jpg"}
        self.assertEqual(self.listed(), {"description": "d", "asOf": "2027-01-05", "videos": {"publicvid01": entry}})
        self.assertIn("1 public without a YouTube date, left out: undatedvid1", self.out.getvalue())
        self.assertEqual(self.run_sync(*rows, options=("--check",)), 0)
        self.assertEqual(self.run_sync(cells("publicvid01", "Private")), 0)
        self.assertEqual(self.listed()["videos"], {})

    def test_an_unsafe_read_changes_nothing(self):
        self.assertEqual(self.run_sync(cells("publicvid01")), 0)
        before = self.target.read_bytes()
        for rows, total in (
            ((cells("publicvid01"),), 2),
            ((cells("publicvid01"), cells("publicvid01")), None),
            ((cells("publicvid01"), cells("short")), None),
            ((cells("publicvid01"), cells("othervideo1", thumbnail="https://example.test/a.jpg")), None),
            ((cells("othervideo1"),), None),
        ):
            with self.subTest(rows=len(rows), total=total):
                self.assertEqual(self.run_sync(*rows, total=total), 1)
                self.assertEqual(self.target.read_bytes(), before)


class VideoTitleTests(ScriptCase):
    def test_new_titles_are_held_and_other_new_text_is_reported(self):
        files = {
            "_strings.json": ["Known title", "New title", "Reviewed copy", "Translated title"],
            "_governance.json": {"Reviewed copy": {"es": "Texto"}},
            "_english_fallback.json": {"es": ["Known title", "Old title"]},
            "es.json": {"Translated title": "Título"},
        }
        for name, value in files.items():
            (self.root / name).write_text(json.dumps(value))
        videos = self.root / "videos.json"
        videos.write_text(json.dumps({"videos": [{"title": "New title"}, {"title": "Translated title"}]}))
        self.enterContext(patch.object(titles, "CATALOGS", self.root))
        self.enterContext(patch.object(titles, "VIDEOS_JSON", videos))
        held = lambda: json.loads((self.root / "_english_fallback.json").read_text())
        self.assertEqual(titles.main(), 0)
        self.assertEqual(held(), {"es": ["Known title", "New title"]})
        (self.root / "_strings.json").write_text(json.dumps([*files["_strings.json"], "A new button"]))
        self.assertEqual(titles.main(), 1)
        self.assertEqual(held(), {"es": ["Known title", "New title"]})
        self.assertIn("Needs a translation: A new button", self.err.getvalue())


if __name__ == "__main__":
    unittest.main()
