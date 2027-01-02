#!/usr/bin/env python3
"""Check the built public projection, independently of the route generator.

This is disk evidence, never HTTP or Google indexing evidence. Optional CSV
output records the policy for every generated HTML URL, including exclusions.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
from collections import Counter, defaultdict
from collections.abc import Iterator, Sequence
from dataclasses import dataclass, field
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree as ET

from page_pool import map_batches
from public_link_policy import email_as_page
from site_paths import newsletter_originals, site_paths
from sync_video_transcripts import YOUTUBE_ID, extract_youtube_id, load_videos


PLAYER_URL = "https://www.youtube-nocookie.com/embed/"


def load_publications(root: Path) -> dict[str, dict[str, str]]:
    """Read the public video list and refuse a malformed entry.

    An offline check cannot establish when YouTube published a video, or that a
    thumbnail exists. The publisher's catalog owns both.
    """
    data = json.loads((root / "src/content/youtube-publication.json").read_text(encoding="utf-8"))
    for key, entry in data["videos"].items():
        thumbnail = rf"https://i\.ytimg\.com/vi/{re.escape(key)}/(?:default|mqdefault|hqdefault|sddefault|maxresdefault)\.jpg"
        if (
            not YOUTUBE_ID.fullmatch(key)
            or not isinstance(entry, dict)
            or entry.keys() != {"uploadDate", "thumbnailUrl"}
            or not all(isinstance(value, str) for value in entry.values())
            or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", entry["uploadDate"], re.ASCII)
            or not re.fullmatch(thumbnail, entry["thumbnailUrl"])
        ):
            raise ValueError(f"Invalid YouTube publication entry {key}")
        date.fromisoformat(entry["uploadDate"])
    return data["videos"]


def published_video(video: dict | None, publications: dict[str, dict[str, str]]) -> dict[str, str] | None:
    """Return the markup a session's page must carry, or None when it is not listed."""
    url = video.get("youtubeUrl", "") if video else ""
    youtube_id = extract_youtube_id(url)
    if not youtube_id or youtube_id not in publications or urlsplit(url).scheme != "https":
        return None
    return {**publications[youtube_id], "embedUrl": PLAYER_URL + youtube_id, "sameAs": url}


def video_objects(value: object) -> Iterator[dict]:
    """Yield nested VideoObject nodes including JSON-LD graphs and type arrays."""
    if isinstance(value, list):
        for child in value:
            yield from video_objects(child)
    elif isinstance(value, dict):
        types = value.get("@type", [])
        for name in types if isinstance(types, list) else [types]:
            if name in ("VideoObject", "schema:VideoObject", "https://schema.org/VideoObject", "http://schema.org/VideoObject"):
                yield value
                break
        for child in value.values():
            yield from video_objects(child)


