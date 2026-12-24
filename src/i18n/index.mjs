// ── Internationalization core ────────────────────────────────────────────────
// Build-time i18n for the static site. There is NO runtime translation: the CSP
// forbids the browser from making any network request (connect-src 'none'), so
// every language is fully pre-rendered at build time. This module owns three
// things:
//   1. the locale registry (src/i18n/locales.json),
//   2. the active-locale context the build sets once per locale pass, and
//   3. tr(): the translate-a-source-string accessor render code calls.
//
// Translation catalogs are committed JSON (src/content/i18n/<code>.json), keyed
// by the exact English source string. They are produced offline by
// scripts/i18n_translate.mjs (which may call a local Ollama model or any API)
// and reviewed in PRs — so the build itself stays pure, deterministic, and
// byte-stable. Missing keys fall back to English, so a partially-translated
// locale never produces a broken page.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isIdentifierTranslation } from "./identifiers.mjs";

const _dir = path.dirname(fileURLToPath(import.meta.url));
const _config = JSON.parse(fs.readFileSync(path.join(_dir, "locales.json"), "utf8"));

export const DEFAULT_LOCALE = _config.defaultLocale;
export const LOCALES = _config.locales;
export const LOCALE_BY_CODE = new Map(LOCALES.map((locale) => [locale.code, locale]));
export const NON_DEFAULT_LOCALES = LOCALES.filter((locale) => locale.code !== DEFAULT_LOCALE);

export function localeMeta(code) {
  return LOCALE_BY_CODE.get(code) || LOCALE_BY_CODE.get(DEFAULT_LOCALE);
}

export function isDefaultLocale(code) {
  return code === DEFAULT_LOCALE;
}

// ── Catalog loading (lazy, cached per locale) ────────────────────────────────
const catalogDir = path.join(_dir, "..", "content", "i18n");
const _catalogCache = new Map();
// Keep wording about appointments together for cross-language review.
const governance = JSON.parse(fs.readFileSync(path.join(catalogDir, "_governance.json"), "utf8"));

export function governanceCopy(code) {
  return Object.fromEntries(Object.entries(governance).map(([source, translations]) => [source, translations[code]]));
}

// Compare multisets so a translation can reorder slots but never add, drop
// or duplicate them. Include plain source strings in this check, since an
// unrecovered translation mask such as {K1} can appear only in the output.
function slots(text) {
  return (text.match(/\{[A-Za-z]\w*\}/gu) || []).sort().join("\n");
}

function catalogFor(code) {
  if (_catalogCache.has(code)) {
    return _catalogCache.get(code);
  }
  let catalog = {};
  const file = path.join(catalogDir, `${code}.json`);
  if (fs.existsSync(file)) {
    try {
      const entries = { ...JSON.parse(fs.readFileSync(file, "utf8")), ...governanceCopy(code) };
      // Filter once in memory and keep the original file available for review.
      catalog = Object.fromEntries(Object.entries(entries).filter(([source, value]) =>
        typeof value === "string" && slots(source) === slots(value) && !isIdentifierTranslation(source, value)
      ));
    } catch {
      catalog = {};
    }
  }
  _catalogCache.set(code, catalog);
  return catalog;
}

// ── Active-locale context (set once per build locale pass) ────────────────────
let _active = DEFAULT_LOCALE;

export function setActiveLocale(code) {
  _active = LOCALE_BY_CODE.has(code) ? code : DEFAULT_LOCALE;
}

export function activeLocale() {
  return _active;
}

// Numeric UI values use the same locale as their translated surrounding text.
// Identifiers, dates and provenance hashes are deliberately not passed here.
export function formatNumber(value) {
  return Number(value).toLocaleString(_active);
}

// ── Extraction mode ──────────────────────────────────────────────────────────
// When I18N_EXTRACT is set, every tr() source string is recorded so the
// translate pipeline knows the exact set of strings that need translating.
export const CHECK_EXTRACTION = process.env.I18N_EXTRACT === "check";
const _extract = CHECK_EXTRACTION || process.env.I18N_EXTRACT === "1";
const _extracted = new Set();

export function extractedStrings() {
  return [..._extracted];
}

export function serializeExtraction(strings) {
  const sorted = [...strings].sort((a, b) => a.localeCompare(b, DEFAULT_LOCALE));
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

export function checkExtracted(committed, strings) {
  if (committed === serializeExtraction(strings)) return;
  const listed = JSON.parse(committed);
  if (!Array.isArray(listed)) throw new Error("Expected an array in _strings.json");
  const previous = new Set(listed);
  const current = new Set(strings);
  const added = [...current].filter(key => !previous.has(key));
  const removed = [...previous].filter(key => !current.has(key));
  throw new Error([
    "Stale src/content/i18n/_strings.json. Run npm run i18n:extract and review the catalog changes.",
    `Added ${added.length}, removed ${removed.length}, duplicates ${listed.length - previous.size}.`,
    ...added.map(key => "+ " + JSON.stringify(key)),
    ...removed.map(key => "- " + JSON.stringify(key)),
  ].join("\n"));
}

export function writeExtracted(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, serializeExtraction(_extracted), "utf8");
  return _extracted.size;
}

// ── tr(): translate a user-visible English source string ─────────────────────
// Returns the active-locale translation, falling back to the source text. Only
// non-empty strings are translatable; anything else passes through untouched so
// callers can wrap freely. In extract mode the source string is recorded.
export function tr(text) {
  if (typeof text !== "string" || text.trim() === "") {
    return text;
  }
  // Record ONLY on the default-locale pass. The build renders every routed page
  // once per locale, and some tr() arguments are content values rather than
  // English literals — on a non-default pass those arrive already translated, so
  // recording them seeded the "source" catalog with Korean, Japanese, and Italian
  // strings and asked the translator to translate them again.
  if (_extract && _active === DEFAULT_LOCALE) {
    _extracted.add(text);
  }
  if (_active === DEFAULT_LOCALE) {
    return text;
  }
  const catalog = catalogFor(_active);
  const hit = catalog[text];
  return typeof hit === "string" && hit.trim() !== "" ? hit : text;
}
