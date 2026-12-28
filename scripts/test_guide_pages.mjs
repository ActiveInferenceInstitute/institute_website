import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { readingPages, readingIndex, reference } from "../src/pages/guide.mjs";
import { fileURLToPath } from "node:url";

import { GUIDE_PAGES_FILE, GUIDE_SITEMAP_FILE, buildGuideSitemap, readGuidePages } from "../src/lib/guide-pages.mjs";

const repository = resolve(fileURLToPath(new URL("..", import.meta.url)));
const read = (file) => readFileSync(join(repository, file), "utf8");

function withPages(payload, run) {
  const root = mkdtempSync(join(tmpdir(), "guide-"));
  try {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, GUIDE_PAGES_FILE), JSON.stringify(payload));
    return run(root);
  } finally {
    rmSync(root, { recursive: true });
  }
}

test("the guide sitemap lists every committed page and is announced", () => {
  const { count, pages } = readGuidePages(repository);
  const sitemap = read(GUIDE_SITEMAP_FILE);
  assert.equal(sitemap, buildGuideSitemap(repository));
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]), pages.map((page) => page.url));
  assert.match(read("robots.txt"), /^Sitemap: https:\/\/activeinference\.institute\/sitemap-guide\.xml$/m);
  assert.match(read("llms.txt"), new RegExp(`${GUIDE_PAGES_FILE.replaceAll(".", "\\.")}\\): ${count} pages`));
});

test("registered guide field pages exist in the page list", () => {
  const urls = new Set(readGuidePages(repository).pages.map((page) => page.url));
  const sources = JSON.parse(read("src/content/live-sources.json")).sources.filter((source) => source.id.startsWith("guide-field"));
  assert.ok(sources.length > 1);
  for (const source of sources) assert.ok(urls.has(source.url), source.id);
});

test("the build refuses incomplete, repeated, miscounted and foreign pages", () => {
  const page = { number: 1, title: "Welcome", description: "Start here", url: "https://guide.activeinference.institute/welcome-1" };
  assert.equal(withPages({ count: 1, pages: [page] }, readGuidePages).count, 1);
  for (const payload of [
    { count: 1, pages: [{ ...page, title: " " }] },
    { count: 1, pages: [{ ...page, description: "" }] },
    { count: 1, pages: [{ ...page, url: "https://example.org/welcome-1" }] },
    { count: 2, pages: [page, page] },
    { count: 2, pages: [page] },
    { count: 0, pages: [] },
  ]) {
    assert.throws(() => withPages(payload, readGuidePages), /guide-pages\.json/);
  }
});

test("the static directory and site search preserve every published address in every locale", () => {
  const { pages } = readGuidePages(repository);
  const { defaultLocale, locales } = JSON.parse(read("src/i18n/locales.json"));
  for (const { code } of locales) {
    const prefix = code === defaultLocale ? "" : code + "/";
    const html = read(prefix + "resources/index.html");
    const search = read(prefix + "assets/js/search-data.js");
    const directory = html.split('id="guide-entries"')[1]?.split("</section>")[0];
    assert.ok(directory, code);
    assert.equal((directory.match(/class="guide-entry"/g) || []).length, pages.length, code);
    const entries = JSON.parse(search.split("\n")[0].split(" = ")[1].slice(0, -1));
    const indexed = new Set(entries.map(entry => entry.u));
    for (const { number, url } of pages) {
      assert.ok(directory.includes('id="guide-page-' + number + '"'), code + " " + number);
      assert.ok(directory.includes('href="' + url + '"'), code + " " + url);
      assert.ok(indexed.has(url), code + " " + url);
    }
  }
});

