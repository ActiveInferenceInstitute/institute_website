#!/usr/bin/env python3
"""Check the generated static site against the public resource-hub contract."""

from __future__ import annotations

import hashlib
import json
import re
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from xml.etree import ElementTree
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse, urljoin
from page_pool import map_batches
from public_link_policy import normalized_external_url
from site_paths import newsletter_originals, site_paths
from source_identity import website_source_fingerprint


PROJECT_ROOT = Path(__file__).resolve().parents[1]
CONTENT_DIR = PROJECT_ROOT / "src" / "content"


def _canonical_base() -> str:
    """The canonical site origin+base, read from site.json (single source of truth).

    Tracks the deployment domain automatically across the Squarespace → GitHub
    Pages cutover (project-page base → apex domain) without a hardcoded host.
    """
    base = json.loads((CONTENT_DIR / "site.json").read_text(encoding="utf-8"))["baseUrl"]
    return base if base.endswith("/") else base + "/"


CANONICAL_BASE = _canonical_base()

# Clean-URL taxonomy mirror of src/build.mjs (via src/url-taxonomy.mjs). Maps a
# page slug to its output directory (no .html). The output file is always
# <dir>/index.html and the canonical/clean URL is /<dir>/ (root "" for the home
# page). 404 stays flat. The program-subpage slug set — the one piece that could
# drift across languages — is read from the shared src/url-taxonomy.json so the
# JS build and this checker can never disagree on it.
_TAXONOMY = json.loads((PROJECT_ROOT / "src" / "url-taxonomy.json").read_text(encoding="utf-8"))
PROGRAM_SUBPAGE_SLUGS = set(_TAXONOMY["programSubpageSlugs"])

# Named slug-sets a "set" routing rule may reference, built generically from any
# top-level array in url-taxonomy.json that a "set" rule's `match` names --
# mirrors the generic construction in src/url-taxonomy.mjs. Adding a new family
# never requires a code change here, only a new array + rule in the JSON.
_SLUG_SETS: dict[str, set[str]] = {}
for _rule in _TAXONOMY["routing"]["rules"]:
    if _rule.get("type") == "set" and _rule.get("match") not in _SLUG_SETS:
        _values = _TAXONOMY.get(_rule.get("match"))
        if isinstance(_values, list):
            _SLUG_SETS[_rule["match"]] = set(_values)

# Ordered routing rules; first match wins. "prefix" strips + reroots, "set"
# reroots a named slug-set. Validated below so a malformed url-taxonomy.json fails
# fast instead of silently mis-routing (mirrors validateRouting() in the JS).
_ROUTING = _TAXONOMY["routing"]


def _validate_routing() -> None:
    if not isinstance(_ROUTING.get("indexSlug"), str) or not isinstance(_ROUTING.get("rules"), list):
        raise ValueError("url-taxonomy.json: routing must have an indexSlug string and a rules array")
    for rule in _ROUTING["rules"]:
        if rule.get("type") not in {"prefix", "set"} or not rule.get("match") or not isinstance(rule.get("dir"), str):
            raise ValueError(
                f"url-taxonomy.json: invalid routing rule {rule!r} "
                "(need type 'prefix'|'set', non-empty match, string dir)"
            )
        if rule["type"] == "set" and rule["match"] not in _SLUG_SETS:
            raise ValueError(f"url-taxonomy.json: set rule references unknown slug-set {rule['match']!r}")


_validate_routing()

# Locale registry mirror of src/i18n/locales.json. Non-default locales live in
# their own /<code>/ subtree, so the active-locale URL prefix mirrors
# src/url-taxonomy.mjs's localePrefix(). Internal links stay within a locale, so
# href resolution infers the locale from the CALLER's directory.
_LOCALES = json.loads((PROJECT_ROOT / "src" / "i18n" / "locales.json").read_text(encoding="utf-8"))
DEFAULT_LOCALE = _LOCALES["defaultLocale"]
LOCALE_CODES = {locale["code"] for locale in _LOCALES["locales"] if locale["code"] != DEFAULT_LOCALE}


def locale_of_dir(current_dir: str) -> str:
    """The non-default locale code a page dir sits under, or '' for the root tree."""
    first = current_dir.split("/", 1)[0] if current_dir else ""
    return first if first in LOCALE_CODES else ""


def _base_dir_for_slug(slug: str) -> str:
    """Locale-agnostic output dir, data-driven from url-taxonomy.json routing rules.

    Mirrors baseDirForSlug() in src/url-taxonomy.mjs exactly.
    """
    if slug == _ROUTING["indexSlug"]:
        return ""
    for rule in _ROUTING["rules"]:
        if rule["type"] == "prefix" and slug.startswith(rule["match"]):
            return f"{rule['dir']}{slug[len(rule['match']) :]}"
        if rule["type"] == "set" and slug in _SLUG_SETS.get(rule["match"], frozenset()):
            return f"{rule['dir']}{slug}"
    return slug


def url_dir_for_slug(slug: str, locale: str = "") -> str:
    base = _base_dir_for_slug(slug)
    prefix = f"{locale}/" if locale and locale != DEFAULT_LOCALE else ""
    if not base:
        return prefix[:-1] if prefix else ""
    return f"{prefix}{base}"


def output_path_for_slug(slug: str) -> str:
    directory = url_dir_for_slug(slug)
    return f"{directory}/index.html" if directory else "index.html"


def slugify_anchor(value: str) -> str:
    """Mirror of slugifyAnchor() in src/lib/text.mjs."""
    return re.sub(r"[^a-z0-9]+", "-", str(value).lower()).strip("-")


# Page-level surface sections own fixed ids enforced below and in the page guide.
# Content section headings share the document id namespace, so src/lib/text.mjs
# disambiguates collisions; keep this mirror in sync with contentSectionId().
RESERVED_PAGE_SECTION_IDS = {
    "next-actions",
    "key-surfaces",
    "resources",
    "official-pages",
    "repositories",
    "related-pages",
    "latest-newsletters",
}


def content_section_id(heading: str) -> str:
    """Mirror of contentSectionId() in src/lib/text.mjs."""
    slug = slugify_anchor(heading)
    return f"section-{slug}" if slug in RESERVED_PAGE_SECTION_IDS else slug


def html_path_for_slug(root: Path, slug: str) -> Path:
    return root / output_path_for_slug(slug)


def rel_prefix(current_dir: str) -> str:
    depth = len([part for part in current_dir.split("/") if part])
    return "../" * depth


def dir_for_html_path(root: Path, html_path: Path) -> str:
    """The clean-URL dir of a generated HTML file (parent dir relative to root)."""
    relative = html_path.relative_to(root)
    parent = relative.parent
    return "" if str(parent) == "." else parent.as_posix()


def served_at_any_depth(root: Path, html_path: Path) -> bool:
    """404.html answers for any missing address, so its references start at the root."""
    return html_path == root / "404.html"


def href_for_slug(target_slug: str, current_dir: str = "", anchor: str = "") -> str:
    """Caller-relative clean href from current_dir to target_slug (mirrors build.mjs).

    Internal links stay within a locale subtree, so the target is resolved in the
    same locale the caller's directory sits under.
    """
    import posixpath

    target_dir = url_dir_for_slug(target_slug, locale_of_dir(current_dir))
    rel = posixpath.relpath(target_dir or ".", current_dir or ".")
    if rel == ".":
        rel = "./"
    if not rel.endswith("/"):
        rel += "/"
    hash_part = ""
    if anchor:
        hash_part = anchor if anchor.startswith("#") else f"#{anchor}"
    return f"{rel}{hash_part}"


ALLOWED_TEMPLATE_EXTERNAL_URLS = {
    "http://www.sitemaps.org/schemas/sitemap/0.9",
    "http://www.google.com/schemas/sitemap-video/1.1",  # XML namespace
    "https://schema.org",  # JSON-LD @context (structured data; non-fetched identifier)
    "https://schema.org/NGO",  # Organization additionalType (non-fetched schema.org identifier)
    "http://www.w3.org/2005/Atom",  # RSS atom:link namespace (feed.xml)
    "http://www.w3.org/1999/xhtml",  # xhtml namespace for sitemap hreflang alternates (sitemap.xml)
    "https://jsonfeed.org/version/1.1",  # JSON Feed version identifier (feed.json)
}
CURATED_SECTION_IDS = {
    "next-actions",
    "key-surfaces",
    "resources",
    "official-pages",
    "repositories",
    "related-pages",
}
RESOURCE_FILTER_IDS = {
    "resource-search",
    "resource-type",
    "resource-category",
    "resource-audience",
    "resource-tag",
    "resource-count",
    "repo-sort",
}
KNOWLEDGE_TABLE_IDS = {
    "projects-table": "projects",
    "ideas-table": "ideas",
    "ontology-table": "ontology",
    "programs-table": "programs",
    "citations-table": "citations",
}
KNOWLEDGE_FILTER_IDS = {
    "knowledge-search",
    "knowledge-kind",
    "knowledge-count",
}
PRIVATE_INSTITUTEOS_KEYS = {
    "contacts",
    "interactions",
    "address",
    "notes",
    "email",
    "phone",
    "slack",
    "primary_contact",
    "policyCount",
    "processCount",
    "activeTaskCount",
    "taskCount",
    "publicRoles",
    "organizationId",
    "organizationName",
    "roleGroup",
}
BLOCKED_GOVERNANCE_SOURCE_IDS = {
    "official-board",
    "official-officers",
    "official-scientific-advisory-board",
    "shortlink-bod",
    "shortlink-sab",
}
ALLOWED_INSTITUTEOS_ASSETS = {"ActInferServe.png", "Dark_ActInfServe.png"}
REQUIRED_SOURCE_IDS = {
    "official-activeinference-org",
    "start-docs",
    "ecosystem",
    "official-activities-shortlink",
    "official-intern",
    "official-measure",
    "official-projects-shortlink",
    "official-symposium-shortlink",
    "symposium-2026-presenter-program",
    "official-textbook-group-shortlink",
    "official-volunteer",
    "shortlink-2025",
    "shortlink-fellows",
    "shortlink-mentorship",
    "shortlink-obsidian",
    "shortlink-ontology",
    "shortlink-prepare",
    "shortlink-rxinfer",
    "shortlink-strategy",
    "shortlink-wave-hypothesis",
    "shortlink-welcome",
    "video",
    "weekly",
}
REQUIRED_AUDIENCE_PATHWAYS = {
    "newcomer",
    "learner",
    "researcher",
    "developer",
    "contributor",
    "partner-supporter",
    "intern",
    "fellow",
    "symposium",
    "donor",
}
RESOURCE_VIEW_IDS = {
    "resource-views",
    "featured",
    "official-pages",
    "official-shortlinks",
    "repositories-view",
    "learning-research",
    "participation-view",
    "full-directory",
}
REQUIRED_CSS_LINK_ORDER = ("assets/css/instituteos-ds.css", "assets/css/styles.css")
REQUIRED_STYLE_ALIASES = {
    "--ink": "--ds-text",
    "--muted": "--ds-text-muted",
    "--paper": "--ds-bg",
    "--surface": "--ds-surface",
    "--surface-strong": "--ds-surface-2",
    "--line": "--ds-glass-border",
    "--red": "--ds-red",
    "--shadow": "--ds-shadow",
    "--radius": "--ds-radius-sm",
}
OBSOLETE_PATHS = [
    "atlas",
    "assets/source/AII.pdf",
    "assets/js/atlas.js",
    "source.html",
    "src/content/pdf-pages.json",
    "scripts/extract_pdf.py",
]
# A pattern can match only where the casefolded text holds its word, so the slower
# case-insensitive search runs on those files alone.
OBSOLETE_TEXT_PATTERNS = {
    r"AII\.pdf": "aii.pdf",
    r"Source Atlas": "source atlas",
    r"Source Manifest": "source manifest",
    r"source-page": "source-page",
    r"pdf-pages": "pdf-pages",
    r"Pages\s+[0-9]": "pages",
    r"atlas/": "atlas/",
}
OLD_THEME_PATTERNS = [
    "docxology.github.io",
    "docxology/institute_website",
    "#11383f",
    "#0e7c7b",
    "#bd8b2f",
    "#b94b4b",
    "#2f5f8f",
    "#fbfaf6",
    "#eef3ef",
    "#fff8e8",
    "#0f252a",
    "var(--teal)",
    "var(--gold)",
    "var(--coral)",
    "var(--blue)",
]
# "simulations" holds vendored third-party interactive demos mirrored from
# activeinference.org. They are not first-party generated pages and are exempt
# from the navigation/design-system/canonical/CSP site contract; only generated
# pages are validated.
SCAN_EXCLUDES = {".git", ".cache", ".graft", "graft", "node_modules", "__pycache__", "scripts", "simulations"}
SCAN_SUFFIXES = {".css", ".html", ".js", ".json", ".md", ".txt", ".xml"}


