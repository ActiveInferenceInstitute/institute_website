import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { afterEach, test } from "node:test";
import { siteData } from "../src/data.mjs";
import { sanitizePublicProse } from "../src/lib/text.mjs";
import { DEFAULT_LOCALE, NON_DEFAULT_LOCALES, setActiveLocale } from "../src/i18n/index.mjs";
import { ecosystemTopicPages, ecosystemTopicsSection, topicProjectCount } from "../src/pages/ecosystem.mjs";
import { correctedNarrativeBody, narrativeSection, renderNarrativeBody } from "../src/render/narrative.mjs";
import { autolinkInternal } from "../src/render/autolink.mjs";

const domain = siteData.instituteos.domainProjects.domains.find((entry) => entry.slug === "rxinfer-jl");
const originalProjects = domain.projects;
const page = () => ecosystemTopicPages().find((entry) => entry.slug === "ecosystem/rxinfer-jl").render();

afterEach(() => {
  domain.projects = originalProjects;
  setActiveLocale(DEFAULT_LOCALE);
});

test("topic pages word zero, one and several projects correctly and link them", () => {
  const [project] = originalProjects;
  domain.projects = [];
  assert.doesNotMatch(page(), /mapped to this topic|id="domain-projects"/);
  domain.projects = [project];
  assert.ok(page().includes("<p>1 public project mapped to this topic.</p>"));
  assert.match(page(), /href="\.\.\/\.\.\/projects\/rxinfer-visualization\/"/);
  assert.ok(ecosystemTopicsSection("ecosystem/").includes("<p>1 public project mapped to this topic.</p>"));
  domain.projects = [project, project];
  assert.ok(page().includes("<p>2 public projects mapped to this topic.</p>"));
});

test("project counts keep their number and use each language's singular form", () => {
  for (const { code } of NON_DEFAULT_LOCALES) {
    setActiveLocale(code);
    assert.doesNotMatch(topicProjectCount(1), /public projects? mapped/, code);
    for (const count of [2, 21]) assert.ok(topicProjectCount(count).includes(String(count)), code);
    const singular = new Intl.PluralRules(code).select(1) === "one";
    if (!singular) assert.equal(topicProjectCount(1), topicProjectCount(2).replace("2", "1"), code);
  }
});

test("a narrative correction applies only to the exported text it was written for", () => {
  const entry = { section: "s", title: "T", body: "Broken ( text." };
  const corrections = [{
    section: "s", title: "T", body: "Repaired text.",
    replacesSha256: createHash("sha256").update(entry.body).digest("hex"),
  }];
  assert.equal(correctedNarrativeBody(entry, corrections), "Repaired text.");
  assert.equal(correctedNarrativeBody({ ...entry, body: "New export." }, corrections), "New export.");
  assert.equal(correctedNarrativeBody({ ...entry, title: "Other" }, corrections), entry.body);
});

