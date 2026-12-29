#!/usr/bin/env node
// Carries the public facts to the links of the site.
//
//     node scripts/apply_institute_facts.mjs           change the links
//     node scripts/apply_institute_facts.mjs --check   only report
//
// Run it after scripts/sync_institute_facts.py. A bound source whose fact has a
// new address gets that address in every language. The command then lists what is
// left for a person: a wording that differs from its fact, or a fact that is gone.
// Exit code 0: nothing is left. 1: --check found links to change. 2: a person decides.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BINDINGS_FILE,
  SOURCES_FILE,
  applyFacts,
  factBindingProblems,
  readInstituteFacts,
} from "../src/lib/institute-facts.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const write = (file, value) => fs.writeFileSync(path.join(root, file), `${JSON.stringify(value, null, 2)}\n`);

const manifest = read(SOURCES_FILE);
const result = applyFacts(readInstituteFacts(root).facts, manifest.sources, read(BINDINGS_FILE));
for (const { id, key, from, to } of result.changed) {
  console.log(`${id}: ${from} -> ${to} (${key}). Read its label and sourceBasis again.`);
}
for (const { id, key } of result.added) console.log(`${id} is now bound to ${key}`);
console.log(`${result.changed.length} links changed, ${result.added.length} bound.`);
if (checkOnly) {
  process.exitCode = result.changed.length || result.added.length ? 1 : 0;
} else {
  if (result.changed.length) write(SOURCES_FILE, { ...manifest, sources: result.sources });
  if (result.changed.length || result.added.length) write(BINDINGS_FILE, result.bindings);
  const left = factBindingProblems(root);
  for (const problem of left) console.log(`For a person: ${problem}`);
  process.exitCode = left.length ? 2 : 0;
}
