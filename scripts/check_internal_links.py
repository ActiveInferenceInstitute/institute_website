#!/usr/bin/env python3
"""Check generated HTML files for broken local links and asset references."""

from __future__ import annotations

import argparse
import json
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse

from public_link_policy import email_as_page
from site_paths import site_paths


PROJECT_ROOT = Path(__file__).resolve().parents[1]
# "simulations" holds vendored third-party interactive demos mirrored from
# activeinference.org; their internal asset graph is self-contained and not part
# of the first-party generated site, so it is excluded from link checking.
SKIP_DIRS = {".git", ".cache", ".graft", "graft", "node_modules", "scripts", "src", "simulations"}
LOCAL_ATTRS = {"href", "src", "poster"}
EXTERNAL_SCHEMES = {"http", "https", "mailto", "tel", "sms", "data"}


def srcset_candidates(value: str) -> list[str]:
    """First URL of each comma-separated srcset candidate.

    A srcset value is a comma-separated list of "<url> [descriptor]" pairs, so
    splitting on commas and taking each candidate's first whitespace token
    yields the URL list. Data URLs legitimately contain commas, but a data:
    srcset candidate is never a local file reference, so it is dropped rather
    than mis-split.
    """
    urls: list[str] = []
    for candidate in value.split(","):
        url = candidate.strip().split(" ", 1)[0] if candidate.strip() else ""
        if url and not url.startswith("data:"):
            urls.append(url)
    return urls


class LinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[tuple[str, str]] = []
        # Fragment targets declared in this document (id="" / name="" anchors),
        # used to verify that #fragment links resolve to a real anchor.
        self.fragments: set[str] = set()
        # Duplicate id= values break anchor targets and are invalid HTML.
        self.duplicate_ids: list[str] = []
        self._ids: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for name, value in attrs:
            if name in LOCAL_ATTRS and value:
                self.links.append((tag, value))
            if name == "srcset" and value:
                for url in srcset_candidates(value):
                    self.links.append((tag, url))
            if name == "id" and value:
                if value in self._ids:
                    self.duplicate_ids.append(value)
                self._ids.add(value)
            if name in ("id", "name") and value:
                self.fragments.add(value)


def generated_html_files(root: Path) -> list[Path]:
    files: list[Path] = []
    for path in site_paths(root, SKIP_DIRS - {"simulations"}):
        if path.suffix != ".html":
            continue
        relative_parts = path.relative_to(root).parts
        if any(part in SKIP_DIRS - {"simulations"} for part in relative_parts):
            continue
        if relative_parts[0] == "simulations" and path.name != "index.html":
            continue
        files.append(path)
    return sorted(files)


def site_base_prefix(root: Path) -> str:
    """Deployment base path that maps the repo root to the served origin.

    GitHub Pages serves this repo under the pathname of site.json's baseUrl
    (e.g. "/institute_website/" on the project page, "/" on the apex domain).
    Absolute references in the built HTML therefore carry that prefix and must
    have it stripped before resolving against the repo root.
    """
    try:
        base_url = json.loads((root / "src" / "content" / "site.json").read_text(encoding="utf-8"))["baseUrl"]
        prefix = urlparse(base_url).path
    except (OSError, ValueError, KeyError):
        return "/"
    if not prefix.startswith("/"):
        prefix = "/" + prefix
    if not prefix.endswith("/"):
        prefix += "/"
    return prefix


