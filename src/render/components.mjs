import { escapeHtml, contentSectionId } from "../lib/text.mjs";
import { hrefForSlug, stripLocalePrefix } from "../url-taxonomy.mjs";
import { tr } from "../i18n/index.mjs";
import { linkChips, linkList } from "./page-sections.mjs";
import { cardIcon } from "./icons.mjs";

// Public directory profiles and dated appointments have separate sources.
export const PROFILE_NOTE = "These are selected public profiles. See Institute Structure for membership lists and term dates.";

// These shared components translate their text inputs centrally, so every call
// site across the site (dozens of literal eyebrows/titles) becomes localized
// from a single place. Each input is the English source string; tr() returns the
// active-locale translation or falls back to English.
// `titleValues` and `textValues` fill the placeholders of an English title or text after
// it is translated, so a changing count or year needs no new translation.
export function sectionHeading({ eyebrow, title, titleValues = {}, text, textValues = {} }) {
  const parts = ['<div class="section-heading">'];
  if (eyebrow) {
    parts.push(`    <p class="eyebrow">${escapeHtml(tr(eyebrow))}</p>`);
  }
  const fill = (source, values) =>
    Object.entries(values).reduce((filled, [name, value]) => filled.replace(`{${name}}`, value), tr(source));
  parts.push(`    <h2>${escapeHtml(fill(title, titleValues))}</h2>`);
  if (text) {
    parts.push(`    <p>${escapeHtml(fill(text, textValues))}</p>`);
  }
  parts.push("  </div>");
  return parts.join("\n");
}

// `count` adds a number after the translated title of a card, as in "Programs (9)".
export function cardGrid(cards = [], currentDir = "") {
  return `<div class="card-grid">${cards
    .map((card) => {
      const title = `${tr(card.title)}${card.count === undefined ? "" : ` (${card.count})`}`;
      const links = linkChips(card.links, currentDir);
      const icon = cardIcon(card.icon);
      // Icon (when present) and heading share a flex header row so the glyph
      // sits in a small accent badge to the left of the title.
      const header = icon
        ? `<div class="card-head"><span class="card-icon-badge">${icon}</span><h3>${escapeHtml(title)}</h3></div>`
        : `<h3>${escapeHtml(title)}</h3>`;
      return `<article class="info-card${icon ? " has-icon" : ""}">
        ${header}
        <p>${escapeHtml(tr(card.text))}</p>${links ? `\n        ${links}` : ""}
      </article>`;
    })
    .join("")}</div>`;
}

export function breadcrumb(page, currentDir = "") {
  // Derive the real parent section from the URL so the visible trail matches the
  // BreadcrumbList JSON-LD (which uses the same URL-section logic). Two-segment
  // pages (projects/x, programs/x) get a section crumb; top-level pages don't.
  // Infer the parent section from the locale-agnostic base dir so a locale
  // prefix (e.g. "zh/") is never mistaken for a section slug.
  const parts = stripLocalePrefix(currentDir).split("/").filter(Boolean);
  let parentLink = "";
  if (parts.length >= 2) {
    const section = parts[0];
    // "active-inference" needs its page title; the other sections read well as is.
    const label = section === "active-inference" ? "Active Inference" : section.charAt(0).toUpperCase() + section.slice(1);
    parentLink = `<a href="${hrefForSlug(section, currentDir)}">${escapeHtml(tr(label))}</a>
    <span aria-hidden="true">/</span>
    `;
  }
  return `<nav class="breadcrumb" aria-label="${escapeHtml(tr("Breadcrumb"))}">
    <a href="${hrefForSlug("index", currentDir)}">${escapeHtml(tr("Home"))}</a>
    <span aria-hidden="true">/</span>
    ${parentLink}<span aria-current="page">${escapeHtml(tr(page.title))}</span>
  </nav>`;
}

// A jump list only earns its place when the page is long enough that the reader
// cannot see its sections without scrolling. Below this, the band restated two or
// three headings that were already visible and pushed the page's actual content
// further down — the reader met the title three times (h1, "<title> guide",
// "<title> pathway") before reading a sentence about the subject.
export const PAGE_GUIDE_MIN_SECTIONS = 5;

export function pageGuide(page, currentDir = "", surfaceIds = []) {
  if ((page.sections || []).length < PAGE_GUIDE_MIN_SECTIONS) {
    return "";
  }
  const sectionLinks = page.sections
    .map((section) => `<a href="#${escapeHtml(contentSectionId(section.heading))}">${escapeHtml(tr(section.heading))}</a>`)
    .join("");
  return `<section class="content-band page-index-band">
    <div class="page-index">
      <div>
        <p class="eyebrow">${escapeHtml(tr("On this page"))}</p>
        <h2>${escapeHtml(tr("Sections"))}</h2>
      </div>
      <nav aria-label="${escapeHtml(tr(page.title))} ${escapeHtml(tr("page sections"))}">
        ${sectionLinks}${surfaceIds.includes("latest-newsletters") ? `\n        <a href="#latest-newsletters">${escapeHtml(tr("Newsletters from {year}").replace("{year}", page.slug))}</a>` : ""}
        <a href="#next-actions">${escapeHtml(tr("Best next actions"))}</a>
        ${surfaceIds.includes("key-surfaces") ? `<a href="#key-surfaces">${escapeHtml(tr("Key surfaces"))}</a>` : ""}
        <a href="${hrefForSlug("knowledge", currentDir)}">${escapeHtml(tr("Open Source Map"))}</a>
        ${surfaceIds.includes("resources") ? `<a href="#resources">${escapeHtml(tr("Related resources"))}</a>` : ""}
        ${surfaceIds.includes("official-pages") ? `<a href="#official-pages">${escapeHtml(tr("Official pages"))}</a>` : ""}
        ${surfaceIds.includes("repositories") ? `<a href="#repositories">${escapeHtml(tr("Repositories"))}</a>` : ""}
        ${surfaceIds.includes("related-pages") ? `<a href="#related-pages">${escapeHtml(tr("Related pages"))}</a>` : ""}
      </nav>
    </div>
  </section>`;
}
