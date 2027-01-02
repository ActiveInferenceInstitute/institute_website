#!/usr/bin/env python3
"""Sync public-safe InstituteOS registry slices into the website content tree."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator, Any

from check_export_manifest import check_export_manifest
from check_live_sources import approved_url_replacements
from public_privacy import PHONE_RE, private_key


PROJECT_ROOT = Path(__file__).resolve().parents[1]


def _resolve_instituteos_root() -> Path:
    """Locate the InstituteOS source checkout that provides public-safe data.

    Honor explicit selection, then inspect ancestors and a standalone sibling.
    Validate the registry directory rather than assuming an embedding depth.
    """
    env = os.environ.get("INSTITUTEOS_ROOT")
    if env is not None:
        return Path(env)
    for candidate in (*PROJECT_ROOT.parents, PROJECT_ROOT.parent / "instituteos"):
        if (candidate / "library" / "registries").is_dir():
            return candidate
    return PROJECT_ROOT.parent / "instituteos"


# The InstituteOS source checkout that provides public-safe concept-graph data.
DEFAULT_INSTITUTEOS_ROOT = _resolve_instituteos_root()
CONTENT_OUT = PROJECT_ROOT / "src" / "content" / "instituteos"
ASSET_OUT = PROJECT_ROOT / "assets" / "img" / "instituteos"
BRAND_ASSETS = {
    "ActInferServe.png": {
        "id": "act-infer-serve-light",
        "alt": "Active Inference Institute Act Infer Serve mark",
        "theme": "light",
    },
    "Dark_ActInfServe.png": {
        "id": "act-infer-serve-dark",
        "alt": "Active Inference Institute Act Infer Serve dark mark",
        "theme": "dark",
    },
}
REQUIRED_PUBLIC_JSON_FILES = (
    "projects.json",
    "ideas.json",
    "ontology.json",
    "entities.json",
    "fellows.json",
    "sab_cohorts.json",
    "policies.json",
    "assets.json",
)
PRIVATE_KEYS = {
    "contacts",
    "interactions",
    "address",
    "notes",
    "email",
    "phone",
    "slack",
    "discord",
    "linkedin",
    "primary_contact",
}
# Strict-union forbidden substrings. ``/users/`` (an absolute local path) was
# previously only caught by the in-repo graph gate; it is added here so the
# public sync gate matches the unified PublicGate's substring set.
FORBIDDEN_SUBSTRINGS = (
    "coda.io",
    "docs.superhuman.com",
    "/users/",
    "workspace",
    "source atlas",
    "source manifest",
    "aii.pdf",
)
# Generic email-address pattern. The historical sync gate relied solely on the
# ``"email"`` key scan; this catches an address that leaks into any *value*.
EMAIL_RE = re.compile(r"[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}", re.IGNORECASE)

# Producer-2 slices: pre-sanitized public graph/narrative files emitted by a
# separate private InstituteOS export (NOT by this script). They ship into HTML
# and were previously validated by no in-repo gate. We re-validate them here as
# defense-in-depth, but with a *prose-tuned* gate: structured-registry tokens
# (``slack``/``discord``/``linkedin`` as social-platform node labels, the common
# English word ``workspace``) legitimately appear in public narrative prose and
# graph node labels, so reusing the strict registry gate would turn this check
# red on shippable content. We keep the unambiguous leak markers and add a phone
# pattern, per the public-projection contract (see GATING.md).
PRODUCER2_PUBLIC_JSON_FILES = (
    "governance_graph.json",
    "ontology_graph.json",
    "tech_tree_graph.json",
    "domain_projects.json",
    "narratives_public.json",
    "communications_public.json",
    "newsletter.json",
    # Also consumed by the build (src/data.mjs) and emitted by the private
    # website_export exporters — validated with the same producer-2 gate.
    "programs.json",
    "citations.json",
    "calendar.json",
    "videos.json",
)
# Private structural keys that are unambiguously private even in prose payloads.
# Drops slack/discord/linkedin (valid public node labels); email/phone are caught
# by regex below regardless of key name.
PROSE_PRIVATE_KEYS = {
    "email",
    "phone",
    "contacts",
    "interactions",
    "address",
    "notes",
    "primary_contact",
}
# Genuine leak markers only. Drops ``workspace`` (common English word) from the
# strict set; keeps resolved-Coda, absolute-path, and internal-artifact markers.
PROSE_FORBIDDEN_SUBSTRINGS = tuple(
    s for s in FORBIDDEN_SUBSTRINGS if s != "workspace"
)



@dataclass(frozen=True)
class SyncResult:
    path: Path
    content: str | bytes
    binary: bool = False


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def dump_json(data: Any) -> str:
    return json.dumps(data, indent=2, ensure_ascii=False, sort_keys=True) + "\n"


def normalize_text(value: str | None) -> str:
    return " ".join(str(value or "").split())


def public_tags(entity: dict[str, Any]) -> list[str]:
    """Return plain category tags; namespaced tags are private structured metadata.

    InstituteOS stores private roster facts as namespaced tags, such as
    ``crm-tag:<CRM cohort tag>`` and ``sab-status:<status>``. Any tag containing a
    colon is withheld, so a new private namespace fails closed instead of leaking.
    """
    return [
        public_text(tag)
        for tag in entity.get("tags", [])
        if isinstance(tag, str) and ":" not in tag and public_text(tag)
    ]


def public_text(value: str | None) -> str:
    text = normalize_text(value)
    replacements = {
        "global workspace": "global cognitive access",
        "Global Workspace": "Global Cognitive Access",
        "global-workspace": "global-access",
        "workspace": "shared space",
        "Workspace": "Shared Space",
        "PDF": "document",
    }
    for old, new in replacements.items():
        text = text.replace(old, new)
    return text


def title_case_token(value: str) -> str:
    return public_text(value.replace("_", " ").replace("-", " ")).title()


def related_slugs_for_node(node_type: str, tags: list[str]) -> list[str]:
    tag_set = set(tags)
    if node_type in {"method", "tool"} or {"implementation", "julia", "python"} & tag_set:
        return ["active-inference", "learning", "projects"]
    if node_type in {"value", "organization", "person"}:
        return ["about", "ecosystem"]
    return ["active-inference", "learning", "ecosystem"]


def live_source_urls() -> dict[str, str]:
    """URL for every registered live source, keyed by source id.

    `repositories.json` carries no inline URLs — every external link resolves
    through `live-sources.json` by `sourceId`/`docsSourceId`, matching how
    `social.json`, `official-pages.json`, and `resources.json` resolve links.
    """
    live = load_json(PROJECT_ROOT / "src" / "content" / "live-sources.json")
    return {
        source["id"]: source.get("url", "")
        for source in live.get("sources", []) if source.get("id") and source.get("ok") is True
    }


def sanitize_projects(repositories_data: dict[str, Any]) -> dict[str, Any]:
    projects = []
    source_urls = live_source_urls()
    for repo in repositories_data.get("repositories", []):
        if repo.get("promoted") is False:
            continue
        projects.append(
            {
                "id": repo.get("sourceId", repo.get("name")),
                "title": public_text(repo.get("name")),
                "fullName": public_text(repo.get("fullName")),
                "sourceId": repo.get("sourceId"),
                "url": source_urls.get(repo.get("sourceId") or ""),
                "category": repo.get("category", "projects"),
                "audience": repo.get("audience", "developer"),
                "projectFamily": repo.get("projectFamily") or title_case_token(repo.get("category", "projects")),
                "repoType": repo.get("repoType") or "Open source repository",
                "language": repo.get("language") or "Unspecified",
                "stars": int(repo.get("stars") or 0),
                "updatedAt": repo.get("updatedAt") or "",
                "docsUrl": source_urls.get(repo.get("docsSourceId") or "", "") if repo.get("docsSourceId") else "",
                "docsSourceId": repo.get("docsSourceId") or "",
                "summary": public_text(repo.get("summary") or repo.get("description")),
                "tags": [public_text(tag) for tag in repo.get("tags", []) if public_text(tag)],
                "relatedSlugs": repo.get("relatedSlugs", ["projects"]),
            }
        )
    projects.sort(key=lambda item: (-item["stars"], item["title"].lower()))
    return {
        "description": "Public open-source project rows derived from ActiveInferenceInstitute repositories.",
        "source": "src/content/repositories.json",
        "records": projects,
    }


def sanitize_ideas(tech_tree_data: dict[str, Any]) -> dict[str, Any]:
    by_id: dict[str, dict[str, Any]] = {}
    for tree in tech_tree_data.get("tech_trees", []):
        for node in tree.get("nodes", []):
            node_id = node.get("id")
            if not node_id:
                continue
            tags = [public_text(tag) for tag in node.get("tags", []) if public_text(tag)]
            current = by_id.setdefault(
                node_id,
                {
                    "id": node_id,
                    "label": public_text(node.get("label")),
                    "nodeType": node.get("node_type", "concept"),
                    "maturity": title_case_token(node.get("maturity", "emerging")),
                    "summary": public_text(node.get("description")),
                    "tags": [],
                    "trees": [],
                    "relatedSlugs": related_slugs_for_node(node.get("node_type", "concept"), tags),
                },
            )
            current["tags"] = sorted(set(current["tags"]) | set(tags))
            current["trees"] = sorted(set(current["trees"]) | {tree.get("title", tree.get("id", ""))})
    ideas = sorted(by_id.values(), key=lambda item: (item["nodeType"], item["label"]))
    return {
        "description": "Deduplicated public concept, method, tool, value, and publication rows from InstituteOS tech trees.",
        "source": "instituteos/library/registries/tech_trees.json",
        "records": ideas,
    }


def sanitize_ontology(tech_tree_data: dict[str, Any]) -> dict[str, Any]:
    trees = []
    edges = []
    for tree in tech_tree_data.get("tech_trees", []):
        node_by_id = {node.get("id"): node for node in tree.get("nodes", [])}
        trees.append(
            {
                "id": tree.get("id"),
                "title": public_text(tree.get("title")),
                "domain": title_case_token(tree.get("domain", "")),
                "status": title_case_token(tree.get("status", "")),
                "summary": public_text(tree.get("description")),
                "nodeCount": len(tree.get("nodes", [])),
                "edgeCount": len(tree.get("edges", [])),
                "linkedProjectCount": len(tree.get("linked_projects", [])),
            }
        )
        for edge in tree.get("edges", []):
            source = node_by_id.get(edge.get("source_id"), {})
            target = node_by_id.get(edge.get("target_id"), {})
            edges.append(
                {
                    "id": edge.get("id"),
                    "treeId": tree.get("id"),
                    "treeTitle": public_text(tree.get("title")),
                    "sourceId": edge.get("source_id"),
                    "sourceLabel": public_text(source.get("label", edge.get("source_id"))),
                    "relationship": public_text(edge.get("label")) or title_case_token(edge.get("edge_type", "")),
                    "edgeType": edge.get("edge_type", ""),
                    "targetId": edge.get("target_id"),
                    "targetLabel": public_text(target.get("label", edge.get("target_id"))),
                    "sourceMaturity": title_case_token(source.get("maturity", "")),
                    "targetMaturity": title_case_token(target.get("maturity", "")),
                }
            )
    trees.sort(key=lambda item: item["title"])
    edges.sort(key=lambda item: (item["treeTitle"], item["sourceLabel"], item["targetLabel"]))
    return {
        "description": "Public-safe ontology tree and relationship rows derived from InstituteOS tech trees.",
        "source": "instituteos/library/registries/tech_trees.json",
        "trees": trees,
        "edges": edges,
    }


def record_public_unsafe_reason(record: dict[str, Any]) -> str | None:
    """Return why a record would trip validate_public_payload, or None if safe.

    Mirrors validate_public_payload's checks without raising. Used to drop the
    rare entity whose own public identity collides with a private-channel token —
    e.g. a technology-provider organization literally named "Discord" — so the
    surviving payload passes the shared public-safety gate untouched. The
    returned reason is printed to stderr at each drop site so dropped records
    are visible in the write/check path instead of silently vanishing.
    """
    serialized = json.dumps(record, ensure_ascii=False).lower()
    for key in _iter_json_keys(record):
        if private_key(key, PRIVATE_KEYS):
            return "blocked private key variant"
    for blocked in PRIVATE_KEYS:
        if f'"{blocked}"' in serialized:
            return f"blocked private key {blocked!r}"
    for blocked in FORBIDDEN_SUBSTRINGS:
        if blocked in serialized:
            return f"blocked public term {blocked!r}"
    if EMAIL_RE.search(serialized):
        return "blocked email address"
    if PHONE_RE.search(serialized):
        return "blocked phone-like number"
    return None


def sanitize_fellows(
    entities_data: dict[str, Any], projects_data: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Project Research Fellow appointments into the public fellows roster.

    Fellows are a **published program roster**, not a CRM slice: the Institute
    publishes name, appointment, start, ORCID, project focus, and the fellow's own
    research description at ``fellows.activeinference.institute``. Only that
    projection crosses the boundary here — never the person's title, internal
    roles, org, tags, contacts, or policy links. That is why this runs beside
    :func:`sanitize_entities` rather than inside it: the ``roster-import`` CRM gate
    that withholds directory contacts from the governance tables must stay exactly
    as strict as it is, and a published fellowship is not a governance role.

    An explicitly linked project is resolved by ID within the project registry.
    Only the page slug of a public project owned by the fellow may cross the
    boundary. Records without a project reference continue to show their focus
    as text.

    Sort order is start date (newest appointment first), then name, so the roster
    is deterministic across runs.
    """
    projects = (projects_data or {}).get("projects", [])
    fellows = []
    for entity in entities_data.get("entities", []):
        if entity.get("entity_type") != "person" or entity.get("role_placeholder"):
            continue
        fellowship = entity.get("fellowship")
        if not isinstance(fellowship, dict):
            continue
        record = {
            "id": entity.get("id"),
            "name": public_text(entity.get("name")),
            "position": public_text(fellowship.get("position")) or "Research Fellow",
            "start": public_text(fellowship.get("start")),
            "status": public_text(fellowship.get("status")) or "current",
            "orcid": public_text(fellowship.get("orcid")),
            "focus": public_text(fellowship.get("focus")),
            "overview": public_text(fellowship.get("overview")),
        }
        if "project_id" in fellowship:
            project_id = fellowship["project_id"]
            matches = [project for project in projects if project.get("id") == project_id]
            if not isinstance(project_id, str) or not project_id or len(matches) != 1:
                raise ValueError(f"fellowship {record['id']!r} must reference one registered project")
            (project,) = matches
            slug = project.get("website_slug")
            if (
                project.get("visibility") != "public"
                or project.get("owner_entity_id") != record["id"]
                or not isinstance(slug, str)
                or re.fullmatch(r"project-[a-z0-9]+(?:-[a-z0-9]+)*", slug) is None
            ):
                raise ValueError(f"fellowship {record['id']!r} needs a public project page owned by the fellow")
            record["projectSlug"] = slug
        if (reason := record_public_unsafe_reason(record)) is None:
            fellows.append(record)
        else:
            print(
                f"warning: dropped fellow record {record.get('id')!r} "
                f"({record.get('name')!r}): {reason}",
                file=sys.stderr,
            )

    def start_key(item: dict[str, Any]) -> tuple[int, int]:
        month, _, year = (item.get("start") or "").partition("/")
        try:
            return (-int(year), -int(month))
        except ValueError:
            return (0, 0)

    fellows.sort(key=lambda item: (start_key(item), item["name"].lower()))
    return {
        "description": "Public Research Fellows roster derived from InstituteOS entity fellowship records.",
        "source": "instituteos/library/registries/entities.json",
        "fellows": fellows,
    }


