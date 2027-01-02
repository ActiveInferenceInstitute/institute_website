#!/usr/bin/env node
/** Verify every built projects index against the public project registry. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

function catalogLinks(html) {
  const links = new Set();
  // Match the generated row hooks used by the interactive catalog. Ignore
  // links in curated prose, navigation, and commented-out rows.
  const markup = html.replace(/<!--[\s\S]*?-->/g, "");
  for (const [, row] of markup.matchAll(/<tr\b[^>]*\sdata-catalog-row(?=\s|=|>)[^>]*>([\s\S]*?)<\/tr>/g)) {
    for (const [, href] of row.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
      links.add(href);
    }
  }
  return links;
}

export function catalogCoverage(root = ROOT) {
  const { projects } = JSON.parse(readFileSync(join(root, "data", "projects.json"), "utf8"));
  const { defaultLocale, locales } = JSON.parse(readFileSync(join(root, "src", "i18n", "locales.json"), "utf8"));
  const expected = projects
    .filter((project) => project.website_slug)
    .map((project) => project.website_slug.replace(/^project-/, ""));
  const expectedLinks = new Set(expected.map((slug) => slug + "/"));
  const errors = [];

  for (const { code } of locales) {
    const relative = code === defaultLocale ? "projects/index.html" : code + "/projects/index.html";
    const file = join(root, relative);
    if (!existsSync(file)) {
      errors.push(relative + " is missing. Run 'npm run build' first.");
      continue;
    }

    const links = catalogLinks(readFileSync(file, "utf8"));
    // Only direct project paths in catalog rows count. Resource links may
    // legitimately mention software that is no longer a listed project.
    const stale = [...links].filter((link) => /^[a-z0-9-]+\/$/.test(link) && !expectedLinks.has(link));
    if (stale.length) {
      errors.push(relative + " has unlisted project links in its catalog rows: " + stale.join(", "));
    }
    const missing = expected.filter((slug) => !links.has(slug + "/"));
    if (missing.length) {
      errors.push(relative + " is missing " + missing.length + " of " + expected.length
        + " project links in its catalog rows: " + missing.join(", "));
    }
  }
  return { errors, projects: expected.length, locales: locales.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = catalogCoverage();
  if (result.errors.length) {
    console.error("Project catalog check failed:");
    for (const error of result.errors) console.error("- " + error);
    process.exitCode = 1;
  } else {
    console.log("Project catalog check passed: all " + result.projects + " public project pages linked in each of "
      + result.locales + " locale indexes.");
  }
}
