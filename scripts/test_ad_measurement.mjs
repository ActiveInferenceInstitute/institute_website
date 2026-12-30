import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { siteData, pageBySlug } from "../src/data.mjs";
import { measurementFor } from "../src/render/ad-measurement.mjs";
import { setActiveLocale, activeLocale } from "../src/i18n/index.mjs";
import { publicPage } from "../src/render/pages.mjs";
import { cspContent } from "../src/render/security.mjs";

const source = readFileSync(new URL("../assets/js/ad-measurement.js", import.meta.url), "utf8");
const ids = { tagId: "AW-123456789", conversionLabel: "AbCdEf123" };

test("the additional Ads host is confined to measured lesson connections", () => {
  const host = "https://ad.doubleclick.net";
  const directives = cspContent({ adMeasurement: true }).split("; ");
  const matching = directives.filter(line => line.split(" ").includes(host));
  assert.equal(matching.length, 1);
  assert.ok(matching[0].startsWith("connect-src "));
  assert.ok(!cspContent().includes(host));
  assert.ok(!cspContent({ frameSource: "https://www.youtube-nocookie.com" }).includes(host));
});

test("measurement needs both IDs and applies to the English lesson only", () => {
  assert.equal(measurementFor("learning", { slug: "learning", tagId: "", conversionLabel: "" }), null);
  assert.ok(measurementFor("learning", { slug: "learning", ...ids }));
  assert.equal(measurementFor("signup", { slug: "learning", ...ids }), null);
  for (const broken of [{ tagId: ids.tagId }, { conversionLabel: ids.conversionLabel }, { ...ids, tagId: "G-1234567" }, { ...ids, slug: "signup" }]) {
    assert.throws(() => measurementFor("learning", { slug: "learning", tagId: "", conversionLabel: "", ...broken }));
  }
});

test("the lesson works even if the control and all third-party permissions are removed", () => {
  const page = pageBySlug.get("learning");
  const saved = { ...siteData.adMeasurement };
  const locale = activeLocale();
  try {
    Object.assign(siteData.adMeasurement, { tagId: "", conversionLabel: "" });
    const off = publicPage(page);
    assert.ok(!/id="ad-measurement"|googletagmanager/.test(off));
    assert.match(off, /connect-src 'none'/);
    assert.match(off, /assets\/js\/ad-measurement\.js/);
    assert.match(off, /id="tapping-exercise"/);
    assert.equal(off.match(/data-answer="yes"/g).length, 3);
    assert.equal(off.match(/data-answer="retry"/g).length, 3);
    Object.assign(siteData.adMeasurement, ids);
    const on = publicPage(page);
    assert.match(on, /googletagmanager/);
    assert.match(on, /id="ad-measurement"[^>]* hidden>/);
    assert.match(on, /data-choice="allow"[\s\S]*data-choice="deny"/);
    assert.ok(!/ad-measurement|googletagmanager|tapping-exercise/.test(publicPage(pageBySlug.get("signup"))));
    setActiveLocale("es");
    assert.ok(!/ad-measurement|googletagmanager|tapping-exercise/.test(publicPage(page)));
  } finally {
    setActiveLocale(locale);
    Object.assign(siteData.adMeasurement, saved);
  }
  assert.ok(!cspContent().includes("google"));
});

