"""Verify the complete public export inventory before sync reads or writes it."""

from __future__ import annotations

import hashlib
import json
import math
import re
from datetime import datetime
from pathlib import Path, PurePosixPath
from typing import Final

ROOT_KEYS: Final = {"files", "gate_version", "generated_at", "source_fingerprint"}
ENTRY_KEYS: Final = {"name", "output_path", "record_count", "sha256", "target"}
MANIFEST_PATH: Final = "data/export-manifest.json"
RASTER_HEADERS: Final = {
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".webp": (b"RIFF",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".gif": (b"GIF87a", b"GIF89a"),
}
RASTER_SUFFIXES: Final = set(RASTER_HEADERS)
TARGETS: Final = {
    "content": "src/content/instituteos",
    "data": "data",
    "pages_domains": "src/content/pages/domains",
    "newsletter_assets": "assets/img/newsletters",
}


def manifest_output_path(entry: dict, content_names: tuple[str, ...]) -> PurePosixPath | None:
    """Recognize one file in the public export namespace."""
    output = entry["output_path"]
    target = entry["target"]
    path = PurePosixPath(output)
    directory = TARGETS.get(target)
    expected_name = f"newsletter-media/{path.name}" if target == "newsletter_assets" else path.name
    if (
        directory is None
        or str(path.parent) != directory
        or str(path) != output
        or any(ord(character) < 32 or ord(character) == 127 for character in output)
        or "\\" in output
        or entry["name"] != expected_name
        or path.suffix not in (RASTER_SUFFIXES if target == "newsletter_assets" else {".json"})
        or (target == "content" and path.name not in content_names)
        or (target == "data" and path.name != "projects.json")
    ):
        return None
    return path


def decode_export_json(content: bytes):
    """Read only unambiguous UTF-8 JSON, including every nested member."""
    def unique(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError("duplicate JSON key")
        return result

    def finite(token):
        number = float(token)
        if not math.isfinite(number):
            raise ValueError("non-finite JSON number")
        return number

    return json.loads(content.decode("utf-8"), object_pairs_hook=unique, parse_float=finite, parse_constant=finite)


def payload_errors(entry: dict, content: bytes) -> list[str]:
    """Check the same approved payload bytes for staging and Git readback."""
    output = entry["output_path"]
    target = entry["target"]
    path = PurePosixPath(output)
    if type(entry["record_count"]) is not int or entry["record_count"] < 0:
        return [f"export manifest invalid record_count: {output}"]
    errors = []
    if target != "newsletter_assets":
        payload = decode_export_json(content)
        if not isinstance(payload, dict):
            errors.append(f"export payload must be an object: {output}")
            return errors
        count = 1
        for key in ("records", "nodes", "domains", "narratives", "videos", "projects"):
            if key in payload:
                if not isinstance(payload[key], list):
                    errors.append(f"export payload {key} must be a list: {output}")
                else:
                    count = len(payload[key])
                break
        if entry["record_count"] != count:
            errors.append(f"export manifest record_count mismatch: {output}")
    else:
        raster = content.startswith(RASTER_HEADERS[path.suffix])
        raster = raster and (path.suffix != ".webp" or content[8:12] == b"WEBP")
        if not raster:
            errors.append(f"export manifest asset has an invalid raster signature: {output}")
        if entry["record_count"] != 1:
            errors.append(f"export asset record_count must be 1: {output}")
    return errors


def check_export_manifest(
    root: Path, content_names: tuple[str, ...], *, export_files: dict[str, bytes] | None = None,
) -> list[str]:
    """Return errors for incomplete, unsafe, or byte-inconsistent public exports."""
    root = root.resolve()
    errors: list[str] = []
    checked_files = {} if export_files is not None else None
    manifest_path = root / MANIFEST_PATH
    if manifest_path.is_symlink() or manifest_path.parent.is_symlink():
        return ["export manifest must not be a symlink"]
    try:
        manifest_bytes = manifest_path.read_bytes()
        manifest = decode_export_json(manifest_bytes)
    except (OSError, ValueError) as exc:
        return [f"export manifest could not be read: {exc}"]
    if not isinstance(manifest, dict) or set(manifest) != ROOT_KEYS:
        return ["export manifest must contain exactly files, gate_version, generated_at, source_fingerprint"]
    if manifest["gate_version"] != "1.0.0":
        errors.append("export manifest gate_version must be 1.0.0")
    if not isinstance(manifest["source_fingerprint"], str) or not re.fullmatch(r"[a-f0-9]{12}", manifest["source_fingerprint"]):
        errors.append("export manifest source_fingerprint must be 12 lowercase hexadecimal characters")
    try:
        stamp = datetime.fromisoformat(manifest["generated_at"])
        if stamp.utcoffset() is None:
            errors.append("export manifest generated_at must include a timezone")
    except (TypeError, ValueError):
        errors.append("export manifest generated_at must be an ISO timestamp")
    entries = manifest["files"]
    if not isinstance(entries, list) or not entries:
        return errors + ["export manifest files must be a nonempty list"]
    required = {f"src/content/instituteos/{name}" for name in content_names}
    required.add("data/projects.json")
    for target in ("content", "pages_domains", "newsletter_assets"):
        directory = root / TARGETS[target]
        if not directory.exists():
            continue
        if directory.is_symlink():
            errors.append(f"export manifest namespace uses a symlink: {TARGETS[target]}")
            continue
        for path in directory.iterdir():
            if path.is_symlink() or not path.is_file():
                errors.append(f"export manifest namespace must be flat regular files: {path.relative_to(root)}")
                continue
            if target == "content" and path.name == "README.md":
                continue
            suffixes = RASTER_SUFFIXES if target == "newsletter_assets" else {".json"}
            if path.suffix not in suffixes:
                errors.append(f"export manifest namespace has an unsupported file: {path.relative_to(root)}")
            if target != "content":
                required.add(str(path.relative_to(root)))
    seen: set[str] = set()
    seen_names: set[str] = set()
    digests: list[str] = []
    for entry in entries:
        if not isinstance(entry, dict) or set(entry) != ENTRY_KEYS:
            errors.append("export manifest entry must contain exactly name, output_path, record_count, sha256, target")
            continue
        if any(not isinstance(entry[key], str) for key in ("name", "output_path", "sha256", "target")):
            errors.append("export manifest entry string fields have invalid types")
            continue
        output = entry["output_path"]
        path = manifest_output_path(entry, content_names)
        if path is None:
            errors.append("export manifest contains an unapproved output path or name")
            continue
        if output in seen:
            errors.append(f"export manifest duplicate output: {output}")
        seen.add(output)
        if entry["name"] in seen_names:
            errors.append(f"export manifest duplicate name: {entry['name']}")
        seen_names.add(entry["name"])
        destination = root / output
        if any(part.is_symlink() for part in (destination, *destination.parents)):
            errors.append(f"export manifest output uses a symlink: {output}")
            continue
        if not re.fullmatch(r"[a-f0-9]{64}", entry["sha256"]):
            errors.append(f"export manifest invalid sha256: {output}")
            continue
        digests.append(entry["sha256"])
        try:
            content = destination.read_bytes()
            if checked_files is not None:
                checked_files[output] = content
            if hashlib.sha256(content).hexdigest() != entry["sha256"]:
                errors.append(f"export manifest sha256 mismatch: {output}")
            errors.extend(payload_errors(entry, content))
        except (OSError, ValueError) as exc:
            errors.append(f"export manifest output cannot be read: {output}: {exc}")
    fingerprint = hashlib.sha256("\n".join(sorted(digests)).encode()).hexdigest()[:12]
    if manifest["source_fingerprint"] != fingerprint:
        errors.append("export manifest source_fingerprint does not match artifact inventory")
    errors.extend(f"export manifest missing required output: {path}" for path in sorted(required - seen))
    if not errors and checked_files is not None:
        checked_files[MANIFEST_PATH] = manifest_bytes
        assert export_files is not None
        export_files.update(checked_files)
    return errors
