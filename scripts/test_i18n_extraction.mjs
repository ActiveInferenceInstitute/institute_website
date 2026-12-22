import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compareExtracted } from "../src/i18n/index.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

test("the committed string list matches the text the site renders", () => {
  const files = ["index.html", "es/index.html", "version.json", "src/content/i18n/_strings.json"];
  const before = files.map(file => statSync(root + file).mtimeMs);
  const result = spawnSync(process.execPath, ["src/build.mjs"], {
    cwd: root, encoding: "utf8", env: { ...process.env, I18N_EXTRACT: "check" },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /The committed string list matches the \d+ strings/);
  assert.deepEqual(files.map(file => statSync(root + file).mtimeMs), before, "the check must not write files");
});

test("new and retired text are both reported", () => {
  const current = ["About", "New heading"];
  assert.deepEqual(compareExtracted(["About", "Old heading"], current), {
    missing: ["New heading"], outdated: ["Old heading"],
  });
  assert.deepEqual(compareExtracted(["New heading", "About"], current), { missing: [], outdated: [] });
  const committed = JSON.parse(readFileSync(root + "src/content/i18n/_strings.json", "utf8"));
  assert.equal(new Set(committed).size, committed.length, "the committed list repeats a string");
});