// No network calls. Simulate only the DOM the exercise requires.
function visit({ search = "?gclid=Test_1234", path = "/learning/", origin = "https://activeinference.institute", gpc = false, off = false } = {}) {
  const requests = [];
  let listener;
  const buttons = ["allow", "deny"].map(choice => ({ dataset: { choice }, setAttribute() {} }));
  const box = { hidden: true, dataset: ids, contains: b => buttons.includes(b), querySelectorAll: () => buttons };
  const status = { dataset: { allow: "yes", deny: "no" } };
  const panels = Array.from({length: 4}, (_, i) => {
    const hint = {dataset: {hint: "try again"}};
    return { hidden: i !== 0, contains: button => button.step === i, hint,
      querySelector: selector => selector === "h4" ? { focus() {} } : hint };
  });
  const lesson = {hidden: true, querySelectorAll: () => panels, addEventListener(type, fn) {
    assert.equal(type, "click");
    listener = fn;
  }};
  const elements = { "tapping-exercise": lesson, "ad-measurement": off ? null : box, "ad-measurement-status": off ? null : status };
  const document = {
    getElementById: id => elements[id], createElement: () => ({}),
    head: {appendChild: script => requests.push(script.src)}
  };
  const window = {location: {search, origin, pathname: path, hash: "#request-received"}};
  const navigator = {globalPrivacyControl: gpc};
  vm.runInNewContext(source, { window, document, navigator, URLSearchParams });
  assert.equal(lesson.hidden, false);
  const click = (button, isTrusted = true) => listener({target:{closest: () => button}, isTrusted});
  const answer = (step, answer = "yes", trusted = true) => click({step, dataset: {answer}}, trusted);
  return {window, panels, box, status, requests, navigator, answer,
    allow: trusted => click(buttons[0], trusted), deny: () => click(buttons[1]),
    finish: () => [0,1,2].forEach(i => answer(i)) };
}

test("wrong answers, out-of-order answers, synthetic clicks and partial attempts never count", () => {
  const v = visit();
  v.allow();
  v.answer(0, "retry");
  assert.equal(v.panels[0].hint.textContent, "try again");
  v.answer(0, "yes", false);
  v.answer(1);
  v.answer(2);
  assert.equal(v.panels[0].hidden, false);
  v.answer(0);
  v.answer(1);
  assert.equal(v.panels[2].hidden, false);
  assert.deepEqual(v.requests, []);
  assert.equal(v.window.dataLayer, undefined);
});

test("a direct visit, off, wrong route or invalid attribution never offers tracking", () => {
  for (const options of [{search: ""}, {off: true}, {gpc: true}, {origin: "https://example.org"}, {path: "/signup/"},
    {search: "?gclid=x"}, {search: "?gclid=Test_1234&gclid=Test_1234"}, {search: "?gclid=Test_1234&gbraid=Test_1234"},
    {search: "?gclid=test@example.org"}, {search: "?utm_source=google"}]) {
    const v = visit(options);
    assert.equal(v.box.hidden, true);
    v.allow();
    v.finish();
    assert.equal(v.panels[3].hidden, false);
    assert.deepEqual(v.requests, []);
    assert.equal(v.window.dataLayer, undefined);
  }
});

test("skipping, declining, revoking consent or enabling GPC still permits completion without a tag", () => {
  for (const choose of [() => {}, v => v.deny(), v => v.allow(false), v => {v.allow(); v.deny();}, v => {v.allow(); v.navigator.globalPrivacyControl = true;}]) {
    const v = visit();
    choose(v);
    v.finish();
    v.allow();
    assert.equal(v.panels[3].hidden, false);
    assert.deepEqual(v.requests, []);
    assert.equal(v.window.dataLayer, undefined);
  }
});

test("one result per completed opt-in, with no answers or unrelated parameters in the event", () => {
  for (const key of ["gclid", "gbraid", "wbraid"]) {
    const v = visit({search: "?" + key + "=Example-1&name=private"});
    assert.equal(v.box.hidden, false);
    v.deny();
    v.allow();
    assert.equal(v.status.textContent, "yes");
    assert.deepEqual(v.requests, []);
    v.finish();
    v.finish();
    assert.equal(v.panels[3].hidden, false);
    assert.deepEqual(v.requests, ["https://www.googletagmanager.com/gtag/js?id=" + ids.tagId]);
    const commands = v.window.dataLayer.map(cmd => [...cmd]);
    assert.equal(commands[0][2].ad_personalization, "denied");
    assert.equal(commands[2][2].send_page_view, false);
    assert.equal(commands[2][2].page_location, "https://activeinference.institute/learning/?" + key + "=Example-1");
    assert.deepEqual(JSON.parse(JSON.stringify(commands.filter(cmd => cmd[0] === "event"))),
      [["event", "conversion", {send_to: ids.tagId + "/" + ids.conversionLabel}]]);
  }
});
