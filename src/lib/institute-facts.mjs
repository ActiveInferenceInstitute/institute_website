// Public facts about the Institute, published as data/institute-facts.json.
// scripts/sync_institute_facts.py writes the file. The build only reads it, and
// stops when a fact is blank or repeated so that a bad file is never linked.
import fs from "node:fs";
import path from "node:path";

export const FACTS_FILE = "data/institute-facts.json";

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
