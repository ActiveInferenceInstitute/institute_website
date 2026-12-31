import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { layout } from "../src/render/layout.mjs";
import { videoDetailPage } from "../src/pages/video-detail.mjs";
import { videoTableSection } from "../src/render/video-table.mjs";
import { homePage, publicPage } from "../src/render/pages.mjs";
import { knowledgePage } from "../src/render/knowledge.mjs";
import { calendarPage } from "../src/pages/calendar.mjs";
import { directoryPage } from "../src/pages/directory.mjs";
import { ecosystemTopicPages } from "../src/pages/ecosystem.mjs";
import { newsletterPage } from "../src/pages/newsletter.mjs";
import { resourcesPage } from "../src/pages/resources.mjs";
import { searchPage } from "../src/pages/search.mjs";
import { sitemapPage } from "../src/pages/sitemap.mjs";
import { siteData } from "../src/data.mjs";
import { DEFAULT_LOCALE, LOCALES, setActiveLocale, tr } from "../src/i18n/index.mjs";
import { hrefForSlug, urlDirForSlug } from "../src/url-taxonomy.mjs";

test("HTML alias preserves URL tails without racing a JS-enabled meta refresh", () => {
  const html = layout({ title: "Page moved", refreshPath: "/programs/internship/", body: "<p>Continue</p>" });
  assert.match(html, /<noscript>\s*<meta http-equiv="refresh"/);
  const scripts = [...html.matchAll(/<script\b([^>]*redirects\.js[^>]*)>/g)];
  assert.equal(scripts.length, 1);
  assert.doesNotMatch(scripts[0][1], /\bdefer\b/);
});

test("date-only and missing video dates cannot invent upload-time rich results", () => {
  for (const date of ["2026-01-01", "", undefined]) {
    const html = videoDetailPage({ id: "audit-date", title: "Archive session", date, guests: [], keywords: [], types: [], ontologyTerms: [] });
    assert.doesNotMatch(html, /"@type":"VideoObject"/);
    assert.doesNotMatch(html, /"uploadDate":"2021-01-01"/);
  }
});

test("fellowship primary action reaches the application instructions", () => {
  const page = JSON.parse(readFileSync(new URL("../src/content/pages/programs/fellowship.json", import.meta.url)));
  assert.equal(page.primaryActions[0].href, "#application-requirements");
});