def sanitize_sab_cohorts(cohorts_data: dict[str, Any]) -> dict[str, Any]:
    """Project past Scientific Advisory Board cohorts into the public roster.

    A cohort roster is published material, not a CRM slice: the Institute lists
    each past cohort, with each member's own public page, on its public SAB
    roster. Only the published shape crosses -- name, that one public URL, and
    the entity id when the member is on record, which lets the rendered roster
    link a past member to their public directory entry. No contact of any other
    kind, and no membership claim about the CURRENT cohort: the dated articles
    establish the annual appointments, and directory roles only select the
    profiles shown beside them.

    Cohorts and members arrive already ordered (newest year first, members by
    name) and that order is preserved so the rendered page is deterministic.
    """
    live = load_json(PROJECT_ROOT / "src" / "content" / "live-sources.json")
    public_urls = approved_url_replacements(live.get("sources", []))
    cohorts = []
    for cohort in cohorts_data.get("cohorts", []):
        year = cohort.get("year")
        if not isinstance(year, int):
            continue
        members = []
        for member in cohort.get("members", []):
            url = member.get("url") or ""
            url = public_urls.get(url, "")
            record = {
                "name": public_text(member.get("name")),
                "url": url,
                "entityId": public_text(member.get("entityId")),
            }
            if not record["name"]:
                continue
            reason = record_public_unsafe_reason(record)
            if reason is not None:
                print(
                    f"warning: dropped SAB cohort member {record['name']!r} "
                    f"(entity {record['entityId']!r}): {reason}",
                    file=sys.stderr,
                )
                continue
            members.append(record)
        if members:
            cohorts.append({"year": year, "members": members})
    return {
        "description": (
            "Public past Scientific Advisory Board cohorts. Directory roles select current "
            "profiles; the dated articles establish the annual appointments. The current "
            "cohort is not listed here -- it is derived from the Scientific Advisory Board "
            "institute role on the public entity records."
        ),
        "source": "instituteos/library/registries/sab_cohorts.json",
        "cohorts": cohorts,
    }


