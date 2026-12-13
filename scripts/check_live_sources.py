#!/usr/bin/env python3
"""Verify registered public URLs without publishing resolved redirect destinations."""

from __future__ import annotations

import argparse
import ipaddress
import json
import math
import os
import re
import subprocess
import sys
import tempfile
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from dataclasses import dataclass
from datetime import UTC, date, datetime
from email.parser import Parser
from html.parser import HTMLParser
from pathlib import Path
from typing import TypeAlias
from urllib.parse import unquote, urldefrag, urljoin, urlsplit

PROJECT_ROOT = Path(__file__).resolve().parents[1]
CONTENT = PROJECT_ROOT / "src" / "content"
DEFAULT_MANIFEST = CONTENT / "live-sources.json"
SHORTLINK_MANIFEST = CONTENT / "shortlink-forwards.json"
INBOUND_MANIFEST = CONTENT / "inbound-forwards.json"
INSTITUTE_ORIGIN = "https://activeinference.institute"
REDIRECT_STATUSES = {301, 302, 303, 307, 308}
USER_AGENT = "ActiveInferenceInstituteWebsiteCheck/1.0 (+https://github.com/ActiveInferenceInstitute/institute_website)"
BODY_LIMIT = 2 * 1024 * 1024
REDIRECT_LIMIT = 10
BOT_STATUSES = {403, 429, 999}
FRAGMENT_UNVERIFIED_JS = (
    "fragment unverified: JavaScript-rendered document "
    "(noscript requires JavaScript; no static anchor is possible)"
)
JSONValue: TypeAlias = str | bool | int | float | None | list["JSONValue"] | dict[str, "JSONValue"]


@dataclass(frozen=True, slots=True)
class Source:
    id: str
    url: str
    ok: bool
    status: int
    bot_blocked: bool
    destination: str | None = None
    redirect_status: int | None = None


@dataclass(frozen=True, slots=True)
class Probe:
    status: int = 0
    error: str = ""
    category: str = ""
    matched_redirect: int | None = None


class ManifestError(ValueError):
    pass


def validate_url(url: str, *, registered: bool = True) -> None:
    try:
        if any(c.isspace() or ord(c) < 32 or 127 <= ord(c) <= 159 for c in url) or "\\" in url:
            raise ValueError
        if re.search(r"%(?![0-9a-fA-F]{2})", url):
            raise ValueError
        decoded = unquote(url, errors="strict")
        if any(ord(c) < 32 or 127 <= ord(c) <= 159 for c in decoded):
            raise ValueError
        parts = urlsplit(url)
        host = (parts.hostname or "").encode("idna").decode("ascii").lower().rstrip(".")
        if (
            parts.scheme not in {"http", "https"}
            or not host
            or parts.username is not None
            or parts.password is not None
        ):
            raise ValueError
        if parts.port is not None and not 1 <= parts.port <= 65535:
            raise ValueError
        if ":" in host:
            ipaddress.IPv6Address(host)
        elif not all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label) for label in host.split(".")):
            raise ValueError
        if registered and (host == "coda.io" or host.endswith(".coda.io")):
            raise ValueError
    except (ValueError, UnicodeError):
        raise ManifestError(
            "URL must be absolute HTTP(S), without credentials, controls, or direct Coda destinations"
        ) from None


def approved_url_replacements(entries: list[JSONValue]) -> dict[str, str]:
    replacements: dict[str, str] = {}
    for entry in entries:
        if not isinstance(entry, dict) or not isinstance(entry.get("url"), str):
            raise ManifestError("source replacement must have a URL string")
        target = entry["url"]
        validate_url(target)
        previous = entry.get("previousUrls", [])
        if not isinstance(previous, list) or any(not isinstance(url, str) for url in previous):
            raise ManifestError("previousUrls must be a list of URL strings")
        for url in previous:
            validate_url(url)
        if entry.get("ok") is not True:
            continue
        for url in [target, *previous]:
            if url in replacements and replacements[url] != target:
                raise ManifestError("ambiguous approved URL replacement")
            replacements[url] = target
    return replacements


