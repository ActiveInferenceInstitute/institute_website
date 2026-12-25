// Public facts about the Institute, published as data/institute-facts.json.
// scripts/sync_institute_facts.py writes the file. The build only reads it, and
// stops when a fact is blank or repeated so that a bad file is never linked.
import fs from "node:fs";
import path from "node:path";

export const FACTS_FILE = "data/institute-facts.json";
export const BINDINGS_FILE = "src/content/fact-bindings.json";
export const SOURCES_FILE = "src/content/live-sources.json";

export function readInstituteFacts(root) {
  const payload = JSON.parse(fs.readFileSync(path.join(root, FACTS_FILE), "utf8"));
  const facts = payload.facts || [];
  const keys = new Set(facts.map((fact) => fact.key));
  const blank = facts.find((fact) => !String(fact.key || "").trim() || !String(fact.value || "").trim());
  if (blank) {
    throw new Error(`${FACTS_FILE} has a blank fact: ${JSON.stringify(blank.key)}`);
  }
  if (!facts.length || keys.size !== facts.length || payload.count !== facts.length) {
    throw new Error(`${FACTS_FILE} has missing, repeated or miscounted facts`);
  }
  return payload;
}

// The same page can be written in several ways: youtu.be and youtube.com, a
// Zenodo record and its DOI, with and without https:// or a last slash.
export function addressKey(address) {
  const bare = String(address).trim().replace(/^https?:\/\/(?:www\.)?/, "").replace(/\/$/, "");
  const video = bare.match(/^(?:youtube\.com\/(?:watch\?v=|live\/)|youtu\.be\/)([\w-]{11})/);
  if (video) return `youtube:${video[1]}`;
  return bare.replace(/^(?:zenodo\.org\/records?\/|doi\.org\/10\.5281\/zenodo\.)/, "zenodo:");
}

// Words only, so that a dash and a comma count as the same sentence.
function words(text) {
  return ` ${String(text).replace(/[^\p{L}\p{N}$@]+/gu, " ").trim()} `;
}

const LINK_TYPES = ["URL", "Short link"];

// The address of a link fact as a page writes it. Short links are held without https://.
function factAddress(fact) {
  return /^https?:\/\//.test(fact.value) ? fact.value : `https://${fact.value.replace(/\/$/, "")}/`;
}

// Carries the public facts to the sources that repeat them. A source whose fact
// has a new address gets that address, and its old one stays in previousUrls, so
// links written in page text still arrive. A source that repeats a fact and is
// not bound yet is bound. Wording is only listed: a person approves a new
// sentence together with its translations.
export function applyFacts(facts, sources, bindings) {
  const byKey = new Map(facts.map((fact) => [fact.key, fact]));
  const byAddress = new Map();
  for (const fact of facts.filter((entry) => LINK_TYPES.includes(entry.type))) {
    const address = addressKey(fact.value);
    if (!byAddress.has(address)) byAddress.set(address, fact.key);
  }
  const bound = { ...bindings.sources };
  const added = [];
  const changed = [];
  const nextSources = sources.map((source) => {
    if (!(source.id in bound)) {
      const key = byAddress.get(addressKey(source.url));
      if (key) {
        bound[source.id] = key;
        added.push({ id: source.id, key });
      }
      return source;
    }
    const fact = byKey.get(bound[source.id]);
    if (!fact || addressKey(source.url) === addressKey(fact.value)) return source;
    const url = factAddress(fact);
    changed.push({ id: source.id, key: fact.key, from: source.url, to: url });
    const previousUrls = [source.url, ...(source.previousUrls || [])].filter((previous) => previous !== url);
    return { ...source, url, checkedAt: `${fact.lastVerified}T00:00:00Z`, previousUrls };
  });
  const sorted = Object.fromEntries(Object.entries(bound).sort(([left], [right]) => (left < right ? -1 : 1)));
  return { sources: nextSources, bindings: { ...bindings, sources: sorted }, added, changed };
}

// Lists each place where the site and the public facts disagree. The bindings
// name the fact that an external source or a wording repeats.
export function factBindingProblems(root) {
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
  const facts = readInstituteFacts(root).facts;
  const values = new Map(facts.map((fact) => [fact.key, fact.value]));
  const sources = new Map(JSON.parse(read(SOURCES_FILE)).sources.map((source) => [source.id, source.url]));
  const bindings = JSON.parse(read(BINDINGS_FILE));
  const problems = [];
  for (const [id, key] of Object.entries(bindings.sources)) {
    if (!sources.has(id)) problems.push(`${id} is bound to ${key} but is not in ${SOURCES_FILE}`);
    else if (!values.has(key)) problems.push(`${id} is bound to ${key}, which is not a public fact`);
    else if (addressKey(sources.get(id)) !== addressKey(values.get(key))) {
      problems.push(`${id} opens ${sources.get(id)}, but ${key} is ${values.get(key)}`);
    }
  }
  const linked = new Map(
    facts.filter((fact) => LINK_TYPES.includes(fact.type)).map((fact) => [addressKey(fact.value), fact.key]),
  );
  for (const [id, url] of sources) {
    const key = linked.get(addressKey(url));
    if (key && !(id in bindings.sources)) problems.push(`${id} repeats ${key}: add it to ${BINDINGS_FILE}`);
  }
  for (const [file, keys] of Object.entries(bindings.wording)) {
    const text = words(read(file));
    for (const key of keys) {
      if (!values.has(key)) problems.push(`${file} is bound to ${key}, which is not a public fact`);
      else if (!text.includes(words(values.get(key)))) problems.push(`${file} no longer says ${key}: ${values.get(key)}`);
    }
  }
  return problems;
}