def sanitize_entities(entities_data: dict[str, Any]) -> dict[str, Any]:
    people = []
    organizations = []
    entities = entities_data.get("entities", [])
    excluded_people = {"alexander-vyatkin"}
    board_role = "Board of Directors"
    # These two public Board appointments use the existing directory anchors.
    # Only the explicitly approved display name and Board role cross the boundary.
    board_appointments = {
        "alianna-j-maren": ("alianna-maren", "Alianna Maren", "Alianna J. Maren"),
        "edward-ober": ("ed-ober", "Ed Ober", "Edward Ober"),
    }
    # A Director whose only record is a private roster import has no public anchor to
    # reuse. The approved card holds the name, the Board role and one registered link.
    # Every other field of the record stays private.
    board_cards = {
        "pablo-fernandez-maquieira": ("Pablo Fernandez-Maquieira", "https://numen.games/en/"),
    }

    def public_website(entity: dict[str, Any]) -> str:
        """Return the person's own public web presence, or "".

        Contacts are private as a class -- emails and phone numbers must never
        cross into the public tree -- but a WEBSITE-typed contact is a different
        kind of value: it is the professional page the person publishes about
        themselves, and the Institute already lists these next to member names
        on its public Scientific Advisory Board doc. Only absolute http(s) URLs
        are published, so a bare host ("example.com") that would render as a
        broken relative link is dropped rather than emitted.
        """
        for contact in entity.get("contacts", []) or []:
            if contact.get("method") != "website":
                continue
            # URL values bypass public_text(): that helper rewrites benign
            # substrings such as "workspace"/"PDF" inside legitimate URLs and
            # would launder a private URL before the public-safety gate sees
            # it. Only the http(s) scheme is checked here instead.
            value = contact.get("value") or ""
            if value.startswith("http://") or value.startswith("https://"):
                return value
        return ""

    def current_membership_roles(roles: object) -> list[str]:
        """Project a validated current-position list into stable public labels."""
        if roles is None:
            return []
        if not isinstance(roles, list) or any(not isinstance(role, str) for role in roles):
            raise ValueError("institute_roles must be a list of strings or null")
        labels = {
            "Board of Directors": "Board of Directors",
            "Scientific Advisory Board": "SAB membership",
            "Fellow": "Fellow",
            "Officer": "Officer",
            "Intern": "Intern",
            "Member": "Member",
            "Partner": "Partner",
            "Registered Agent": "Registered Agent",
        }
        normalized = []
        for role in roles:
            public_role = labels.get(role)
            if public_role and public_role not in normalized:
                normalized.append(public_role)
        return normalized

    def serves_on_board(entity: dict[str, Any], display_name: str) -> bool:
        """Confirm that a private roster record still is this named, current Director."""
        return (entity.get("entity_type") == "person" and entity.get("name") == display_name
                and entity.get("active") is True and not entity.get("role_placeholder")
                and "roster-import" in (entity.get("tags") or [])
                and board_role in current_membership_roles(entity.get("institute_roles")))

    approved_board_names = {}
    for entity in entities:
        entity_id = entity.get("id")
        if entity_id in board_cards and serves_on_board(entity, board_cards[entity_id][0]):
            name, website = board_cards[entity_id]
            people.append({
                "id": entity_id,
                "name": name,
                "title": "Board Member",
                "roles": [board_role],
                "website": website,
                "orgId": "active-inference-institute",
                "active": True,
                "tags": [],
                "policyRoles": [],
            })
        appointment = board_appointments.get(entity_id)
        if appointment is None:
            continue
        public_id, previous_name, display_name = appointment
        if serves_on_board(entity, display_name):
            approved_board_names[public_id] = (previous_name, display_name)

    for entity in entities:
        entity_type = entity.get("entity_type")
        # Public-release gate: contacts imported from the private CRM roster
        # (tagged "roster-import") remain excluded as public entity records.
        if "roster-import" in (entity.get("tags") or []):
            continue
        # Public-release gate: generic RACI role-slots (e.g. "Compliance Officer",
        # "Board Secretary") are not named individuals — publishing them alongside
        # real officers falsely implies staff literally titled "Vice President"
        # distinct from the Institute's actual named officers. Withhold entirely.
        if entity.get("role_placeholder"):
            continue
        if entity_type == "person":
            if entity.get("id") in excluded_people:
                continue
            policy_roles = [
                {
                    "policyId": link.get("policy_id"),
                    "role": public_text(link.get("role")),
                }
                for link in entity.get("policy_links", [])
            ]
            entity_id = entity.get("id")
            name = public_text(entity.get("name"))
            roles = current_membership_roles(entity.get("institute_roles"))
            board_name = approved_board_names.get(entity_id)
            if board_name and name in board_name:
                name = board_name[1]
                if board_role not in roles:
                    roles.append(board_role)
            if entity_id == "bleu-knight" and name == "Virginia Bleu Knight" and board_role in roles:
                name = "V. Bleu Knight"
            record = {
                "id": entity_id,
                "name": name,
                "title": public_text(entity.get("title")),
                "roles": roles,
                "website": public_website(entity),
                "orgId": entity.get("org_id"),
                "active": entity.get("active"),
                "tags": public_tags(entity),
                "policyRoles": policy_roles,
            }
            if (reason := record_public_unsafe_reason(record)) is None:
                people.append(record)
            else:
                print(
                    f"warning: dropped person record {record.get('id')!r} "
                    f"({record.get('name')!r}): {reason}",
                    file=sys.stderr,
                )
        elif entity_type == "organization":
            record = {
                "id": entity.get("id"),
                "name": public_text(entity.get("name")),
                "type": public_text(entity.get("type")),
                "description": public_text(entity.get("description")),
                "url": entity.get("url"),
                "tags": public_tags(entity),
                "memberIds": [member_id for member_id in entity.get("people", []) if member_id not in excluded_people],
                "parentId": entity.get("parent_id"),
                "ecosystem": bool(entity.get("ecosystem", False)),
            }
            if (reason := record_public_unsafe_reason(record)) is None:
                organizations.append(record)
            else:
                print(
                    f"warning: dropped organization record {record.get('id')!r} "
                    f"({record.get('name')!r}): {reason}",
                    file=sys.stderr,
                )
    people.sort(key=lambda item: item["name"].lower())
    organizations.sort(key=lambda item: item["name"].lower())
    return {
        "description": "Public-safe people and organizations derived from InstituteOS entities.",
        "source": "instituteos/library/registries/entities.json",
        "people": people,
        "organizations": organizations,
    }


