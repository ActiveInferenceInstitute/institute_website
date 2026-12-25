#!/usr/bin/env python3
"""Validate release metadata and annotated tags against data/release-ledger.json.

The ledger records one row per changelog release: the annotated tag object ID,
its peeled commit, and the package/lock/version.json/CITATION.cff values at
that commit. Historical gaps (untagged releases) are recorded explicitly rather
than recreated. A new vX.Y.Z tag must be annotated and present in the ledger
before the release is accepted; the working tree metadata must agree on the
current version.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEDGER = ROOT / "data" / "release-ledger.json"
SCHEMA = "release-ledger/v1"
CHANGELOG_VERSION_RE = re.compile(r"^## v(\d+\.\d+\.\d+)\s+—\s+(\d{4}-\d{2}-\d{2})\s*$", re.MULTILINE)


def _run(root: Path, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, check=False)


def _show(root: Path, commit: str, path: str) -> str:
    proc = _run(root, "show", f"{commit}:{path}")
    return proc.stdout if proc.returncode == 0 else ""


def _citation_fields(text: str) -> tuple[str | None, str | None]:
    version = date = None
    for line in text.splitlines():
        if line.startswith("version:"):
            version = line.split(":", 1)[1].strip().strip('"')
        if line.startswith("date-released:"):
            date = line.split(":", 1)[1].strip().strip('"')
    return version, date


def _package_fields(text: str) -> tuple[str | None, str | None]:
    if not text.strip():
        return None, None
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return None, None
    packages = data.get("packages") or {}
    return data.get("version"), (packages.get("") or {}).get("version")


def read_current_metadata(root: Path) -> dict[str, object]:
    package_text = (root / "package.json").read_text(encoding="utf-8")
    lock_text = (root / "package-lock.json").read_text(encoding="utf-8")
    version_text = (root / "version.json").read_text(encoding="utf-8")
    citation_text = (root / "CITATION.cff").read_text(encoding="utf-8")
    package = json.loads(package_text)
    lock = json.loads(lock_text)
    version = json.loads(version_text)
    citation_version, citation_date = _citation_fields(citation_text)
    return {
        "package_version": package.get("version"),
        "lock_version": lock.get("version"),
        "lock_root_version": (lock.get("packages") or {}).get("", {}).get("version"),
        "version_json": version.get("site_version"),
        "citation_version": citation_version,
        "citation_date": citation_date,
    }


def load_ledger(root: Path = ROOT) -> dict:
    return json.loads((root / "data" / "release-ledger.json").read_text(encoding="utf-8"))


def check_working_tree(root: Path = ROOT, ledger: dict | None = None) -> list[str]:
    errors: list[str] = []
    ledger = ledger or load_ledger(root)
    if ledger.get("schema") != SCHEMA:
        errors.append(f"release ledger schema must be {SCHEMA}")
    entries = ledger.get("entries")
    if not isinstance(entries, list) or not entries:
        return [*errors, "release ledger entries must be a non-empty list"]
    versions = [entry.get("version") for entry in entries]
    dupes = sorted({v for v in versions if versions.count(v) > 1})
    if dupes:
        errors.append(f"duplicate release ledger versions: {dupes}")

    meta = read_current_metadata(root)
    current = meta["package_version"]
    for field in ("lock_version", "lock_root_version", "version_json", "citation_version"):
        if meta[field] != current:
            errors.append(f"current {field} {meta[field]!r} does not match package.json version {current!r}")
    if meta["lock_version"] != meta["lock_root_version"]:
        errors.append("package-lock.json root version does not match lock version")

    current_entry = next((e for e in entries if e.get("version") == current), None)
    if current_entry is None:
        errors.append(f"current package version {current!r} is not recorded in data/release-ledger.json")
    else:
        if current_entry.get("package_version") != current:
            errors.append(f"ledger current package_version {current_entry.get('package_version')!r} disagrees with {current!r}")
        if current_entry.get("citation_version") != meta["citation_version"]:
            errors.append(
                f"CITATION.cff version {meta['citation_version']!r} disagrees with ledger "
                f"{current_entry.get('citation_version')!r}"
            )
        expected_date = current_entry.get("release_date") or current_entry.get("changelog_date")
        if expected_date and meta["citation_date"] != expected_date:
            errors.append(
                f"CITATION.cff date-released {meta['citation_date']!r} disagrees with ledger release date {expected_date!r}"
            )

    changelog = (root / "CHANGELOG.md").read_text(encoding="utf-8")
    headings = {m.group(1): m.group(2) for m in CHANGELOG_VERSION_RE.finditer(changelog)}
    ledger_versions = set(versions)
    for version in sorted(set(headings) - ledger_versions):
        errors.append(f"CHANGELOG version v{version} is missing from data/release-ledger.json")
    for entry in entries:
        version = entry.get("version")
        if entry.get("changelog_date") is not None and version in headings:
            if headings[version] != entry.get("changelog_date"):
                errors.append(
                    f"ledger date for v{version} ({entry.get('changelog_date')}) disagrees with CHANGELOG ({headings[version]})"
                )
        if entry.get("status") not in ("tagged", "untagged"):
            errors.append(f"v{version} has unknown status {entry.get('status')!r}")
    return errors


def check_tags(root: Path = ROOT, ledger: dict | None = None) -> list[str]:
    errors: list[str] = []
    ledger = ledger or load_ledger(root)
    entries = ledger.get("entries") or []
    tag_list = _run(root, "tag", "--list", "v*")
    if tag_list.returncode != 0:
        return [f"git tag failed: {tag_list.stderr.strip()}"]
    actual_tags = set(tag_list.stdout.split())
    known = set()

    for entry in entries:
        version = entry.get("version")
        status = entry.get("status")
        tag = entry.get("tag") or (f"v{version}" if status == "tagged" else None)
        if status == "tagged":
            if not tag:
                errors.append(f"tagged ledger entry v{version} has no tag name")
                continue
            known.add(tag)
            if tag not in actual_tags:
                errors.append(f"annotated tag {tag} is missing from the repository")
                continue
            tag_type = _run(root, "cat-file", "-t", f"refs/tags/{tag}").stdout.strip()
            if tag_type != "tag":
                errors.append(f"{tag} is not an annotated tag (object type {tag_type!r})")
                continue
            object_id = _run(root, "rev-parse", f"refs/tags/{tag}").stdout.strip()
            if entry.get("tag_object") and object_id != entry.get("tag_object"):
                errors.append(f"{tag} object ID {object_id} disagrees with ledger {entry.get('tag_object')}")
            commit = _run(root, "rev-parse", f"{tag}^{{commit}}").stdout.strip()
            if entry.get("tag_commit") and commit != entry.get("tag_commit"):
                errors.append(f"{tag} peeled commit {commit} disagrees with ledger {entry.get('tag_commit')}")
            package_text = _show(root, commit, "package.json")
            version_text = _show(root, commit, "version.json")
            citation_text = _show(root, commit, "CITATION.cff")
            package_version, _ = _package_fields(package_text)
            try:
                version_json = json.loads(version_text).get("site_version")
            except json.JSONDecodeError:
                version_json = None
            citation_version, _ = _citation_fields(citation_text)
            if package_version != version:
                errors.append(f"{tag} commit package.json version {package_version!r} does not match {version!r}")
            if version_json != version:
                errors.append(f"{tag} commit version.json site_version {version_json!r} does not match {version!r}")
            if entry.get("package_version") != package_version:
                errors.append(f"{tag} ledger package_version disagrees with tagged commit")
            if entry.get("version_json") != version_json:
                errors.append(f"{tag} ledger version_json disagrees with tagged commit")
            if entry.get("citation_version") != citation_version:
                errors.append(f"{tag} ledger citation_version disagrees with tagged commit")
            if citation_version and citation_version != version:
                if not entry.get("notes"):
                    errors.append(f"{tag} has a historical CITATION.cff mismatch without a migration note")
        elif status == "untagged":
            tag_name = f"v{version}"
            known.add(tag_name)
            if tag_name in actual_tags:
                errors.append(f"v{version} is recorded untagged but tag {tag_name} exists; update the ledger")
            candidate = entry.get("candidate_commit")
            if candidate:
                package_text = _show(root, candidate, "package.json")
                package_version, _ = _package_fields(package_text)
                if package_version != version:
                    errors.append(f"v{version} candidate commit package.json version {package_version!r} does not match")
                try:
                    version_json = json.loads(_show(root, candidate, "version.json")).get("site_version")
                except json.JSONDecodeError:
                    version_json = None
                if version_json != version:
                    errors.append(f"v{version} candidate commit version.json {version_json!r} does not match")
        else:
            errors.append(f"v{version} has unknown status {status!r}")

    for tag in sorted(actual_tags - known):
        errors.append(f"tag {tag} is not recorded in data/release-ledger.json")
    return errors


def main(argv: list[str] | None = None) -> int:
    root = Path(argv[0]) if argv else ROOT
    ledger = load_ledger(root)
    errors = [*check_working_tree(root, ledger), *check_tags(root, ledger)]
    if errors:
        for error in errors:
            print(f"release metadata error: {error}", file=sys.stderr)
        return 1
    print(f"release metadata OK: {len(ledger['entries'])} entries and all recorded tags verified")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
