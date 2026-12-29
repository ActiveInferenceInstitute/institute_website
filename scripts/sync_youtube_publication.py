#!/usr/bin/env python3
"""Copy the YouTube date and thumbnail of every public video from a catalog read.

The Institute's resource catalog holds one row per video. Save a complete read of
its Videos table, then:

    python3 scripts/sync_youtube_publication.py --read-on 2027-01-05 \\
        --columns VIDEO_ID,STATUS,PUBLISHED,THUMBNAIL PAGE.json ...

--columns takes the catalog's four column IDs in that order. --check reports the
differences and writes nothing. A partial read, a repeated video or a video that
disappeared from the catalog stops the command.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import UTC, date, datetime
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
PUBLICATION_JSON = PROJECT_ROOT / "src/content/youtube-publication.json"
YOUTUBE_ID = re.compile(r"[A-Za-z0-9_-]{11}")


def load_rows(paths: list[Path], columns: list[str]) -> dict[str, tuple]:
    """Return status, date and thumbnail by YouTube ID, or refuse a partial read."""
    pages = []
    for path in paths:
        payload = json.loads(path.read_text(encoding="utf-8"))
        pages.append(payload.get("result", payload))
    totals = {page["totalRows"] for page in pages}
    rows = {row["rowId"]: row["values"] for page in pages for row in page["rows"]}
    if totals != {len(rows)}:
        raise ValueError(f"Read {len(rows)} rows of {sorted(totals)}; read every page of one table again")
    videos: dict[str, tuple] = {}
    for cells in rows.values():
        video_id, *values = (cells[column]["value"] for column in columns)
        if not video_id:
            continue
        if not YOUTUBE_ID.fullmatch(video_id) or video_id in videos:
            raise ValueError(f"Malformed or repeated video ID in the catalog: {video_id}")
        videos[video_id] = tuple(values)
    return videos


def project(videos: dict[str, tuple], read_on: date) -> tuple[dict[str, dict], list[str]]:
    """Return the public videos already published, and the public ones that have no date."""
    published, undated = {}, []
    for video_id, (status, published_on, thumbnail) in sorted(videos.items()):
        if status != "Public":
            continue
        if not isinstance(published_on, dict):
            undated.append(video_id)
            continue
        day = datetime.fromtimestamp(published_on["epoch"], tz=UTC).date()
        if day > read_on:
            continue
        if thumbnail != f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg":
            raise ValueError(f"Unexpected thumbnail address for {video_id}")
        published[video_id] = {"uploadDate": day.isoformat(), "thumbnailUrl": thumbnail}
    return published, undated


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("pages", nargs="+", type=Path, help="Saved pages of one read of the Videos table")
    parser.add_argument("--read-on", required=True, type=date.fromisoformat, help="Pacific date of the read")
    parser.add_argument("--columns", required=True, type=lambda text: text.split(","), help="Four column IDs")
    parser.add_argument("--check", action="store_true", help="Report differences without writing")
    args = parser.parse_args(argv)
    try:
        current = json.loads(PUBLICATION_JSON.read_text(encoding="utf-8"))
        catalog = load_rows(args.pages, args.columns)
        published, undated = project(catalog, args.read_on)
        before = current["videos"]
        if gone := sorted(before.keys() - catalog.keys()):
            raise ValueError(f"Videos disappeared from the catalog: {', '.join(gone)}")
    except (KeyError, OSError, TypeError, ValueError) as error:
        print(f"YouTube list not updated: {error}", file=sys.stderr)
        return 1
    changes = {
        "added": sorted(published.keys() - before.keys()),
        "no longer public": sorted(before.keys() - published.keys()),
        "corrected": sorted(key for key in before.keys() & published.keys() if before[key] != published[key]),
    }
    for label, ids in changes.items():
        print(f"{len(ids)} {label}{': ' + ', '.join(ids) if ids else ''}")
    if undated:
        print(f"{len(undated)} public without a YouTube date, left out: {', '.join(undated)}")
    if args.check:
        return 1 if any(changes.values()) else 0
    if any(changes.values()):
        payload = {**current, "asOf": args.read_on.isoformat(), "videos": published}
        PUBLICATION_JSON.write_text(json.dumps(payload, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
