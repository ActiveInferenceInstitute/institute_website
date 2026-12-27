import { urlDirForSlug, hrefForSlug } from "../url-taxonomy.mjs";
import { escapeHtml } from "../lib/text.mjs";
import {
  siteData,
  pageBySlug,
} from "../data.mjs";
import {
  normalizedCuratedResources,
  normalizedOfficialPages,
  normalizedRepositories,
  allResourceEntries,
  uniqueEntries,
} from "../lib/resources.mjs";
import { sectionHeading, cardGrid } from "../render/components.mjs";
import { layout } from "../render/layout.mjs";
import { guideDirectory } from "../render/guide-directory.mjs";
import { domainsSection } from "../render/domains.mjs";
import { resourceCards } from "../render/resources.mjs";
import { lookupTranslation, tr } from "../i18n/index.mjs";

export function resourcesPage() {
  const currentDir = urlDirForSlug("resources");
  const categories = siteData.resources.categories || [];
  const types = siteData.resources.types || [];
  const audiences = siteData.resources.audiences || [];
  const resources = allResourceEntries();
  const curated = normalizedCuratedResources();
  const official = normalizedOfficialPages();
  const repositories = normalizedRepositories();
  const shortlinks = official.filter((resource) => resource.shortlink);
  const popularTags = siteData.resources.popularTags || [...new Set(resources.flatMap((resource) => resource.tags || []))].sort().slice(0, 16);
  const tagOptions = popularTags.map((tag) => `<option value="${escapeHtml(tag)}">${escapeHtml(tag)}</option>`).join("");
  const tagButtons = popularTags
    .map((tag) => `<button type="button" data-tag-filter="${escapeHtml(tag)}" aria-pressed="false">${escapeHtml(tag)}</button>`)
    .join("");
  const featured = uniqueEntries(resources.filter((resource) => resource.featured || resource.priority <= 16)).slice(0, 16);
  const learningResearch = resources
    .filter((resource) => ["learning", "research", "tools"].includes(resource.category) || ["learner", "researcher"].includes(resource.audience))
    .slice(0, 24);
  const participation = resources
    .filter((resource) => ["community", "participation", "support", "social"].includes(resource.category) || ["contributor", "supporter"].includes(resource.audience))
    .slice(0, 24);
  const categoryNav = categories
    .map((category) => {
      const count = resources.filter((resource) => resource.category === category.id).length;
      return `<a href="#${escapeHtml(category.id)}">${escapeHtml(lookupTranslation(category.label))} <span>${count}</span></a>`;
    })
    .join("");
  const grouped = categories
    .map((category) => {
      const groupResources = resources.filter((resource) => resource.category === category.id);
      return `<section class="resource-category" id="${escapeHtml(category.id)}">
        ${sectionHeading({ eyebrow: "Resource group", title: category.label, text: category.description })}
        <p class="category-count" data-category-count="${escapeHtml(category.id)}" data-msg-count-resources-group="${escapeHtml(tr("{n} resources shown in this group"))}">${escapeHtml(tr("{n} resources in this group").replace("{n}", String(groupResources.length)))}</p>
        ${resourceCards(groupResources, { currentDir })}
      </section>`;
    })
    .join("");
  const localizedOptions = (items) => items.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(lookupTranslation(item.label))}</option>`).join("");
  const body = `
  <section class="page-hero compact">
    <nav class="breadcrumb" aria-label="${escapeHtml(tr("Breadcrumb"))}"><a href="${hrefForSlug("index", currentDir)}">${escapeHtml(tr("Home"))}</a><span aria-hidden="true">/</span><span>${escapeHtml(tr("Resources"))}</span></nav>
    <p class="eyebrow">${escapeHtml(tr("Searchable directory"))}</p>
    <h1>${escapeHtml(tr("Resources"))}</h1>
    <p>${escapeHtml(tr("Find verified public links for official pages, community, learning, media, projects, research, support, social channels, and repositories."))}</p>
  </section>
  ${guideDirectory(currentDir)}
  <section class="content-band" id="resource-views">
    ${sectionHeading({ eyebrow: "Resource views", title: "Use the directory by intent", text: "Start with a focused view, then use the full directory when you need precise filtering across every rendered resource." })}
    ${cardGrid([
      { title: `${tr("Featured")} (${featured.length})`, text: "High-signal public entry points for first-time visitors and frequent contributors.", links: [{ label: tr("Open featured"), href: "#featured" }] },
      { title: `${tr("Official pages")} (${official.length})`, text: "Reachable official Institute pages, domains, programs, and public subdomains.", links: [{ label: tr("Open official pages"), href: "#official-pages" }] },
      { title: `${tr("Repositories")} (${repositories.length})`, text: "All reachable public ActiveInferenceInstitute repositories with metadata and sort controls.", links: [{ label: tr("Open repositories"), href: "#repositories-view" }] },
      { title: `${tr("Learning / Research")} (${learningResearch.length})`, text: "START, education, textbook, research, ontology, and technical learning references.", links: [{ label: tr("Open learning and research"), href: "#learning-research" }] },
      { title: `${tr("Participation")} (${participation.length})`, text: "Community, contribution, mentorship, volunteer, support, and social routes.", links: [{ label: tr("Open participation"), href: "#participation-view" }] },
      { title: tr("Open Source Map"), text: "Structured tables for public people, repositories, research links, ideas, and ontology relationships.", links: [{ label: tr("Open Source Map"), href: "knowledge.html" }] },
      { title: `${tr("Full directory")} (${resources.length})`, text: "Search and filter every rendered resource by type, group, audience, and popular tags.", links: [{ label: tr("Open full directory"), href: "#full-directory" }] },
    ], currentDir)}
  </section>
  <section class="content-band muted" id="featured">
    ${sectionHeading({ eyebrow: "Featured", title: "High-signal public entry points" })}
    ${resourceCards(featured, { filterable: false, currentDir })}
  </section>
  <section class="content-band" id="official-pages">
    ${sectionHeading({ eyebrow: "Official pages", title: "Official Institute web surfaces", text: "These are official pages, subdomains, and public program surfaces that resolve through the verified live-source registry." })}
    ${resourceCards(official, { compact: true, filterable: false, currentDir })}
  </section>
  <section class="content-band muted" id="official-shortlinks">
    ${sectionHeading({ eyebrow: "Official shortlinks", title: "Compact public subdomain map", text: "Shortlinks route visitors into official program, learning, preparation, project, and knowledge-base spaces." })}
    ${resourceCards(shortlinks, { compact: true, filterable: false, currentDir })}
  </section>
  <section class="content-band" id="repositories-view">
    ${sectionHeading({ eyebrow: "Repositories", title: "Public GitHub repositories", text: "Sort the public repository view without external scripts or runtime services." })}
    <div class="section-controls">
      <label>
        <span>${escapeHtml(tr("Sort repositories"))}</span>
        <select id="repo-sort">
          <option value="updated">${escapeHtml(tr("Recently updated"))}</option>
          <option value="stars">${escapeHtml(tr("Most starred"))}</option>
          <option value="language">${escapeHtml(tr("Language"))}</option>
          <option value="category">${escapeHtml(tr("Group"))}</option>
        </select>
      </label>
      <p>${escapeHtml(tr("{n} public repositories indexed").replace("{n}", String(repositories.length)))}</p>
    </div>
    ${resourceCards(repositories, { compact: true, filterable: false, sortable: true, wrapperAttrs: ' id="repository-list" data-repository-list', currentDir })}
  </section>
  <section class="content-band muted" id="learning-research">
    ${sectionHeading({ eyebrow: "Learning / Research", title: "Study, research, and technical reference pathways" })}
    ${resourceCards(learningResearch, { filterable: false, currentDir })}
  </section>
  <section class="content-band" id="participation-view">
    ${sectionHeading({ eyebrow: "Participation", title: "Community, contribution, and support pathways" })}
    ${resourceCards(participation, { filterable: false, currentDir })}
  </section>
  <section class="content-band muted" id="full-directory">
    ${sectionHeading({ eyebrow: "Full directory", title: "Search and filter every rendered resource" })}
  <section class="content-band page-index-band">
    <div class="resource-tools" aria-label="${escapeHtml(tr("Resource filters"))}">
      <label>
        <span>${escapeHtml(tr("Search resources"))}</span>
        <input id="resource-search" type="search" placeholder="${escapeHtml(tr("Search Discord, repositories, courses, research, support"))}">
      </label>
      <label>
        <span>${escapeHtml(tr("Type"))}</span>
        <select id="resource-type">
          <option value="">${escapeHtml(tr("All types"))}</option>
          ${localizedOptions(types)}
        </select>
      </label>
      <label>
        <span>${escapeHtml(tr("Group"))}</span>
        <select id="resource-category">
          <option value="">${escapeHtml(tr("All groups"))}</option>
          ${localizedOptions(categories)}
        </select>
      </label>
      <label>
        <span>${escapeHtml(tr("Audience"))}</span>
        <select id="resource-audience">
          <option value="">${escapeHtml(tr("All audiences"))}</option>
          ${localizedOptions(audiences)}
        </select>
      </label>
      <label>
        <span>${escapeHtml(tr("Popular tag"))}</span>
        <select id="resource-tag">
          <option value="">${escapeHtml(tr("All popular tags"))}</option>
          ${tagOptions}
        </select>
      </label>
      <p id="resource-count" class="result-count" aria-live="polite" data-msg-count-resources="${escapeHtml(tr("{n} resources shown"))}">${escapeHtml(tr("{n} resources shown").replace("{n}", String(resources.length)))}</p>
    </div>
    <div class="tag-filter-chips" aria-label="${escapeHtml(tr("Popular tag filters"))}">
      <button type="button" data-tag-filter="" aria-pressed="true">${escapeHtml(tr("All tags"))}</button>
      ${tagButtons}
    </div>
    <nav class="category-nav" aria-label="${escapeHtml(tr("Resource groups"))}">${categoryNav}</nav>
  </section>
  <section class="content-band">
    ${grouped}
  </section>
  </section>
  ${domainsSection(currentDir)}`;
  return layout({
    title: tr("Resources"),
    description: tr("Searchable directory of verified public Active Inference Institute resources."),
    currentDir,
    body,
    slug: "resources",
  });
}
