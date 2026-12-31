#!/usr/bin/env python3
"""Refresh what GitHub reports about the repositories listed on the site.

``src/content/repositories.json`` is a curated list. Its names, summaries, and tags are
edited by hand. GitHub owns four other values: the language, the stars, the last
update, and whether the repository is archived. This script takes saved answers of the
GitHub repository search and carries those four values over:

    gh api -X GET search/repositories -f per_page=100 -f page=1 \\
        -f q='org:ActiveInferenceInstitute fork:true' > PAGE1.json
    python3 scripts/sync_repositories.py --read-on 2027-01-12 --pages PAGE1.json PAGE2.json

It adds and removes no repository. It stops when a listed repository is missing from
the answers, was renamed, or is not public.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path
from typing import Any

REPOSITORIES_PATH = Path(__file__).resolve().parents[1] / "src" / "content" / "repositories.json"


class RepositoriesError(ValueError):
    """The saved answers cannot refresh the list."""


def refresh(listing: dict[str, Any], pages: list[dict[str, Any]], read_on: str) -> tuple[dict[str, Any], list[str]]:
    """Return the refreshed listing and one line for each repository that changed."""
    live = {item["full_name"]: item for page in pages for item in page["items"]}
    if any(page.get("incomplete_results") for page in pages):
        raise RepositoriesError("GitHub marked an answer as incomplete; read it again")
    absent = [row["fullName"] for row in listing["repositories"] if row["fullName"] not in live]
    if absent:
        raise RepositoriesError(f"not in the answers, or renamed: {', '.join(absent)}")
    hidden = [row["fullName"] for row in listing["repositories"] if live[row["fullName"]]["private"] is not False]
    if hidden:
        raise RepositoriesError(f"not public: {', '.join(hidden)}")
    rows, changes = [], []
    for row in listing["repositories"]:
        item = live[row["fullName"]]
        values = {
            "language": item["language"] or "",
            "stars": item["stargazers_count"],
            "updatedAt": max(item["updated_at"], item["pushed_at"]),
            "archived": item["archived"],
        }
        different = [field for field, value in values.items() if row[field] != value]
        if different:
            changes.append(f"{row['fullName']}: {', '.join(different)}")
        rows.append({**row, **values})
    checked = f"{date.fromisoformat(read_on).isoformat()}T00:00:00Z"
    return {**listing, "checkedAt": checked, "count": len(rows), "repositories": rows}, changes


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--pages", nargs="+", type=Path, required=True, help="saved GitHub repository search answers")
    parser.add_argument("--read-on", required=True, help="the date of the read, as YYYY-MM-DD")
    args = parser.parse_args(argv)
    try:
        listing = json.loads(REPOSITORIES_PATH.read_text(encoding="utf-8"))
        pages = [json.loads(path.read_text(encoding="utf-8")) for path in args.pages]
        updated, changes = refresh(listing, pages, args.read_on)
    except (RepositoriesError, KeyError, TypeError, ValueError, OSError) as exc:
        print(f"Repository list failed: {exc}", file=sys.stderr)
        return 1
    REPOSITORIES_PATH.write_text(json.dumps(updated, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("\n".join([*changes, f"{len(changes)} of {updated['count']} repositories changed."]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