# NOTE (2026-07-05): a `sanitize_processes()` generator used to publish process
# records (including full step-by-step workflow descriptions, e.g. board
# review/sign-off sequences) to `processes.json` on the public site. Confirmed
# with the Institute that process/workflow mechanics are backend governance
# detail that must NOT be published, even in summarized form -- unlike entity/
# role NAMES ("Board of Directors", "Scientific Advisory Board"), which are
# fine. `processes.json` is no longer produced; see GATING.md.


# NOTE (2026-07-14): a `sanitize_communications()` generator used to publish
# `communications.json` alongside the producer-2 `communications_public.json`.
# Audit confirmed `communications.json` had zero consumers -- `src/data.mjs`
# only ever loads `communications_public.json` (the producer-2 file emitted by
# the private InstituteOS export) for the actual communications page render.
# The two files' record sets were kept byte-identical by convention, but
# nothing cross-checked that, and the producer-1 sanitizer/validation work was
# pure overhead with no effect on the rendered site. `communications_public.json`
# is now the sole, authoritative source for this domain; `communications.json`
# is no longer produced. See GATING.md.


def sanitize_policies(policies_data: dict[str, Any]) -> dict[str, Any]:
    records = []
    for policy in policies_data.get("policies", []):
        # Public-release gate: only policies marked visibility="public" sync to the
        # website knowledge page; all others (default "internal") are withheld.
        if (policy.get("visibility") or "internal") != "public":
            continue
        current_version = ""
        for version in policy.get("versions", []):
            if version.get("is_current") is True:
                current_version = version.get("version") or ""
                break
        records.append(
            {
                "id": policy.get("id"),
                "title": public_text(policy.get("title")),
                "category": public_text(policy.get("category")),
                "description": public_text(policy.get("description")),
                "status": public_text(policy.get("status")),
                "tags": [public_text(tag) for tag in policy.get("tags", []) if public_text(tag)],
                "currentVersion": current_version,
            }
        )
    records.sort(key=lambda item: (item["category"].lower(), item["title"].lower()))
    return {
        "description": "Public-safe policy registry rows derived from InstituteOS policies.",
        "source": "instituteos/library/registries/policies.json",
        "records": records,
    }


