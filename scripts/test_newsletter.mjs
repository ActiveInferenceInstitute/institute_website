import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { siteData } from "../src/data.mjs";
import { DEFAULT_LOCALE, setActiveLocale } from "../src/i18n/index.mjs";
import { newsletterIssuePage, newsletterPage, newsletterYearSection } from "../src/pages/newsletter.mjs";
import { newsletterBody } from "../src/pages/newsletter-content.mjs";

beforeEach(() => setActiveLocale(DEFAULT_LOCALE));

test("the archive exposes every published record once to the search controls", () => {
  const records = siteData.instituteos.newsletter.records;
  const page = newsletterPage();
  const ids = [...page.matchAll(/data-newsletter-id="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids.toSorted(), records.map(record => record.id).toSorted());
  assert.equal(new Set(ids).size, records.length);
  assert.match(page, /id="newsletter-controls"[^>]*hidden/);
  assert.match(page, /id="newsletter-count"[^>]*role="status"/);
  assert.match(page, /assets\/js\/newsletter\.js/);
  assert.doesNotMatch(page, /clicks\.aweber\.com|click\.convertkit-mail\.com|email\.mg\.substack\.com/i);
});

test("issue navigation reaches its real chronological neighbors in each locale", () => {
  const records = siteData.instituteos.newsletter.records;
  for (const locale of ["en", "fr", "ar"]) {
    setActiveLocale(locale);
    for (const [index, record] of records.entries()) {
      const page = newsletterIssuePage(record);
      const nav = page.match(/<nav class="pager newsletter-pager"[^>]*>(.*?)<\/nav>/s)?.[1] || "";
      const links = new Map([...nav.matchAll(/<a rel="(prev|next)" href="([^"]+)"/g)].map(match => [match[1], match[2]]));
      const prefix = locale === "en" ? "" : `${locale}/`;
      for (const [rel, neighbor] of [["prev", records[index + 1]], ["next", records[index - 1]]]) {
        assert.equal(links.has(rel), Boolean(neighbor));
        if (neighbor) {
          const url = new URL(links.get(rel), `https://activeinference.institute/${prefix}newsletter/${record.route}/`);
          assert.equal(url.pathname, `/${prefix}newsletter/${neighbor.route}/`);
        }
      }
      assert.doesNotMatch(page, /assets\/js\/newsletter\.js/);
    }
  }
});

test("year summaries contain the latest monthly issues from that year only", () => {
  for (const year of ["2025", "2026"]) {
    const expected = siteData.instituteos.newsletter.records.filter(record => record.type === "newsletter" && record.date.startsWith(year + "-")).slice(0, 3);
    const section = newsletterYearSection(year, `years/${year}`);
    const hrefs = [...section.matchAll(/<h3><a href="([^"]+)"/g)].map(match => new URL(match[1], `https://activeinference.institute/years/${year}/`).pathname);
    assert.deepEqual(hrefs, expected.map(record => `/newsletter/${record.route}/`));
    assert.match(section, new RegExp("year=" + year));
    // A closed year has no "latest" newsletters, so the heading names the year.
    assert.match(section, new RegExp(`<h2>Newsletters from ${year}</h2>`));
  }
  assert.equal(newsletterYearSection("2100", "years/2100"), "");
});

test("archive prose decodes producer entities once and preserves escaped punctuation", () => {
  const body = newsletterBody({
    body_markdown: String.raw`Public text &amp; café. &lt;tag&gt; &amp;amp; \_name\_ \[label\] \*literal\*`,
  }, "");
  assert.equal(body, '<div class="newsletter-body"><p>Public text &amp; café. &lt;tag&gt; &amp;amp; _name_ [label] *literal*</p></div>');
});

test("email click trackers never publish as anchors and retired hosts resolve", () => {
  const tracked = newsletterBody({
    body_markdown: "[first roundtable](https://clicks.aweber.com/y/ct/?l=tracked) and https://clicks.aweber.com/y/ct/?l=bare",
  }, "");
  assert.doesNotMatch(tracked, /clicks\.aweber\.com/);
  assert.match(tracked, /first roundtable/);
  const dead = newsletterBody({
    body_markdown: "[Measurement form](https://measure.activeinference.org/) and [activities](http://onboard.activeinference.org/)",
  }, "");
  assert.match(dead, /href="\/measure\/"/);
  assert.match(dead, /href="\/get-involved\/"/);
});

test("generic link labels and image fallbacks describe their destination", () => {
  const body = newsletterBody({
    body_markdown: "[Register here](https://textbookregister.activeinference.institute) ![Substack image](media/x.png)",
    media: ["media/x.png"],
    title: "November newsletter",
  }, "");
  assert.doesNotMatch(body, />[^<]*\bhere\b[^<]*</i);
  assert.match(body, /textbookregister\.activeinference\.institute/);
  assert.match(body, /alt="November newsletter illustration"/);
  for (const locale of ["en", "es", "fr", "ar", "ja", "zh"]) {
    setActiveLocale(locale);
    const april = siteData.instituteos.newsletter.records.find(record => record.route === "2025-april");
    const html = newsletterBody(april, "");
    assert.doesNotMatch(html, />\s*(?:this link|here)\s*</i, locale);
    assert.match(html, /href="http:\/\/meet\.google\.com\/jbt-pnyq-xdy"[^>]*>Open meet\.google\.com</, locale);
  }
  setActiveLocale(DEFAULT_LOCALE);
});

test("newsletter headings never skip a level and issues carry Article markup", () => {
  const body = newsletterBody({ body_markdown: "### Deep\n\n#### Deeper\n\n## Top" }, "");
  assert.match(body, /<h3>Deep<\/h3>/);
  assert.match(body, /<h4>Deeper<\/h4>/);
  const record = siteData.instituteos.newsletter.records[0];
  const page = newsletterIssuePage(record);
  assert.match(page, /"@type":"BlogPosting"|"@type":"Article"/);
  assert.match(page, /"datePublished":/);
});

test("escaped Markdown and encoded HTML cannot become active markup", () => {
  const body = newsletterBody({
    body_markdown: String.raw`\!\[image\]\(javascript:alert\(1\)\) &lt;script&gt;bad&lt;/script&gt; <img src=x onerror=bad>`,
  }, "");
  assert.doesNotMatch(body, /<(?:a|img|script)\b/);
  assert.match(body, /!\[image\]\(javascript:alert\(1\)\)/);
  assert.match(body, /&lt;script&gt;bad&lt;\/script&gt;/);
  assert.match(body, /&lt;img src=x onerror=bad&gt;/);
});

test("code spans preserve literal entities and punctuation with producer-selected fences", () => {
  for (const markdown of ["` \\\\_ &amp; <tag> **literal** `", "`` a `b` \\\\_ &amp; ``"]) {
    const body = newsletterBody({ body_markdown: markdown }, "");
    const expected = markdown.startsWith("``")
      ? "a `b` \\\\_ &amp;amp;" : "\\\\_ &amp;amp; &lt;tag&gt; **literal**";
    assert.equal(body, `<div class="newsletter-body"><p><code>${expected}</code></p></div>`);
  }
});

test("real Markdown keeps escaped labels, URL queries and declared image alt text intact", () => {
  const body = newsletterBody({
    body_markdown: String.raw`**A &amp; B \*literal\*** [A &amp; \[B\]](https://activeinference.institute/?a=1&b=2) ![A &amp; \[B\]](media/example.png)`,
    media: ["media/example.png"],
  }, "");
  assert.match(body, /<strong>A &amp; B \*literal\*<\/strong>/);
  const href = body.match(/<a href="([^"]+)"/)?.[1].replaceAll("&amp;", "&");
  assert.equal(new URL(href, "https://activeinference.institute/").href, "https://activeinference.institute/?a=1&b=2");
  assert.match(body, />A &amp; \[B\]<\/a>/);
  assert.match(body, /alt="A &amp; \[B\]"/);
});

test("source text cannot impersonate internal newsletter rendering tokens", () => {
  const marker = "\uE000NEWSLETTER_0\uE001";
  const body = newsletterBody({ body_markdown: `${marker} \\*literal\\*` }, "");
  assert.equal(body, `<div class="newsletter-body"><p>${marker} *literal*</p></div>`);
});

test("undeclared image alt text stays literal without a second entity decode", () => {
  const body = newsletterBody({
    body_markdown: String.raw`![Literal &amp;amp; \*name\*](media/missing.png)`,
    media: [],
  }, "");
  assert.equal(body, '<div class="newsletter-body"><p>Literal &amp;amp; *name*</p></div>');
});

test("explicit producer destinations retain literal entity-looking path text", () => {
  for (const entity of ["amp", "lt", "gt"]) {
    const target = `https://example.org/A&${entity};B`;
    const body = newsletterBody({ body_markdown: `[go](${target})` }, "");
    const href = body.match(/<a href="([^"]+)"/)?.[1].replaceAll("&amp;", "&");
    assert.equal(new URL(href, "https://activeinference.institute/").href, target);
  }
});

test("producer-escaped marker text cannot become a second code span", () => {
  const marker = "\uE000NEWSLETTER_0\uE001";
  const body = newsletterBody({ body_markdown: "` x ` " + marker.replace("_", "\\_") }, "");
  assert.equal(body, `<div class="newsletter-body"><p><code>x</code> ${marker}</p></div>`);
});

test("producer-selected inline and block fence lengths preserve their code", () => {
  const inline = newsletterBody({ body_markdown: "``` a ``b`` ```" }, "");
  assert.equal(inline, '<div class="newsletter-body"><p><code>a ``b``</code></p></div>');
  const block = newsletterBody({ body_markdown: "````\nbefore\n```\nafter\n````" }, "");
  assert.equal(block, '<div class="newsletter-body"><pre><code>before\n```\nafter</code></pre></div>');
});

test("direct unsafe Markdown destinations never become active links or images", () => {
  for (const target of ["javascript:alert", "data:text/html,bad"]) {
    const body = newsletterBody({ body_markdown: `[label](${target}) ![image](${target})` }, "");
    assert.doesNotMatch(body, /<(?:a|img)\b/);
    assert.match(body, /label image/);
  }
});

test("archived audio links use the local video archive and the Insights playlist", () => {
  const playlist = siteData.liveSources.sources.find(source => source.id === "youtube-insights-playlist");
  assert.ok(playlist?.ok);
  for (const locale of ["en", "es", "ja"]) {
    setActiveLocale(locale);
    const prefix = locale === "en" ? "/" : `/${locale}/`;
    const june = newsletterBody({ body_markdown: "[Podbean](https://www.podbean.com/user-pJRgLNUEqubX)" }, "");
    assert.ok(june.includes(`Podbean (see the <a href="${prefix}video/">video archive</a>)`));
    const november = newsletterBody({ body_markdown: "[Active Inference Insights podcast](https://activeinference.podbean.com/)" }, "");
    assert.ok(november.includes(`href="${playlist.url}"`));
    assert.match(november, /rel="noopener noreferrer">Active Inference Insights podcast<\/a>/);
    for (const record of siteData.instituteos.newsletter.records) {
      assert.doesNotMatch(newsletterBody(record, ""), /href="https?:\/\/(?:[^/"]+\.)?podbean\.com[/?#"]/i);
    }
  }
});
