import re
from urllib.parse import unquote, urlparse, urlunparse

DEAD_HOSTS = {"measure.activeinference.org", "onboard.activeinference.org", "octopus.activeinference.institute"}
SECURE_PROFILE_HOSTS = {"adeelrazi.org", "www.adeelrazi.org", "faculty.washington.edu", "jakubsmekal.com", "sandeepramesh.com", "www.sandeepramesh.com", "alvaradolab.com", "www.alvaradolab.com", "crowdsmart.ai"}

PUBLICATION_HOST = "activeinferenceinstitute.substack.com"
EMAIL_SEGMENT = re.compile(r"[^/@\s]+@[^/@\s]+\.[^/@\s]+")
# Asset filenames such as "icon@2x.png" or "report@2x.pdf" have the same shape
# as an address (local part "icon", domain "2x.png"), so the density descriptor
# and a real file extension must keep them out of the address guard.
ASSET_EXTENSIONS = frozenset({
    "avif", "css", "csv", "eot", "gif", "gz", "htm", "html", "ico", "jpeg", "jpg",
    "js", "json", "mjs", "map", "md", "mp3", "mp4", "ogg", "otf", "pdf", "png",
    "svg", "ttf", "txt", "vtt", "wav", "webm", "webp", "woff", "woff2", "xml", "zip",
})
DENSITY_LABEL = re.compile(r"\d+(?:\.\d+)?x")


def asset_segment(segment: str) -> bool:
    """True when an address-shaped segment is really a file reference."""
    domain = segment.rpartition("@")[2].lower()
    return (domain.rsplit(".", 1)[-1] in ASSET_EXTENSIONS
            or bool(DENSITY_LABEL.fullmatch(domain.partition(".")[0])))


def email_as_page(href: str, site_host: str | None) -> bool:
    """Catch addresses resolved as local pages or as Substack post slugs."""
    if "@" not in href and "%40" not in href:
        return False
    parsed = urlparse(href)
    if parsed.scheme not in {"", "http", "https"}:
        return False
    path = unquote(parsed.path).rstrip("/")
    if parsed.hostname == PUBLICATION_HOST:
        if not path.startswith("/p/"):
            return False
    elif parsed.netloc and parsed.hostname != site_host:
        return False
    segment = path.rsplit("/", 1)[-1]
    return bool(EMAIL_SEGMENT.fullmatch(segment)) and not asset_segment(segment)


def institute_host(host):
    return bool(re.search(r"(^|\.)activeinference\.(institute|org)$", host or ""))


def normalized_external_url(value):
    parsed = urlparse(value)
    if institute_host(parsed.hostname) or parsed.hostname in SECURE_PROFILE_HOSTS:
        parsed = parsed._replace(scheme="https")
    return urlunparse(parsed)


def institute_link_errors(href, known_hosts):
    parsed = urlparse(href)
    host = parsed.hostname or ""
    if not institute_host(host):
        return []
    errors = []
    if parsed.scheme == "http":
        errors.append("Institute anchor must use https")
    if host in DEAD_HOSTS:
        errors.append("dead Institute host must render as plain text")
    elif host not in known_hosts:
        errors.append("unknown Institute subdomain must be registered as a known public destination")
    if host == "www.activeinference.institute":
        errors.append("www self-link must use the internal apex route")
    return errors
