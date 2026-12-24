import { readFileSync } from "node:fs";
import { DEFAULT_LOCALE, NON_DEFAULT_LOCALES, governanceCopy, setActiveLocale, tr } from "../src/i18n/index.mjs";
import { isIdentifierTranslation } from "../src/i18n/identifiers.mjs";
import { urlDirForSlug } from "../src/url-taxonomy.mjs";

const catalogs = new URL("../src/content/i18n/", import.meta.url);
const readJson = (name) => JSON.parse(readFileSync(new URL(name, catalogs), "utf8"));
const markers = (text) => (text.match(/\{[A-Za-z][\w]*\}/g) || []).sort().join("\n");
const paragraphs = (text) => text.trim().split(/\r?\n(?:[ \t]*\r?\n)+/).length;
const source = readJson("_strings.json");
if (!Array.isArray(source) || !source.length || source.some((key) => typeof key !== "string")) {
  throw new Error("Malformed extracted i18n source keys");
}
const keys = new Set(source);

// Read current curated bodies independently of the last extraction. Generated
// transcript and newsletter detail pages have a separate canonical policy.
const archivePages = [];
const includeArchives = process.argv.includes("--archives");
if (includeArchives) {
  const { siteData } = await import("../src/data.mjs");
  const sections = new Set(["projects", "strategy", "grants", "years", "ecosystem", "video", "newsletter"]);
  for (const { slug, sections: articles } of siteData.pages) {
    const [section, detail] = urlDirForSlug(slug).split("/");
    if (sections.has(section)) archivePages.push({ slug, section, level: detail ? "detail" : "index", articles });
  }
}

function auditArchives(code, catalog) {
  const groups = new Map();
  const fallbacks = [];
  setActiveLocale(code);
  try {
    for (const { slug, section, level, articles } of archivePages) {
      const id = section + "/" + level;
      if (!groups.has(id)) groups.set(id, { section, level, pages: 0, bodies: 0, different: 0, identical: 0, fallback: 0 });
      const row = groups.get(id);
      row.pages++;
      for (const { heading, body } of articles) {
        if (!body?.trim()) continue;
        row.bodies++;
        if (tr(body) !== body) row.different++;
        else if (catalog[body] === body) row.identical++;
        else {
          row.fallback++;
          const value = catalog[body];
          const reason = !Object.hasOwn(catalog, body) ? "missing"
            : typeof value !== "string" || !value.trim() ? "empty"
            : isIdentifierTranslation(body, value) ? "identifier" : "placeholderMismatch";
          fallbacks.push({ route: "/" + urlDirForSlug(slug) + "/", heading, reason, extracted: keys.has(body) });
        }
      }
    }
  } finally {
    setActiveLocale(DEFAULT_LOCALE);
  }
  return { groups: [...groups.values()], fallbacks };
}

const summary = NON_DEFAULT_LOCALES.map(({ code }) => {
  const catalog = readJson(`${code}.json`);
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
    throw new Error(`Malformed translation catalog: ${code}`);
  }
  Object.assign(catalog, governanceCopy(code));
  const missing = [];
  const empty = [];
  const placeholderMismatch = [];
  const paragraphMismatch = [];
  for (const key of keys) {
    if (!Object.hasOwn(catalog, key)) {
      missing.push(key);
      continue;
    }
    const value = catalog[key];
    if (typeof value !== "string" || !value.trim()) {
      empty.push(key);
      continue;
    }
    if (markers(key) !== markers(value)) placeholderMismatch.push(key);
    if (paragraphs(key) !== paragraphs(value)) paragraphMismatch.push(key);
  }
  const obsolete = Object.keys(catalog).filter((key) => !keys.has(key)).sort();
  // Include non-default-only lookups and retained entries outside the worklist.
  const identifier = Object.keys(catalog).filter(key => isIdentifierTranslation(key, catalog[key]));
  const row = { code, findings: { missing, empty, obsolete, placeholderMismatch, paragraphMismatch, identifier } };
  if (includeArchives) row.archives = auditArchives(code, catalog);
  return row;
});

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ sourceKeys: keys.size, locales: summary }, null, 2));
} else {
  console.log(`${keys.size} extracted source keys`);
  for (const { code, findings, archives } of summary) {
    console.log(`${code}  ${Object.entries(findings).map(([kind, entries]) => `${kind}=${entries.length}`).join("  ")}`);
    for (const gap of archives?.fallbacks || []) {
      console.log(`  ${gap.route} ${gap.heading}  ${gap.reason}${gap.extracted ? "" : " (outside extraction)"}`);
    }
  }
}