def resolve_local_reference(
    source: Path, raw_url: str, root: Path, base_prefix: str = "/", base_url: str = ""
) -> tuple[Path | None, str]:
    """Resolve a local reference to (target file, fragment).

    Returns (None, fragment) for external/empty/protocol-relative references and
    for bare same-page "#fragment" links (whose target file is the source
    itself). The fragment is the decoded part after "#" (empty when absent).
    """
    parsed = urlparse(raw_url)
    fragment = unquote(parsed.fragment) if parsed.fragment else ""
    canonical = urlparse(base_url)
    canonical_target = bool(
        canonical.netloc and parsed.netloc.lower() == canonical.netloc.lower()
        and parsed.scheme in ("", canonical.scheme)
    )
    if (parsed.scheme in EXTERNAL_SCHEMES or parsed.netloc) and not canonical_target:
        return None, ""
    if not parsed.path:
        # Bare "#fragment" (or "#"): the target is the source document itself.
        return (source if fragment else None), fragment
    if parsed.path.startswith("//"):
        return None, ""

    target_path = unquote(parsed.path)
    if target_path.startswith("/"):
        # Strip the deployment base prefix: an absolute "/institute_website/x"
        # (or "/x" on the apex domain) maps to repo-root "x".
        if base_prefix != "/" and target_path.startswith(base_prefix):
            target_path = "/" + target_path[len(base_prefix):]
        target = root / target_path.lstrip("/")
    else:
        target = source.parent / target_path

    target = target.resolve()
    try:
        target.relative_to(root)
    except ValueError:
        raise ValueError(f"escapes project root: {raw_url}")

    if raw_url.split("#", 1)[0].split("?", 1)[0].endswith("/") or target.is_dir():
        target = target / "index.html"
    return target, fragment


def fragments_for(path: Path, cache: dict[Path, set[str]]) -> set[str]:
    """Parse a generated HTML file once and return its declared fragment anchors."""
    cached = cache.get(path)
    if cached is None:
        parser = LinkParser()
        parser.feed(path.read_text(encoding="utf-8"))
        cached = parser.fragments
        cache[path] = cached
    return cached


def check_links(root: Path) -> int:
    errors: list[str] = []
    html_files = generated_html_files(root)
    base_prefix = site_base_prefix(root)
    site_path = root / "src/content/site.json"
    base_url = json.loads(site_path.read_text(encoding="utf-8")).get("baseUrl", "") if site_path.is_file() else ""
    site_host = urlparse(base_url).hostname
    fragment_cache: dict[Path, set[str]] = {}
    for html_file in html_files:
        parser = LinkParser()
        parser.feed(html_file.read_text(encoding="utf-8"))
        fragment_cache[html_file] = parser.fragments
        for duplicate in parser.duplicate_ids:
            errors.append(
                f"{html_file.relative_to(root)}: duplicate id={duplicate!r} in rendered HTML"
            )
        for tag, raw_url in parser.links:
            if email_as_page(raw_url, site_host):
                # Never echo the address, even if the ordinary local check would.
                errors.append(
                    f"{html_file.relative_to(root)}: email address used as a page link. "
                    "Use an approved contact link or remove the link."
                )
                continue
            if urlparse(raw_url).scheme == "javascript":
                # javascript: URLs must never render in generated output; they
                # are a CSP violation and silently break under the strict policy.
                errors.append(f"{html_file.relative_to(root)} {tag} javascript: URL must never render: {raw_url}")
                continue
            try:
                target, fragment = resolve_local_reference(html_file, raw_url, root, base_prefix, base_url)
            except ValueError as exc:
                errors.append(f"{html_file.relative_to(root)} {tag} {exc}")
                continue
            if target is None:
                continue
            if not target.exists():
                errors.append(
                    f"{html_file.relative_to(root)} {tag} references missing {raw_url} -> {target.relative_to(root)}"
                )
                continue
            # Verify the #fragment resolves to a real anchor in the target file.
            if fragment and fragment not in fragments_for(target, fragment_cache):
                errors.append(
                    f"{html_file.relative_to(root)} {tag} references missing anchor {raw_url} -> "
                    f"{target.relative_to(root)}#{fragment}"
                )

    if errors:
        print("Broken local references:", file=sys.stderr)
        for error in errors:
            print(f"- {error}", file=sys.stderr)
        return 1

    print(f"Checked {len(html_files)} HTML files; no broken local references.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", default=str(PROJECT_ROOT), help="Generated site root")
    args = parser.parse_args()
    return check_links(Path(args.root).resolve())


if __name__ == "__main__":
    raise SystemExit(main())