# Event URLs are kept only when their host is on this public allowlist. Anything
# else (Coda canvases, Drive docs, internal links) is dropped so the public
# NOTE: calendar.json is NOT produced here. It used to be written by BOTH this
# sync and the InstituteOS-side CalendarExporter, from the same registry, so the
# file's content depended on which producer ran last — a latent conflict that
# surfaced as a spurious "stale calendar.json" whenever the two ran out of order.
# The InstituteOS exporter owns it: that path is manifest-tracked and gated by
# validate_public_prose_payload. See data/export-manifest.json.




def build_asset_records(instituteos_root: Path) -> tuple[dict[str, Any], list[SyncResult]]:
    records = []
    writes: list[SyncResult] = []
    for filename, meta in BRAND_ASSETS.items():
        source = instituteos_root / "library" / "assets" / filename
        if not source.exists():
            raise FileNotFoundError(f"required brand asset missing: {source}")
        target = ASSET_OUT / filename
        records.append(
            {
                "id": meta["id"],
                "filename": filename,
                "path": f"assets/img/instituteos/{filename}",
                "alt": meta["alt"],
                "theme": meta["theme"],
                "source": f"instituteos/library/assets/{filename}",
            }
        )
        writes.append(SyncResult(target, source.read_bytes(), binary=True))
    return (
        {
            "description": "Brand-only assets copied from InstituteOS for the public website.",
            "source": "instituteos/library/assets",
            "records": records,
        },
        writes,
    )


