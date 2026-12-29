import { siteData } from "../data.mjs";
import { escapeHtml, slugifyAnchor } from "../lib/text.mjs";
import { hrefForSlug } from "../url-taxonomy.mjs";
import { lookupTranslation, tr } from "../i18n/index.mjs";
import { linkAttrs, resolveLink, resolveLinks, sourceFor } from "./links.mjs";
import { resolveInternalHref } from "./urls.mjs";

export function nav(currentDir = "") {
  const groups = siteData.navigation
    .map((group, index) => {
      // The DOM id is derived from the stable English label so anchors stay
      // identical across locales; only the visible text is translated.
      const id = `nav-menu-${index}-${slugifyAnchor(group.label)}`;
      const items = (group.items || [])
        .map((item) => {
          // External nav entries are registered live sources (sourceId), never
          // raw hrefs, so they pass the same link gates as content links.
          if (item.sourceId) {
            const link = resolveLink(item);
            return link ? `<a href="${escapeHtml(link.href)}"${linkAttrs(link.href)}>${escapeHtml(lookupTranslation(item.label))}</a>` : "";
          }
          return `<a href="${escapeHtml(hrefForSlug(item.slug, currentDir, item.anchor || ""))}">${escapeHtml(lookupTranslation(item.label))}</a>`;
        })
        .join("");
      return `<div class="nav-group">
        <button class="nav-menu-button" type="button" aria-expanded="false" aria-controls="${id}" data-nav-toggle>
          <span>${escapeHtml(lookupTranslation(group.label))}</span>
          <span aria-hidden="true">+</span>
        </button>
        <div class="nav-menu" id="${id}">${items}</div>
      </div>`;
    })
    .join("");
  // id="site-nav" is the aria-controls target of the mobile #nav-toggle button
  // rendered by layout.mjs (the CSP-safe hamburger disclosure).
  return `<nav class="nav" id="site-nav" aria-label="${escapeHtml(tr("Primary"))}">${groups}</nav>`;
}

export function socialLinks() {
  return siteData.social
    .map((item) => resolveLink(item))
    .filter(Boolean)
    .map((link) => `<a href="${escapeHtml(link.href)}"${linkAttrs(link.href)}>${escapeHtml(link.label)}</a>`)
    .join("");
}

// The field pages are a sanitized export whose first action leaves the site.
// Offer a next step here first, then keep the exported links. The breadcrumb
// already leads to the overview.
const FIELD_PAGE_ACTIONS = [
  { label: "Start learning", href: "/learning/" },
  { label: "Get Involved", href: "/get-involved/" },
];

// The public guide reviews many of the same fields, each with a reading list. A
// registered source named guide-field-<field> marks a guide page on the same
// field. Every other field page links to the guide's list of fields.
function guideAction(slug) {
  const sourceId = `guide-field-${slug.slice("active-inference-and-".length)}`;
  return sourceFor(sourceId)
    ? { label: "Reading list in the Institute guide", sourceId }
    : { label: "All fields in the Institute guide", sourceId: "guide-fields" };
}

export function pageActions(page) {
  const actions = page.primaryActions || [];
  if (!page.slug.startsWith("active-inference-and-")) return actions;
  return [
    ...FIELD_PAGE_ACTIONS,
    ...actions.filter((action) => action.href !== "/active-inference/"),
    guideAction(page.slug),
  ];
}

export function actionButtons(links = [], currentDir = "") {
  const resolved = resolveLinks(links);
  if (!resolved.length) {
    return "";
  }
  return `<div class="hero-actions">${resolved
    .map((link, index) => {
      const kind = index === 0 ? "primary" : "secondary";
      const href = resolveInternalHref(link.href, currentDir);
      return `<a class="button ${kind}" href="${escapeHtml(href)}"${linkAttrs(href)}>${escapeHtml(tr(link.label))}</a>`;
    })
    .join("")}</div>`;
}

export function linkChips(links = [], currentDir = "") {
  const resolved = resolveLinks(links);
  if (!resolved.length) {
    return "";
  }
  return `<div class="link-chips">${resolved
    .map((link) => {
      const meta = link.meta ? `<em>${escapeHtml(lookupTranslation(link.meta))}</em>` : "";
      const href = resolveInternalHref(link.href, currentDir);
      return `<a href="${escapeHtml(href)}"${linkAttrs(href)}><span>${escapeHtml(lookupTranslation(link.label))}</span>${meta}</a>`;
    })
    .join("")}</div>`;
}

export function linkList(links = [], currentDir = "") {
  const resolved = resolveLinks(links);
  if (!resolved.length) {
    return "";
  }
  return `<div class="mini-links">${resolved
    .map((link) => {
      const href = resolveInternalHref(link.href, currentDir);
      return `<a href="${escapeHtml(href)}"${linkAttrs(href)}>${escapeHtml(lookupTranslation(link.label))}</a>`;
    })
    .join("")}</div>`;
}
