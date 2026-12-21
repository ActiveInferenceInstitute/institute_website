"""Exercise release identity and mismatches against a real loopback server."""

from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import tempfile
from threading import Event, Thread
import unittest
from unittest.mock import patch
from urllib.parse import unquote, urlsplit

from check_live_export import BOARD, MANIFEST_PATH, VERSION, expected_files, fetch, verify
from test_stage_public_assets import sample_exports, write_export


@contextmanager
def serve(files, request_urls=None, *, hold_version=None):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if request_urls is not None:
                request_urls.append(self.path)
            route = unquote(urlsplit(self.path).path.lstrip("/"))
            if route == VERSION and hold_version is not None:
                hold_version.wait(timeout=5)
                return
            if route not in files:
                self.send_error(404)
                return
            content = files[route]
            self.send_response(200)
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)

        def log_message(self, *_args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join(timeout=5)


class LiveExportTests(unittest.TestCase):
    def setUp(self):
        fixture = tempfile.TemporaryDirectory(prefix="website-live-export-")
        self.addCleanup(fixture.cleanup)
        self.root = Path(fixture.name)
        exports = sample_exports()
        fingerprint = write_export(self.root, exports)
        version = json.dumps({"source_fingerprint": fingerprint}).encode()
        board = b"<html>Board of Directors</html>"
        (self.root / VERSION).write_bytes(version)
        (self.root / BOARD).mkdir(parents=True)
        (self.root / BOARD / "index.html").write_bytes(board)
        self.candidate = {
            VERSION: version, MANIFEST_PATH: (self.root / MANIFEST_PATH).read_bytes(), BOARD: board,
            **{name: content for name, _, content in exports},
        }
        self.git("init", "--quiet")
        self.commit = self.record_commit()

    def git(self, *args):
        return subprocess.check_output(
            ("git", "-C", str(self.root), "-c", "user.name=Fixture", "-c",
             "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", *args),
            stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=5,
        )

    def record_commit(self):
        self.git("add", ".")
        self.git("commit", "--quiet", "-m", "Reviewed fixture")
        return self.git("rev-parse", "HEAD").decode().strip()

    def readback(self, responses):
        with serve(responses) as site:
            return verify(self.root, self.commit, 10, site=site)

    def test_exact_commit_passes_even_when_worktree_files_are_modified(self):
        (self.root / VERSION).write_text("dirty working copy")
        receipt = self.readback(self.candidate)
        self.assertEqual(receipt["status"], "verified")
        self.assertEqual(receipt["commit"], self.commit)
        self.assertEqual(receipt["transport"], "direct")
        self.assertEqual(receipt["artifact_scope"], "site-release-artifacts")
        self.assertEqual(set(receipt["expected"]), self.candidate.keys())

    def test_stale_version_and_missing_or_mismatched_payloads_are_reported(self):
        stale = self.readback({**self.candidate, VERSION: b"{}"})
        self.assertEqual(stale["status"], "unverified")
        self.assertEqual([item["path"] for item in stale["failures"]], [VERSION])

        mismatch = dict(self.candidate)
        del mismatch["data/projects.json"]
        mismatch[BOARD] = self.candidate[BOARD].replace(b"Board", b"Other")
        receipt = self.readback(mismatch)
        self.assertEqual(receipt["status"], "unverified")
        self.assertEqual(receipt["failures"], [
            {"path": "data/projects.json", "reason": "HTTP 404"},
            {"path": BOARD, "reason": "bytes differ from the reviewed commit"},
        ])

    def test_slow_link_budget_preserves_shared_deadline_and_anchor_reads(self):
        with serve(self.candidate) as site:
            for options, limit in (({}, 15), ({"request_timeout": 60}, 60), ({"request_timeout": 180}, 90)):
                with self.subTest(options=options), patch("check_live_export.fetch", wraps=fetch) as calls:
                    receipt = verify(self.root, self.commit, 90, site=site, **options)
                    self.assertEqual(receipt["status"], "verified")
                    self.assertEqual(receipt["request_timeout_seconds"], options.get("request_timeout", 15))
                    paths = [call.args[1] for call in calls.call_args_list]
                    self.assertEqual(paths[:2], [VERSION, MANIFEST_PATH])
                    self.assertEqual(paths[-2:], paths[:2])
                    self.assertEqual(set(paths), self.candidate.keys())
                    budgets = [call.args[4] for call in calls.call_args_list]
                    self.assertTrue(all(0 < seconds <= limit for seconds in budgets))
                    if limit < 90:
                        self.assertEqual(budgets[0], limit)
                    else:
                        self.assertLess(budgets[-1], budgets[0])

    def test_invalid_per_request_budgets_are_rejected_before_network_access(self):
        for seconds in (0, -1, 181):
            with self.subTest(seconds=seconds), self.assertRaisesRegex(ValueError, "request timeout"):
                verify(self.root, self.commit, 90, site="http://127.0.0.1:1", request_timeout=seconds)

    def test_request_timeout_rejects_an_incomplete_anchor_before_payload_reads(self):
        requests, release = [], Event()
        with serve(self.candidate, requests, hold_version=release) as site:
            try:
                receipt = verify(self.root, self.commit, 10, site=site, request_timeout=1)
            finally:
                release.set()
        self.assertEqual(receipt["status"], "unverified")
        self.assertEqual(receipt["failures"], [{"path": VERSION, "reason": "request deadline exceeded"}])
        self.assertEqual([urlsplit(url).path for url in requests], ["/" + VERSION, "/" + MANIFEST_PATH])

    def test_changed_git_payload_cannot_be_used_as_reference(self):
        (self.root / "data/projects.json").write_bytes(b"{}")
        with self.assertRaisesRegex(ValueError, "Committed bytes differ"):
            expected_files(self.root, self.record_commit())

    def test_committed_reference_requires_unique_keys_and_correct_record_counts(self):
        manifest = self.root / MANIFEST_PATH
        original = manifest.read_text()
        for invalid, cause in (
            (original.replace('"files":', '"files": [], "files":', 1), "duplicate JSON key"),
            (original.replace('"record_count": 1', '"record_count": 3', 1), "record_count mismatch"),
        ):
            with self.subTest(cause=cause):
                manifest.write_text(invalid)
                with self.assertRaisesRegex(ValueError, cause):
                    expected_files(self.root, self.record_commit())

    def test_configured_transport_uses_proxy_and_direct_stays_separate(self):
        requests = []
        stale_origin = {**self.candidate, VERSION: b"{}"}
        with serve(stale_origin) as origin, serve(self.candidate, requests) as proxy:
            with patch.dict(os.environ, {"http_proxy": proxy, "no_proxy": "", "NO_PROXY": ""}):
                configured = verify(self.root, self.commit, 10, site=origin, transport="configured")
                direct = verify(self.root, self.commit, 10, site=origin)

        self.assertEqual(configured["transport"], "configured")
        self.assertEqual(configured["status"], "verified")
        self.assertEqual(set(configured["expected"]), self.candidate.keys())
        self.assertEqual(requests.count(f"{origin}/{VERSION}?release={self.commit}"), 2)
        self.assertEqual(requests.count(f"{origin}/{MANIFEST_PATH}?release={self.commit}"), 2)
        self.assertEqual(direct["transport"], "direct")
        self.assertEqual(direct["status"], "unverified")
        self.assertEqual([item["path"] for item in direct["failures"]], [VERSION])


if __name__ == "__main__":
    unittest.main()