def validate_public_payload(data: Any, path: str) -> None:
    for key in _iter_json_keys(data):
        if private_key(key, PRIVATE_KEYS):
            raise ValueError(f"{path} contains a blocked private key variant")
    serialized = json.dumps(data, ensure_ascii=False).lower()
    for blocked in PRIVATE_KEYS:
        if f'"{blocked}"' in serialized:
            raise ValueError(f"{path} contains blocked private key {blocked!r}")
    for blocked in FORBIDDEN_SUBSTRINGS:
        if blocked in serialized:
            raise ValueError(f"{path} contains blocked public term {blocked!r}")
    found_emails = sorted(set(EMAIL_RE.findall(serialized)))
    if found_emails:
        raise ValueError(f"{path} contains blocked email address(es) {found_emails!r}")
    found_phones = sorted(set(PHONE_RE.findall(serialized)))
    if found_phones:
        raise ValueError(f"{path} contains blocked phone-like number(s) {found_phones!r}")


def _iter_json_keys(data: Any) -> "Iterator[str]":
    """Yield every object key in a nested JSON structure (values excluded)."""
    if isinstance(data, dict):
        for key, value in data.items():
            yield key
            yield from _iter_json_keys(value)
    elif isinstance(data, list):
        for item in data:
            yield from _iter_json_keys(item)