class Page(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.canonicals: list[str] = []
        self.alternates: dict[str, str] = {}
        self.duplicate_languages: list[str] = []
        self.robots: list[str] = []
        self.anchors: list[str] = []
        self.refresh: list[str] = []
        self.lang = ""
        self.stub = False
        self.h1 = 0
        self.in_h1 = False
        self.h1_text = ""
        self.missing_alt = 0
        self.title = ""
        self.description = ""
        self.json_ld: list[str] | None = None
        self.invalid_json_ld = False
        self.videos: list[dict] = []
        self.in_title = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = dict(attrs)
        if tag == "script" and (a.get("type") or "").partition(";")[0].strip().lower() == "application/ld+json":
            self.json_ld = []
        if tag == "html":
            self.lang = a.get("lang") or ""
        if tag == "title":
            self.in_title = True
        if tag == "h1":
            self.h1 += 1
            self.in_h1 = True
        if tag == "img" and "alt" not in a:
            self.missing_alt += 1
        self.stub |= a.get("data-redirect-stub") == "true"
        if tag == "a" and a.get("href"):
            self.anchors.append(a["href"])
        if tag == "link":
            rel = (a.get("rel") or "").lower().split()
            if "canonical" in rel:
                self.canonicals.append(a.get("href") or "")
            if "alternate" in rel and a.get("hreflang"):
                language = a["hreflang"]
                if language in self.alternates:
                    self.duplicate_languages.append(language)
                self.alternates[language] = a.get("href") or ""
        if tag == "meta":
            name = (a.get("name") or "").lower()
            if name in {"robots", "googlebot"}:
                self.robots.append(a.get("content") or "")
            if name == "description":
                self.description = a.get("content") or ""
            if (a.get("http-equiv") or "").lower() == "refresh":
                self.refresh.append(a.get("content") or "")

    def handle_endtag(self, tag: str) -> None:
        if tag == "script" and self.json_ld is not None:
            try:
                self.videos.extend(video_objects(json.loads("".join(self.json_ld))))
            except json.JSONDecodeError:
                self.invalid_json_ld = True
            self.json_ld = None
        if tag == "title":
            self.in_title = False
        if tag == "h1":
            self.in_h1 = False

    def handle_data(self, data: str) -> None:
        if self.json_ld is not None:
            self.json_ld.append(data)
        if self.in_title:
            self.title += data
        if self.in_h1:
            self.h1_text += data

    @property
    def noindex(self) -> bool:
        tokens = {token for value in self.robots for token in re.split(r"[\s,]+", value.lower())}
        return bool(tokens & {"noindex", "none"})


def read_pages(paths: Sequence[Path]) -> list[Page]:
    pages = []
    for path in paths:
        page = Page()
        page.feed(path.read_text(encoding="utf-8"))
        page.close()
        pages.append(page)
    return pages


@dataclass
class Audit:
    pages: dict[str, Page] = field(default_factory=dict)
    files: dict[str, str] = field(default_factory=dict)
    dispositions: dict[str, str] = field(default_factory=dict)
    referring: dict[str, set[str]] = field(default_factory=lambda: defaultdict(set))
    sitemap: set[str] = field(default_factory=set)
    robots: RobotFileParser = field(default_factory=RobotFileParser)
    errors: list[str] = field(default_factory=list)
    warnings: Counter = field(default_factory=Counter)


def page_url(relative: str, base: str) -> str:
    route = relative.removesuffix("index.html") if relative.endswith("index.html") else relative
    return urljoin(base, route)


def audit(root: Path) -> Audit:
    result = Audit()
    base = json.loads((root / "src/content/site.json").read_text())["baseUrl"]
    locales = json.loads((root / "src/i18n/locales.json").read_text())
    codes = {entry["code"] for entry in locales["locales"]}
    default = locales["defaultLocale"]
    result.robots.parse((root / "robots.txt").read_text().splitlines())
    site_host = urlsplit(base).hostname
    sitemap_url = urljoin(base, "sitemap.xml")
    if sitemap_url not in (result.robots.site_maps() or []):
        result.errors.append("robots.txt: missing canonical sitemap declaration")
    if not result.robots.can_fetch("Googlebot", sitemap_url):
        result.errors.append("robots.txt: canonical sitemap blocked for Googlebot")
    # The walk retains original filename case even on case-insensitive APFS.
    paths = [
        p
        for p in site_paths(root, {".git", ".cache", "node_modules", "src", "scripts", "docs", "graft", ".graft"})
        if p.is_file()
    ]
    exact_files = {p.relative_to(root).as_posix() for p in paths}
    html_paths = [path for path in paths if path.suffix == ".html"]
    for path, page in zip(html_paths, map_batches(read_pages, html_paths), strict=True):
        relative = path.relative_to(root).as_posix()
        url = page_url(relative, base)
        result.pages[url] = page
        result.files[url] = relative
    videos = publications = None
    originals = newsletter_originals(root)
    for url, page in result.pages.items():
        relative = result.files[url]
        parts = relative.split("/")
        localized = parts[0] in codes - {default}
        route = "/".join(parts[1:] if localized else parts)
        if page.invalid_json_ld or page.json_ld is not None:
            result.errors.append(f"{relative}: invalid or unclosed JSON-LD")
        if page.videos:
            if videos is None:
                try:
                    videos = load_videos(root / "src/content/instituteos/videos.json")
                    publications = load_publications(root)
                except (OSError, ValueError, KeyError) as error:
                    result.errors.append(f"VideoObject registry unavailable: {error}")
                    videos, publications = {}, {}
            match = re.fullmatch(r"video/([^/]+)/index\.html", route)
            expected = published_video(videos.get(match[1]), publications) if match else None
            for node in page.videos:
                if (
                    not expected
                    or [node.get("url")] != page.canonicals
                    or any(node.get(key) != value for key, value in expected.items())
                ):
                    result.errors.append(f"{relative}: VideoObject lacks matching YouTube publication evidence")
        simulation = relative.startswith("simulations/") and not relative.endswith("/index.html")
        canonical = page.canonicals[0] if len(page.canonicals) == 1 else ""
        if page.stub:
            disposition = "retain-html-redirect; HTTP-permanent-redirect-pending-edge"
            if not page.noindex or len(page.refresh) != 1:
                result.errors.append(f"{relative}: redirect must have noindex and one refresh")
        elif relative == "404.html":
            disposition = "retain-honest-error"
            if not page.noindex:
                result.errors.append("404.html: error page must be noindex")
        elif route in {"search/index.html", "sitemap/index.html"}:
            disposition = "retain-utility-noindex"
            if not page.noindex:
                result.errors.append(f"{relative}: utility exclusion lost noindex")
        elif simulation:
            disposition = "retain-shared-English-simulation"
            if canonical != url or page.lang != "en" or len(page.description.strip()) < 40:
                result.errors.append(f"{relative}: simulation needs its exact HTTPS canonical, English language and a meaningful description")
        elif route.removesuffix("/index.html") in originals:
            disposition = "consolidate-newsletter-original"
            if page.noindex or canonical != originals[route.removesuffix("/index.html")]:
                result.errors.append(f"{relative}: archived issue must name its original post as canonical")
        elif localized and (route.startswith("newsletter/") or route.startswith("video/")) and canonical != url:
            disposition = "consolidate-untranslated-archive"
            if canonical != page_url(route, base):
                result.errors.append(f"{relative}: untranslated archive has wrong English canonical")
        else:
            disposition = "index-public-canonical"
            if page.noindex or canonical != url:
                result.errors.append(f"{relative}: public page must be indexable and self-canonical")
        result.dispositions[url] = disposition
        if disposition == "index-public-canonical" and page.h1_text.strip().lower() in {
            "404",
            "page not found",
            "not found",
            "page moved",
        }:
            result.errors.append(f"{relative}: indexable route contains an error/redirect shell")
        if len(page.canonicals) != 1:
            result.errors.append(f"{relative}: expected exactly one canonical")
        if not simulation and (not page.lang or page.lang not in codes):
            result.errors.append(f"{relative}: missing or unsupported document language")
        if not simulation and page.lang != (parts[0] if localized else default):
            result.errors.append(f"{relative}: language does not match route locale")
        if page.duplicate_languages:
            result.errors.append(f"{relative}: duplicate hreflang declarations")
        if not simulation and page.h1 != 1:
            result.errors.append(f"{relative}: expected one h1, found {page.h1}")
        if not page.title.strip():
            result.warnings["missing-title"] += 1
        if not page.description:
            result.warnings["missing-description"] += 1
        result.warnings["images-without-alt"] += page.missing_alt
        for href in page.anchors:
            if email_as_page(href, site_host):
                result.errors.append(f"{relative}: email address used as a page link")
                continue
            target = urljoin(url, href).split("#", 1)[0].split("?", 1)[0]
            if urlsplit(target).netloc != urlsplit(base).netloc:
                continue
            result.referring[target].add(url)
            file = unquote(urlsplit(target).path.removeprefix(urlsplit(base).path))
            if not file or file.endswith("/"):
                file += "index.html"
            if file not in exact_files:
                result.errors.append(f"{relative}: missing or incorrectly cased internal anchor {href}")
    for url, page in result.pages.items():
        relative = result.files[url]
        canonical = page.canonicals[0] if len(page.canonicals) == 1 else ""
        target = result.pages.get(canonical)
        utility_self = result.dispositions[url] == "retain-utility-noindex" and canonical == url
        if (
            canonical
            and relative != "404.html"
            and not utility_self
            and result.dispositions[url] != "consolidate-newsletter-original"
            and (not target or target.stub or target.noindex or not result.robots.can_fetch("Googlebot", canonical))
        ):
            result.errors.append(
                f"{relative}: canonical target missing, redirected, noindex or robots-blocked: {canonical}"
            )
        if result.dispositions[url] == "index-public-canonical" and not result.robots.can_fetch("Googlebot", url):
            result.errors.append(f"{relative}: public canonical blocked by robots")
        if page.alternates and (page.noindex or page.stub or canonical != url):
            result.errors.append(f"{relative}: excluded/duplicate page advertises hreflang")
        for language, href in page.alternates.items():
            other = result.pages.get(href)
            if (
                not other
                or other.stub
                or other.noindex
                or other.canonicals != [href]
                or not result.robots.can_fetch("Googlebot", href)
            ):
                result.errors.append(f"{relative}: hreflang target not indexable: {language} {href}")
            elif other.alternates != page.alternates:
                result.errors.append(f"{relative}: nonreciprocal hreflang cluster: {href}")
            if language != "x-default" and other and language != other.lang:
                result.errors.append(f"{relative}: hreflang language differs from target lang: {href}")
        if page.alternates and page.alternates.get(page.lang) != url:
            result.errors.append(f"{relative}: hreflang cluster omits self")
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9", "x": "http://www.w3.org/1999/xhtml"}
    tree = ET.parse(root / "sitemap.xml").getroot()
    if tree.tag != f"{{{ns['s']}}}urlset":
        result.errors.append("sitemap: invalid namespace or root")
    ns["v"] = "http://www.google.com/schemas/sitemap-video/1.1"
    entries = tree.findall("s:url", ns)
    advertised = set()
    if len(entries) > 50000 or (root / "sitemap.xml").stat().st_size > 52428800:
        result.errors.append("sitemap: protocol size limit exceeded")
    for entry in entries:
        if len(entry.findall("s:loc", ns)) != 1:
            result.errors.append("sitemap: every entry must have exactly one loc")
        loc = entry.findtext("s:loc", namespaces=ns) or ""
        if loc in result.sitemap:
            result.errors.append(f"sitemap: duplicate loc {loc}")
        result.sitemap.add(loc)
        advertised.add(loc)
        page = result.pages.get(loc)
        if (
            not page
            or page.noindex
            or page.stub
            or page.canonicals != [loc]
            or not result.robots.can_fetch("Googlebot", loc)
        ):
            result.errors.append(f"sitemap: loc is not an indexable canonical: {loc}")
        alternates = {e.get("hreflang"): e.get("href") for e in entry.findall("x:link", ns)}
        if len(alternates) != len(entry.findall("x:link", ns)):
            result.errors.append(f"sitemap: duplicate language alternate: {loc}")
        advertised.update(alternates.values())
        if alternates and page and alternates != page.alternates:
            result.errors.append(f"sitemap: alternates disagree with page head: {loc}")
        # Each catalogued player belongs only on its canonical watch page.
        videos = entry.findall("v:video", ns)
        nodes = page.videos if page else []
        if len(videos) != len(nodes) or len(videos) > 1:
            result.errors.append(f"sitemap: video count disagrees with watch page: {loc}")
        elif videos:
            for tag, field_name in (
                ("thumbnail_loc", "thumbnailUrl"), ("title", "name"),
                ("description", "description"), ("player_loc", "embedUrl"),
            ):
                values = [v.text for v in videos[0].findall(f"v:{tag}", ns)]
                if not nodes[0].get(field_name) or values != [nodes[0][field_name]]:
                    result.errors.append(f"sitemap: video {tag} differs from watch page: {loc}")
        lastmod = entry.findtext("s:lastmod", namespaces=ns)
        if lastmod:
            try:
                if date.fromisoformat(lastmod) > date.today():
                    result.errors.append(f"sitemap: future lastmod {loc}")
            except ValueError:
                result.errors.append(f"sitemap: invalid lastmod {loc}")
    for url, disposition in result.dispositions.items():
        if disposition == "index-public-canonical" and url not in advertised:
            result.errors.append(f"sitemap: canonical omitted from both loc and alternates: {url}")
    return result


def write_inventory(result: Audit, destination: Path) -> None:
    fields = [
        "URL",
        "source",
        "GSC reason",
        "last crawl",
        "live status",
        "redirect hops/final URL",
        "canonical",
        "Google-selected canonical",
        "robots result",
        "meta robots",
        "X-Robots-Tag",
        "sitemap membership",
        "hreflang",
        "referring internal URLs",
        "locale",
        "template",
        "intended disposition",
        "proposed target",
        "owner",
        "priority",
        "evidence",
        "test",
        "resolution",
    ]
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fields)
        writer.writeheader()
        for url, page in sorted(result.pages.items()):
            canonical = page.canonicals[0] if len(page.canonicals) == 1 else ""
            writer.writerow(
                dict(
                    zip(
                        fields,
                        [
                            url,
                            "generated public output",
                            "not exported",
                            "unavailable",
                            "untested; disk only",
                            "HTML refresh: " + ";".join(page.refresh) if page.refresh else "HTTP untested",
                            canonical,
                            "unavailable",
                            "allow" if result.robots.can_fetch("Googlebot", url) else "block",
                            ";".join(page.robots),
                            "HTTP untested",
                            url in result.sitemap,
                            json.dumps(page.alternates),
                            ";".join(sorted(result.referring[url])),
                            page.lang,
                            result.files[url],
                            result.dispositions[url],
                            canonical,
                            "website",
                            "P1" if page.stub else "P2",
                            "built HTML/robots/sitemap",
                            "check:indexability",
                            "local evidence; release/Google pending",
                        ],
                    )
                )
            )


