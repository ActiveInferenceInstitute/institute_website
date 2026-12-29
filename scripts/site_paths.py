"""Walk site paths without descending into excluded tooling directories."""

from __future__ import annotations

import json
import os
import re
from collections.abc import Iterator
from pathlib import Path
from urllib.parse import urlsplit

NEWSLETTER_HOST = "newsletter.activeinference.institute"


def newsletter_originals(root: Path) -> dict[str, str]:
    """Map each archived issue directory to the original post that it copies.

    Records on the older substack.com address are left out until the move.
    """
    path = root / "src/content/instituteos/newsletter.json"
    if not path.exists():
        return {}
    originals = {}
    for record in json.loads(path.read_text(encoding="utf-8")).get("records", []):
        url = str(record.get("url") or "")
        parts = urlsplit(url)
        if parts.scheme == "https" and parts.netloc == NEWSLETTER_HOST and re.fullmatch(r"/p/[^/]+", parts.path):
            originals[f"newsletter/{record['route']}"] = url
    return originals


def _raise_walk_error(error: OSError) -> None:
    raise error


def site_paths(root: Path, excluded: set[str]) -> Iterator[Path]:
    for directory, children, files in os.walk(root, topdown=True, followlinks=False, onerror=_raise_walk_error):
        children[:] = [name for name in children if name not in excluded]
        for name in children + files:
            if name not in excluded:
                yield Path(directory) / name