def validate_public_prose_payload(data: Any, path: str) -> None:
    """Prose-tuned public-safety gate for producer-2 graph/narrative slices.

    Blocks the same unambiguous leak markers as ``validate_public_payload``
    (resolved Coda destinations, absolute local paths, internal artifacts,
    emails, phone numbers) but tolerates structured-registry tokens that appear
    legitimately in public prose and graph node labels.

    Private-key matching runs over actual JSON object KEYS (via
    ``_iter_json_keys``), not the serialized document: a serialized substring
    scan cannot distinguish a private key from a public VALUE that merely
    quotes the same word (observed: a YouTube chapter legitimately titled
    "Notes" inside ``videos.json`` tripped the old substring check).
    """
    serialized = json.dumps(data, ensure_ascii=False).lower()
    lowered_keys = {private_key(key, PROSE_PRIVATE_KEYS) for key in _iter_json_keys(data)}
    for blocked in PROSE_PRIVATE_KEYS:
        if blocked in lowered_keys:
            raise ValueError(f"{path} contains blocked private key {blocked!r}")
    for blocked in PROSE_FORBIDDEN_SUBSTRINGS:
        if path == "newsletter.json" and blocked == "/users/":
            # Authorea public profile/article URLs legitimately contain this
            # path segment; newsletter links are otherwise constrained by the
            # generated public feed and the rendered-anchor gates.
            public_links = re.sub(r"https://(?:www\.)?authorea\.com/users/[0-9]+", "", serialized)
            if blocked not in public_links:
                continue
        if blocked in serialized:
            raise ValueError(f"{path} contains blocked public term {blocked!r}")
    found_emails = sorted(set(EMAIL_RE.findall(serialized)))
    if found_emails:
        raise ValueError(f"{path} contains blocked email address(es) {found_emails!r}")
    found_phones = sorted(set(PHONE_RE.findall(serialized)))
    if found_phones:
        raise ValueError(f"{path} contains blocked phone-like number(s) {found_phones!r}")


def build_results(instituteos_root: Path) -> list[SyncResult]:
    repositories_data = load_json(PROJECT_ROOT / "src" / "content" / "repositories.json")
    tech_tree_data = load_json(instituteos_root / "library" / "registries" / "tech_trees.json")

    registries_dir = instituteos_root / "library" / "registries"
    entities_path = registries_dir / "entities.json"
    policies_path = registries_dir / "policies.json"
    sab_cohorts_path = registries_dir / "sab_cohorts.json"
    for required_path in (entities_path, policies_path, sab_cohorts_path):
        if not required_path.exists():
            raise SystemExit(f"required InstituteOS registry not found: {required_path}")

    entities_data = load_json(entities_path)
    projects_path = registries_dir / "projects.json"
    projects_data = load_json(projects_path) if projects_path.is_file() else None
    policies_data = load_json(policies_path)
    sab_cohorts_data = load_json(sab_cohorts_path)

    payloads = {
        "projects.json": sanitize_projects(repositories_data),
        "ideas.json": sanitize_ideas(tech_tree_data),
        "ontology.json": sanitize_ontology(tech_tree_data),
        "entities.json": sanitize_entities(entities_data),
        "fellows.json": sanitize_fellows(entities_data, projects_data),
        "sab_cohorts.json": sanitize_sab_cohorts(sab_cohorts_data),
        "policies.json": sanitize_policies(policies_data),
    }
    asset_payload, asset_writes = build_asset_records(instituteos_root)
    payloads["assets.json"] = asset_payload

    results = []
    for filename, payload in payloads.items():
        validate_public_payload(payload, filename)
        results.append(SyncResult(CONTENT_OUT / filename, dump_json(payload)))
    results.extend(asset_writes)
    return results


def write_results(results: list[SyncResult]) -> None:
    for result in results:
        result.path.parent.mkdir(parents=True, exist_ok=True)
        if result.binary:
            result.path.write_bytes(result.content)  # type: ignore[arg-type]
        else:
            result.path.write_text(result.content, encoding="utf-8")  # type: ignore[arg-type]


def orphan_public_content_files(results: list[SyncResult]) -> list[str]:
    """Public content files no producer claims.

    ``src/content/instituteos/`` has two producers: this sync (registry slices)
    and the InstituteOS-side website export, which records everything it writes in
    ``data/export-manifest.json``. A file claimed by neither is either a slice
    retired from a producer but left on disk, or a hand-written file masquerading
    as generated public data — both ship to the site without ever passing a
    public-payload gate, so name them rather than letting them ride along.
    """
    claimed = {result.path.resolve() for result in results}
    manifest_path = PROJECT_ROOT / "data" / "export-manifest.json"
    if manifest_path.exists():
        for entry in load_json(manifest_path).get("files", []):
            output_path = entry.get("output_path")
            if output_path:
                claimed.add((PROJECT_ROOT / output_path).resolve())
    return [
        f"orphan {path.relative_to(PROJECT_ROOT)} is claimed by neither producer"
        for path in sorted(CONTENT_OUT.glob("*.json"))
        if path.resolve() not in claimed
    ]


def check_results(results: list[SyncResult]) -> int:
    stale = []
    for result in results:
        if not result.path.exists():
            stale.append(f"missing {result.path.relative_to(PROJECT_ROOT)}")
            continue
        current = result.path.read_bytes() if result.binary else result.path.read_text(encoding="utf-8")
        if current != result.content:
            stale.append(f"stale {result.path.relative_to(PROJECT_ROOT)}")
    stale.extend(orphan_public_content_files(results))
    if stale:
        print("InstituteOS public data sync check failed:", file=sys.stderr)
        for item in stale:
            print(f"- {item}", file=sys.stderr)
        return 1
    print("InstituteOS public data sync check passed.")
    return 0


