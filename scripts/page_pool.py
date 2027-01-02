"""Run one check over many generated pages on every available processor."""

from __future__ import annotations

import os
from collections.abc import Callable, Sequence
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from itertools import batched, chain
from typing import Any

# Starting the workers costs more than it saves below this number of pages.
SMALL_SITE = 400
BATCH = 64


def worker_count() -> int:
    """Processors to use. CHECK_JOBS=1 runs every check in one process."""
    requested = os.environ.get("CHECK_JOBS", "")
    if not requested:
        # Python 3.12 lacks the affinity-aware count added in 3.13.
        count = getattr(os, "process_cpu_count", os.cpu_count)
        return count() or 1
    if not requested.isascii() or not requested.isdigit() or int(requested) < 1:
        raise ValueError("CHECK_JOBS must be a whole number of at least 1")
    return int(requested)


def _run_batch(check: Callable[..., list[Any]], shared: tuple[Any, ...], pages: Sequence[Any]) -> list[Any]:
    return check(pages, *shared)


def map_batches(check: Callable[..., list[Any]], pages: Sequence[Any], *shared: Any) -> list[Any]:
    """Join check(batch, *shared) over all pages, in the order of the pages.

    ``check`` takes a sequence of pages and returns a list. It must be a module-level
    function, because the workers import it. An exception in a worker is raised here.
    """
    jobs = worker_count()
    if jobs == 1 or len(pages) <= SMALL_SITE:
        return check(pages, *shared)
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        return list(chain.from_iterable(pool.map(partial(_run_batch, check, shared), batched(pages, BATCH))))