def _newsletter_evidence(path: Path) -> tuple[set[str], dict]:
    """Distinguish a public snapshot boundary from the issue dates inside it."""
    payload = json.loads(path.read_text(encoding="utf-8"))
    snapshot = date.fromisoformat(payload["snapshot_date"])
    routes: set[str] = set()
    latest: dict[str, str] = {}
    counts: Counter = Counter()
    tagged = 0
    for item in payload["records"]:
        route = item["route"]
        kind = item["type"]
        published = date.fromisoformat(item["date"])
        if not re.fullmatch(r"[a-z0-9-]+", route) or route in routes:
            raise ValueError("Invalid or repeated public newsletter route")
        if not isinstance(kind, str) or not kind or published > snapshot:
            raise ValueError(f"Invalid newsletter type or snapshot boundary for {route}")
        tags = item.get("tags", [])
        if not isinstance(tags, list):
            raise ValueError(f"Invalid newsletter tags for {route}")
        routes.add(route)
        counts[kind] += 1
        latest[kind] = max(latest.get(kind, ""), published.isoformat())
        tagged += bool(tags)
    if not routes:
        raise ValueError("Public newsletter snapshot has no records")
    return routes, {
        "snapshot_date": snapshot.isoformat(), "records": len(routes),
        "by_type": dict(sorted(counts.items())), "latest_by_type": dict(sorted(latest.items())),
        "tagged_records": tagged,
    }


