// ── URL resolution ───────────────────────────────────────────────────────────
// Caller-relative clean-URL helpers built on the slug->directory taxonomy. All
// derived load-time values here (SLUG_FOR_DIR, ROUTED_SLUG_SET) read only
// already-initialized data.mjs exports, so there is no value cycle.
import { siteData, liveSourceUrlSet, ALL_ROUTED_SLUGS } from "../data.mjs";
import { urlDirForSlug, hrefForSlug, parseFlatHref } from "../url-taxonomy.mjs";
import { normalizePublicUrl } from "../public-links.mjs";
import { activeLocale, DEFAULT_LOCALE } from "../i18n/index.mjs";

export function isVerifiedExternalUrl(url = "") {
  if (!url) {
    return false;
  }
  const normalized = normalizePublicUrl(url);
  const locale = activeLocale();
  const canonicalPath = locale !== DEFAULT_LOCALE && normalized.startsWith(`/${locale}/`) ? normalized.slice(locale.length + 1) : normalized;
  const canonical = canonicalPath.startsWith("/") ? new URL(canonicalPath, siteData.site.baseUrl).href : canonicalPath;
  return [url, normalized, canonical].some((value) => value && (liveSourceUrlSet.has(value) || liveSourceUrlSet.has(value.replace(/\/+$/, ""))));
}

// Rewrite a rendered page's local references to start at the site root. Only the
// 404 page needs this: the host serves the one file at whatever address was
// requested, so "assets/css/styles.css" would resolve under "/projects/missing/".
// Full URLs, other schemes and same-page "#fragment" links are left as they are.
export function rootAbsoluteReferences(html, base = new URL(siteData.site.baseUrl).pathname) {
  return html.replace(/(\s(?:href|src|data-search-data)=")([^"]*)"/g, (match, attribute, value) =>
    !value || /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(value) ? match : `${attribute}${base}${value.replace(/^\.\//, "")}"`);
}

// Backwards-compatible thin wrapper: slugToHref resolves a slug to a
// caller-relative clean directory URL. Every caller threads the CURRENT page dir.
export const slugToHref = (slug, currentDir = "", anchor = "") => hrefForSlug(slug, currentDir, anchor);

export const SLUG_FOR_DIR = (() => {
  const map = new Map();
  for (const slug of ALL_ROUTED_SLUGS) {
    map.set(urlDirForSlug(slug), slug);
  }
  return map;
})();
export const ROUTED_SLUG_SET = new Set(ALL_ROUTED_SLUGS);

// Resolve any author-supplied internal href to a caller-relative clean URL.
// Accepts:
//  - legacy "<slug>.html[#anchor]" literals (mapped via the taxonomy)
//  - root-absolute clean references "/<dir>/[#anchor]" (mapped back to a slug)
// and passes through external URLs, mailto/tel, bare "#anchor" fragments, and
// already-relative clean directory hrefs unchanged.
export function resolveInternalHref(href = "", currentDir = "") {
  if (!href || externalHref(href) || /^(mailto:|tel:|sms:|#)/i.test(href)) {
    return href;
  }
  const parsed = parseFlatHref(href);
  if (parsed) {
    return hrefForSlug(parsed.slug, currentDir, parsed.anchor);
  }
  // Root-absolute clean reference: "/projects/x/", "/about/", "/" (home).
  // Resolve by exact output dir first, then fall back to treating the final path
  // segment as a slug name (so "/partnership/" still maps to the program-subpage
  // slug whose real dir is "programs/partnership").
  if (href.startsWith("/")) {
    const [pathPart, anchorPart = ""] = href.split("#");
    const dir = pathPart.replace(/^\/+/, "").replace(/\/+$/, "");
    const anchor = anchorPart ? `#${anchorPart}` : "";
    // Video detail pages are generated under the local video index and
    // have no entry of their own in the static page taxonomy.
    if (/^video\/[a-zA-Z0-9_-]+$/.test(dir)) {
      return hrefForSlug("video", currentDir) + dir.slice("video/".length) + "/" + anchor;
    }
    const byDir = SLUG_FOR_DIR.get(dir);
    if (byDir) {
      return hrefForSlug(byDir, currentDir, anchor);
    }
    const lastSegment = dir.split("/").filter(Boolean).pop() || "index";
    if (ROUTED_SLUG_SET.has(lastSegment)) {
      return hrefForSlug(lastSegment, currentDir, anchor);
    }
    // Root-absolute reference to a generated root FILE (e.g. /version.json,
    // /feed.xml): resolve against the true site root via relPrefix so it stays
    // correct from any depth, including non-default-locale subtrees.
    if (/\.[a-z0-9]+$/i.test(dir)) {
      return `${relPrefix(currentDir)}${dir}${anchor}`;
    }
  }
  return href;
}

// Asset/root prefix for the CURRENT page directory, generalized to N levels:
// the number of path segments in the dir determines how many "../" hops reach
// the site root. Root pages (dir "") get "". projects/<x>/ (depth 2) get "../../".
export function relPrefix(currentDir = "") {
  if (!currentDir) {
    return "";
  }
  const depth = currentDir.split("/").filter(Boolean).length;
  return "../".repeat(depth);
}

export function absoluteUrl(filePath = "") {
  const baseUrl = siteData.site.baseUrl.endsWith("/") ? siteData.site.baseUrl : `${siteData.site.baseUrl}/`;
  let clean = String(filePath).replace(/^\/+/, "");
  if (clean === "index.html") {
    clean = "";
  } else if (clean.endsWith("/index.html")) {
    clean = clean.slice(0, -"index.html".length);
  }
  return new URL(clean, baseUrl).toString();
}

export function externalHref(href = "") {
  return /^https?:\/\//.test(href);
}
