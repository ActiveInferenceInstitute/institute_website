import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { siteData } from "../src/data.mjs";
import { DEFAULT_LOCALE, setActiveLocale } from "../src/i18n/index.mjs";
import { fellowsSection, instituteosFeatureSections } from "../src/render/feature-sections.mjs";

const originalPeople = siteData.instituteos.entities.people;
const originalFellows = siteData.instituteos.fellows.fellows;
const originalCohorts = siteData.instituteos.sabCohorts.cohorts;

beforeEach(() => {
  setActiveLocale(DEFAULT_LOCALE);
  siteData.instituteos.entities.people = [];
  siteData.instituteos.fellows.fellows = [];
  siteData.instituteos.sabCohorts.cohorts = [];
});

afterEach(() => {
  siteData.instituteos.entities.people = originalPeople;
  siteData.instituteos.fellows.fellows = originalFellows;
  siteData.instituteos.sabCohorts.cohorts = originalCohorts;
  setActiveLocale(DEFAULT_LOCALE);
});

function person(id, name, roles, fields = {}) {
  return { id, name, roles, active: true, website: "", ...fields };
}

test("the Board directory excludes historical aliases, inactive people and role slots", () => {
  siteData.instituteos.entities.people = [
    person("current-board", "Current Board Person", ["Board of Directors"], { title: "Curated Public Title" }),
    person("former-director", "Former Director Person", ["Director"]),
    person("former-board", "Former Board Person", ["Board Member"]),
    person("inactive-board", "Inactive Board Person", ["Board of Directors"], { active: false }),
    person("role-slot", "Board Secretary", ["Board of Directors"]),
  ];
  const html = instituteosFeatureSections({ slug: "board-of-directors" });
  assert.match(html, /Current Board Person/);
  assert.match(html, /Curated Public Title/);
  for (const excluded of ["Former Director Person", "Former Board Person", "Inactive Board Person", "Board Secretary"]) {
    assert.ok(!html.includes(excluded), excluded);
  }
});

test("the current officer roster requires the canonical Officer membership", () => {
  siteData.instituteos.entities.people = [
    person("current-officer", "Current Officer Person", ["Officer"]),
    person("past-president", "Past President Person", ["President"]),
    person("past-treasurer", "Past Treasurer Person", ["Treasurer"]),
    person("past-secretary", "Past Secretary Person", ["Secretary"]),
    person("past-vice-president", "Past Vice President Person", ["Vice President"]),
  ];
  const html = instituteosFeatureSections({ slug: "officers" });
  assert.match(html, /Current Officer Person/);
  for (const excluded of ["Past President Person", "Past Treasurer Person", "Past Secretary Person", "Past Vice President Person"]) {
    assert.ok(!html.includes(excluded), excluded);
  }
});

test("an officer entry shows the line and address that its page publishes, and no others", () => {
  siteData.instituteos.entities.people = [
    person("first-officer", "First Officer Person", ["Officer"], { title: "Curated Public Title" }),
    person("second-officer", "Second Officer Person", ["Officer"]),
  ];
  const rosterDetails = [
    { personId: "first-officer", note: "Leads an example program", email: "officer@example.org" },
    { personId: "former-officer", note: "Not in office", email: "former@example.org" },
  ];
  const html = instituteosFeatureSections({ slug: "officers", rosterDetails });
  const [first, second] = html.split('<li class="roster-member">').slice(1);
  assert.match(first, /Curated Public Title<\/span><span class="roster-role">Leads an example program<\/span>/);
  assert.match(first, /<a class="roster-link" href="mailto:officer@example\.org">officer@example\.org<\/a>/);
  assert.doesNotMatch(second, /mailto:|roster-role/);
  assert.doesNotMatch(html, /former@example\.org|Not in office/);
  assert.doesNotMatch(instituteosFeatureSections({ slug: "officers" }), /mailto:/);
});

