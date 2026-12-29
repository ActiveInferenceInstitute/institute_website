import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compareExtracted, setActiveLocale, tr } from "../src/i18n/index.mjs";
import { directoryPage } from "../src/pages/directory.mjs";
import { resourcesPage } from "../src/pages/resources.mjs";
import { searchPage } from "../src/pages/search.mjs";
import { buildSearchIndex } from "../src/render/search.mjs";
import { collectionStructuredNode, faqStructuredNode } from "../src/render/seo.mjs";
import { siteData } from "../src/data.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

test("the committed string list matches the text the site renders", () => {
  const files = ["index.html", "es/index.html", "version.json", "src/content/i18n/_strings.json"];
  const before = files.map(file => statSync(root + file).mtimeMs);
  const result = spawnSync(process.execPath, ["src/build.mjs"], {
    cwd: root, encoding: "utf8", env: { ...process.env, I18N_EXTRACT: "check" },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /The committed string list matches the \d+ strings/);
  assert.deepEqual(files.map(file => statSync(root + file).mtimeMs), before, "the check must not write files");
});

test("programmatic pages and the search index follow the active locale", () => {
  try {
    setActiveLocale("es");
    const directory = directoryPage();
    assert.match(directory, /aria-label="Resumen del directorio"/);
    assert.match(directory, />Comunidad</);
    assert.match(directory, />Aprendizaje</);
    const resources = resourcesPage();
    assert.match(resources, /Directorio con búsqueda/);
    assert.match(resources, /Audiencia: /);
    assert.match(resources, /Aprendizaje/);
    const index = buildSearchIndex();
    assert.match(index, /"u":"https:\/\/activeinference\.institute\/es\/resources\/"/);
    assert.match(index, /window\.__SEARCH_PAGE_URL__ = "https:\/\/activeinference\.institute\/es\/search\/"/);
    assert.match(index, /"cl":"Página"/);
    assert.match(index, /"cl":"Repositorio"/);
    const search = searchPage();
    assert.match(search, /data-msg-min-chars="Escribe al menos dos caracteres para buscar\."/);
    assert.match(search, /aria-label="Resultados de búsqueda"/);
    const collection = collectionStructuredNode("es/projects", "https://activeinference.institute/es/projects/", "Proyectos", "");
    const listed = collection[1].itemListElement.map((item) => item.name);
    assert.ok(listed.includes(tr("Applied Active Inference Symposium")), "collection item titles must be localized");
    assert.ok(!listed.includes("Applied Active Inference Symposium"), "collection item titles must not stay English");
    const faqPage = siteData.pages.find((page) => page.qanda?.items?.length);
    assert.ok(faqPage);
    const faq = faqStructuredNode("https://activeinference.institute/es/example/", faqPage.qanda);
    assert.equal(faq.mainEntity[0].name, tr(faqPage.qanda.items[0].title));
    assert.equal(faq.mainEntity[0].acceptedAnswer.text, tr(faqPage.qanda.items[0].body));
    assert.notEqual(faq.mainEntity[0].name, faqPage.qanda.items[0].title);
  } finally {
    setActiveLocale("en");
  }
});

test("new and retired text are both reported", () => {
  const current = ["About", "New heading"];
  assert.deepEqual(compareExtracted(["About", "Old heading"], current), {
    missing: ["New heading"], outdated: ["Old heading"],
  });
  assert.deepEqual(compareExtracted(["New heading", "About"], current), { missing: [], outdated: [] });
  const committed = JSON.parse(readFileSync(root + "src/content/i18n/_strings.json", "utf8"));
  assert.equal(new Set(committed).size, committed.length, "the committed list repeats a string");
});
