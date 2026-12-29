import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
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
