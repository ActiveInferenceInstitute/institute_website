import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { FACTS_FILE, readInstituteFacts } from "../src/lib/institute-facts.mjs";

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
