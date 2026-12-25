#!/usr/bin/env python3
"""Show the titles of new recordings in English until a speaker reviews a translation.

Run it after `npm run i18n:extract`. It adds each new video title to
src/content/i18n/_english_fallback.json for every language that has no translation
of it, and removes the held titles that the site no longer shows. Any other new
text needs a translation, so the command lists it and exits 1.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
CATALOGS = PROJECT_ROOT / "src/content/i18n"
VIDEOS_JSON = PROJECT_ROOT / "src/content/instituteos/videos.json"


def read_json(path: Path) -> object:
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> int:
    shown = set(read_json(CATALOGS / "_strings.json"))
    reviewed = set(read_json(CATALOGS / "_governance.json"))
    held = read_json(CATALOGS / "_english_fallback.json")
    titles = {video["title"] for video in read_json(VIDEOS_JSON)["videos"]}
    untranslated: set[str] = set()
    updated = {}
    for code, strings in held.items():
        known = read_json(CATALOGS / f"{code}.json").keys() | reviewed
        missing = shown - known - set(strings)
        updated[code] = sorted((set(strings) & shown) | (missing & titles))
        untranslated |= missing - titles
        print(f"{code}: {len(missing & titles)} titles added, {len(set(strings) - shown)} removed")
    if updated != held:
        text = json.dumps(updated, indent=2, ensure_ascii=False) + "\n"
        (CATALOGS / "_english_fallback.json").write_text(text, encoding="utf-8")
    for text in sorted(untranslated):
        print(f"Needs a translation: {text}", file=sys.stderr)
    return 1 if untranslated else 0


if __name__ == "__main__":
    sys.exit(main())
