"""The page pool must give the same answer with one process and with several."""

import os
import unittest
from unittest import mock

import page_pool


def describe(pages, suffix):
    return [(page, f"{page}{suffix}", os.getpid()) for page in pages]


def refuse(pages):
    if 500 in pages:
        raise ValueError("page 500 cannot be read")
    return []


class PagePoolTests(unittest.TestCase):
    def test_results_keep_the_page_order_in_one_process_and_in_several(self):
        pages = list(range(page_pool.SMALL_SITE + 300))
        expected = [(page, f"{page}!") for page in pages]
        for jobs, separate in (("1", False), ("3", True)):
            with self.subTest(jobs=jobs), mock.patch.dict(os.environ, {"CHECK_JOBS": jobs}):
                results = page_pool.map_batches(describe, pages, "!")
                self.assertEqual([result[:2] for result in results], expected)
                self.assertEqual(os.getpid() not in {result[2] for result in results}, separate)

    def test_a_small_site_stays_in_this_process(self):
        with mock.patch.dict(os.environ, {"CHECK_JOBS": "3"}):
            self.assertEqual({pid for _page, _text, pid in page_pool.map_batches(describe, [1, 2], "")}, {os.getpid()})
            self.assertEqual(page_pool.map_batches(describe, [], ""), [])

    def test_a_failing_page_fails_the_check(self):
        for jobs in ("1", "3"):
            with self.subTest(jobs=jobs), mock.patch.dict(os.environ, {"CHECK_JOBS": jobs}):
                with self.assertRaisesRegex(ValueError, "page 500 cannot be read"):
                    page_pool.map_batches(refuse, list(range(page_pool.SMALL_SITE + 300)))

    def test_worker_count_on_legacy_and_recent_python(self):
        with mock.patch.dict(os.environ, {"CHECK_JOBS": ""}):
            with mock.patch.object(os, "cpu_count", return_value=6):
                if not hasattr(os, "process_cpu_count"):
                    self.assertEqual(page_pool.worker_count(), 6)
                with mock.patch.object(os, "process_cpu_count", return_value=2, create=True):
                    self.assertEqual(page_pool.worker_count(), 2)
                with mock.patch.object(os, "process_cpu_count", return_value=None, create=True):
                    self.assertEqual(page_pool.worker_count(), 1)

    def test_job_count_is_a_positive_whole_number(self):
        for value in ("0", "-1", "two", "1.5", "²"):
            with self.subTest(value=value), mock.patch.dict(os.environ, {"CHECK_JOBS": value}):
                with self.assertRaisesRegex(ValueError, "CHECK_JOBS"):
                    page_pool.worker_count()
        with mock.patch.dict(os.environ, {"CHECK_JOBS": ""}):
            self.assertGreaterEqual(page_pool.worker_count(), 1)


if __name__ == "__main__":
    unittest.main()