class HtmlInfo(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.anchors: list[tuple[str, str]] = []
        self.links: list[tuple[str, dict[str, str]]] = []
        self.metas: list[dict[str, str]] = []
        self.ids: set[str] = set()
        self.start_tags: list[tuple[str, dict[str, str]]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attrs_dict = {name: value or "" for name, value in attrs}
        self.start_tags.append((tag, attrs_dict))
        if "id" in attrs_dict:
            self.ids.add(attrs_dict["id"])
        if tag == "a" and attrs_dict.get("href"):
            self.anchors.append((attrs_dict["href"], attrs_dict.get("class", "")))
        if tag == "link":
            self.links.append((attrs_dict.get("rel", ""), attrs_dict))
        if tag == "meta":
            self.metas.append(attrs_dict)


def load_json(path: Path) -> object:
    return json.loads(path.read_text(encoding="utf-8"))


def parse_html(path: Path) -> HtmlInfo:
    parser = HtmlInfo()
    parser.feed(path.read_text(encoding="utf-8"))
    return parser


def external_href(href: str) -> bool:
    parsed = urlparse(href)
    return parsed.scheme in {"http", "https"}


def internal_site_href(href: str) -> bool:
    return href.startswith(CANONICAL_BASE)


# Public destination hosts allowed to back an external anchor without a per-URL
# live-sources.json entry — for unbounded data-driven links (e.g. per-event
# YouTube/Zoom livestream links on the calendar). Kept in sync with the same
# allowlist in scripts/check_static_security.py.
VETTED_ANCHOR_HOST_SUFFIXES = (
    "youtube.com",
    "youtu.be",
    "activeinference.institute",
    "github.com",
    "zoom.us",
    "meet.google.com",
    "twitch.tv",
    "odysee.com",
    "substack.com",
    "doi.org",
    "zenodo.org",
    "arxiv.org",
    "mdpi.com",
    "readthedocs.io",
    "ollama.com",
    "future.com",
    "beren.io",
)


def vetted_anchor_host(href: str) -> bool:
    host = (urlparse(href).hostname or "").lower()
    return any(host == suffix or host.endswith(f".{suffix}") for suffix in VETTED_ANCHOR_HOST_SUFFIXES)


def live_source_urls(manifest: dict) -> set[str]:
    urls: set[str] = set()
    for item in manifest.get("sources", []):
        if not item.get("ok"):
            continue
        value = item.get("url")
        if value:
            urls.add(value)
            urls.add(value.rstrip("/"))
            urls.add(f"{value.rstrip('/')}/")
    return urls | {normalized_external_url(url) for url in urls}


def newsletter_urls(root: Path) -> set[str]:
    """Return external URLs explicitly projected from the public archive feed."""
    path = root / "src" / "content" / "instituteos" / "newsletter.json"
    if not path.exists():
        return set()
    data = load_json(path)
    urls: set[str] = set()
    for record in data.get("records", []):
        values = [record.get("url", ""), record.get("body_markdown", "")]
        for value in values:
            for match in re.findall(r"https?://[^\s<>\])]+", str(value)):
                clean = match.rstrip(".,;:!?\\")
                urls.add(normalized_external_url(clean))
                urls.add(clean)
                urls.add(clean.rstrip("/"))
                urls.add(f"{clean.rstrip('/')}/")
    return urls


def live_source_url_by_id(manifest: dict) -> dict[str, str]:
    return {
        item["id"]: item["url"]
        for item in manifest.get("sources", [])
        if item.get("ok") and item.get("id") and item.get("url")
    }


def rendered_source_urls(root: Path) -> dict[str, str]:
    urls = live_source_url_by_id(live_manifest(root))
    forwards = load_json(root / "src/content/inbound-forwards.json")["forwards"]
    host = urlparse(CANONICAL_BASE).hostname
    for source_id, value in urls.items():
        parsed = urlparse(value)
        subdomain = parsed.hostname.removesuffix(f".{host}") if (parsed.hostname or "").endswith(f".{host}") else ""
        target = forwards.get(subdomain) if parsed.path in {"", "/"} else None
        if parsed.hostname in {host, f"www.{host}"}:
            target = parsed.path or "/"
            if not target.endswith("/"):
                target += "/"
        if target is not None:
            urls[source_id] = CANONICAL_BASE.rstrip("/") + target
        else:
            urls[source_id] = normalized_external_url(value)
    return urls


def generated_public_files(root: Path) -> list[Path]:
    files: list[Path] = []
    for path in site_paths(root, SCAN_EXCLUDES):
        if not path.is_file() or path.suffix not in SCAN_SUFFIXES:
            continue
        relative_parts = path.relative_to(root).parts
        if any(part in SCAN_EXCLUDES for part in relative_parts):
            continue
        files.append(path)
    return sorted(files)


def generated_html_files(root: Path) -> list[Path]:
    return sorted(
        path
        for path in site_paths(root, (SCAN_EXCLUDES - {"simulations"}) | {"src"})
        if path.suffix == ".html"
        if not any(part in (SCAN_EXCLUDES - {"simulations"}) or part in {"src"} for part in path.relative_to(root).parts)
        and not (path.relative_to(root).parts[0] == "simulations" and path.name != "index.html")
    )


def routed_html_files(root: Path) -> list[Path]:
    """The build's own generated clean-URL pages: every ``index.html``.

    Distinct from :func:`generated_html_files`, which also excludes the whole
    ``simulations/`` subtree from content scans (the hand-authored
    ``<name>.html`` simulation artifacts live there). The build's generated
    ``simulations/index.html`` landing page IS a routed page the sitemap
    advertises, so the sitemap set-equality check must count it; hand-authored
    sims are never ``index.html`` and are naturally excluded here.
    """
    return sorted(
        path
        for path in site_paths(root, {".git", ".cache", "node_modules", "__pycache__", "scripts", "src"})
        if path.name == "index.html"
        if not any(part in {".git", ".cache", "node_modules", "__pycache__", "scripts", "src"} for part in path.relative_to(root).parts)
    )


def section_between(text: str, start_marker: str, end_marker: str) -> str:
    start = text.find(start_marker)
    if start == -1:
        return ""
    end = text.find(end_marker, start + len(start_marker))
    return text[start:] if end == -1 else text[start:end]


def collect_source_ids(value: object) -> set[str]:
    found: set[str] = set()
    if isinstance(value, dict):
        source_id = value.get("sourceId")
        if isinstance(source_id, str):
            found.add(source_id)
        for child in value.values():
            found.update(collect_source_ids(child))
    elif isinstance(value, list):
        for child in value:
            found.update(collect_source_ids(child))
    return found


def contains_key(value: object, key: str) -> bool:
    """Return whether a structured payload contains an exact dictionary key."""
    if isinstance(value, dict):
        return key in value or any(contains_key(child, key) for child in value.values())
    if isinstance(value, list):
        return any(contains_key(child, key) for child in value)
    return False


def live_manifest(root: Path) -> dict:
    return load_json(root / "src" / "content" / "live-sources.json")


def instituteos_data(root: Path) -> dict[str, dict]:
    base = root / "src" / "content" / "instituteos"
    return {path.stem: load_json(path) for path in sorted(base.glob("*.json"))}


def export_manifest(root: Path) -> dict:
    return load_json(root / "data" / "export-manifest.json")


def research_resource_records(root: Path) -> list[dict]:
    resources = load_json(root / "src" / "content" / "resources.json").get("resources", [])
    live = {source["id"]: source for source in live_manifest(root).get("sources", [])}
    return [
        record
        for record in resources
        if record.get("promoted") is not False
        and (record.get("type") == "research" or record.get("category") == "research")
        and live.get(record.get("sourceId"), {}).get("ok")
    ]


def url_variants(url: str) -> set[str]:
    clean = url.rstrip("/")
    return {url, clean, f"{clean}/"}


def publication_row_count(data: dict[str, dict]) -> int:
    """Mirror publicationRows() in src/lib/instituteos.mjs.

    Publications are non-newsletter communications plus the newsletter issues, so
    counting communications alone undercounts the rendered table.
    """
    communications = [
        record
        for record in data.get("communications_public", {}).get("records", [])
        if record.get("type") != "newsletter"
    ]
    newsletters = [
        record for record in data.get("newsletter", {}).get("records", []) if record.get("type") == "newsletter"
    ]
    return len(communications) + len(newsletters)


def check_no_obsolete_public_artifacts(root: Path, errors: list[str]) -> None:
    for relative in OBSOLETE_PATHS:
        if (root / relative).exists():
            errors.append(f"obsolete public artifact remains: {relative}")
    for image in (root / "assets" / "img").glob("source-page-*.png"):
        errors.append(f"obsolete public image remains: {image.relative_to(root)}")


def check_idea_ontology_contract(ideas: dict, ontology: dict, errors: list[str]) -> None:
    """Check unique public ideas against their per-tree memberships, not their sum.

    The producer deduplicates ideas by ID and publishes membership as tree titles
    (falling back to IDs). Shared ideas therefore contribute once to each tree
    they belong to, but only once to ideas.json. Do not change that public schema.
    """
    trees = ontology.get("trees", [])
    if not trees:
        errors.append("src/content/instituteos/ontology.json carries no trees")
        return
    by_id: dict[str, dict] = {}
    by_label: dict[str, str] = {}
    members: dict[str, set[str]] = {}
    edge_counts: dict[str, int] = {}
    for tree in trees:
        tree_id = tree.get("id")
        if not isinstance(tree_id, str) or not tree_id:
            errors.append("ontology.json tree has no nonempty ID")
            continue
        if tree_id in by_id:
            errors.append(f"ontology.json has duplicate tree ID {tree_id!r}")
            continue
        by_id[tree_id] = tree
        members[tree_id] = set()
        edge_counts[tree_id] = 0
        label = tree.get("title") or tree_id
        if not isinstance(label, str):
            errors.append(f"ontology.json tree {tree_id!r} has an invalid title")
        elif label in by_label:
            errors.append(f"ontology.json has ambiguous membership label {label!r}")
        else:
            by_label[label] = tree_id

    seen_ideas: set[str] = set()
    for idea in ideas.get("records", []):
        idea_id = idea.get("id")
        if not isinstance(idea_id, str) or not idea_id:
            errors.append("ideas.json record has no nonempty ID")
            continue
        if idea_id in seen_ideas:
            errors.append(f"ideas.json has duplicate idea ID {idea_id!r}")
        seen_ideas.add(idea_id)
        labels = idea.get("trees")
        if not isinstance(labels, list) or not labels:
            errors.append(f"ideas.json idea {idea_id!r} has no tree memberships")
            continue
        seen_labels: set[str] = set()
        for label in labels:
            if not isinstance(label, str) or label not in by_label:
                errors.append(f"ideas.json idea {idea_id!r} has unknown membership {label!r}")
                continue
            if label in seen_labels:
                errors.append(f"ideas.json idea {idea_id!r} repeats membership {label!r}")
            seen_labels.add(label)
            members[by_label[label]].add(idea_id)

    seen_edges: set[tuple[str, str]] = set()
    for edge in ontology.get("edges", []):
        tree_id = edge.get("treeId")
        if not isinstance(tree_id, str) or tree_id not in by_id:
            errors.append(f"ontology.json edge {edge.get('id')!r} has unknown tree {tree_id!r}")
            continue
        edge_counts[tree_id] += 1
        edge_id = edge.get("id")
        if not isinstance(edge_id, str) or not edge_id:
            errors.append(f"ontology.json edge in tree {tree_id!r} has no nonempty ID")
        elif (tree_id, edge_id) in seen_edges:
            errors.append(f"ontology.json has duplicate edge ID {edge_id!r} in tree {tree_id!r}")
        else:
            seen_edges.add((tree_id, edge_id))
        for endpoint in ("sourceId", "targetId"):
            node_id = edge.get(endpoint)
            if not isinstance(node_id, str) or node_id not in members[tree_id]:
                errors.append(
                    f"ontology.json edge {edge_id!r} {endpoint} {node_id!r} is not a member of tree {tree_id!r}"
                )

    for tree_id, tree in by_id.items():
        for field, actual in (("nodeCount", len(members[tree_id])), ("edgeCount", edge_counts[tree_id])):
            declared = tree.get(field)
            if type(declared) is not int or declared < 0 or declared != actual:
                errors.append(
                    f"ontology.json tree {tree_id!r} declares {field} {declared!r}, found {actual}"
                )


def check_content_model(root: Path, errors: list[str]) -> None:
    site = load_json(root / "src" / "content" / "site.json")
    if "sourcePdf" in site:
        errors.append("site.json still contains the obsolete sourcePdf field")

    navigation = load_json(root / "src" / "content" / "navigation.json")
    if not navigation or any("items" not in group or not group["items"] for group in navigation):
        errors.append("navigation.json must define grouped dropdown navigation")
    # Navigation items now reference clean-URL slugs (+ optional anchor), not flat
    # <slug>.html literals. Validate the required destination slugs are present.
    nav_slugs = {item.get("slug") for group in navigation for item in group.get("items", [])}
    for required_slug in {"directory", "resources", "projects", "get-involved", "instituteos"}:
        if required_slug not in nav_slugs:
            errors.append(f"navigation.json missing required destination {required_slug}")

    manifest = live_manifest(root)
    live_ids = [item["id"] for item in manifest.get("sources", [])]
    duplicate_ids = sorted({source_id for source_id in live_ids if live_ids.count(source_id) > 1})
    if duplicate_ids:
        errors.append(f"live-sources.json contains duplicate ids: {duplicate_ids}")
    live_id_set = set(live_ids)
    missing_required_sources = REQUIRED_SOURCE_IDS - live_id_set
    if missing_required_sources:
        errors.append(f"live-sources.json missing required official sources: {sorted(missing_required_sources)}")
    for source_id in REQUIRED_SOURCE_IDS & live_id_set:
        source = next(item for item in manifest.get("sources", []) if item["id"] == source_id)
        if not source.get("ok"):
            errors.append(f"required source {source_id} is not promoted as reachable")
    for source in manifest.get("sources", []):
        if source.get("ok") and "coda.io" in source.get("url", "").lower():
            errors.append(f"live-sources.json public url may not point directly to Coda: {source['id']}")
        if source.get("id") in BLOCKED_GOVERNANCE_SOURCE_IDS:
            errors.append(f"live-sources.json still contains blocked governance source id: {source.get('id')}")
        if source.get("category") == "Governance":
            errors.append(f"live-sources.json still promotes Governance category: {source.get('id')}")

    resources = load_json(root / "src" / "content" / "resources.json")
    official_pages = load_json(root / "src" / "content" / "official-pages.json")
    repositories = load_json(root / "src" / "content" / "repositories.json")
    audience_pathways = load_json(root / "src" / "content" / "audience-pathways.json")
    resource_categories = {item["id"] for item in resources.get("categories", [])}
    type_ids = {item["id"] for item in resources.get("types", [])}
    audience_ids = {item["id"] for item in resources.get("audiences", [])}

    if not resource_categories:
        errors.append("resources.json must define resource categories")
    if "governance" in resource_categories:
        errors.append("resources.json must not expose a governance category")
    if "governance" in audience_ids:
        errors.append("resources.json must not expose a governance audience")
    if not resources.get("resources"):
        errors.append("resources.json must define resource entries")
    if not official_pages.get("pages"):
        errors.append("official-pages.json must define official page entries")
    for path in (root / "src" / "content").glob("*.json"):
        if path.name == "live-sources.json":
            continue
        if "coda.io" in path.read_text(encoding="utf-8").lower():
            errors.append(
                f"{path.relative_to(root)} may not contain direct Coda URLs; render the registered shortlink from live-sources.json url instead"
            )
    shortlinks = [
        item for item in official_pages.get("pages", []) if item.get("shortlink") and item.get("promoted") is not False
    ]
    if len(shortlinks) < 10:
        errors.append(
            f"official-pages.json expected at least 10 promoted non-governance official shortlinks, found {len(shortlinks)}"
        )
    if len(repositories.get("repositories", [])) != 35:
        errors.append(
            f"repositories.json expected 35 public repositories, found {len(repositories.get('repositories', []))}"
        )
    popular_tags = resources.get("popularTags", [])
    if len(popular_tags) > 18 or not {"active-inference", "learning", "research", "projects", "repository"}.issubset(
        popular_tags
    ):
        errors.append("resources.json popularTags must stay short and include high-signal filter tags")
    pathway_ids = {item.get("id") for item in audience_pathways.get("pathways", [])}
    if pathway_ids != REQUIRED_AUDIENCE_PATHWAYS:
        errors.append(
            f"audience-pathways.json expected {sorted(REQUIRED_AUDIENCE_PATHWAYS)}, found {sorted(pathway_ids)}"
        )
    for pathway in audience_pathways.get("pathways", []):
        if not pathway.get("primaryHref") or not pathway.get("links"):
            errors.append(f"audience pathway {pathway.get('id')} must define a destination and verified links")
        for source_id in collect_source_ids(pathway):
            if source_id not in live_id_set:
                errors.append(f"audience pathway {pathway.get('id')} references missing live source id: {source_id}")

    registry_sets = [
        ("resources.json", resources.get("resources", [])),
        ("official-pages.json", official_pages.get("pages", [])),
        ("repositories.json", repositories.get("repositories", [])),
    ]
    for label, records in registry_sets:
        for record in records:
            source_id = record.get("sourceId")
            if source_id in BLOCKED_GOVERNANCE_SOURCE_IDS:
                errors.append(f"{label} contains blocked governance source id: {source_id}")
            if record.get("category") == "governance" or record.get("audience") == "governance":
                errors.append(f"{label}:{source_id} exposes governance category/audience")
            if source_id not in live_id_set:
                errors.append(f"{label} references missing live source id: {source_id}")
            if record.get("category") not in resource_categories:
                errors.append(f"{label}:{source_id} has unknown category {record.get('category')}")
            if record.get("type") not in type_ids:
                errors.append(f"{label}:{source_id} has unknown type {record.get('type')}")
            if record.get("audience") not in audience_ids:
                errors.append(f"{label}:{source_id} has unknown audience {record.get('audience')}")
            for required in (
                "sourceId",
                "type",
                "category",
                "audience",
                "tags",
                "summary",
                "relatedSlugs",
                "priority",
                "promoted",
            ):
                if required not in record:
                    errors.append(f"{label}:{source_id} missing stable field {required}")
            if label == "repositories.json":
                for required in (
                    "projectFamily",
                    "repoType",
                    "docsSourceId",
                    "language",
                    "stars",
                    "updatedAt",
                ):
                    if required not in record:
                        errors.append(f"repositories.json:{source_id} missing public project field {required}")
                # Repository rows must not carry inline URLs — every external
                # link resolves through live-sources.json by sourceId /
                # docsSourceId (same contract as social/official-pages/resources).
                for forbidden in ("url", "docsUrl"):
                    if forbidden in record:
                        errors.append(
                            f"repositories.json:{source_id} carries inline {forbidden}; "
                            "resolve through live-sources.json by sourceId/docsSourceId instead"
                        )
                docs_source_id = record.get("docsSourceId")
                if docs_source_id and docs_source_id not in live_id_set:
                    errors.append(f"repositories.json:{source_id} references missing docs live source id: {docs_source_id}")

    for path in sorted((root / "src" / "content" / "pages").rglob("*.json")):
        page = load_json(path)
        slug = page.get("slug", path.stem)
        if "sourceRange" in page:
            errors.append(f"{slug}: obsolete sourceRange field remains")
        for required in ("audience", "resourceGroups", "primaryActions", "relatedSlugs", "externalSourceIds"):
            if not page.get(required):
                errors.append(f"{slug}: missing required public content field {required}")
        unknown_groups = set(page.get("resourceGroups", [])) - resource_categories
        if unknown_groups:
            errors.append(f"{slug}: unknown resource groups {sorted(unknown_groups)}")
        if "governance" in page.get("resourceGroups", []):
            errors.append(f"{slug}: exposes governance resource group")
        for source_id in collect_source_ids(page):
            if source_id in BLOCKED_GOVERNANCE_SOURCE_IDS:
                errors.append(f"{slug}: references blocked governance source id {source_id}")
            if source_id not in live_id_set:
                errors.append(f"{slug}: references missing live source id: {source_id}")
        if slug == "project-symposium":
            action_ids = {action.get("sourceId") for action in page.get("primaryActions", [])}
            if "symposium-2026-presenter-program" not in action_ids:
                errors.append("project-symposium must expose the published 2026 Presenter Program")
            if {"symposium-2026-register", "symposium-2026-submit"} & set(collect_source_ids(page)):
                errors.append("project-symposium must keep closed 2026 intake forms out of the public page")

    data = instituteos_data(root)
    # The public "projects" feed is the promoted subset of repositories.json
    # (un-promoted repos are withheld from public cards), so derive the expected
    # count from the curation flag rather than hard-coding it.
    promoted_repo_count = sum(
        1
        for r in load_json(root / "src" / "content" / "repositories.json").get("repositories", [])
        if r.get("promoted") is not False
    )
    expected_lengths = {
        "projects": promoted_repo_count,
    }
    for key, expected in expected_lengths.items():
        actual = len(data[key].get("records", []))
        if actual != expected:
            errors.append(f"src/content/instituteos/{key}.json expected {expected} records, found {actual}")
    check_idea_ontology_contract(data["ideas"], data["ontology"], errors)

    for label, payload in data.items():
        serialized = json.dumps(payload, ensure_ascii=False).lower()
        for blocked in PRIVATE_INSTITUTEOS_KEYS:
            if contains_key(payload, blocked):
                errors.append(f"src/content/instituteos/{label}.json contains private field {blocked}")
        for blocked_text in (
            "coda.io",
            "source atlas",
            "source manifest",
            "aii.pdf",
            "dashboard screenshot",
        ):
            if blocked_text in serialized:
                errors.append(f"src/content/instituteos/{label}.json contains blocked public term {blocked_text!r}")
        # "board of directors" / "officers" / "scientific advisory board" are public entity
        # and role NAMES (the Institute names its governance bodies publicly) -- confirmed
        # 2026-07-05 as intentionally public. "workspace" is a common English word that
        # legitimately appears in narrative prose (matches the PROSE_FORBIDDEN_SUBSTRINGS
        # exception already documented for the same reason in the private repo's
        # tests/orchestrator/website_export/test_gate_sync.py). Neither is blocked here.
        # Process/workflow *mechanics* (step-by-step descriptions) were confirmed NOT
        # public 2026-07-05 -- the generator (`sanitize_processes`) and `processes.json`
        # were removed entirely rather than filtered, so there is nothing left to scan here.
        for blocked_text in ("governance links",):
            if blocked_text in serialized:
                errors.append(
                    f"src/content/instituteos/{label}.json contains internal governance surface {blocked_text!r}"
                )

    asset_records = data["assets"].get("records", [])
    asset_filenames = {item.get("filename") for item in asset_records}
    if asset_filenames != ALLOWED_INSTITUTEOS_ASSETS:
        errors.append(
            f"assets.json must list only brand assets {sorted(ALLOWED_INSTITUTEOS_ASSETS)}, found {sorted(asset_filenames)}"
        )
    asset_dir = root / "assets" / "img" / "instituteos"
    disk_assets = {path.name for path in asset_dir.glob("*") if path.is_file()}
    if disk_assets != ALLOWED_INSTITUTEOS_ASSETS:
        errors.append(
            f"assets/img/instituteos must contain only {sorted(ALLOWED_INSTITUTEOS_ASSETS)}, found {sorted(disk_assets)}"
        )


def check_curated_pages(root: Path, errors: list[str]) -> None:
    pages_dir = root / "src" / "content" / "pages"
    pages = sorted(
        (load_json(path) for path in pages_dir.rglob("*.json")),
        key=lambda page: (page.get("order", 0), page.get("slug", "")),
    )
    allowed_live_urls = live_source_urls(live_manifest(root))

    for page in pages:
        slug = page["slug"]
        current_dir = url_dir_for_slug(slug)
        html_path = html_path_for_slug(root, slug)
        if not html_path.exists():
            errors.append(f"{slug}: generated HTML is missing at {output_path_for_slug(slug)}")
            continue

        html = html_path.read_text(encoding="utf-8")
        info = parse_html(html_path)
        hrefs = [href for href, _class_name in info.anchors]

        # The page-index band is rendered only for pages long enough that a jump
        # list helps (see PAGE_GUIDE_MIN_SECTIONS in src/render/components.mjs);
        # on a two-section page it restated headings already on screen and pushed
        # the page's own content below the fold. The threshold lives in the
        # renderer alone — this checks the band's INTERNAL consistency wherever it
        # appears, rather than re-deriving the policy and drifting from it.
        has_page_guide = 'class="content-band page-index-band"' in html
        if has_page_guide:
            if "On this page" not in html:
                errors.append(f"{slug}: page-index band is missing its guide label")
            required_hrefs = {"#next-actions", "#related-pages"}
            if not required_hrefs.issubset(set(hrefs)):
                errors.append(f"{slug}: page guide is missing required navigation links")
            # Bottom surfaces are intentionally data-dependent.  A page only gets
            # a section and guide link when it has page-specific content for that
            # surface; this prevents every project/domain page from repeating the
            # same global resource, official-page, and repository catalogs.
            for section_id in CURATED_SECTION_IDS - {"next-actions", "related-pages"}:
                has_id = section_id in info.ids
                has_link = f"#{section_id}" in hrefs
                if has_id != has_link:
                    errors.append(f"{slug}: guide/section mismatch for {section_id}")
        # Whether or not the page carries a jump list, both destinations must exist
        # as real sections — the guide links to them, and the reader reaches them by
        # scrolling when it does not.
        for section_id in ("next-actions", "related-pages"):
            if section_id not in info.ids:
                errors.append(f"{slug}: missing required #{section_id} section")

        # Clean-URL hrefs for resources/directory are caller-relative from this page.
        resources_href = href_for_slug("resources", current_dir)
        directory_href = href_for_slug("directory", current_dir)
        next_actions = section_between(html, 'id="next-actions"', 'class="content-band"')
        if f'href="{resources_href}' not in next_actions or f'href="{directory_href}"' not in next_actions:
            errors.append(f"{slug}: best next actions must link to resources and directory")
        if not re.search(r'href="https?://', next_actions):
            errors.append(f"{slug}: best next actions lacks a verified external action")

        related_section = section_between(html, 'id="related-pages"', 'class="pager page-pager"')
        related_page_hrefs = {href_for_slug(other["slug"], current_dir) for other in pages if other["slug"] != slug}
        if not any(f'href="{href}"' in related_section for href in related_page_hrefs):
            errors.append(f"{slug}: related-pages section lacks a related internal page link")

        if "resources" in info.ids:
            resources_section = section_between(html, 'id="resources"', 'id="official-pages"')
            if not re.search(r'href="https?://', resources_section):
                errors.append(f"{slug}: resources section lacks an external verified link")

        for section_id in ("official-pages", "repositories"):
            if section_id not in info.ids:
                continue
            section = section_between(
                html,
                f'id="{section_id}"',
                'id="related-pages"' if section_id == "repositories" else 'id="repositories"',
            )
            if 'class="resource-card"' not in section and " resource-card" not in section:
                errors.append(f"{slug}: {section_id} section does not render resource cards")

        for href in hrefs:
            if not external_href(href) or internal_site_href(href):
                continue
            if (
                href not in allowed_live_urls
                and href.rstrip("/") not in allowed_live_urls
                and not vetted_anchor_host(href)
            ):
                errors.append(f"{slug}: external anchor is not represented in live-sources.json: {href}")


def check_resource_directory(root: Path, errors: list[str]) -> None:
    resources_html = html_path_for_slug(root, "resources")
    if not resources_html.exists():
        errors.append("resources/index.html is missing")
        return
    html = resources_html.read_text(encoding="utf-8")
    info = parse_html(resources_html)
    hrefs = {href for href, _class_name in info.anchors}
    missing_view_ids = RESOURCE_VIEW_IDS - info.ids
    if missing_view_ids:
        errors.append(f"resources.html missing resource view ids {sorted(missing_view_ids)}")
    missing_filter_ids = RESOURCE_FILTER_IDS - info.ids
    if missing_filter_ids:
        errors.append(f"resources.html missing filter ids {sorted(missing_filter_ids)}")
    count_attrs = [
        attrs
        for tag, attrs in info.start_tags
        if attrs.get("id") == "resource-count" and attrs.get("aria-live") == "polite"
    ]
    if not count_attrs:
        errors.append("resources.html resource-count must announce updates with aria-live=polite")
    for required_attr in ("data-type", "data-category", "data-audience", "data-tags", "data-search"):
        if required_attr not in html:
            errors.append(f"resources.html missing resource filter attribute {required_attr}")
    if 'class="resource-card"' not in html and " resource-card" not in html:
        errors.append("resources.html does not render resource cards")
    for duplicate_badge in (
        "Community / Community",
        "Research / Research",
        "Learning / Learning",
        "Official page / Official page",
    ):
        if duplicate_badge in html:
            errors.append(f"resources.html contains duplicate low-value badge {duplicate_badge!r}")
    if "data-tag-filter" not in html:
        errors.append("resources.html missing popular tag chip filters")
    if "data-repository-list" not in html or "data-repo-card" not in html:
        errors.append("resources.html missing repository sorting data attributes")

    resources_model = load_json(root / "src" / "content" / "resources.json")
    popular_tags = resources_model.get("popularTags", [])
    tag_select = section_between(html, '<select id="resource-tag">', "</select>")
    option_count = tag_select.count("<option")
    if option_count > len(popular_tags) + 1:
        errors.append("resources.html tag select should expose only popular tags plus the all-tags option")
    for tag in popular_tags:
        if f'data-tag-filter="{tag}"' not in html or f'<option value="{tag}">' not in tag_select:
            errors.append(f"resources.html missing popular tag filter {tag}")

    categories = resources_model.get("categories", [])
    missing = [category["id"] for category in categories if category["id"] not in info.ids]
    if missing:
        errors.append(f"resources.html missing category anchors {missing}")

    official_pages = load_json(root / "src" / "content" / "official-pages.json").get("pages", [])
    repositories = load_json(root / "src" / "content" / "repositories.json").get("repositories", [])
    source_urls = rendered_source_urls(root)
    hrefs.update(urljoin(f"{CANONICAL_BASE}resources/", href) for href in list(hrefs))
    for item in official_pages:
        expected_url = source_urls.get(item.get("sourceId", ""))
        if item.get("promoted") is not False and (
            not expected_url or (expected_url not in hrefs and expected_url.rstrip("/") not in hrefs)
        ):
            errors.append(f"resources.html missing official page {item.get('sourceId')}")
    for repo in repositories:
        # Repository rows carry no inline url — resolve through live-sources by
        # sourceId, the same way the official-pages arm above resolves.
        expected_url = source_urls.get(repo.get("sourceId", ""))
        if repo.get("promoted") is not False and (
            not expected_url or (expected_url not in hrefs and expected_url.rstrip("/") not in hrefs)
        ):
            errors.append(f"resources.html missing repository {repo.get('fullName', repo.get('name'))}")


def normalized_citation_doi(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    try:
        if re.search(r"%(?![0-9a-fA-F]{2})", value):
            return None
        doi = unquote(value.strip(), errors="strict")
    except UnicodeDecodeError:
        return None
    return doi.lower() if re.fullmatch(r'10\.[0-9]{4,9}/[^\s<>"\\\x00-\x1f\x7f]+', doi) else None


def citation_source(citation: dict, sources: dict[str, dict]) -> dict | None:
    has_doi = bool(citation.get("doi"))
    doi = normalized_citation_doi(citation.get("doi"))
    if has_doi and not doi:
        return None
    for source_id in citation.get("sourceIds", []):
        source = sources.get(source_id)
        if not source or source.get("id") != source_id or source.get("ok") is not True or source.get("promoted") is False:
            continue
        href = source.get("url", "")
        if not isinstance(href, str) or not re.match(r"https?://", href, re.I) or re.search(r"[\s\\\x00-\x1f\x7f]", href):
            continue
        try:
            url = urlparse(href)
            port = url.port
            if not url.hostname or url.username or url.password:
                continue
        except ValueError:
            continue
        if not has_doi:
            return source
        if url.hostname == "doi.org":
            default_port = 443 if url.scheme == "https" else 80
            if port in (None, default_port) and not url.query and not url.fragment and normalized_citation_doi(url.path[1:]) == doi:
                return source
            continue
        prefix = f"citation-{citation['id']}"
        if (source_id == prefix or source_id.startswith(prefix + "-")) and normalized_citation_doi(source.get("doi")) == doi:
            return source
    return None


class CitationRows(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.rows: dict[str, list[dict]] = {}
        self.row: dict | None = None
        self.cell: dict | None = None
        self.anchor: dict | None = None
        self.unavailable = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        if tag == "tr" and str(attributes.get("id", "")).startswith("citation-"):
            self.row = {"cells": [], "anchors": [], "unavailable": ""}
            self.rows.setdefault(attributes["id"], []).append(self.row)
        if self.row is None:
            return
        if tag in {"td", "th"}:
            self.cell = {"text": "", "anchors": []}
            self.row["cells"].append(self.cell)
        if tag == "a":
            self.anchor = {"href": attributes.get("href", ""), "text": ""}
            self.row["anchors"].append(self.anchor)
            if self.cell is not None:
                self.cell["anchors"].append(self.anchor)
        if attributes.get("data-citation-link") == "unavailable":
            self.unavailable = True

    def handle_data(self, data: str) -> None:
        if self.cell is not None:
            self.cell["text"] += data
        if self.anchor is not None:
            self.anchor["text"] += data
        if self.row is not None and self.unavailable:
            self.row["unavailable"] += data

    def handle_endtag(self, tag: str) -> None:
        if tag == "a":
            self.anchor = None
        if tag == "span":
            self.unavailable = False
        if tag in {"td", "th"}:
            self.cell = None
        if tag == "tr":
            self.row = None


def check_citation_anchors(html: str, citations: list[dict], sources: list[dict], errors: list[str], label: str) -> None:
    parser = CitationRows()
    parser.feed(html)
    by_id = {source["id"]: source for source in sources}
    for citation in citations:
        row_id = "citation-" + slugify_anchor(citation["id"])
        rows = parser.rows.get(row_id, [])
        if len(rows) != 1 or len(rows[0]["cells"]) != 5:
            errors.append(f"{label}: citation {citation['id']} must have one five-cell row")
            continue
        row = rows[0]
        source = citation_source(citation, by_id)
        expected = [{"href": source["url"], "text": citation["title"]}] if source else []
        doi = str(citation.get("doi") or "")
        if source and doi and urlparse(source["url"]).hostname == "doi.org":
            expected.append({"href": source["url"], "text": doi})
        if (
            row["anchors"] != expected
            or row["cells"][0]["anchors"] != expected[:1]
            or row["cells"][4]["anchors"] != expected[1:]
            or any(cell["anchors"] for cell in row["cells"][1:4])
        ):
            errors.append(f"{label}: citation {citation['id']} anchors do not match its verified registered work")
        if row["cells"][0]["text"] != citation["title"]:
            errors.append(f"{label}: citation {citation['id']} title is missing or changed")
        if source:
            if row["cells"][4]["text"] != doi or row["unavailable"]:
                errors.append(f"{label}: citation {citation['id']} DOI identifier differs from its record")
        elif not row["unavailable"].strip() or row["cells"][4]["text"] != doi + (" · " if doi else "") + row["unavailable"]:
            errors.append(f"{label}: citation {citation['id']} must retain its DOI and visibly mark the work link unavailable")


def check_knowledge_page(root: Path, errors: list[str]) -> None:
    html_path = html_path_for_slug(root, "knowledge")
    current_dir = url_dir_for_slug("knowledge")
    if not html_path.exists():
        errors.append("knowledge/index.html is missing")
        return
    html = html_path.read_text(encoding="utf-8")
    info = parse_html(html_path)
    hrefs = {href for href, _class_name in info.anchors}
    data = instituteos_data(root)

    sources = live_manifest(root)["sources"]
    check_citation_anchors(html, data["citations"].get("records", []), sources, errors, "knowledge/index.html")
    for locale in sorted(LOCALE_CODES):
        localized = root / url_dir_for_slug("knowledge", locale) / "index.html"
        if localized.exists():
            check_citation_anchors(
                localized.read_text(encoding="utf-8"), data["citations"].get("records", []), sources, errors,
                localized.relative_to(root).as_posix(),
            )

    missing_table_ids = set(KNOWLEDGE_TABLE_IDS) - info.ids
    if missing_table_ids:
        errors.append(f"knowledge.html missing table section ids {sorted(missing_table_ids)}")
    missing_filter_ids = KNOWLEDGE_FILTER_IDS - info.ids
    if missing_filter_ids:
        errors.append(f"knowledge.html missing filter ids {sorted(missing_filter_ids)}")
    if 'id="knowledge-count"' not in html or 'aria-live="polite"' not in html:
        errors.append("knowledge.html knowledge-count must announce filter updates with aria-live=polite")
    if "Open Source Map" not in html:
        errors.append("knowledge.html must be visitor-labeled as Open Source Map")
    if html.count("<caption>") < 5:
        errors.append(
            "knowledge.html must render captions for repositories, ideas, ontology, governance, publication, policy, program, and literature tables"
        )
    if html.count("<thead>") < 5 or html.count('scope="row"') < 5:
        errors.append("knowledge.html tables must include table heads and row headers")
    for required in ("data-knowledge-row", "data-knowledge-kind", "data-knowledge-search"):
        if required not in html:
            errors.append(f"knowledge.html missing {required}")

    # People, research, and organizations tables were retired from /knowledge/;
    # their rows and anchors are no longer expected on the page.
    row_counts = {"projects": 0, "ideas": 0, "ontology": 0, "programs": 0, "citations": 0}
    for _tag, attrs in info.start_tags:
        kind = attrs.get("data-knowledge-kind")
        if kind in row_counts:
            row_counts[kind] += 1
    expected_counts = {
        "projects": len(data["projects"].get("records", [])),
        "ideas": len(data["ideas"].get("records", [])),
        "ontology": len(data["ontology"].get("edges", [])),
        "programs": len(data["programs"].get("records", [])),
        "citations": len(data["citations"].get("records", [])),
    }
    if row_counts != expected_counts:
        errors.append(f"knowledge.html row counts {row_counts} do not match sanitized registries {expected_counts}")

    expected_anchor_ids = [
        *(
            f"project-{re.sub(r'[^a-z0-9]+', '-', item['id'].lower()).strip('-')}"
            for item in data["projects"].get("records", [])
        ),
        *(
            f"idea-{re.sub(r'[^a-z0-9]+', '-', item['id'].lower()).strip('-')}"
            for item in data["ideas"].get("records", [])
        ),
        *(
            f"ontology-{re.sub(r'[^a-z0-9]+', '-', item['id'].lower()).strip('-')}"
            for item in data["ontology"].get("edges", [])
        ),
        *(
            f"program-{re.sub(r'[^a-z0-9]+', '-', item['id'].lower()).strip('-')}"
            for item in data["programs"].get("records", [])
        ),
        *(
            f"citation-{re.sub(r'[^a-z0-9]+', '-', item['id'].lower()).strip('-')}"
            for item in data["citations"].get("records", [])
        ),
    ]
    for anchor_id in expected_anchor_ids:
        if anchor_id not in info.ids:
            errors.append(f"knowledge.html missing row anchor #{anchor_id}")
    required_signposts = {
        href_for_slug("resources", current_dir),
        href_for_slug("directory", current_dir, "open-source-map"),
        href_for_slug("projects", current_dir, "knowledge-preview"),
        href_for_slug("learning", current_dir, "knowledge-preview"),
    }
    for required_href in required_signposts:
        if required_href not in hrefs:
            errors.append(f"knowledge.html missing internal signpost {required_href}")


@dataclass(frozen=True)
class PageFacts:
    """What the site-wide checks need from one generated page."""

    path: Path
    directory: str
    canonicals: tuple[str, ...]
    og_urls: tuple[str, ...]
    advertises_languages: bool
    noindex: bool
    stylesheets: tuple[str, ...]
    links_directory: bool
    links_knowledge: bool
    external_anchors: tuple[str, ...]


def read_page_facts(pages: Sequence[Path], root: Path) -> list[PageFacts]:
    """Parse each page once for all checks that look at every page."""
    facts = []
    for path in pages:
        info = parse_html(path)
        hrefs = {href for href, _class_name in info.anchors}
        page_dir = dir_for_html_path(root, path)
        # The 404 page starts at the site root. Every other link is relative to its page.
        start = "/" if served_at_any_depth(root, path) else ""

        def links_to(slug: str) -> bool:
            target = start + href_for_slug(slug, page_dir)
            return target in hrefs or any(href.startswith(target + "#") for href in hrefs)

        facts.append(PageFacts(
            path=path,
            directory=page_dir,
            canonicals=tuple(attrs.get("href", "") for rel, attrs in info.links if rel.lower() == "canonical"),
            og_urls=tuple(attrs.get("content", "") for attrs in info.metas if attrs.get("property") == "og:url"),
            advertises_languages=any(attrs.get("hreflang") for _rel, attrs in info.links),
            noindex=any(
                "noindex" in attrs.get("content", "").lower()
                for attrs in info.metas
                if attrs.get("name", "").lower() == "robots"
            ),
            stylesheets=tuple(attrs.get("href", "") for rel, attrs in info.links if "stylesheet" in rel.lower().split()),
            links_directory=links_to("directory"),
            links_knowledge=links_to("knowledge"),
            external_anchors=tuple(
                href
                for href, _class_name in info.anchors
                if not href.startswith("mailto:") and external_href(href) and not internal_site_href(href)
            ),
        ))
    return facts


def check_directory_page(root: Path, pages: list[PageFacts], errors: list[str]) -> None:
    directory_dir = url_dir_for_slug("directory")
    directory_html = html_path_for_slug(root, "directory")
    if not directory_html.exists():
        errors.append("directory/index.html is missing")
        return
    html = directory_html.read_text(encoding="utf-8")
    info = parse_html(directory_html)
    directory_hrefs = {href for href, _class_name in info.anchors}
    for required_id in (
        "site-pages",
        "resource-groups",
        "official-pages",
        "official-shortlinks",
        "repositories",
        "verified-links",
        "open-source-map",
    ):
        if required_id not in info.ids:
            errors.append(f"directory.html missing {required_id}")

    # Every generated page must link to the directory and knowledge pages using a
    # caller-relative clean URL computed from that page's own output directory. The
    # 404 page starts at the site root instead.
    for facts in pages:
        if facts.directory == directory_dir:
            continue
        if not facts.links_directory:
            errors.append(f"{facts.path.relative_to(root)} does not link to directory")
        if facts.directory != url_dir_for_slug("knowledge") and not facts.links_knowledge:
            errors.append(f"{facts.path.relative_to(root)} does not link to knowledge")

    content_pages = [load_json(path) for path in sorted((root / "src" / "content" / "pages").rglob("*.json"))]
    for page in content_pages:
        page_href = href_for_slug(page["slug"], directory_dir)
        if f'href="{page_href}"' not in html:
            errors.append(f"directory.html missing page {page['slug']}")
        for section in page.get("sections", []):
            anchor = content_section_id(section["heading"])
            section_href = href_for_slug(page["slug"], directory_dir, anchor)
            if f'href="{section_href}"' not in html:
                errors.append(f"directory.html missing section link {page['slug']}:{section['heading']}")

    official_pages = load_json(root / "src" / "content" / "official-pages.json").get("pages", [])
    repositories = load_json(root / "src" / "content" / "repositories.json").get("repositories", [])
    source_urls = rendered_source_urls(root)
    directory_hrefs.update(urljoin(f"{CANONICAL_BASE}directory/", href) for href in list(directory_hrefs))
    for item in official_pages:
        expected_url = source_urls.get(item.get("sourceId", ""))
        if item.get("promoted") is not False and (
            not expected_url
            or (expected_url not in directory_hrefs and expected_url.rstrip("/") not in directory_hrefs)
        ):
            errors.append(f"directory.html missing official page {item.get('sourceId')}")
    for repo in repositories:
        # Repository rows carry no inline url — resolve through live-sources by
        # sourceId, the same way the official-pages arm above resolves.
        expected_url = source_urls.get(repo.get("sourceId", ""))
        if repo.get("promoted") is not False and (
            not expected_url
            or (expected_url not in directory_hrefs and expected_url.rstrip("/") not in directory_hrefs)
        ):
            errors.append(f"directory.html missing repository {repo.get('fullName', repo.get('name'))}")

    data = instituteos_data(root)

    def knowledge_row_href(prefix: str, key: str) -> str:
        anchor = f"{prefix}-{re.sub(r'[^a-z0-9]+', '-', key.lower()).strip('-')}"
        return href_for_slug("knowledge", directory_dir, anchor)

    # Open Source Map row anchors the Directory must deep-link. GitHub people,
    # research links, and organizations are intentionally absent: those three
    # tables were retired from /knowledge/, so no anchor exists to link to.
    expected_row_links = [
        *(knowledge_row_href("project", item["id"]) for item in data["projects"].get("records", [])),
        *(knowledge_row_href("idea", item["id"]) for item in data["ideas"].get("records", [])),
        *(knowledge_row_href("ontology", item["id"]) for item in data["ontology"].get("edges", [])),
        *(knowledge_row_href("program", item["id"]) for item in data["programs"].get("records", [])),
        *(knowledge_row_href("citation", item["id"]) for item in data["citations"].get("records", [])),
    ]
    for href in expected_row_links:
        if f'href="{href}"' not in html:
            errors.append(f"directory.html missing Open Source Map row link {href}")


def check_navigation(root: Path, errors: list[str]) -> None:
    for html_path in generated_html_files(root):
        html = html_path.read_text(encoding="utf-8")
        if 'class="nav-menu-button"' not in html:
            errors.append(f"{html_path.relative_to(root)} lacks dropdown navigation buttons")
        if "aria-expanded" not in html or "data-nav-toggle" not in html:
            errors.append(f"{html_path.relative_to(root)} lacks accessible navigation disclosure attributes")


def check_design_system_contract(root: Path, pages: list[PageFacts], errors: list[str]) -> None:
    styles = (root / "assets" / "css" / "styles.css").read_text(encoding="utf-8")
    for local_name, ds_name in REQUIRED_STYLE_ALIASES.items():
        if not re.search(rf"{re.escape(local_name)}\s*:\s*var\({re.escape(ds_name)}[,\)]", styles):
            errors.append(f"styles.css does not alias {local_name} to {ds_name}")

    for facts in pages:
        prefix = "/" if served_at_any_depth(root, facts.path) else rel_prefix(facts.directory)
        expected = [f"{prefix}{href}" for href in REQUIRED_CSS_LINK_ORDER]
        stylesheets = facts.stylesheets
        positions = [stylesheets.index(href) if href in stylesheets else -1 for href in expected]
        if -1 in positions:
            errors.append(f"{facts.path.relative_to(root)} missing required CSS links {expected}")
        elif positions != sorted(positions):
            errors.append(f"{facts.path.relative_to(root)} must link instituteos-ds.css before styles.css")


def check_sitemap_dates(sitemap: str, errors: list[str]) -> None:
    try:
        document = ElementTree.fromstring(sitemap)
    except ElementTree.ParseError as exc:
        errors.append(f"invalid sitemap XML: {exc}")
        return
    namespace = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    for entry in document.findall(f"{namespace}url"):
        dates = entry.findall(f"{namespace}lastmod")
        if not dates:
            continue
        if len(dates) != 1:
            errors.append("a sitemap URL may carry at most one evidenced lastmod")
            continue
        try:
            value = dates[0].text or ""
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
                raise ValueError(value)
            date.fromisoformat(value)
        except ValueError:
            errors.append("sitemap lastmod must be a valid calendar date")


def check_domain_config(root: Path, errors: list[str]) -> None:
    site = load_json(root / "src/content/site.json")
    if urlparse(site["baseUrl"]).scheme != "https":
        errors.append("site.json baseUrl must use https")
    if (root / "CNAME").read_text().strip() != urlparse(site["baseUrl"]).hostname:
        errors.append("CNAME must match the host of site.json baseUrl")


def check_canonical_outputs(root: Path, pages: list[PageFacts], errors: list[str]) -> None:
    check_domain_config(root, errors)
    redirects = {entry["file"]: entry["to"] for entry in load_json(root / "data/redirects.json")}
    site = load_json(root / "src" / "content" / "site.json")
    if site.get("baseUrl") != CANONICAL_BASE:
        errors.append(f"site.json baseUrl is {site.get('baseUrl')!r}, expected {CANONICAL_BASE!r}")

    robots = (root / "robots.txt").read_text(encoding="utf-8")
    if f"Sitemap: {CANONICAL_BASE}sitemap.xml" not in robots:
        errors.append("robots.txt does not point at the canonical sitemap URL")

    sitemap = (root / "sitemap.xml").read_text(encoding="utf-8")
    sitemap_locs = re.findall(r"<loc>([^<]+)</loc>", sitemap)
    if f"<loc>{CANONICAL_BASE}</loc>" not in sitemap:
        errors.append("sitemap.xml does not include the canonical root URL")
    if f"<loc>{CANONICAL_BASE}directory/</loc>" not in sitemap:
        errors.append("sitemap.xml does not include the directory clean URL")
    if f"<loc>{CANONICAL_BASE}knowledge/</loc>" not in sitemap:
        errors.append("sitemap.xml does not include the knowledge clean URL")
    if f"<loc>{CANONICAL_BASE}projects/</loc>" not in sitemap:
        errors.append("sitemap.xml does not include the projects clean URL")
    if f"<loc>{CANONICAL_BASE}sitemap/</loc>" in sitemap:
        errors.append("sitemap.xml must exclude the noindex sitemap page")
    check_sitemap_dates(sitemap, errors)
    if "<changefreq>" not in sitemap:
        errors.append("sitemap.xml does not include any <changefreq> hint")
    for obsolete in ("source.html", "assets/source", "atlas"):
        if obsolete in sitemap:
            errors.append(f"sitemap.xml contains obsolete entry {obsolete}")

    # The XML sitemap must advertise exactly the generated clean-URL page set:
    # one <loc> per routed page (404 and noindex pages excluded, mirroring the
    # build), so a page added without sitemap entry — or removed while its
    # sitemap entry lingers — fails here instead of drifting silently.
    # An archived issue that names its original post as canonical is excluded.
    originals = newsletter_originals(root)
    expected_loc_urls: set[str] = set()
    # Every routed page (404 excluded) is rendered once per locale — including
    # noindex utility pages like /sitemap/, which the noindex filter below
    # drops from the sitemap <loc> set. Record each default-locale page dir
    # here so the locale-subtree completeness check below can catch a stale
    # partial /<locale>/ tree that the <loc> set comparison cannot see (locale
    # subtrees are excluded from the sitemap by the build).
    locale_targets: set[str] = set()
    facts_by_path = {facts.path: facts for facts in pages}
    for html_path in routed_html_files(root):
        relative = html_path.relative_to(root).as_posix()
        if relative == "404.html" or relative in redirects:
            continue
        page_dir = dir_for_html_path(root, html_path)
        # Non-default locale subtrees are excluded from the sitemap by the
        # build; hreflang alternates advertise them instead.
        if locale_of_dir(page_dir):
            continue
        locale_targets.add(page_dir)
        facts = facts_by_path.get(html_path) or read_page_facts([html_path], root)[0]
        if facts.noindex:
            continue
        if page_dir in originals:
            continue
        expected_loc_urls.add(f"{CANONICAL_BASE}{page_dir}/" if page_dir else CANONICAL_BASE)
    actual_loc_urls = {f"{loc.rstrip('/')}/" for loc in sitemap_locs if loc.startswith(CANONICAL_BASE)}
    missing_from_sitemap = expected_loc_urls - actual_loc_urls
    extra_in_sitemap = actual_loc_urls - expected_loc_urls
    if missing_from_sitemap:
        errors.append(f"sitemap.xml is missing <loc> entries for generated pages: {sorted(missing_from_sitemap)[:10]}")
    if extra_in_sitemap:
        errors.append(f"sitemap.xml advertises <loc> URLs with no generated page: {sorted(extra_in_sitemap)[:10]}")

    missing_locale_pages: list[str] = []
    for locale in sorted(LOCALE_CODES):
        for page_dir in sorted(locale_targets):
            target = root / locale / ("index.html" if not page_dir else f"{page_dir}/index.html")
            if not target.exists():
                missing_locale_pages.append(target.relative_to(root).as_posix())
    if missing_locale_pages:
        errors.append(f"locale subtrees are missing generated pages: {missing_locale_pages[:10]}")
    for facts in pages:
        html_path = facts.path
        relative = html_path.relative_to(root).as_posix()
        # Canonical URL must be exactly base + this page's clean dir + trailing
        # slash. The flat 404 file keeps its flat canonical (an existing
        # exception: it is not a clean-URL directory page).
        page_dir = facts.directory
        expected_canonical = f"{CANONICAL_BASE}404.html" if relative == "404.html" else (
            f"{CANONICAL_BASE}{page_dir}/" if page_dir else CANONICAL_BASE
        )
        if relative in redirects:
            expected_canonical = f"{CANONICAL_BASE}{redirects[relative]}"
        else:
            parts = page_dir.split("/")
            if parts[0] in LOCALE_CODES:
                english_dir = "/".join(parts[1:])
                if english_dir.startswith("newsletter/") or (english_dir.startswith("video/") and english_dir != "video"):
                    expected_canonical = f"{CANONICAL_BASE}{english_dir}/"
            else:
                english_dir = page_dir
            expected_canonical = originals.get(english_dir, expected_canonical)
        canonical = facts.canonicals
        if not canonical or not canonical[0].startswith((CANONICAL_BASE, *originals.values())):
            errors.append(f"{html_path.relative_to(root)} has invalid canonical URL {list(canonical[:1])}")
        elif canonical[0] != expected_canonical:
            errors.append(
                f"{html_path.relative_to(root)} canonical URL {canonical[0]} does not equal "
                f"the exact clean URL {expected_canonical}"
            )
        if page_dir.startswith("newsletter/") or page_dir.startswith("video/") or "/newsletter/" in page_dir or "/video/" in page_dir:
            if facts.advertises_languages:
                errors.append(f"{relative}: untranslated detail body must not advertise hreflang")
        if not facts.og_urls or not facts.og_urls[0].startswith(CANONICAL_BASE):
            errors.append(f"{html_path.relative_to(root)} has invalid og:url {list(facts.og_urls[:1])}")


def check_external_anchors(root: Path, pages: list[PageFacts], errors: list[str]) -> None:
    allowed_live_urls = live_source_urls(live_manifest(root))
    allowed_newsletter_urls = newsletter_urls(root)
    for facts in pages:
        for href in facts.external_anchors:
            if (
                href not in allowed_live_urls
                and href.rstrip("/") not in allowed_live_urls
                and href not in allowed_newsletter_urls
                and href.rstrip("/") not in allowed_newsletter_urls
                and not vetted_anchor_host(href)
            ):
                errors.append(f"{facts.path.relative_to(root)} external anchor is not in live-sources.json: {href}")


def stale_references(paths: Sequence[Path], root: Path) -> list[str]:
    errors = []
    for path in paths:
        text = path.read_text(encoding="utf-8", errors="ignore")
        lower = text.lower()
        for pattern in OLD_THEME_PATTERNS:
            if pattern.lower() in lower:
                errors.append(f"{path.relative_to(root)} contains stale reference {pattern}")
        folded = text.casefold()
        for pattern, word in OBSOLETE_TEXT_PATTERNS.items():
            if word in folded and re.search(pattern, text, flags=re.IGNORECASE):
                errors.append(f"{path.relative_to(root)} contains obsolete public reference matching {pattern}")
    return errors


def check_stale_references(root: Path, errors: list[str]) -> None:
    errors.extend(map_batches(stale_references, generated_public_files(root), root))


# Public-by-construction phrases containing the bare word "workspace" that are
# real scientific terminology, not a leaked "Coda workspace" / "Superhuman Docs
# workspace" reference. Stripped before the bare-word scan below so they don't
# false-positive (2026-07-15: the /video/ page legitimately publishes a talk
# titled "The predictive global neuronal workspace..." — Global Workspace
# Theory, unrelated to the private docs workspace this check guards against).
_WORKSPACE_ALLOWLIST = (
    "global neuronal workspace",
    "global workspace",
    "neuronal workspace",
)


# These three existing public slugs are bookmarks. Scope the exception to
# the complete, exact href attributes in the Resources directory. Check
# the link labels, descriptions, all other attributes and hosts as usual.
_PUBLIC_PROJECT_HREFS = (
    'href="https://guide.activeinference.institute/active-inference-journal-workspace-236"',
    'href="https://guide.activeinference.institute/active-inference-ontology-workspace-234"',
    'href="https://guide.activeinference.institute/active-blockference-workspace-235"',
)


def coda_references(paths: Sequence[Path], root: Path) -> list[str]:
    errors = []
    for path in paths:
        if not path.exists():
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        lower = text.lower()
        if "https://coda.io" in lower or "http://coda.io" in lower:
            errors.append(f"{path.relative_to(root)} contains a direct Coda URL")
        if path.suffix == ".html":
            scrubbed = lower
            if path.parent.name == "resources" and path.name == "index.html":
                for href in _PUBLIC_PROJECT_HREFS:
                    scrubbed = scrubbed.replace(" " + href, "")
            for allowed in _WORKSPACE_ALLOWLIST:
                scrubbed = scrubbed.replace(allowed, "")
            if "coda.io" in scrubbed or "coda " in scrubbed or "workspace" in scrubbed:
                errors.append(f"{path.relative_to(root)} contains visible Coda/workspace wording")
    return errors


def check_no_public_coda_links(root: Path, errors: list[str]) -> None:
    public_paths = [
        *generated_html_files(root),
        root / "assets" / "css" / "styles.css",
        root / "assets" / "js" / "site.js",
        root / "robots.txt",
        root / "sitemap.xml",
        root / "README.md",
        root / "AGENTS.md",
    ]
    errors.extend(map_batches(coda_references, public_paths, root))


def check_template_external_urls(root: Path, errors: list[str]) -> None:
    build_text = (root / "src" / "build.mjs").read_text(encoding="utf-8")
    external_urls = [
        match.group(0)
        for match in re.finditer(r"https?://[^\"'`<>\s)]+", build_text)
        if not match.group(0).startswith(CANONICAL_BASE) and match.group(0) not in ALLOWED_TEMPLATE_EXTERNAL_URLS
    ]
    if external_urls:
        errors.append(f"src/build.mjs hardcodes external URLs instead of live-sources.json: {external_urls}")


def check_version(root: Path, errors: list[str]) -> None:
    version_path = root / "version.json"
    if not version_path.exists():
        errors.append("version.json is missing (run the build)")
        return
    try:
        version = json.loads(version_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        errors.append(f"version.json is not valid JSON: {exc}")
        return
    package = json.loads((root / "package.json").read_text(encoding="utf-8"))
    try:
        lock = json.loads((root / "package-lock.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        errors.append(f"package-lock.json cannot be read as JSON: {exc}")
    else:
        if not isinstance(lock, dict):
            errors.append("package-lock.json must contain an object")
        else:
            packages = lock.get("packages")
            root_package = packages.get("") if isinstance(packages, dict) else None
            root_version = root_package.get("version") if isinstance(root_package, dict) else None
            for field, actual in (("version", lock.get("version")), ('packages[""].version', root_version)):
                if actual != package.get("version"):
                    errors.append(
                        f"package-lock.json {field} {actual!r} does not match "
                        f"package.json version {package.get('version')!r}"
                    )
    if version.get("site_version") != package.get("version"):
        errors.append(
            f"version.json site_version {version.get('site_version')!r} does not match "
            f"package.json version {package.get('version')!r}"
        )
    citation_path = root / "CITATION.cff"
    if not citation_path.exists():
        errors.append("CITATION.cff is missing")
    else:
        citation_match = re.search(
            r'^version:\s*"?([^"\n]+)"?\s*$',
            citation_path.read_text(encoding="utf-8"),
            re.MULTILINE,
        )
        citation_version = citation_match.group(1).strip() if citation_match else None
        if citation_version != package.get("version"):
            errors.append(
                f"CITATION.cff version {citation_version!r} does not match "
                f"package.json version {package.get('version')!r}"
            )
    sitemap_route_count = (root / "sitemap.xml").read_text(encoding="utf-8").count("<loc>")
    if version.get("pages") != sitemap_route_count:
        errors.append(
            f"version.json pages {version.get('pages')!r} does not match sitemap route count "
            f"{sitemap_route_count}"
        )
    # A committed source edit without a rebuild leaves version.json's
    # provenance pointing at the old export. version.json and
    # data/export-manifest.json are written from the same SOURCE_FINGERPRINT
    # by the build, so they must agree (only compared when both fields exist —
    # an export without a fingerprint is not detectably stale).
    fingerprint = version.get("source_fingerprint")
    if version.get("website_source_fingerprint") != website_source_fingerprint(root):
        errors.append("version.json website_source_fingerprint is stale; rebuild after source or authored asset changes")
    manifest_path = root / "data" / "export-manifest.json"
    if fingerprint and manifest_path.exists():
        try:
            manifest_fingerprint = json.loads(manifest_path.read_text(encoding="utf-8")).get("source_fingerprint")
        except json.JSONDecodeError as exc:
            errors.append(f"data/export-manifest.json is not valid JSON: {exc}")
        else:
            if manifest_fingerprint and manifest_fingerprint != fingerprint:
                errors.append(
                    f"version.json source_fingerprint {fingerprint!r} does not match "
                    f"data/export-manifest.json source_fingerprint {manifest_fingerprint!r} — "
                    "stale build: re-run node src/build.mjs after the export changed"
                )

def check_i18n_catalogs(root: Path, errors: list[str]) -> None:
    """Every locale catalog must parse and carry at least one entry.

    The build's catalogFor() (src/i18n/index.mjs) deliberately swallows a
    corrupted catalog (`catch { catalog = {} }`) so the build keeps rendering
    instead of throwing — the cost is that a corrupted locale silently renders
    English. The build cannot be the detection point, so this arm is.
    """
    for locale in sorted(LOCALE_CODES):
        catalog_path = CONTENT_DIR / "i18n" / f"{locale}.json"
        if not catalog_path.exists():
            errors.append(
                f"src/content/i18n/{locale}.json is missing (locale {locale!r} is registered in src/i18n/locales.json)"
            )
            continue
        try:
            catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"src/content/i18n/{locale}.json is not valid JSON: {exc}")
            continue
        if not isinstance(catalog, dict) or len(catalog) < 1:
            errors.append(f"src/content/i18n/{locale}.json has no translation entries")


def check_instituteos_interface(root: Path, errors: list[str]) -> None:
    html_path = html_path_for_slug(root, "instituteos")
    if not html_path.exists():
        errors.append("instituteos/index.html is missing")
        return

    page_source = root / "src" / "content" / "pages" / "institute" / "instituteos.json"
    if not page_source.exists():
        errors.append("src/content/pages/institute/instituteos.json is missing")
        return

    html = html_path.read_text(encoding="utf-8")
    info = parse_html(html_path)
    required_ids = {
        "source-ownership",
        "export-boundary",
        "best-public-interfaces",
        "release-checks",
        "public-export-gate",
        "export-snapshot",
    }
    missing_ids = required_ids - info.ids
    if missing_ids:
        errors.append(f"instituteos/index.html missing interface ids {sorted(missing_ids)}")

    manifest = export_manifest(root)
    files = manifest.get("files", [])
    if not files:
        errors.append("data/export-manifest.json has no files for the InstituteOS interface")
        return

    if not manifest.get("gate_version"):
        errors.append("data/export-manifest.json missing gate_version")
    if not manifest.get("source_fingerprint"):
        errors.append("data/export-manifest.json missing source_fingerprint")
    if not manifest.get("generated_at"):
        errors.append("data/export-manifest.json missing generated_at")

    exported_records = sum(int(file.get("record_count", 0)) for file in files)
    # The English page uses locale-aware formatNumber via formatCount in
    # feature-sections.mjs, comma-grouping thousands (e.g. "1,009"). Match
    # either form so this check doesn't regress the moment total records cross
    # 1000 — it did exactly that on 2026-07-15 when the videos.json exporter
    # (694 records) pushed the total from 315 to 1009 records.
    grouped_records = f"{exported_records:,}"
    expected_totals = (
        f"{len(files)} artifacts, {exported_records} manifest records",
        f"{len(files)} artifacts, {grouped_records} manifest records",
    )
    if not any(expected in html for expected in expected_totals):
        errors.append("instituteos/index.html does not surface export manifest artifact and record totals")
    if f"Gate version {manifest.get('gate_version')}" not in html:
        errors.append("instituteos/index.html does not surface the export gate version")
    if f"source fingerprint {manifest.get('source_fingerprint')}" not in html:
        errors.append("instituteos/index.html does not surface the export source fingerprint")

    # Beyond checking the page surfaces each artifact, verify the manifest
    # describes the bytes actually committed: every entry targeting the
    # content/data trees must exist on disk with a matching SHA-256 and (for
    # JSON payloads carrying a top-level "records" array) a matching
    # record_count. Newsletter image assets under assets/ are verified by
    # existence alone — the sync gate owns their byte-level contract.
    for file in files:
        name = str(file.get("name", ""))
        output_path = str(file.get("output_path", ""))
        record_count = int(file.get("record_count", 0))
        if name not in html:
            errors.append(f"instituteos/index.html missing manifest artifact name {name}")
        if output_path not in html:
            errors.append(f"instituteos/index.html missing manifest artifact path {output_path}")
        if f"{record_count:,} records" not in html and f"{record_count} records" not in html:
            errors.append(f"instituteos/index.html missing manifest record count for {name}")
        sha256 = str(file.get("sha256", ""))
        if not sha256:
            errors.append(f"data/export-manifest.json missing SHA-256 for {name}")
        elif sha256[:12] not in html:
            errors.append(f"instituteos/index.html missing artifact SHA-256 prefix for {name}")
        if not (output_path.startswith("src/content/") or output_path.startswith("data/")):
            continue
        target = root / output_path
        if not target.is_file():
            errors.append(f"export manifest entry {name} points at missing output {output_path}")
            continue
        actual_sha = hashlib.sha256(target.read_bytes()).hexdigest()
        if actual_sha != sha256:
            errors.append(
                f"export manifest entry {name} sha256 mismatch for {output_path}: "
                f"manifest {sha256[:12]}, actual {actual_sha[:12]} — re-run the export"
            )
        if output_path.endswith(".json"):
            try:
                payload = load_json(target)
            except json.JSONDecodeError as exc:
                errors.append(f"export manifest entry {name} points at invalid JSON {output_path}: {exc}")
                continue
            if isinstance(payload, dict) and isinstance(payload.get("records"), list):
                if len(payload["records"]) != record_count:
                    errors.append(
                        f"export manifest entry {name} record_count {record_count} does not match "
                        f"{len(payload['records'])} records in {output_path}"
                    )

    index_html = (root / "index.html").read_text(encoding="utf-8")
    data = instituteos_data(root)
    # Must match knowledgeRowTotal() in src/lib/instituteos.mjs: the home-page
    # gate metric advertises how many rows /knowledge/ actually renders, so the
    # two move together when a table is added or retired.
    open_map_rows = (
        len(data["projects"].get("records", []))
        + len(data["ideas"].get("records", []))
        + len(data["ontology"].get("edges", []))
        + len(data["entities"].get("people", []))
        + publication_row_count(data)
        + len(data["policies"].get("records", []))
        + len(data["programs"].get("records", []))
        + len(data["citations"].get("records", []))
    )
    required_home_snippets = {
        'href="learning/"',
        'href="calendar/"',
        'href="projects/"',
        'href="programs/internship/"',
        'href="programs/fellowship/#application-requirements"',
        'href="projects/symposium/"',
        'href="instituteos/"',
    }
    for snippet in required_home_snippets:
        if snippet not in index_html:
            errors.append(f"index.html missing InstituteOS interface homepage snippet {snippet!r}")


def check_ecosystem_topic_pages(root: Path, errors: list[str]) -> None:
    """Every ecosystem topic in the data must be a page, linked from every index.

    The topic set is derived the same way the build derives it — the union, by
    slug, of the ``domains-of-application`` narratives and the domains that carry
    mapped projects. Nothing here is hardcoded, so a topic added to (or dropped
    from) the backend moves this check with it instead of against it.
    """
    data = instituteos_data(root)
    slugs: dict[str, str] = {}
    for entry in data.get("narratives_public", {}).get("narratives", []):
        if entry.get("section") == "domains-of-application" and entry.get("target_page") == "ecosystem":
            title = entry.get("title") or ""
            if slugify_anchor(title):
                slugs[slugify_anchor(title)] = title
    for domain in data.get("domain_projects", {}).get("domains", []):
        if domain.get("projects") and domain.get("slug"):
            slugs.setdefault(domain["slug"], domain.get("domain", domain["slug"]))
    if not slugs:
        errors.append("no ecosystem topics found in the backend data")
        return

    index_pages = {
        "ecosystem": html_path_for_slug(root, "ecosystem"),
        "sitemap": html_path_for_slug(root, "sitemap"),
        "directory": html_path_for_slug(root, "directory"),
    }
    for name, path in index_pages.items():
        if not path.exists():
            errors.append(f"{name}/index.html is missing")
            return
    html_by_index = {name: path.read_text(encoding="utf-8") for name, path in index_pages.items()}

    for slug, title in sorted(slugs.items()):
        topic_slug = f"ecosystem/{slug}"
        if not html_path_for_slug(root, topic_slug).exists():
            errors.append(f"ecosystem topic {title!r} has no page at /{topic_slug}/")
            continue
        for name, html in html_by_index.items():
            href = href_for_slug(topic_slug, url_dir_for_slug(name))
            if f'href="{href}"' not in html:
                errors.append(f"{name}/index.html does not link ecosystem topic {title!r} ({href})")

    # A narrative that owns a topic page must not also be dumped inline on the
    # overview, or the same prose ships twice under two different URLs.
    for slug, title in sorted(slugs.items()):
        anchor_id = f'id="narrative-domains-of-application-{slug}"'
        if anchor_id in html_by_index["ecosystem"]:
            errors.append(f"ecosystem/index.html still inlines the {title!r} narrative that owns /ecosystem/{slug}/")


def check_fellowship_page(root: Path, errors: list[str]) -> None:
    """The fellowship page must render exactly the current fellows, and only those.

    Guards both directions: a fellow published in the roster but missing from the
    page is a silent omission, and a fellow the roster marks ``past`` appearing on
    the page is a false public claim about a named person.
    """
    fellows = instituteos_data(root).get("fellows", {}).get("fellows", [])
    if not fellows:
        errors.append("fellows.json carries no fellows — the roster export is empty")
        return
    html_path = html_path_for_slug(root, "fellowship")
    if not html_path.exists():
        errors.append("programs/fellowship/index.html is missing")
        return
    html = html_path.read_text(encoding="utf-8")
    current = [fellow for fellow in fellows if fellow.get("status") == "current"]
    if not current:
        errors.append("fellows.json carries no current fellows")
    for fellow in current:
        if escape(fellow["name"]) not in html:
            errors.append(f"fellowship page does not render current fellow {fellow['name']!r}")
    for fellow in fellows:
        if fellow.get("status") != "current" and escape(fellow["name"]) in html:
            errors.append(f"fellowship page renders {fellow['name']!r}, who the roster marks as {fellow.get('status')!r}")
    if 'id="current-fellows"' not in html:
        errors.append("fellowship page is missing the current-fellows table section")


def check_site_contract(root: Path) -> int:
    errors: list[str] = []
    pages = map_batches(read_page_facts, generated_html_files(root), root)
    check_version(root, errors)
    check_i18n_catalogs(root, errors)
    check_no_obsolete_public_artifacts(root, errors)
    check_content_model(root, errors)
    check_curated_pages(root, errors)
    check_resource_directory(root, errors)
    check_knowledge_page(root, errors)
    check_directory_page(root, pages, errors)
    check_ecosystem_topic_pages(root, errors)
    check_fellowship_page(root, errors)
    check_instituteos_interface(root, errors)
    check_navigation(root, errors)
    check_design_system_contract(root, pages, errors)
    check_canonical_outputs(root, pages, errors)
    check_external_anchors(root, pages, errors)
    check_stale_references(root, errors)
    check_no_public_coda_links(root, errors)
    check_template_external_urls(root, errors)

    if errors:
        print("Site contract check failed:", file=sys.stderr)
        for error in errors:
            print(f"- {error}", file=sys.stderr)
        return 1

    print(
        "Site contract passed: Open Source Map, audience pathways, resource views, official shortlinks, repositories, verified links, canonical URLs, and dark/red theme."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(check_site_contract(PROJECT_ROOT))