test("reading edition has complete static articles, one canonical, and the original bookmarks", () => {
  const { pages } = readGuidePages(repository);
  const { articles, rows } = JSON.parse(read("data/guide-articles.json"));
  const site = JSON.parse(read("src/content/site.json"));
  const sitemap = read("sitemap.xml");
  const hub = read("guide/index.html");
  const rendered = readingPages();
  const titles = new Set(), descriptions = new Set();
  assert.equal(rendered.length, pages.length + 1);
  assert.equal(rendered[0].render().trim(), hub.trim());
  const indexed = JSON.parse(readingIndex().slice("window.guideSearchData = ".length).slice(0, -2));
  assert.equal(readingIndex(), read("guide/search-data.js"));
  assert.deepEqual(indexed.entries.map(row => row[0]), pages.map(p => p.number));
  const facts = JSON.parse(read("data/institute-facts.json")).count;
  for (const [i,{number, url}] of pages.entries()) {
    const {file, render} = rendered[i + 1];
    assert.equal(file, `guide/${number}/index.html`);
    const html = read(file);
    assert.equal(render().replace(/[ \t]+$/gm, ""), html, file);
    const target = new URL(`guide/${number}/`,site.baseUrl).href;
    assert.ok(hub.includes(`href="${number}/"`));
    assert.ok(html.includes(`href="${url}"`),file);
    assert.ok(html.includes(`rel="canonical" href="${target}"`),file);
    assert.equal((html.match(/rel="canonical"/g)||[]).length, 1);
    assert.equal((html.match(/<h1[ >]/g)||[]).length, 1);
    assert.ok(sitemap.includes(`<loc>${target}</loc>`),file);
    assert.doesNotMatch(html, /<link [^>]*hreflang=|content="noindex|<iframe|<form[ >]|<embed|<formula|\/blobs\/docs\/|docs\.superhuman\.com|coda\.io/i);
    const body = html.split('class="reading-body">')[1];
    assert.ok(body && body.includes("<p>"), file);
    titles.add(html.match(/<title>(.+?)<\/title>/)[1]);
    descriptions.add(html.match(/<meta name="description" content="([^"]+)"/)[1]);
    const tables = articles[i].blocks.filter(b => b.kind === "table" || b.kind === "facts");
    const sizes = [...html.matchAll(/<tbody [^>]+>([\s\S]*?)<\/tbody>/g)].map(m => (m[1].match(/<tr>/g)||[]).length);
    assert.deepEqual(sizes,tables.map(t => t.kind === "facts" ? facts : t.rows.length),file);
    for (const table of tables) for (const id of table.rows || []) assert.equal(rows[id].length,table.columns.length);
  }
  assert.equal(titles.size, pages.length);
  assert.equal(descriptions.size, pages.length);
  assert.match(read("guide/19/index.html"), /Scientific Advisory Board advises, and Officers manage operations/);
  for (const {code} of JSON.parse(read("src/i18n/locales.json")).locales) {
    const html = read((code === "en" ? "" : code + "/") + "resources/index.html");
    for (const p of pages) assert.ok(html.includes(`/guide/${p.number}/"`),code + " " + p.number);
  }
});

test("scientific terminology survives projection into the article and search index", () => {
  for (const file of ["guide/189/index.html", "guide/search-data.js"]) {
    const content = read(file);
    assert.match(content, /global neuronal workspace/i);
    assert.doesNotMatch(content, /(?:global|neuronal) project materials/i);
  }
});

test("a URL, page or anchor outside the reading contract stops the build", () => {
  for (const url of ["https://doi.org.example.com/10.1/bad","javascript:alert(1)",
    "https://example.org@github.com/private","https://github.com/a?token=x","http://doi.org/10.1/bad"])
    assert.throws(() => reference({url}));
  assert.throws(() => reference({page: -1}));
  assert.throws(() => reference({page: 19, heading: -1}));
  assert.throws(() => reference({source: "absent-source"}));
});

test("the optional search can find text inside a page or table, and restores every page", () => {
  const model = {};
  runInNewContext(read("guide/search-data.js"), {window:model});
  const {entries,rows} = model.guideSearchData;
  const items = new Map(entries.map(([n]) => [`[data-reading="${n}"]`,{querySelector:() => ({})}]));
  let change;
  const input = {addEventListener:(_,fn) => {change = fn;}};
  const output = {};
  const tools = {querySelector:s => s === "input" ? input : output};
  const document = {getElementById:() => tools, querySelectorAll:() => [],
    querySelector:s => items.get(s) || {}};
  runInNewContext(read("assets/js/guide.js"), {window:model, document, URL,
    location:{href:"https://example.org/guide/"}, requestAnimationFrame:fn => fn(), cancelAnimationFrame:()=>{}});
  for (const [n,query] of [[19,"facilitators support projects"],[171,rows[entries.find(e => e[0] === 171)[2][0]]]]) {
    input.value = query.toUpperCase();
    change();
    assert.equal(items.get(`[data-reading="${n}"]`).hidden,false);
    assert.ok([...items.values()].some(e => e.hidden));
  }
  input.value = "unmatchedquery987654";
  change();
  assert.match(output.textContent,/No matching/);
  input.value = "";
  change();
  assert.ok([...items.values()].every(e => !e.hidden));
});