test("the RxInfer.jl introduction has no gaps left by removed links", () => {
  const html = page();
  assert.match(html, /RxInfer\.jl is a Julia package for Bayesian inference/);
  assert.match(html, /RxInfer\.jl Learning Group at the Institute/);
  assert.doesNotMatch(html, /\( is|commoditize|The at the|with with/);
});

test("no introduction has a gap where a document link was", () => {
  for (const { section, title, body } of siteData.instituteos.narratives.narratives) {
    const text = renderNarrativeBody(body).replace(/<[^>]+>/g, "");
    assert.ok(text.trim(), `${section}: ${title}`);
    assert.doesNotMatch(text, /\(\s*\)|\( |\[\]|the shared space|the the\b|\bat[;,.]|email[;,.]? *$|See +by/m, `${section}: ${title}`);
  }
});

test("introductions link the Weekly Update guide page, and other prose does not", () => {
  const html = narrativeSection({ id: "n", eyebrow: "", title: "", text: "", targetPage: "about", currentDir: "about/" });
  assert.match(html, /<a href="\.\.\/weekly\/">Weekly Update<\/a>/);
  assert.doesNotMatch(autolinkInternal("<p>Weekly Update #10</p>", "about/"), /<a /);
});

test("emphasized words side by side keep the space between them", () => {
  const cases = [
    ["change **by** **and** **to** which", "<p>change <strong>by</strong> <strong>and</strong> <strong>to</strong> which</p>"],
    ["*Manages* *Grants**,* *Philanthropy* *and* *more.*",
      "<p><em>Manages</em> <em>Grants</em><em>,</em> <em>Philanthropy</em> <em>and</em> <em>more.</em></p>"],
    ["- **Administrative** **& Financial:** *Manages* it", "<ul>\n<li><strong>Administrative</strong> <strong>&amp; Financial:</strong> <em>Manages</em> it\n</li>\n</ul>"],
    ["**One**\n\n**Two** **three**", "<p><strong>One</strong></p>\n<p><strong>Two</strong> <strong>three</strong></p>"],
    ["* *First* item\n* *Second* item", "<ul>\n<li><em>First</em> item\n</li>\n<li><em>Second</em> item\n</li>\n</ul>"],
  ];
  for (const [source, html] of cases) assert.equal(renderNarrativeBody(source), html, source);
});

test("emphasis around a removed name is still dropped", () => {
  assert.equal(sanitizePublicProse("Led by ** **, with * * and ****."), "Led by, with and.");
  assert.equal(renderNarrativeBody("Ask ** ** or (* *) today"), "<p>Ask or today</p>");
  assert.equal(renderNarrativeBody("| Name | Role |\n| --- | --- |\n| ** ** | Lead |").includes("*"), false);
});

test("no published introduction joins two emphasized words", () => {
  const word = String.raw`[\p{L}\p{N}.:]+`;
  const pair = new RegExp(String.raw`(?<=[\s*(])(${word})\*{1,2}\s+\*{1,2}(${word})`, "gu");
  let pairs = 0;
  for (const { section, title, body } of siteData.instituteos.narratives.narratives) {
    const text = renderNarrativeBody(body).replace(/<\/(?:p|li|h\d|td|th)>/g, " ").replace(/<[^>]+>/g, "");
    for (const [, left, right] of body.matchAll(pair)) {
      pairs += 1;
      assert.ok(!text.includes(left + right), `${section}: ${title}: ${left}${right}`);
    }
  }
  assert.ok(pairs > 10, "the export still holds the emphasis this test is about");
});

const outline = (html) => [...html.matchAll(/<h([1-6])\b[^>]*>(.*?)<\/h\1>/gs)].map(([, level, text]) => [Number(level), text]);

test("narrative headings nest under the heading that encloses them", () => {
  const levels = (body, options) => outline(renderNarrativeBody(body, options)).map(([level]) => level);
  assert.deepEqual(levels("## A\n\n### B\n\n### C\n\n## D"), [3, 4, 4, 3]);
  assert.deepEqual(levels("## A\n\n### B", { headingLevel: 4 }), [4, 5]);
  assert.deepEqual(levels("### Only\n\n### These", { headingLevel: 4 }), [4, 4]);
  assert.deepEqual(levels("# A\n\n#### B\n\n### C\n\n## D"), [3, 4, 4, 4]);
  // A marker that runs on mid-line still starts its own heading at its own depth.
  assert.deepEqual(outline(renderNarrativeBody("## A\n\ntext with ### B")), [[3, "A"], [4, "B"]]);
  assert.equal(renderNarrativeBody("See issue #1"), "<p>See issue #1</p>");
});

test("no narrative skips a heading level or repeats the level of its title", () => {
  for (const { slug, render } of ecosystemTopicPages()) {
    let previous = 1;
    for (const [level, text] of outline(render())) {
      assert.ok(level <= previous + 1, `${slug}: h${previous} is followed by h${level} ${text}`);
      previous = level;
    }
  }
  for (const targetPage of ["about", "structure", "ecosystem"]) {
    const html = narrativeSection({ id: "n", eyebrow: "", title: "Section", text: "", targetPage, currentDir: `${targetPage}/` });
    for (const [, article] of html.matchAll(/<article\b[^>]*>(.*?)<\/article>/gs)) {
      const [[titleLevel, title], ...inner] = outline(article);
      assert.equal(titleLevel, 3);
      let previous = titleLevel;
      for (const [level, text] of inner) {
        assert.ok(level > titleLevel && level <= previous + 1, `${targetPage}: ${title}: h${previous} is followed by h${level} ${text}`);
        previous = level;
      }
    }
  }
});
