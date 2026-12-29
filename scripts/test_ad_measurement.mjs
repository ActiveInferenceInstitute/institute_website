import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { siteData, pageBySlug } from "../src/data.mjs";
import { measurementControl, measurementFor } from "../src/render/ad-measurement.mjs";
import { publicPage } from "../src/render/pages.mjs";
import { cspContent } from "../src/render/security.mjs";

const source = readFileSync(new URL("../assets/js/ad-measurement.js", import.meta.url), "utf8");
const ids = { tagId: "AW-123456789", conversionLabel: "AbCdEf123" };

test("measurement needs both IDs and applies to one page", () => {
  assert.equal(measurementFor("signup", { slug: "signup", tagId: "", conversionLabel: "" }), null);
  assert.ok(measurementFor("signup", { slug: "signup", ...ids }));
  assert.equal(measurementFor("learning", { slug: "signup", ...ids }), null);
  for (const broken of [{ tagId: "AW-123456789" }, { conversionLabel: "AbCdEf123" }, { ...ids, tagId: "G-1234567" }]) {
    assert.throws(() => measurementFor("signup", { slug: "signup", tagId: "", conversionLabel: "", ...broken }));
  }
});

test("the page carries the tag, its policy and its notice only while measurement is on", () => {
  const page = pageBySlug.get("signup");
  const saved = { ...siteData.adMeasurement };
  try {
    Object.assign(siteData.adMeasurement, { tagId: "", conversionLabel: "" });
    const off = publicPage(page);
    assert.ok(!/ad-measurement|googletagmanager/.test(off));
    assert.match(off, /connect-src 'none'/);
    assert.match(off, /This page sets no cookies/);
    Object.assign(siteData.adMeasurement, ids);
    const on = publicPage(page);
    assert.match(on, /assets\/js\/ad-measurement\.js/);
    assert.match(on, /id="ad-measurement"[^>]* hidden>/);
    assert.ok(!on.includes("This page sets no cookies"));
    assert.ok(!publicPage(pageBySlug.get("learning")).includes("googletagmanager"));
  } finally {
    Object.assign(siteData.adMeasurement, saved);
  }
  assert.ok(!cspContent().includes("google"));
  assert.match(measurementControl(ids), /data-choice="allow"[\s\S]*data-choice="deny"/);
});

// A small stand-in for the browser: enough to see what the script asks for.
function visit({ search = "", hash = "", stored = {}, gpc = false } = {}) {
  const requests = [];
  const listeners = {};
  const store = new Map(Object.entries(stored));
  const buttons = ["allow", "deny"].map((choice) => ({ dataset: { choice }, setAttribute() {} }));
  const box = {
    hidden: true, dataset: { ...ids }, querySelectorAll: () => buttons,
    addEventListener: (type, handler) => { listeners[type] = handler; },
  };
  const status = { dataset: { on: "on", off: "off", ask: "ask" }, textContent: "" };
  const window = {
    location: { search, hash, hostname: "activeinference.institute", reload() { requests.push("reload"); } },
    addEventListener: (type, handler) => { listeners[type] = handler; },
  };
  vm.runInNewContext(source, {
    window, encodeURIComponent, Date, navigator: { globalPrivacyControl: gpc },
    localStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) },
    document: {
      cookie: "", getElementById: (id) => (id === "ad-measurement" ? box : status),
      createElement: () => ({}), head: { appendChild: (script) => requests.push(script.src) },
    },
  });
  const events = () => (window.dataLayer || []).map((args) => [...args]).filter(([command]) => command === "event").length;
  const click = (choice) => listeners.click({ target: { closest: () => buttons.find((button) => button.dataset.choice === choice) } });
  return { box, status, requests, store, events, click, go: (value) => { window.location.hash = value; listeners.hashchange(); } };
}

test("an ordinary visitor is not asked and nothing loads", () => {
  for (const options of [{}, { hash: "#request-received" }, { search: "?utm_source=x" }]) {
    const page = visit(options);
    assert.equal(page.box.hidden, true);
    assert.deepEqual(page.requests, []);
  }
});

test("a visitor from an ad is asked first, and only Allow loads the tag", () => {
  const page = visit({ search: "?gclid=abc" });
  assert.equal(page.status.textContent, "ask");
  assert.deepEqual(page.requests, []);
  page.click("deny");
  assert.deepEqual(page.requests, []);
  page.click("allow");
  assert.deepEqual(page.requests, ["https://www.googletagmanager.com/gtag/js?id=AW-123456789"]);
  assert.equal(page.events(), 0);
  page.go("#request-received");
  page.go("#request-received");
  assert.equal(page.events(), 1);
  page.click("deny");
  assert.equal(page.requests.at(-1), "reload");
  assert.equal(page.store.get("aii-ad-measurement"), "deny");
});

test("the confirmation counts once after an earlier Allow, and never after No thanks or a privacy signal", () => {
  const allowed = { "aii-ad-measurement": "allow" };
  assert.equal(visit({ hash: "#request-received", stored: allowed }).events(), 1);
  assert.equal(visit({ hash: "#request-received", stored: { ...allowed, "aii-ad-counted": "1" } }).events(), 0);
  assert.equal(visit({ hash: "#request-received", stored: { "aii-ad-measurement": "deny" } }).events(), 0);
  const signal = visit({ search: "?gclid=abc", stored: allowed, gpc: true });
  assert.deepEqual(signal.requests, []);
  assert.equal(signal.box.hidden, true);
  assert.equal(signal.store.has("aii-ad-measurement"), false);
});