def load_manifest(path: Path) -> tuple[dict[str, JSONValue], list[Source]]:
    data: JSONValue = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("sources"), list):
        raise ManifestError("root must be an object containing a sources list")
    if not data["sources"]:
        raise ManifestError("sources list must not be empty")
    sources: list[Source] = []
    ids: set[str] = set()
    for index, entry in enumerate(data["sources"]):
        prefix = f"source record {index}"
        if not isinstance(entry, dict):
            raise ManifestError(f"{prefix} must be an object")
        source_id, url = entry.get("id"), entry.get("url")
        if (
            not isinstance(source_id, str)
            or not source_id
            or any(c.isspace() or ord(c) < 32 or 127 <= ord(c) <= 159 for c in source_id)
        ):
            raise ManifestError(f"{prefix} must have a nonempty id without whitespace or controls")
        if source_id in ids:
            raise ManifestError(f"{prefix} has a duplicate id")
        ids.add(source_id)
        if not isinstance(url, str):
            raise ManifestError(f"{prefix} must have a URL string")
        validate_url(url)
        if "finalUrl" in entry:
            raise ManifestError(f"{prefix} contains forbidden resolved finalUrl evidence; reconcile explicitly")
        if type(entry.get("ok")) is not bool or type(entry.get("knownBotBlocked", False)) is not bool:
            raise ManifestError(f"{prefix} ok/knownBotBlocked must be booleans")
        status = entry.get("statusCode")
        if type(status) is not int or not (status == 0 or 100 <= status <= 599 or status == 999):
            raise ManifestError(f"{prefix} statusCode must be an HTTP status integer or zero")
        sources.append(Source(source_id, url, entry["ok"], status, entry.get("knownBotBlocked", False)))
    approved_url_replacements(data["sources"])
    return data, sources


def observation_date(value: JSONValue) -> date:
    """Require a calendar date, not a timestamp or a compact/ISO week date."""
    if isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        try:
            return date.fromisoformat(value)
        except ValueError:
            pass
    raise ManifestError("shortlink observation must be a valid YYYY-MM-DD date")


def shortlink_annotation(subdomain: str, outcome: str, status: int) -> str:
    """Emit only the validated public hostname and status, never a resolved target."""
    level = "error" if outcome == "error" else "warning"
    code = f"HTTP {status}" if status else "no HTTP response"
    return f"::{level} title=Shortlink {subdomain}::Check {shortlink_url(subdomain)} ({code})"