def check_producer2_payloads() -> tuple[list[str], int]:
    """Re-validate producer-2 graph/narrative slices with the prose-tuned gate.

    Producer-2 files (``PRODUCER2_PUBLIC_JSON_FILES``) are emitted by a separate
    private InstituteOS export, not by ``build_results()``/``check_results()``,
    so those two functions never look at them. This check must therefore run
    unconditionally under ``--check`` — both when the private ``instituteos_root``
    fails to resolve (via ``check_committed_public_payloads``) and, just as
    importantly, when it *does* resolve (the normal local-dev layout, where this
    repo sits as a submodule under a private InstituteOS checkout) — otherwise
    this defense-in-depth gate is silently skipped in the common case. See
    ``main()`` and GATING.md.

    The manifest must cover the complete export and match its bytes. Domain
    pages and the project catalog pass the same privacy gate in both layouts.
    Returns ``(errors, checked_count)``.
    """
    errors = check_export_manifest(PROJECT_ROOT, PRODUCER2_PUBLIC_JSON_FILES)
    if errors:
        return errors, 0
    allowed = set(REQUIRED_PUBLIC_JSON_FILES) | set(PRODUCER2_PUBLIC_JSON_FILES)
    errors.extend(f"unclaimed public payload: {path.name}" for path in sorted(CONTENT_OUT.glob("*.json")) if path.name not in allowed)
    checked = 0
    domain_dir = PROJECT_ROOT / "src/content/pages/domains"
    paths = [CONTENT_OUT / name for name in PRODUCER2_PUBLIC_JSON_FILES]
    paths.extend([PROJECT_ROOT / "data/projects.json", *sorted(domain_dir.glob("*.json"))])
    for path in paths:
        if not path.exists():
            continue
        checked += 1
        try:
            validate_public_prose_payload(load_json(path), path.name)
        except (OSError, json.JSONDecodeError, ValueError) as exc:
            errors.append(f"{path.relative_to(PROJECT_ROOT)} failed public-safety validation: {exc}")
    return errors, checked


def check_committed_public_payloads() -> int:
    """Validate the committed public payloads without an InstituteOS checkout.

    This is the CI path: the website repo is checked out standalone, the private
    registries are absent, so the files cannot be regenerated and compared — they
    are validated in place instead. It runs ONLY when the InstituteOS root does not
    resolve, which is why a defect here survives a clean local ``npm run check``.
    """
    errors = []
    json_files = [CONTENT_OUT / name for name in REQUIRED_PUBLIC_JSON_FILES]

    for path in json_files:
        if not path.exists():
            errors.append(f"missing {path.relative_to(PROJECT_ROOT)}")
            continue
        try:
            validate_public_payload(load_json(path), path.name)
        except (OSError, json.JSONDecodeError, ValueError) as exc:
            errors.append(f"{path.relative_to(PROJECT_ROOT)} failed public-safety validation: {exc}")

    producer2_errors, producer2_checked = check_producer2_payloads()
    errors.extend(producer2_errors)

    for filename in BRAND_ASSETS:
        path = ASSET_OUT / filename
        if not path.exists() or path.stat().st_size == 0:
            errors.append(f"missing or empty {path.relative_to(PROJECT_ROOT)}")

    if errors:
        print("InstituteOS committed public data check failed:", file=sys.stderr)
        for error in errors:
            print(f"- {error}", file=sys.stderr)
        return 1

    print(
        "InstituteOS registry source not available; validated committed public "
        f"payloads ({len(json_files)} registry + {producer2_checked} export JSON files, "
        f"{len(BRAND_ASSETS)} brand assets)."
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--instituteos-root", type=Path)
    parser.add_argument("--check", action="store_true", help="verify generated files are current without writing")
    args = parser.parse_args()

    instituteos_root = (args.instituteos_root if args.instituteos_root is not None else _resolve_instituteos_root()).expanduser().resolve()
    if not (instituteos_root / "library" / "registries").is_dir():
        explicit_root = "INSTITUTEOS_ROOT" in os.environ or any(
            arg == "--instituteos-root" or arg.startswith("--instituteos-root=") for arg in sys.argv[1:]
        )
        if args.check and not explicit_root:
            return check_committed_public_payloads()
        raise SystemExit(f"InstituteOS registry directory not found: {instituteos_root}")

    results = build_results(instituteos_root)
    if args.check:
        # build_results()/check_results() never reference the producer-2
        # graph/narrative slices (they're emitted by a separate private export),
        # so re-run that gate unconditionally here — this is the branch taken in
        # the normal local-dev layout where instituteos_root resolves, and it
        # must not silently skip producer-2 privacy validation. See
        # check_producer2_payloads() and GATING.md.
        producer2_errors, producer2_checked = check_producer2_payloads()
        if producer2_errors:
            print("InstituteOS producer-2 public data check failed:", file=sys.stderr)
            for error in producer2_errors:
                print(f"- {error}", file=sys.stderr)
            return 1
        exit_code = check_results(results)
        if exit_code == 0:
            print(f"Producer-2 validation ran: {producer2_checked} producer-2 JSON file(s) validated.")
        return exit_code

    producer2_errors, _ = check_producer2_payloads()
    if producer2_errors:
        raise SystemExit("InstituteOS export validation failed:\n- " + "\n- ".join(producer2_errors))
    write_results(results)
    print(f"Synced {len(results)} InstituteOS public data files.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
