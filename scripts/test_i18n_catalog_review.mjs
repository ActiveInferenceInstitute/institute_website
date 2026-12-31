import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { looksLikeIdentifier, reviewFallbacks, translationDefects } from "./i18n_translate.mjs";
import { projectCatalogFixture } from "./project_catalog_fixture.mjs";

// Capture real renderer requests in memory; never invoke the build or write extraction output.
process.env.I18N_EXTRACT = "1";
const { DEFAULT_LOCALE, NON_DEFAULT_LOCALES, extractedStrings, governanceCopy, setActiveLocale, tr } = await import("../src/i18n/index.mjs");
const { loadProjectsData, siteData } = await import("../src/data.mjs");
const { urlDirForSlug } = await import("../src/url-taxonomy.mjs");
const { projectCatalogSection } = await import("../src/pages/projects.mjs");
const { homeInstituteosGate, instituteosFeatureSections } = await import("../src/render/feature-sections.mjs");
const { layout } = await import("../src/render/layout.mjs");
const { renderNarrativeBody } = await import("../src/render/narrative.mjs");
const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const extracted = readJson("../src/content/i18n/_strings.json");
const data = loadProjectsData();
const projects = data.projects;
try {
  setActiveLocale(DEFAULT_LOCALE);
  data.projects = projectCatalogFixture();
  const body = projectCatalogSection("projects") + homeInstituteosGate() + instituteosFeatureSections({ slug: "instituteos" }, "instituteos");
  layout({ title: "Projects", description: "", currentDir: "projects", slug: "projects", body });
} finally {
  data.projects = projects;
  setActiveLocale(DEFAULT_LOCALE);
}
const requiredKeys = new Set([...extracted, ...extractedStrings()]);
const placeholders = text => (text.match(/\{[A-Za-z]\w*\}/gu) || []).sort();
const paragraphs = text => text.trim().split(/\n\s*\n/u);
const listItems = text => (renderNarrativeBody(text).match(/<li>/gu) || []).length;

test("the audit uses reviewed wording and accounts for every curated archive body", () => {
  const cli = fileURLToPath(new URL("./i18n_audit.mjs", import.meta.url));
  const report = JSON.parse(execFileSync(process.execPath, [cli, "--json", "--archives"], {
    encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  }));
  assert.deepEqual(report.locales.map(row => row.code), NON_DEFAULT_LOCALES.map(locale => locale.code));
  const pages = siteData.pages.filter(({ slug }) =>
    /^(?:projects|ecosystem|strategy|grants|years|video|newsletter)(?:\/|$)/u.test(urlDirForSlug(slug)));
  const bodies = pages.flatMap(({ sections }) => sections.filter(section => section.body?.trim()));
  for (const { code, findings, archives } of report.locales) {
    for (const key of Object.keys(governanceCopy(code))) {
      assert.ok(!findings.missing.includes(key), code + ": missed reviewed copy");
    }
    assert.equal(archives.groups.reduce((n, row) => n + row.pages, 0), pages.length);
    assert.equal(archives.groups.reduce((n, row) => n + row.bodies, 0), bodies.length);
    try {
      setActiveLocale(code);
      const differing = bodies.filter(({ body }) => tr(body) !== body);
      assert.equal(archives.groups.reduce((n, row) => n + row.different, 0), differing.length);
    } finally {
      setActiveLocale(DEFAULT_LOCALE);
    }
    for (const row of archives.groups) {
      assert.equal(row.bodies, row.different + row.identical + row.fallback);
    }
    const fallbacks = archives.groups.reduce((n, row) => n + row.fallback, 0);
    assert.equal(archives.fallbacks.length, fallbacks);
    for (const gap of archives.fallbacks) {
      assert.ok(gap.route.startsWith("/" + code + "/"));
      assert.ok(["missing", "empty", "placeholderMismatch"].includes(gap.reason));
      assert.equal(typeof gap.extracted, "boolean");
    }
  }
});

function reviewedCatalog(code) {
  const catalog = readJson(`../src/content/i18n/${code}.json`);
  const copy = governanceCopy(code);
  for (const [source, translation] of Object.entries(copy)) {
    assert.ok(extracted.includes(source), `${code}: unused governance key ${source}`);
    assert.ok(!Object.hasOwn(catalog, source), `${code}: duplicate governance key ${source}`);
    assert.ok(typeof translation === "string" && translation.trim() && translation !== source, `${code}: governance translation required`);
  }
  return { ...catalog, ...copy };
}