def shortlink_summary(rows: list[dict]) -> str:
    """Record the monitored hop and outcome without rendering URLs or error details."""
    lines = [
        "## Shortlink checks",
        "",
        "A matched first hop verifies only the redirect constraints recorded in the inventory.",
        "",
        "| Host label | Matched redirect | Last stage | HTTP | Result | Category |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for row in rows:
        shortlink_url(row["id"])  # Validate the public DNS label before writing Markdown.
        matched = row["matchedRedirect"]
        stage = "destination" if matched is not None else "forward"
        lines.append(
            f"| {row['id']} | {matched or '—'} | {stage} | {row['statusCode'] or '—'} "
            f"| {row['result']} | {row['category'] or '—'} |"
        )
    return "\n".join(lines) + "\n"


def load_shortlink_manifest(path: Path) -> tuple[dict[str, JSONValue], list[Source]]:
    inbound = json.loads(INBOUND_MANIFEST.read_text(encoding="utf-8"))
    external = json.loads(path.read_text(encoding="utf-8"))
    if (
        not isinstance(inbound, dict)
        or not isinstance(inbound.get("forwards"), dict)
        or not inbound["forwards"]
        or not isinstance(external, dict)
        or not isinstance(external.get("owner"), str)
        or not external["owner"].strip()
        or not isinstance(external.get("forwards"), dict)
        or not external["forwards"]
    ):
        raise ManifestError("shortlink inventories must contain nonempty forward maps and an external owner")

    observed = observation_date(external.get("observedAt"))
    observation_date(inbound.get("observedAt"))
    inbound_status = inbound.get("redirectStatus")
    if type(inbound_status) is not int or inbound_status not in REDIRECT_STATUSES:
        raise ManifestError("on-site shortlink redirect status is invalid")

    rows: list[Source] = []
    for subdomain, destination in inbound["forwards"].items():
        if not isinstance(destination, str) or not destination.startswith("/") or destination.startswith("//"):
            raise ManifestError("on-site shortlink destination must be a site-relative path")
        url = INSTITUTE_ORIGIN + destination
        validate_url(url)
        rows.append(Source(subdomain, shortlink_url(subdomain), True, 200, False, url, inbound_status))
    for subdomain, record in external["forwards"].items():
        if subdomain in inbound["forwards"] or not isinstance(record, dict):
            raise ManifestError("external shortlink must have one record and no on-site duplicate")
        destination = record.get("destination")
        status = record.get("redirectStatus")
        bot_blocked = record.get("knownBotBlocked", False)
        if "lastCheckedAt" in record and observation_date(record["lastCheckedAt"]) > observed:
            raise ManifestError("shortlink lastCheckedAt exceeds the inventory observation date")
        if type(bot_blocked) is not bool or type(status) is not int or status not in REDIRECT_STATUSES:
            raise ManifestError("shortlink bot or redirect metadata is invalid")
        if destination is not None:
            if not isinstance(destination, str) or not destination.startswith("https://"):
                raise ManifestError("explicit shortlink destination must be a public HTTPS URL")
            validate_url(destination)
        rows.append(Source(subdomain, shortlink_url(subdomain), True, 200, bot_blocked, destination, status))
    return external, sorted(rows, key=lambda row: row.id)


def shortlink_url(subdomain: str) -> str:
    if re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", subdomain) is None:
        raise ManifestError("shortlink names must be individual lowercase DNS labels")
    return f"https://{subdomain}.{urlsplit(INSTITUTE_ORIGIN).hostname}/"


class Anchors(HTMLParser):
    def __init__(self, fragment: str):
        super().__init__(convert_charrefs=True)
        self.fragment = fragment
        self.found = False
        self.scripts = 0
        self.noscript: list[str] = []
        self.noscript_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "script":
            self.scripts += 1
        if tag == "noscript":
            self.noscript_depth += 1
        self.found |= any(
            value == self.fragment and (key == "id" or (tag == "a" and key == "name")) for key, value in attrs
        )

    def handle_endtag(self, tag: str) -> None:
        if tag == "noscript" and self.noscript_depth:
            self.noscript_depth -= 1

    def handle_data(self, data: str) -> None:
        if self.noscript_depth:
            self.noscript.append(data)

    @property
    def client_rendered(self) -> bool:
        notice = " ".join("".join(self.noscript).split()).lower()
        return self.scripts > 0 and "javascript" in notice and any(
            marker in notice for marker in ("required", "enable", "does not work", "doesn't work")
        )


def check_url(
    url: str, deadline: float, destination: str | None = None, redirect_status: int | None = None
) -> Probe:
    matched_redirect = None

    def result(status: int = 0, error: str = "", category: str = "") -> Probe:
        return Probe(status, error, category, matched_redirect)

    try:
        with tempfile.TemporaryDirectory(prefix="live-source-") as directory:
            headers_path, body_path = Path(directory) / "headers", Path(directory) / "body"
            for hop in range(REDIRECT_LIMIT + 1):
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    return result(error="network deadline exceeded", category="transport")
                request_url, fragment = urldefrag(url)
                command = [
                    "curl",
                    "--disable",
                    "--silent",
                    "--show-error",
                    "--globoff",
                    "--proto",
                    "=http,https",
                    "--max-redirs",
                    "0",
                    "--max-time",
                    str(remaining),
                    "--connect-timeout",
                    str(min(remaining, 10)),
                    "--dump-header",
                    str(headers_path),
                    "--output",
                    str(body_path) if fragment else os.devnull,
                    "--write-out",
                    "%{http_code}",
                    "--user-agent",
                    USER_AGENT,
                ]
                if fragment:
                    command.extend(["--max-filesize", str(BODY_LIMIT)])
                command.extend(["--url", request_url])
                try:
                    completed = subprocess.run(command, capture_output=True, text=True, check=False, timeout=remaining)
                except subprocess.TimeoutExpired:
                    return result(error="network deadline exceeded", category="transport")
                status = int(completed.stdout) if re.fullmatch(r"\d{3}", completed.stdout) else 0
                if completed.returncode != 0:
                    return result(status, f"incomplete curl transfer (exit {completed.returncode})", "transport")
                if status == 0:
                    return result(error="missing HTTP status", category="transport")
                with headers_path.open("rb") as stream:
                    header_bytes = stream.read(256 * 1024 + 1)
                if len(header_bytes) > 256 * 1024:
                    return result(status, "response headers exceed limit")
                header_block = header_bytes.decode("iso-8859-1").replace("\r\n", "\n").strip().split("\n\n")[-1]
                headers = Parser().parsestr(header_block.partition("\n")[2])
                if status in REDIRECT_STATUSES:
                    location = headers.get("Location")
                    if not location:
                        return result(status, "redirect has no Location")
                    if any(c.isspace() or ord(c) < 32 or 127 <= ord(c) <= 159 for c in location) or "\\" in location:
                        return result(status, "unsafe or malformed redirect URL")
                    target = urljoin(url, location)
                    if "#" not in location and "#" in url:
                        target = urldefrag(target)[0] + "#" + fragment
                    validate_url(target, registered=False)
                    if hop == 0 and (
                        (destination is not None and target != destination)
                        or (redirect_status is not None and status != redirect_status)
                    ):
                        return result(status, "first redirect differs from inventory")
                    if hop == 0 and (destination is not None or redirect_status is not None):
                        matched_redirect = status
                    url = target
                    continue
                if hop == 0 and 200 <= status < 300 and (destination is not None or redirect_status is not None):
                    return result(status, "expected first redirect is missing")
                if 300 <= status < 400:
                    return result(status, "unresolved HTTP redirect")
                if not 200 <= status < 300 or not fragment:
                    return result(status)
                if headers.get_content_type() not in {"text/html", "application/xhtml+xml"}:
                    return result(status, "fragment unverified: response is not HTML (including PDF)")
                with body_path.open("rb") as stream:
                    body = stream.read(BODY_LIMIT + 1)
                if len(body) > BODY_LIMIT:
                    return result(status, "fragment unverified: response body exceeds limit")
                parser = Anchors(unquote(fragment, errors="strict"))
                document = body.decode(headers.get_content_charset() or "utf-8", errors="replace")
                for start in range(0, len(document), 1024):
                    if time.monotonic() >= deadline:
                        return result(status, "fragment parsing deadline exceeded")
                    parser.feed(document[start : start + 1024])
                    if parser.found:
                        break
                if time.monotonic() >= deadline:
                    return result(status, "fragment parsing deadline exceeded")
                parser.close()
                if parser.found:
                    return result(status, "")
                if parser.client_rendered:
                    return result(status, FRAGMENT_UNVERIFIED_JS)
                return result(status, "fragment not found in HTML id/name anchors")
            return result(status, "redirect limit exceeded")
    except ManifestError:
        return result(error="unsafe or malformed redirect URL")
    except (OSError, UnicodeError, LookupError):
        return result(error="probe I/O or decoding failure")


def probe_sources(sources: list[Source], timeout: float, workers: int, total_timeout: float) -> list[Probe]:
    deadline = time.monotonic() + total_timeout
    results = [Probe(error="batch deadline exceeded before verification", category="transport") for _ in sources]
    pool = ThreadPoolExecutor(max_workers=workers, thread_name_prefix="live-source")
    pending = {}
    next_index = 0
    try:
        while next_index < len(sources) or pending:
            while next_index < len(sources) and len(pending) < workers and time.monotonic() < deadline:
                index = next_index
                next_index += 1
                per_source_deadline = min(deadline, time.monotonic() + timeout)
                source = sources[index]
                future = pool.submit(check_url, source.url, per_source_deadline, source.destination, source.redirect_status)
                pending[future] = index
            remaining = deadline - time.monotonic()
            if remaining <= 0 or not pending:
                break
            done, _ = wait(pending, timeout=remaining, return_when=FIRST_COMPLETED)
            for future in done:
                results[pending.pop(future)] = future.result()
    finally:
        for future in pending:
            future.cancel()
        # Only running, deadline-bounded subprocesses can remain; no queued batch waits.
        pool.shutdown(wait=True, cancel_futures=True)
    return results


def verify(
    manifest_path: Path,
    *,
    timeout: float,
    write: bool,
    workers: int = 16,
    total_timeout: float = 90,
    offline: bool = False,
    report: Path | None = None,
    shortlinks: bool = False,
    source_ids: list[str] | None = None,
) -> int:
    try:
        if not all(math.isfinite(value) and value > 0 for value in (timeout, total_timeout)) or not 1 <= workers <= 32:
            raise ManifestError("timeouts must be finite and positive; workers must be between 1 and 32")
        manifests = (manifest_path, INBOUND_MANIFEST) if shortlinks else (manifest_path,)
        if report is not None and any(
            report.resolve() == source.resolve() or (report.exists() and report.samefile(source)) for source in manifests
        ):
            raise ManifestError("report path must differ from manifest path")
        if shortlinks and write:
            raise ManifestError("the shortlink inventory is read-only")
        manifest, sources = load_shortlink_manifest(manifest_path) if shortlinks else load_manifest(manifest_path)
        # Apply selection only after checking the entire registry and all replacements.
        if source_ids is not None:
            if shortlinks or write:
                raise ManifestError("--id requires the source registry and cannot be combined with --write or --shortlinks")
            selected = set(source_ids)
            if not selected or len(selected) != len(source_ids):
                raise ManifestError("select each source id exactly once")
            if selected.difference(source.id for source in sources):
                raise ManifestError("unknown source id")
            sources = [source for source in sources if source.id in selected]
    except (OSError, UnicodeError, ValueError) as exc:
        reason = str(exc) if isinstance(exc, ManifestError) else "cannot read or decode JSON manifest"
        print(f"Live-source manifest is invalid: {reason}", file=sys.stderr)
        return 1

    probes = [Probe() for _ in sources] if offline else probe_sources(sources, timeout, workers, total_timeout)
    rows = []
    errors = 0
    for source, probe in zip(sources, probes, strict=True):
        outcome, error = "verified", probe.error
        category = probe.category
        live_ok = 200 <= probe.status < 300
        if offline:
            outcome = "offline"
        elif not error and source.bot_blocked and probe.status in BOT_STATUSES:
            category = "bot"
            outcome, error = "unverified", "plausible bot response; human verification required"
        elif error == FRAGMENT_UNVERIFIED_JS and live_ok and source.ok:
            category = "fragment"
            outcome = "unverified"
        else:
            if not error and not live_ok and probe.status >= 500:
                error = "HTTP server error"
            if not error and source.ok != live_ok:
                error = "HTTP reachability differs from registered ok"
            if not error and not source.ok and probe.status != source.status:
                error = "HTTP status differs from registered statusCode"
            if not error and probe.status == 0:
                error = "incomplete HTTP verification"
            if error:
                category = category or ("validation" if probe.error else "http")
                outcome = "error"
                errors += 1
        rows.append({
            "id": source.id, "url": source.url, "statusCode": probe.status,
            "result": outcome, "error": error, "category": category or None,
        })
        if shortlinks:
            rows[-1]["matchedRedirect"] = probe.matched_redirect
        if error:
            if shortlinks and os.environ.get("GITHUB_ACTIONS") == "true":
                print(shortlink_annotation(source.id, outcome, probe.status))
            print(
                f"{outcome}: {source.id} {source.url} HTTP {probe.status}: {error}",
                file=sys.stderr if outcome == "error" else sys.stdout,
            )

    counts = {
        kind: sum(row["result"] == kind for row in rows) for kind in ("verified", "unverified", "error", "offline")
    }
    try:
        summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
        if shortlinks and not offline and os.environ.get("GITHUB_ACTIONS") == "true" and summary_path:
            with Path(summary_path).open("a", encoding="utf-8") as summary:
                summary.write(shortlink_summary(rows))
        if report is not None:
            checked_at = None if offline else datetime.now(UTC).isoformat(timespec="seconds")
            scope = "selected" if source_ids is not None else "full"
            payload = {"counts": counts, "sources": rows, "checkedAt": checked_at, "scope": scope}
            report.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        if write and not errors and not offline:
            checked_at = datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")
            for entry, row in zip(manifest["sources"], rows, strict=True):
                if row["result"] == "verified" and not entry.get("knownBotBlocked", False):
                    entry.update(statusCode=row["statusCode"], ok=200 <= row["statusCode"] < 300, checkedAt=checked_at)
            if not counts["unverified"]:
                manifest["lastCheckedAt"] = checked_at
            manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    except OSError:
        print("Live-source evidence could not be written", file=sys.stderr)
        return 1
    print(
        f"Live sources: {counts['verified']} verified, {counts['unverified']} unverified, {counts['error']} errors, {counts['offline']} offline."
        + (" Network skipped." if offline else "")
    )
    return int(bool(errors))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", nargs="?", type=Path)
    parser.add_argument("--shortlinks", action="store_true", help="Monitor documented Institute domain forwards")
    parser.add_argument("--id", action="append", dest="source_ids", help="Probe one registered ID (repeatable, read-only)")
    parser.add_argument("--timeout", type=float, default=10)
    parser.add_argument("--workers", type=int, default=16)
    parser.add_argument("--total-timeout", type=float, default=90)
    parser.add_argument(
        "--write", action="store_true", help="Refresh verified evidence only after successful verification"
    )
    parser.add_argument("--offline", action="store_true", help="Validate records without network or manifest mutation")
    parser.add_argument("--report", type=Path, help="Write safe per-source JSON results (registered URLs only)")
    args = parser.parse_args()
    return verify(
        (args.manifest or (SHORTLINK_MANIFEST if args.shortlinks else DEFAULT_MANIFEST)).resolve(),
        timeout=args.timeout,
        write=args.write,
        workers=args.workers,
        total_timeout=args.total_timeout,
        offline=args.offline,
        report=args.report,
        shortlinks=args.shortlinks,
        source_ids=args.source_ids,
    )


if __name__ == "__main__":
    raise SystemExit(main())