test("homepage prioritizes visitor actions over private export mechanics", () => {
  const html = homePage();
  assert.doesNotMatch(html, /id="public-export-gate"|>Public export gate<|>Gate payloads</);
  assert.match(html, /programs\/internship\//);
  assert.match(html, /projects\/symposium\//);
});

test("every container element is closed inside the element that holds it", () => {
  const pages = {
    knowledge: knowledgePage, resources: resourcesPage, directory: directoryPage, search: searchPage,
    calendar: calendarPage, sitemap: sitemapPage, newsletter: newsletterPage, index: homePage,
    ...Object.fromEntries(ecosystemTopicPages().map(({ slug, render }) => [slug, render])),
    ...Object.fromEntries(siteData.pages.map((page) => [page.slug, () => publicPage(page)])),
  };
  for (const [slug, render] of Object.entries(pages)) {
    const open = [];
    for (const [tag, closing, name] of render().matchAll(/<(\/?)(main|header|footer|nav|section|article|aside|div|ul|ol|details|table)\b[^>]*>/g)) {
      if (closing) assert.equal(open.pop(), name, `${slug}: ${tag} does not close the innermost open element`);
      else open.push(name);
    }
    assert.deepEqual(open, [], slug);
  }
});

test("the HTML sitemap says what it leaves out and links the pages that list it", () => {
  try {
    for (const { code } of LOCALES) {
      setActiveLocale(code);
      const html = sitemapPage();
      const lead = html.slice(html.indexOf("<h1>"), html.indexOf('id="sitemap-sections"'));
      for (const slug of ["directory", "video", "newsletter"]) assert.match(lead, new RegExp(`<a href="\\.\\./${slug}/">[^<]+</a>`), code);
      assert.doesNotMatch(lead, /[{}]/, code);
    }
    setActiveLocale(DEFAULT_LOCALE);
    const html = sitemapPage();
    const listed = [...html.matchAll(/<t[dh][^>]*><a href="([^"]+)"/g)].map(([, href]) => href);
    // The lead's claim: curated pages, sections, and topics are all here...
    for (const { slug } of [...siteData.pages, ...ecosystemTopicPages()]) {
      assert.ok(listed.includes(hrefForSlug(slug, "sitemap")), slug);
    }
    // ...while recordings and newsletter issues are not, although the XML sitemap has them.
    const details = /^\.\.\/(?:video|newsletter)\/./;
    assert.deepEqual(listed.filter((href) => details.test(href)), []);
    const xml = readFileSync(new URL("../sitemap.xml", import.meta.url), "utf8");
    for (const section of ["video", "newsletter"]) assert.match(xml, new RegExp(`<loc>[^<]+/${section}/[^<]+/</loc>`));
    assert.doesNotMatch(html, /every public Active Inference Institute page|same set of pages/);
  } finally {
    setActiveLocale(DEFAULT_LOCALE);
  }
});

test("the Directory says what it leaves out, in the words of the sitemap page", () => {
  try {
    for (const { code } of LOCALES) {
      setActiveLocale(code);
      const lead = (html) => [...html.slice(html.indexOf("<h1>"), html.indexOf("</section>", html.indexOf("<h1>"))).matchAll(/<p>(.*?)<\/p>/g)].map(([, text]) => text);
      const directory = lead(directoryPage());
      assert.equal(directory.at(-1), lead(sitemapPage()).at(-1), code);
      for (const slug of ["video", "newsletter"]) assert.match(directory.at(-1), new RegExp(`<a href="\\.\\./${slug}/">[^<]+</a>`), code);
      assert.doesNotMatch(directory.join(""), /[{}]|every public page/i, code);
    }
  } finally {
    setActiveLocale(DEFAULT_LOCALE);
  }
});

// Runs assets/js/site.js at a fixed time on the rows of the upcoming table. Every
// other element of the page is missing, which the script has to accept anyway.
const siteScript = readFileSync(new URL("../assets/js/site.js", import.meta.url), "utf8");

function upcomingTableAt(html, now) {
  class FixedDate extends Date {
    static now() { return now; }
  }
  const rows = [...html.matchAll(/<tr data-upcoming-cutoff="([^"]*)">/g)].map(([, upcomingCutoff]) => ({ dataset: { upcomingCutoff }, hidden: false }));
  const parts = { "[data-upcoming-table]": { hidden: false }, "[data-upcoming-empty]": { hidden: true } };
  const element = () => ({ setAttribute() {}, addEventListener() {}, appendChild() {}, classList: { toggle() {} } });
  const document = {
    documentElement: { lang: "en" }, body: { getAttribute: () => null, appendChild() {} },
    addEventListener() {}, createElement: element, getElementById: () => null,
    querySelector: (selector) => parts[selector] ?? null,
    querySelectorAll: (selector) => (selector === "[data-upcoming-cutoff]" ? rows : []),
  };
  runInNewContext(siteScript, { document, Date: FixedDate, window: { addEventListener() {} } });
  return {
    shown: rows.filter((row) => !row.hidden).length,
    table: !parts["[data-upcoming-table]"].hidden,
    message: !parts["[data-upcoming-empty]"].hidden,
  };
}

test("the upcoming activities table drops the rows that have ended, by the calendar's rule", () => {
  const page = siteData.pages.find(({ slug }) => slug === "activities");
  const calendar = siteData.instituteos.calendar;
  const published = calendar.records;
  const records = [
    { id: "a", title: "Morning session", start: "2099-01-01T10:00:00", end: "2099-01-01T11:00:00", timeZone: "UTC" },
    { id: "b", title: "Next session", start: "2099-01-02T10:00:00", end: "2099-01-02T11:00:00", timeZone: "UTC" },
    { id: "c", title: "All-day meeting", start: "2099-01-05", end: "2099-01-06", allDay: true, timeZone: "UTC" },
  ];
  try {
    calendar.records = records;
    const html = publicPage(page);
    const cutoffs = (text, name) => [...text.matchAll(new RegExp(`data-${name}-cutoff="([^"]*)"`, "g"))].map(([, cutoff]) => cutoff);
    assert.deepEqual(cutoffs(html, "upcoming"), [String(Date.UTC(2099, 0, 1, 11)), String(Date.UTC(2099, 0, 2, 11)), "2099-01-06"]);
    assert.deepEqual(cutoffs(html, "upcoming"), cutoffs(calendarPage({ calendar: { records } }), "calendar"));
    for (const [now, shown] of [
      [Date.UTC(2099, 0, 1, 10, 59), 3],
      [Date.UTC(2099, 0, 1, 11), 2],
      [Date.UTC(2099, 0, 2, 11), 1],
      // An all-day event is over at the visitor's own midnight.
      [new Date(2099, 0, 5, 23, 59).getTime(), 1],
      [new Date(2099, 0, 6, 0, 0).getTime(), 0],
    ]) {
      assert.deepEqual(upcomingTableAt(html, now), { shown, table: shown > 0, message: shown === 0 });
    }
    for (const { code } of LOCALES) {
      setActiveLocale(code);
      const message = publicPage(page).match(/<p data-upcoming-empty hidden>([^<]+)<\/p>/)?.[1];
      assert.ok(message, code);
      assert.equal(message.startsWith("No upcoming"), code === DEFAULT_LOCALE, code);
    }
  } finally {
    calendar.records = published;
    setActiveLocale(DEFAULT_LOCALE);
  }
});

test("the EduActive page lists its active and archived projects as the registry does", () => {
  const { projects } = JSON.parse(readFileSync(new URL("../data/projects.json", import.meta.url), "utf8"));
  const { body } = siteData.pages.find(({ slug }) => slug === "eduactive").sections.find(({ heading }) => heading === "Institute Projects");
  const [active, archived] = body.split("\n\n");
  const own = projects.filter(({ affiliation }) => affiliation === "institute");
  const named = (text) => own.filter(({ title }) => text.includes(title));
  assert.deepEqual([...new Set(named(active).map(({ status }) => status))], ["active"]);
  assert.deepEqual([...new Set(named(archived).map(({ status }) => status))], ["archived"]);
  assert.match(active, new RegExp(`hosts ${named(body).length} Institute-operated projects\\. Seven are active:`));
  assert.match(archived, /^Four are archived/);
  assert.deepEqual([named(active).length, named(archived).length], [7, 4]);
  for (const project of own.filter(({ topics }) => topics.includes("eduactive"))) assert.ok(body.includes(project.title), project.title);
});

test("the EduActive page tells active Ecosystem projects from archived ones, as the registry does", () => {
  const { projects } = JSON.parse(readFileSync(new URL("../data/projects.json", import.meta.url), "utf8"));
  const { body } = siteData.pages.find(({ slug }) => slug === "eduactive").sections.find(({ heading }) => heading === "Ecosystem Projects");
  const [active, archived] = body.split("\n\n");
  const listed = projects.filter(({ affiliation, topics }) => affiliation === "ecosystem" && topics.includes("eduactive"));
  for (const { title, status } of listed) {
    assert.equal(active.includes(title), status === "active", title);
    assert.equal(archived.includes(title), status === "archived", title);
  }
  const count = (status) => listed.filter((project) => project.status === status).length;
  assert.deepEqual([listed.length, count("active"), count("archived")], [12, 4, 8]);
  assert.match(active, /^EduActive lists 12 Ecosystem projects .*\. Four are active:/);
  assert.match(archived, /^Eight are archived/);
});

test("no page claims a separate hub for content that its own short link serves here", () => {
  const { forwards } = JSON.parse(readFileSync(new URL("../src/content/inbound-forwards.json", import.meta.url), "utf8"));
  const stated = [];
  for (const page of siteData.pages) {
    const texts = [page.lede, ...(page.sections || []).map(({ body }) => body)].filter(Boolean);
    for (const text of texts) {
      assert.doesNotMatch(text, /migrated onto this site|maintained (?:on|at) the [^.]*\bhub\b/, page.slug);
      for (const [, name] of text.matchAll(/The short link ([a-z-]+)\.activeinference\.institute leads here/g)) {
        assert.equal(forwards[name], `/${urlDirForSlug(page.slug)}/`, page.slug);
        stated.push(name);
      }
    }
  }
  assert.deepEqual(stated.sort(), ["affordances", "prepare", "strategy", "wave-hypothesis"]);
  // These pages no longer send a visitor through a short link back to the same page.
  for (const [slug, sourceId] of [["2025", "shortlink-2025"], ["strategy", "shortlink-strategy"], ["prepare", "shortlink-prepare"], ["project-affordances", "shortlink-affordances"], ["project-wave-hypothesis", "shortlink-wave-hypothesis"]]) {
    assert.ok(!JSON.stringify(siteData.pages.find((page) => page.slug === slug)).includes(sourceId), slug);
  }
});

// Runs assets/js/video-table.js on the attributes of the rendered section, with
// just enough of a page for the filter: three rows, the controls, and the status.
const filterScript = readFileSync(new URL("../assets/js/video-table.js", import.meta.url), "utf8");
const decode = (text) => text.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

function filterPage(html, lang) {
  const [, attributes, initial] = html.match(/<p id="video-table-filter-status"([^>]*)>([^<]*)<\/p>/);
  const messages = Object.fromEntries([...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, decode(value)]));
  const control = (value = "") => {
    const listeners = {};
    return { value, addEventListener: (type, listener) => { listeners[type] = listener; }, fire: (type) => listeners[type]() };
  };
  const rows = [
    { types: "Lecture", topics: "fep", text: "First $& talk" },
    { types: "Lecture", topics: "", text: "Second talk" },
    { types: "Interview", topics: "fep", text: "Third talk" },
  ].map(({ text, ...dataset }) => ({ dataset, textContent: text, hidden: false }));
  const elements = {
    "video-table-filter": control(),
    "video-table-type": control(),
    "video-table-topic": Object.assign(control(), { selectedIndex: 0, options: [{ text: "Free energy (2)" }] }),
    "video-table-filter-status": { textContent: decode(initial), getAttribute: (name) => messages[name] ?? null },
    "video-table-mount": {
      querySelector: () => ({ querySelectorAll: () => rows, appendChild() {} }),
      querySelectorAll: () => [],
    },
  };
  const document = { documentElement: { lang }, getElementById: (id) => elements[id] };
  runInNewContext(filterScript, { document, Intl });
  return { elements, initial: decode(initial), status: () => elements["video-table-filter-status"].textContent };
}

test("the video filter reports its result in the language of the page", () => {
  try {
    for (const { code } of LOCALES) {
      setActiveLocale(code);
      const records = ["a", "b", "c"].map((id) => ({ id, title: "Archive session", date: "2026-01-01" }));
      const { elements, initial, status } = filterPage(videoTableSection(records, "video/"), code);
      assert.equal(initial, tr("{n} videos").replace("{n}", "3"), code);
      assert.equal(status(), initial, `${code}: loading the script must not change the line`);

      elements["video-table-type"].value = "Lecture";
      elements["video-table-topic"].value = "fep";
      elements["video-table-filter"].value = "first $& ";
      elements["video-table-filter"].fire("input");
      const filters = new Intl.ListFormat(code, { type: "conjunction" }).format([
        tr("type “{value}”").replace("{value}", "Lecture"),
        tr("topic “{value}”").replace("{value}", "Free energy"),
        tr("text “{value}”").replace("{value}", () => "first $&"),
      ]);
      const expected = tr("{n} of {total} videos match: {filters}")
        .replace("{n}", "1").replace("{total}", "3").replace("{filters}", () => filters);
      assert.equal(status(), expected, code);
      if (code !== DEFAULT_LOCALE) assert.doesNotMatch(status(), /\bvideos match\b|\bof\b|\band\b/, code);
      else assert.equal(status(), "1 of 3 videos match: type “Lecture”, topic “Free energy”, and text “first $&”");
    }
  } finally {
    setActiveLocale(DEFAULT_LOCALE);
  }
});
