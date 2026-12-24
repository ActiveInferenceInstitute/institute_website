import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { projectCatalogFixture } from "./project_catalog_fixture.mjs";
import { isIdentifierTranslation } from "../src/i18n/identifiers.mjs";

// Keep these synthetic project states separate from the real extraction pass.
process.env.I18N_EXTRACT = "1";
const {
  DEFAULT_LOCALE, NON_DEFAULT_LOCALES, checkExtracted, extractedStrings,
  governanceCopy, serializeExtraction, setActiveLocale, tr,
} = await import("../src/i18n/index.mjs");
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

test("the complete renderer extraction matches the committed worklist without updating it", () => {
  // A new process isolates production requests from the synthetic project fixture.
  const cli = fileURLToPath(new URL("../src/build.mjs", import.meta.url));
  const worklist = new URL("../src/content/i18n/_strings.json", import.meta.url);
  const before = readFileSync(worklist, "utf8");
  const output = execFileSync(process.execPath, [cli], {
    encoding: "utf8", env: { ...process.env, I18N_EXTRACT: "check" },
  });
  assert.match(output, /Checked \d+ extracted source strings/);
  assert.equal(readFileSync(worklist, "utf8"), before);
});

test("extraction rejects additions, removals, replacements, duplicates and noncanonical order", () => {
  const current = ["Alpha", "Beta"];
  const original = serializeExtraction(current);
  assert.doesNotThrow(() => checkExtracted(original, ["Beta", "Alpha"]));
  assert.throws(() => checkExtracted(original, [...current, "New label"]), /Added 1, removed 0.*\n\+ "New label"/);
  assert.throws(() => checkExtracted(original, ["Alpha"]), /Added 0, removed 1.*\n- "Beta"/);
  assert.throws(() => checkExtracted(original, ["Alpha", "New label"]), /Added 1, removed 1/);
  assert.throws(() => checkExtracted(serializeExtraction(["Alpha", ...current]), current), /duplicates 1/);
  assert.throws(() => checkExtracted(JSON.stringify(["Beta", "Alpha"], null, 2) + "\n", current), /Stale/);
});

test("localized-only labels never enter the English worklist", () => {
  const before = extractedStrings();
  try {
    setActiveLocale(NON_DEFAULT_LOCALES[0].code);
    tr("A localized-only test label");
    assert.deepEqual(extractedStrings(), before);
  } finally {
    setActiveLocale(DEFAULT_LOCALE);
  }
});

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
    const catalog = reviewedCatalog(code);
    assert.deepEqual(findings.identifier, Object.keys(catalog).filter(key => isIdentifierTranslation(key, catalog[key])));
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
      assert.ok(["missing", "empty", "placeholderMismatch", "identifier"].includes(gap.reason));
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

for (const { code } of NON_DEFAULT_LOCALES) {
  test(`${code}: every current extracted and rendered UI key has committed copy`, () => {
    const catalog = reviewedCatalog(code);
    const missing = [...requiredKeys].filter(key => typeof catalog[key] !== "string" || !catalog[key].trim());
    assert.deepEqual(missing, [], `${code}: ${missing.length} missing or empty translations`);
  });
  test(`${code}: no catalog value substitutes an identifier for text`, () => {
    const catalog = reviewedCatalog(code);
    const invalid = Object.keys(catalog).filter(key => isIdentifierTranslation(key, catalog[key]));
    assert.deepEqual(invalid, [], `${code}: identifiers require translation review`);
  });
  test(`${code}: missing copy, unexpected slots and identifiers fall back to the English source`, () => {
    const catalog = reviewedCatalog(code);
    try {
      setActiveLocale(code);
      for (const source of requiredKeys) {
        if (source.includes("{")) continue;
        const value = catalog[source];
        const rejected = typeof value !== "string" || !value.trim() || placeholders(value).length || isIdentifierTranslation(source, value);
        assert.equal(tr(source), rejected ? source : value, source);
      }
    } finally {
      setActiveLocale(DEFAULT_LOCALE);
    }
  });
  test(`${code}: all multiline passages and UI placeholders preserve source structure`, () => {
    const catalog = reviewedCatalog(code);
    for (const source of requiredKeys) {
      if (!source.includes("\n") && !source.includes("{")) continue;
      const translated = catalog[source];
      // Coverage above reports every missing entry. Check all remaining structures.
      if (typeof translated !== "string" || !translated.trim()) continue;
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