test("the advisory directory accepts the public canonical label only", () => {
  siteData.instituteos.entities.people = [
    person("current-advisor", "Current Advisor Person", ["SAB membership"]),
    person("prior-advisor", "Prior Advisor Person", ["Scientific Advisor"]),
    person("unmapped-advisor", "Unmapped Advisor Person", ["Scientific Advisory Board"]),
  ];
  const html = instituteosFeatureSections({ slug: "scientific-advisory-board" });
  assert.match(html, /Current Advisor Person/);
  assert.ok(!html.includes("Prior Advisor Person"));
  assert.ok(!html.includes("Unmapped Advisor Person"));
});

test("profile subsets link to dated appointments without asserting a current count", () => {
  for (const [slug, role] of [["scientific-advisory-board", "SAB membership"], ["board-of-directors", "Board of Directors"]]) {
    siteData.instituteos.entities.people = [person("example", "Example Profile", [role])];
    const html = instituteosFeatureSections({ slug }, `structure/${slug}`);
    assert.match(html, /These are selected public profiles/);
    assert.ok(html.includes(`href="../#${slug}"`));
    assert.doesNotMatch(html, /Current Board of Directors|Current Scientific Advisory Board|\d+ current member/);
  }
});

test("adding a past advisory cohort preserves earlier years and keeps directory roles separate", () => {
  siteData.instituteos.entities.people = [
    person("profile", "Directory Profile", ["SAB membership"]),
    person("past", "Past Advisor", []),
  ];
  const history = siteData.instituteos.sabCohorts.cohorts;
  const render = () => instituteosFeatureSections({ slug: "scientific-advisory-board" }, "structure/scientific-advisory-board");
  history.push({ year: 2040, members: [{ name: "Past Advisor", entityId: "past" }, { name: "Earlier Advisor" }] });
  const [directory, old] = render().split('id="past-cohorts"');
  history.unshift({ year: 2041, members: [{ name: "Past Advisor", entityId: "past" }, { name: "Later Advisor" }] });
  const [updated, archive] = render().split('id="past-cohorts"');
  assert.equal(updated, directory);
  assert.match(directory, /Directory Profile/);
  assert.doesNotMatch(directory, /Past Advisor|Earlier Advisor|Later Advisor/);
  assert.doesNotMatch(archive, /Directory Profile/);
  assert.deepEqual(archive.match(/id="sab-\d{4}"/g), ['id="sab-2041"', 'id="sab-2040"']);
  assert.equal(archive.slice(archive.indexOf('id="sab-2040"')), old.slice(old.indexOf('id="sab-2040"')));
  assert.equal(archive.match(/#member-past">Past Advisor/g).length, 2);
  assert.equal(archive.match(/Later Advisor/g).length, 1);
});

test("the fellowship section links explicitly associated projects within the active locale", () => {
  const focus = "Perspective Architectures for Coherent and Attuned Artificial Agency";
  siteData.instituteos.fellows.fellows = [
    { id: "linked-fellow", name: "Linked Fellow", status: "current", focus, projectSlug: "project-perspective-architectures" },
    { id: "plain-fellow", name: "Plain Fellow", status: "current", focus },
  ];
  setActiveLocale("es");
  const html = fellowsSection("es/programs/fellowship");
  assert.ok(html.includes(`<a href="../../projects/perspective-architectures/" aria-label="Linked Fellow — ${focus}">Linked Fellow</a>`));
  assert.equal(html.match(/href=/g).length, 1);
  assert.ok(html.includes(`<td>${focus}</td>`));
});

test("the fellowship section keeps current and past appointment history separate", () => {
  siteData.instituteos.fellows.fellows = [
    { id: "current-fellow", name: "Current Appointment Person", status: "current", position: "Research Fellow" },
    { id: "past-fellow", name: "Past Appointment Person", status: "past", position: "Research Fellow" },
  ];
  const html = fellowsSection();
  assert.match(html, /Current Appointment Person/);
  assert.ok(!html.includes("Past Appointment Person"));
  assert.equal(siteData.instituteos.fellows.fellows[1].status, "past");
});
