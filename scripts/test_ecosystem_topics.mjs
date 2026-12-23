import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { afterEach, test } from "node:test";
import { siteData } from "../src/data.mjs";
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