def video_identity_summary(videos: dict[str, dict]) -> dict:
    """Group public records for publisher review without assigning metadata."""
    matches = defaultdict(list)
    missing, unsupported = [], []
    for record_id, video in sorted(videos.items()):
        url = video.get("youtubeUrl")
        if not url:
            missing.append(record_id)
        elif youtube_id := extract_youtube_id(url):
            matches[youtube_id].append(record_id)
        else:
            unsupported.append(record_id)
    return {
        "matched_records": sum(map(len, matches.values())),
        "distinct_ids": len(matches),
        "shared_ids": {key: ids for key, ids in sorted(matches.items()) if len(ids) > 1},
        "missing_url": missing, "unsupported_url": unsupported,
    }


def archive_summary(root: Path, result: Audit) -> dict:
    """Group generated archive pages independently from publisher evidence."""
    source = root / "src/content"
    base = json.loads((source / "site.json").read_text())["baseUrl"]
    config = json.loads((root / "src/i18n/locales.json").read_text())
    default = config["defaultLocale"]
    locales = {item["code"] for item in config["locales"]}
    registry = source / "instituteos"
    videos = load_videos(registry / "videos.json")
    publications = load_publications(root)
    pairs = sum(published_video(video, publications) is not None for video in videos.values())
    posts, newsletter = _newsletter_evidence(registry / "newsletter.json")
    expected = {"video": set(videos), "newsletter": posts}
    sections = {"projects", "strategy", "grants", "years", "ecosystem", *expected}
    originals = newsletter_originals(root)
    observed: dict[tuple[str, str], set[str]] = defaultdict(set)
    groups: dict[tuple[str, str, str], Counter] = defaultdict(Counter)
    video_pages = 0
    for url, page in result.pages.items():
        parts = result.files[url].split("/")
        locale = parts.pop(0) if parts[0] in locales - {default} else default
        if len(parts) not in (2, 3) or parts[-1] != "index.html" or parts[0] not in sections:
            continue
        section = parts[0]
        level = "detail" if len(parts) == 3 else "index"
        row = groups[section, level, locale]
        row["pages"] += 1
        if page.canonicals == [url]:
            row["self"] += 1
        elif locale != default and page.canonicals == [page_url("/".join(parts), base)]:
            row["default_language"] += 1
        elif page.canonicals == [originals.get("/".join(parts[:-1]))]:
            row["original"] += 1
        else:
            row["other"] += 1
        row["sitemap_loc"] += url in result.sitemap
        row["hreflang"] += bool(page.alternates)
        row["redirects"] += page.stub
        row["noindex"] += page.noindex
        if level == "detail" and not page.stub:
            observed[section, locale].add(parts[1])
            if section == "video":
                video_pages += bool(page.videos)

    rows = []
    for (section, level, locale), counts in sorted(groups.items()):
        rows.append({
            "section": section, "level": level, "locale": locale,
            **{key: counts[key] for key in ("self", "default_language", "other")}, **counts,
        })
    coverage = {}
    for section, keys in expected.items():
        coverage[section] = {}
        for locale in sorted(locales):
            seen = observed[section, locale]
            coverage[section][locale] = {
                "matched": len(seen & keys), "missing": sorted(keys - seen),
                "unlisted": sorted(seen - keys),
            }
    return {
        "schema_version": 1, "default_locale": default,
        "pages": sum(row["pages"] for row in rows), "groups": rows,
        "coverage": coverage, "newsletter": newsletter,
        "video": {
            "records": len(videos), "publication_pairs": pairs,
            "identity": video_identity_summary(videos),
            "pages_with_video_object": video_pages,
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--inventory", type=Path)
    parser.add_argument("--summary", type=Path)
    parser.add_argument("--archives", action="store_true",
                        help="Include public archive coverage by route, locale and evidence")
    args = parser.parse_args()
    result = audit(args.root)
    if args.inventory:
        write_inventory(result, args.inventory)
    summary = {
        "pages": len(result.pages),
        "sitemap_urls": len(result.sitemap),
        "dispositions": dict(Counter(result.dispositions.values())),
        "warnings": dict(result.warnings),
        "errors": result.errors,
        "evidence_scope": "generated files; no HTTP or Search Console claims",
    }
    if args.archives:
        try:
            summary["archives"] = archive_summary(args.root, result)
        except (OSError, KeyError, TypeError, ValueError) as error:
            result.errors.append(f"Archive evidence unavailable: {error}")
    if args.summary:
        args.summary.parent.mkdir(parents=True, exist_ok=True)
        args.summary.write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps({**summary, "errors": result.errors[:30]}, indent=2))
    return 1 if result.errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
