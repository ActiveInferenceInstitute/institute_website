import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  BINDINGS_FILE,
  FACTS_FILE,
  addressKey,
  applyFacts,
  factBindingProblems,
  readInstituteFacts,
} from "../src/lib/institute-facts.mjs";

const repository = resolve(fileURLToPath(new URL("..", import.meta.url)));

function withFacts(payload, run) {
  const root = mkdtempSync(join(tmpdir(), "facts-"));
  try {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, FACTS_FILE), JSON.stringify(payload));
    return run(root);
  } finally {
    rmSync(root, { recursive: true });
  }
}

test("the committed facts are readable and linked from llms.txt", () => {
  const { count } = readInstituteFacts(repository);
  const llms = readFileSync(join(repository, "llms.txt"), "utf8");
  assert.match(llms, new RegExp(`${FACTS_FILE.replaceAll(".", "\\.")}\\): ${count} public facts`));
});

test("the build refuses blank, repeated, miscounted and missing facts", () => {
  const fact = { key: "org/name", value: "Example Institute" };
  assert.equal(withFacts({ count: 1, facts: [fact] }, readInstituteFacts).count, 1);
  for (const payload of [
    { count: 1, facts: [{ ...fact, value: " " }] },
    { count: 1, facts: [{ ...fact, key: "" }] },
    { count: 2, facts: [fact, fact] },
    { count: 3, facts: [fact] },
    { count: 0, facts: [] },
  ]) {
    assert.throws(() => withFacts(payload, readInstituteFacts), /institute-facts\.json/);
  }
});

test("the site's addresses and wording match the public facts", () => {
  assert.deepEqual(factBindingProblems(repository), []);
});

// The Officers page publishes one Officer's address with that Officer's consent.
// check_static_security.py keeps it off every other page.
const PAGE_CONTACTS = { "pages/institute/officers.json": ["admin@activeinference.institute"] };

test("every Institute email address on the site is a public contact", () => {
  const { facts } = readInstituteFacts(repository);
  const contacts = new Set(facts.filter((fact) => fact.key.startsWith("contact/")).map((fact) => fact.value));
  const content = join(repository, "src/content");
  const files = readdirSync(content, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(".json") && !/^(?:instituteos|video-transcripts)/.test(file));
  const found = new Set();
  for (const file of files) {
    const published = PAGE_CONTACTS[file.split(sep).join("/")] || [];
    for (const [address] of readFileSync(join(content, file), "utf8").matchAll(/[\w.+-]+@activeinference\.institute/g)) {
      if (!published.includes(address)) found.add(address);
    }
  }
  assert.ok(found.size);
  assert.deepEqual([...found].filter((address) => !contacts.has(address)), []);
});

test("one page written in several ways is one address", () => {
  for (const [left, right] of [
    ["https://youtu.be/hW9IiOujS1E", "https://www.youtube.com/watch?v=hW9IiOujS1E"],
    ["https://www.youtube.com/live/VTivWre-8Kk", "https://youtu.be/VTivWre-8Kk"],
    ["https://zenodo.org/records/5797072", "https://doi.org/10.5281/zenodo.5797072"],
    ["https://discord.activeinference.institute/", "discord.activeinference.institute"],
  ]) {
    assert.equal(addressKey(left), addressKey(right));
  }
  assert.notEqual(addressKey("https://youtu.be/hW9IiOujS1E"), addressKey("https://youtu.be/VTivWre-8Kk"));
});

test("a changed address, an unbound repeat and a changed wording are reported", () => {
  const facts = [
    { key: "links/video", type: "Short link", value: "video.example.org" },
    { key: "brand/tagline", type: "Text", value: "Read, then write." },
  ];
  const problems = (sources, bindings, text) =>
    withFacts({ count: 2, facts }, (root) => {
      mkdirSync(join(root, "src/content"), { recursive: true });
      writeFileSync(join(root, "src/content/live-sources.json"), JSON.stringify({ sources }));
      writeFileSync(join(root, BINDINGS_FILE), JSON.stringify(bindings));
      writeFileSync(join(root, "page.json"), JSON.stringify({ text }));
      return factBindingProblems(root);
    });
  const good = { sources: { video: "links/video" }, wording: { "page.json": ["brand/tagline"] } };
  const right = [{ id: "video", url: "https://video.example.org/" }];
  assert.deepEqual(problems(right, good, "Read — then write"), []);
  assert.match(problems([{ id: "video", url: "https://old.example.org/" }], good, "Read, then write.")[0], /links\/video is/);
  assert.match(problems(right, { ...good, sources: {} }, "Read, then write.")[0], /repeats links\/video/);
  assert.match(problems(right, good, "Write first.")[0], /no longer says brand\/tagline/);
  assert.match(problems([], good, "Read, then write.")[0], /is not in/);
  assert.match(problems(right, { ...good, sources: { video: "links/gone" } }, "Read, then write.")[0], /not a public fact/);
});

test("a new address reaches its link, and the old one still leads there", () => {
  const facts = [
    { key: "links/guide", type: "Short link", value: "new-guide.example.org", lastVerified: "2027-01-12" },
    { key: "links/video", type: "URL", value: "https://www.youtube.com/watch?v=hW9IiOujS1E", lastVerified: "2027-01-12" },
  ];
  const guide = { id: "guide", url: "https://guide.example.org/", ok: true, previousUrls: ["https://first.example.org/"] };
  const video = { id: "video", url: "https://youtu.be/hW9IiOujS1E", ok: true };
  const other = { id: "other", url: "https://other.example.org/", ok: true };
  const bindings = { description: "", sources: { guide: "links/guide" }, wording: {} };
  const result = applyFacts(facts, [guide, video, other], bindings);
  assert.deepEqual(result.sources, [
    {
      ...guide,
      url: "https://new-guide.example.org/",
      checkedAt: "2027-01-12T00:00:00Z",
      previousUrls: ["https://guide.example.org/", "https://first.example.org/"],
    },
    video,
    other,
  ]);
  assert.deepEqual(result.bindings.sources, { guide: "links/guide", video: "links/video" });
  assert.deepEqual(result.changed.map((change) => change.id), ["guide"]);
  assert.deepEqual(result.added, [{ id: "video", key: "links/video" }]);
  const again = applyFacts(facts, result.sources, result.bindings);
  assert.deepEqual([again.changed, again.added], [[], []]);
});

test("a fact that is gone leaves its link alone", () => {
  const facts = [{ key: "org/name", type: "Name", value: "Example", lastVerified: "2027-01-12" }];
  const sources = [{ id: "guide", url: "https://guide.example.org/", ok: true }];
  const bindings = { description: "", sources: { guide: "links/guide" }, wording: {} };
  assert.deepEqual(applyFacts(facts, sources, bindings).sources, sources);
});