// "Type" labels a filter and table columns. A machine draft had read it as the verb.
test("the Type label is a noun in every language", () => {
  const nouns = { ar: "النوع", de: "Typ", es: "Tipo", fr: "Type", hi: "प्रकार", it: "Tipo", ja: "タイプ", ko: "유형", pt: "Tipo", ru: "Тип", zh: "类型" };
  for (const { code } of NON_DEFAULT_LOCALES) assert.equal(reviewedCatalog(code).Type, nouns[code], code);
});

// Strings left in English on purpose until a speaker reviews a translation.
const heldForReview = reviewFallbacks();
const held = Object.fromEntries(NON_DEFAULT_LOCALES.map(({ code }) => [code, new Set(heldForReview[code])]));

test("English held for review is listed exactly and renders as English", () => {
  for (const [code, keys] of Object.entries(heldForReview)) {
    assert.ok(held[code], `${code}: unknown locale`);
    assert.equal(held[code].size, keys.length, `${code}: repeated entry`);
    const catalog = reviewedCatalog(code);
    try {
      setActiveLocale(code);
      for (const source of keys) {
        assert.ok(extracted.includes(source), `${code}: not a current string: ${source}`);
        assert.ok(!Object.hasOwn(catalog, source), `${code}: has a translation, remove it from the list: ${source}`);
        assert.equal(tr(source), source);
      }
    } finally {
      setActiveLocale(DEFAULT_LOCALE);
    }
  }
});

for (const { code } of NON_DEFAULT_LOCALES) {
  test(`${code}: every current extracted and rendered UI key has committed copy or is held for review`, () => {
    const catalog = reviewedCatalog(code);
    for (const source of requiredKeys) {
      if (held[code].has(source)) continue;
      assert.equal(typeof catalog[source], "string", `${code}: absent key ${source}`);
      assert.ok(catalog[source].trim(), `${code}: empty key ${source}`);
    }
  });
  test(`${code}: no translation is a placeholder identifier`, () => {
    const catalog = reviewedCatalog(code);
    const flagged = [...requiredKeys].filter(source => looksLikeIdentifier(catalog[source], source));
    assert.deepEqual(flagged.map(source => `${source} => ${catalog[source]}`), []);
  });
  test(`${code}: no translation carries leftover placeholders or stray underscores`, () => {
    const flagged = Object.entries(reviewedCatalog(code)).filter(([source, value]) => translationDefects(value, source).length);
    assert.deepEqual(flagged.map(([source, value]) => `${translationDefects(value, source)}: ${source} => ${value}`), []);
  });
  test(`${code}: translation cannot introduce slots into plain text`, () => {
    const catalog = reviewedCatalog(code);
    try {
      setActiveLocale(code);
      for (const source of requiredKeys) {
        if (source.includes("{") || held[code].has(source)) continue;
        const value = catalog[source];
        assert.equal(tr(source), placeholders(value).length ? source : value, source);
      }
    } finally {
      setActiveLocale(DEFAULT_LOCALE);
    }
  });
  test(`${code}: all multiline passages and UI placeholders preserve source structure`, () => {
    const catalog = reviewedCatalog(code);
    for (const source of requiredKeys) {
      if (held[code].has(source) || (!source.includes("\n") && !source.includes("{"))) continue;
      const translated = catalog[source];
      assert.equal(typeof translated, "string", `${code}: missing ${source}`);
      assert.equal(paragraphs(translated).length, paragraphs(source).length, `${code}: paragraph loss/duplication: ${source}`);
      assert.equal(listItems(translated), listItems(source), `${code}: rendered list item loss/duplication: ${source}`);
      assert.deepEqual(placeholders(translated), placeholders(source), `${code}: interpolation slots changed: ${source}`);
      assert.doesNotMatch(translated, /\{K\d+\}/u, `${code}: untranslated model mask: ${source}`);
      for (const contact of source.match(/\b[^\s@]+@[^\s@]+\.[^\s@.]+/gu) || []) {
        assert.ok(translated.includes(contact), `${code}: missing public contact ${contact}`);
      }
    }
  });
}
