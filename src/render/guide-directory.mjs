// The public directory, reader search and sitemap all use the reviewed guide export.
import { root } from "../data.mjs";
import { readGuidePages } from "../lib/guide-pages.mjs";
import { escapeHtml } from "../lib/text.mjs";
import { publicHrefForSource, sourceFor, linkAttrs } from "./links.mjs";
import { activeLocale, lookupTranslation, tr } from "../i18n/index.mjs";
import { relPrefix } from "./urls.mjs";
import { hrefForSlug } from "../url-taxonomy.mjs";
import { domainPages } from "./domains.mjs";
import { pageActions } from "./page-sections.mjs";

const guide = sourceFor("institute-guide");
const home = new URL(publicHrefForSource(guide));
// The public site describes these project pages by their purpose. Keep
// the published titles in the guide export and the URL validation below.
const { pages: original } = readGuidePages(root);
const pages = original.map(page => ({
  ...page,
  title: page.title.replace(/ Workspace$/, " project materials"),
  description: page.description.replace("The live workspace for", "Project materials for"),
}));
const sections = new Map();
const seen = new Set();
for (const page of original) {
  const url = new URL(page.url);
  const slug = page.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const route = [page.section, page.title].filter(Boolean).join(" › ");
  if (url.href !== new URL(slug + "-" + page.number, home).href ||
      !Number.isSafeInteger(page.number) || page.number < 1 || seen.has(page.number) ||
      sections.has(route) || (page.section && !sections.has(page.section))) {
    throw new Error("Invalid guide destination, duplicate or missing parent for " + page.title);
  }
  seen.add(page.number);
  sections.set(route, page);
}

export function guideSearchEntries() {
  return pages.map(({ title, url, section, description }) => ({
    t: title, u: url, k: [guide.label, section, description].filter(Boolean).join(" "), c: "Page",
  }));
}

// Reverse the existing field-to-reading-list links. Only an exact match
// in the verified registry earns a local article, never a guessed slug.
const localFields = new Map();
for (const page of domainPages()) {
  const link = pageActions(page).find(action => action.sourceId?.startsWith("guide-field-"));
  if (!link) continue;
  const href = publicHrefForSource(sourceFor(link.sourceId));
  if (!original.some(p => p.url === href) || localFields.has(href)) {
    throw new Error("Missing or ambiguous field pairing for " + href);
  }
  localFields.set(href, page);
}

function fieldArticle(url, currentDir) {
  const page = localFields.get(url);
  if (!page) return "";
  const label = lookupTranslation(page.title);
  const lang = label === page.title ? "en" : activeLocale();
  return `<p class="guide-article" lang="${lang}" dir="auto"><a href="${escapeHtml(hrefForSlug(page.slug, currentDir))}">${escapeHtml(label)}</a></p>`;
}

export function guideDirectory(currentDir) {
  const groups = new Map();
  for (const page of pages) {
    const group = (page.section || page.title).split(" › ")[0];
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(page);
  }
  const entry = ({ title, description, section, url, number }) =>
    `<li id="guide-page-${number}" class="guide-entry">
      ${section ? `<small>${escapeHtml(section)}</small>` : ""}
      <a href="${escapeHtml(url)}"${linkAttrs(url)}>${escapeHtml(title)}</a>
      <p>${escapeHtml(description)}</p>
      <a class="guide-article" href="${relPrefix(currentDir)}guide/${number}/" aria-label="Read ${escapeHtml(title)} on this site">Read on this site</a>${fieldArticle(url, currentDir)}
    </li>`;
  const body = [...groups].map(([name, rows]) =>
    `<details class="guide-group"><summary>${escapeHtml(name)} <span>(${rows.length})</span></summary>
      <ul class="guide-list">${rows.map(entry).join("\n")}</ul>
    </details>`).join("\n");
  return `<section class="content-band muted" id="guide" aria-labelledby="guide-heading">
    <h2 id="guide-heading" lang="en" dir="ltr">${escapeHtml(guide.label)}</h2>
    <p lang="en" dir="ltr"><a href="${relPrefix(currentDir)}guide/">Search full articles and reading lists</a></p>
    <div id="guide-tools" hidden>
      <label for="guide-search">${escapeHtml(tr("Search"))}</label>
      <input type="search" id="guide-search" aria-controls="guide-entries" autocomplete="off">
      <output for="guide-search" aria-live="polite" data-many="${escapeHtml(tr("{n} results found."))}" data-one="${escapeHtml(tr("1 result found."))}" data-none="${escapeHtml(tr("No matches found."))}"></output>
    </div>
    <div id="guide-entries" lang="en" dir="ltr">${body}</div>
  </section>`;
}
