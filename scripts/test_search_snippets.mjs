import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { siteData } from "../src/data.mjs";
import { DEFAULT_LOCALE, setActiveLocale } from "../src/i18n/index.mjs";
import { sessionLabel } from "../src/lib/text.mjs";
import { newsletterIssuePage, newsletterOriginalUrl } from "../src/pages/newsletter.mjs";
import { loadVideoRecords, videoSearchDescription, videoSearchTitle } from "../src/pages/video-detail.mjs";
import { sourceFor } from "../src/render/links.mjs";
import { sectionHeading } from "../src/render/components.mjs";
import { pageActions } from "../src/render/page-sections.mjs";
import { publicPage } from "../src/render/pages.mjs";
import { searchSummary } from "../src/render/seo.mjs";

beforeEach(() => setActiveLocale(DEFAULT_LOCALE));
const head = (html, pattern) => html.match(pattern)?.[1];

test("a search summary is complete, short and never ends in an ellipsis", () => {
  const long = "word ".repeat(40).trim();
  const opening = "This opening sentence is long enough to stand alone as a search description.";
  assert.equal(searchSummary(["Short text."]), "Short text.");
  assert.equal(searchSummary([`${opening} The ${long}.`]), opening);
  assert.equal(searchSummary([`${long}.`, "A subtitle that fits."]), "A subtitle that fits.");
  assert.equal(searchSummary([`${long}.`, `${"clause ".repeat(12).trim()}, ${long}`]), "clause ".repeat(12).trim());
  assert.equal(searchSummary([`${"あ".repeat(40)}。${"い".repeat(200)}。`]), `${"あ".repeat(40)}。`);
  assert.equal(searchSummary([]), "");
  // An abbreviation followed by lowercase text does not end a sentence.
  assert.doesNotMatch(searchSummary([`${opening.slice(0, -1)}, e.g. this one, ${long}.`, "Fallback text."]), /e\.g\.$/);
});

test("page titles never repeat the brand and stay within the search length budget", () => {
  const sample = siteData.instituteos.newsletter.records[0];
  const branded = head(
    newsletterIssuePage({ ...sample, title: "Active Inference Institute newsletter" }),
    /<title>([^<]*)<\/title>/,
  );
  assert.equal(branded.split("Active Inference Institute").length - 1, 1, branded);
  const long = head(
    newsletterIssuePage({ ...sample, title: "A very long newsletter issue title that runs well past the search result limit " + "with many words" }),
    /<title>([^<]*)<\/title>/,
  );
  assert.ok(long.length <= 70, long);
});

test("every curated page has a complete description in every language", () => {
  for (const locale of ["en", "de", "ja", "ar"]) {
    setActiveLocale(locale);
    for (const page of siteData.pages) {
      const description = head(publicPage(page), /<meta name="description" content="([^"]*)">/);
      assert.ok(description, `${locale} ${page.slug}`);
      assert.doesNotMatch(description, /…$/, `${locale} ${page.slug}`);
    }
  }
});

test("no two video sessions share a search title or description", () => {
  const records = loadVideoRecords();
  for (const describe of [videoSearchTitle, videoSearchDescription]) {
    const seen = new Map();
    for (const record of records) {
      const text = describe(record);
      assert.equal(seen.get(text), undefined, `${record.id} repeats ${seen.get(text)}: ${text}`);
      seen.set(text, record.id);
    }
  }
  assert.ok(records.every((record) => videoSearchDescription(record).length <= 160));
});

test("a count in a heading needs no translation of its own", () => {
  const heading = { title: "All {n} recorded sessions", titleValues: { n: 1234 } };
  assert.match(sectionHeading(heading), /<h2>All 1234 recorded sessions<\/h2>/);
  setActiveLocale("es");
  assert.match(sectionHeading(heading), /<h2>Todas las 1234 sesiones grabadas<\/h2>/);
});

test("field pages offer a next step on this site before an external link", () => {
  const fields = siteData.pages.filter((page) => page.slug.startsWith("active-inference-and-"));
  assert.ok(fields.length);
  for (const page of fields) {
    const actions = pageActions(page);
    assert.deepEqual(actions.slice(0, 2).map((action) => action.href), ["/learning/", "/get-involved/"]);
    assert.ok(actions[2].sourceId, page.slug);
    assert.deepEqual(actions.slice(2, -1), page.primaryActions.filter((action) => action.href !== "/active-inference/"));
    // The last button leads to the public guide: its page on the same field, or its list of fields.
    const guide = sourceFor(actions.at(-1).sourceId);
    assert.ok(guide?.url.startsWith("https://guide.activeinference.institute/"), page.slug);
  }
  const quantum = pageActions(fields.find((page) => page.slug === "active-inference-and-quantum")).at(-1);
  assert.equal(quantum.sourceId, "guide-field-quantum");
  const climate = pageActions(fields.find((page) => page.slug === "active-inference-and-climate")).at(-1);
  assert.equal(climate.sourceId, "guide-fields");
  const about = siteData.pages.find((page) => page.slug === "about");
  assert.deepEqual(pageActions(about), about.primaryActions);
});

test("an archived issue names its original only at the publication's own address", () => {
  const record = siteData.instituteos.newsletter.records[0];
  const canonical = (issue) => head(newsletterIssuePage(issue), /<link rel="canonical" href="([^"]*)">/);
  const moved = { ...record, url: "https://newsletter.activeinference.institute/p/an-issue" };
  assert.equal(canonical(moved), moved.url);
  const movedPage = newsletterIssuePage(moved);
  assert.equal(head(movedPage, /<meta property="og:url" content="([^"]*)">/), moved.url);
  assert.match(movedPage, /"@type":"BlogPosting"|"@type":"Article"/);
  assert.match(movedPage, new RegExp(`"@id":"${moved.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}#breadcrumb"`));
  const older = { ...record, url: "https://activeinferenceinstitute.substack.com/p/an-issue" };
  assert.match(canonical(older), /^https:\/\/activeinference\.institute\/newsletter\/[^/]+\/$/);
  for (const url of ["", older.url, "http://newsletter.activeinference.institute/p/x", "https://example.org/p/x", "https://newsletter.activeinference.institute/archive"]) {
    assert.equal(newsletterOriginalUrl({ url }), "");
  }
});

test("a session number exported as rich text shows only its text", () => {
  const number = "{'root': {'children': [{'type': 'Line', 'children': [{'text': '#021.1'}]}]}, 'type': 'slate'}";
  assert.equal(sessionLabel({ series: "Livestream", number }), "Livestream #021.1");
  assert.equal(sessionLabel({ series: "Livestream", number: "#032.1" }), "Livestream #032.1");
  assert.ok(loadVideoRecords().every((record) => !/[{}]/.test(sessionLabel(record))));
});
