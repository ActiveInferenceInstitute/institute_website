import fs from "node:fs";
import { siteData, ALL_ROUTED_SLUGS } from "./data.mjs";
import { activeLocale, DEFAULT_LOCALE, LOCALES } from "./i18n/index.mjs";
import { baseDirForSlug } from "./url-taxonomy.mjs";

const { forwards } = JSON.parse(fs.readFileSync(new URL("./content/inbound-forwards.json", import.meta.url), "utf8"));
const { redirects } = JSON.parse(fs.readFileSync(new URL("./url-taxonomy.json", import.meta.url), "utf8"));
const publicRoutes = new Set(ALL_ROUTED_SLUGS.map(baseDirForSlug));
const routeAliases = new Map(siteData.pages.map(page => [page.slug, baseDirForSlug(page.slug)]));
for (const [from, to] of Object.entries(redirects.map)) {
  if (!publicRoutes.has(from)) routeAliases.set(from, to.replace(/\/$/, ""));
}
const instituteHost = (host) => /(^|\.)activeinference\.(institute|org)$/.test(host);
const deadHosts = new Set(["octopus.activeinference.institute"]);
// Former hosts whose public equivalents are known. Archived newsletters keep
// the old URLs in source; render them at the working destination instead of
// silently stripping them to plain text.
const legacyHostDestinations = new Map([
  ["measure.activeinference.org", "https://measure.activeinference.institute/"],
  ["onboard.activeinference.org", "https://activeinference.institute/get-involved/"],
]);
const secureProfileHosts = new Set(["adeelrazi.org", "www.adeelrazi.org", "faculty.washington.edu", "jakubsmekal.com", "sandeepramesh.com", "www.sandeepramesh.com", "alvaradolab.com", "www.alvaradolab.com", "crowdsmart.ai"]);
const previousUrlDestinations = new Map(siteData.liveSources.sources
  .filter((source) => source.ok === true)
  .flatMap((source) => (source.previousUrls || []).map((url) => [url, source.url])));

export function normalizePublicUrl(value) {
  const input = String(value || "");
  let raw = previousUrlDestinations.get(input) || input;
  if (!/^https?:\/\//i.test(raw)) return raw;
  let url = new URL(raw);
  const replacement = legacyHostDestinations.get(url.hostname.toLowerCase());
  if (replacement) {
    raw = replacement;
    url = new URL(raw);
  }
  if (deadHosts.has(url.hostname)) return "";
  if (instituteHost(url.hostname) || secureProfileHosts.has(url.hostname)) url.protocol = "https:";
  if (url.hostname === "www.activeinference.institute") url.hostname = "activeinference.institute";
  const apex = new URL(siteData.site.baseUrl);
  const subdomain = url.hostname.endsWith(`.${apex.hostname}`) ? url.hostname.slice(0, -apex.hostname.length - 1) : "";
  if (forwards[subdomain] && url.pathname === "/") {
    url.hostname = apex.hostname;
    url.pathname = forwards[subdomain];
  }
  if (url.hostname === apex.hostname) {
    if (!url.pathname.endsWith("/") && !url.pathname.split("/").at(-1).includes(".")) url.pathname += "/";
    const parts = url.pathname.slice(1).split("/");
    const explicitLocale = LOCALES.find(locale => locale.code !== DEFAULT_LOCALE && locale.code === parts[0]);
    const route = (explicitLocale ? parts.slice(1) : parts).join("/").replace(/\/$/, "");
    const target = routeAliases.get(route) ?? route;
    // Only real page routes get a locale. Shared files and unknown paths retain
    // their stable pathname; an explicit language choice is never prefixed twice.
    if (publicRoutes.has(target)) {
      const locale = explicitLocale?.code || activeLocale();
      const prefix = locale === DEFAULT_LOCALE ? "" : `${locale}/`;
      return `/${prefix}${target ? target + "/" : ""}${url.search}${url.hash}`;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  }
  return raw.replace(/^http:/i, url.protocol === "https:" ? "https:" : "http:");
}

export function normalizePublicAnchors(html) {
  return html.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, (anchor, label) => {
    const match = anchor.match(/\bhref="([^"]*)"/i);
    if (!match) return anchor;
    const href = normalizePublicUrl(match[1]);
    if (!href) return label;
    let result = anchor.replace(match[0], `href="${href}"`);
    if (href.startsWith("/")) result = result.replace(/\s+(?:target|rel)="[^"]*"/gi, "");
    return result;
  });
}
