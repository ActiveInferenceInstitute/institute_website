import { urlDirForSlug, hrefForSlug } from "../url-taxonomy.mjs";
import { escapeHtml, contentSectionId } from "../lib/text.mjs";
import {
  siteData,
  pageBySlug,
} from "../data.mjs";
import {
  normalizedOfficialPages,
  normalizedRepositories,
  allResourceEntries,
} from "../lib/resources.mjs";
import { publicationRows } from "../lib/instituteos.mjs";
import { linkAttrs } from "../render/links.mjs";
import { lookupTranslation } from "../i18n/index.mjs";
import { actionButtons } from "../render/page-sections.mjs";
import { PROFILE_NOTE, sectionHeading, cardGrid } from "../render/components.mjs";
import { layout } from "../render/layout.mjs";
import { governanceLinks, knowledgeDirectoryRows } from "../render/knowledge.mjs";
import { ecosystemTopics } from "./ecosystem.mjs";
import { generatedPagesNote } from "./sitemap.mjs";
import { dataTable } from "../render/tables.mjs";
import { slugToHref } from "../render/urls.mjs";
import { tr } from "../i18n/index.mjs";

export function directoryPage() {
  const currentDir = urlDirForSlug("directory");
  const official = normalizedOfficialPages();
  const repositories = normalizedRepositories();
  const resources = allResourceEntries();
  const publicPages = siteData.pages;
  const shortlinks = official.filter((item) => item.shortlink);
  const knowledgeRows = knowledgeDirectoryRows(currentDir);
  // Topic pages are routed programmatically, so siteData.pages never sees them.
  // The Directory says that it lists the ecosystem topics, so it has to read
  // them from the generator that emits them.
  const topics = ecosystemTopics();
  const officialColumns = [
    { label: tr("Official page"), render: (item) => `<a href="${escapeHtml(item.href)}"${linkAttrs(item.href)}>${escapeHtml(lookupTranslation(item.label))}</a>` },
    { label: tr("Group"), render: (item) => escapeHtml(lookupTranslation(item.categoryLabel)) },
    { label: tr("Audience"), render: (item) => escapeHtml(lookupTranslation(item.audienceLabel)) },
    { label: tr("Related"), render: (item) => (item.relatedSlugs || []).map((slug) => pageBySlug.get(slug)).filter(Boolean).map((page) => `<a href="${slugToHref(page.slug, currentDir)}">${escapeHtml(lookupTranslation(page.title))}</a>`).join(" ") },
  ];
  const repoColumns = [
    { label: tr("Repository"), render: (item) => `<a href="${escapeHtml(item.href)}"${linkAttrs(item.href)}>${escapeHtml(lookupTranslation(item.label))}</a>` },
    { label: tr("Group"), render: (item) => escapeHtml(lookupTranslation(item.categoryLabel)) },
    { label: tr("Language"), render: (item) => escapeHtml(item.language || tr("Unspecified")) },
    { label: tr("Stars"), render: (item) => String(Number(item.stars || 0)) },
    { label: tr("Updated"), render: (item) => escapeHtml((item.updatedAt || "").slice(0, 10)) },
  ];
  const linkColumns = [
    { label: tr("Link"), render: (item) => `<a href="${escapeHtml(item.href)}"${linkAttrs(item.href)}>${escapeHtml(lookupTranslation(item.label))}</a>` },
    { label: tr("Type"), render: (item) => escapeHtml(lookupTranslation(item.typeLabel)) },
    { label: tr("Group"), render: (item) => escapeHtml(lookupTranslation(item.categoryLabel)) },
    { label: tr("Audience"), render: (item) => escapeHtml(lookupTranslation(item.audienceLabel)) },
  ];
  const knowledgeColumns = [
    { label: tr("Table row"), render: (item) => `<a href="${escapeHtml(item.href)}">${escapeHtml(lookupTranslation(item.label))}</a>` },
    { label: tr("Table"), render: (item) => escapeHtml(lookupTranslation(item.kind)) },
    { label: tr("Summary"), render: (item) => escapeHtml(lookupTranslation(item.summary)) },
  ];
  const body = `
  <section class="page-hero compact">
    <nav class="breadcrumb" aria-label="${escapeHtml(tr("Breadcrumb"))}"><a href="${hrefForSlug("index", currentDir)}">${escapeHtml(tr("Home"))}</a><span aria-hidden="true">/</span><span>${escapeHtml(tr("Directory"))}</span></nav>
    <p class="eyebrow">${escapeHtml(tr("Global index"))}</p>
    <h1>${escapeHtml(tr("Directory"))}</h1>
    <p>${escapeHtml(tr("The curated pages, sections, and ecosystem topics of this site, together with its resource groups, verified external links, official pages, and public repositories."))}</p>
    <p>${generatedPagesNote(currentDir)}</p>
    ${actionButtons([{ label: tr("Filter resources"), href: "resources.html" }, { label: tr("Open Source Map"), href: "knowledge.html" }, { label: tr("Project map"), href: "projects.html" }], currentDir)}
  </section>
  <section class="metrics-band" aria-label="${escapeHtml(tr("Directory summary"))}">
    <div><strong>${publicPages.length}</strong><span>${escapeHtml(tr("curated public pages"))}</span></div>
    <div><strong>${resources.length}</strong><span>${escapeHtml(tr("rendered verified resources"))}</span></div>
    <div><strong>${official.length}</strong><span>${escapeHtml(tr("official public pages"))}</span></div>
    <div><strong>${shortlinks.length}</strong><span>${escapeHtml(tr("official shortlinks"))}</span></div>
    <div><strong>${repositories.length}</strong><span>${escapeHtml(tr("public repositories"))}</span></div>
    <div><strong>${topics.length}</strong><span>${escapeHtml(tr("ecosystem topic pages"))}</span></div>
    <div><strong>${knowledgeRows.length}</strong><span>${escapeHtml(tr("open-source map rows"))}</span></div>
  </section>
  <section class="content-band" id="site-pages">
    ${sectionHeading({ eyebrow: "Site pages", title: "Curated public pages and sections" })}
    <div class="directory-list">
      ${publicPages
        .map((page) => `<article class="directory-entry">
          <h3><a href="${slugToHref(page.slug, currentDir)}">${escapeHtml(lookupTranslation(page.title))}</a></h3>
          <p>${escapeHtml(lookupTranslation(page.lede))}</p>
          <div class="mini-links">${page.sections.map((section) => `<a href="${slugToHref(page.slug, currentDir, contentSectionId(section.heading))}">${escapeHtml(lookupTranslation(section.heading))}</a>`).join("")}</div>
        </article>`)
        .join("")}
    </div>
  </section>
  <section class="content-band muted" id="ecosystem-topics">
    ${sectionHeading({ eyebrow: "Ecosystem topics", title: tr("{n} ecosystem topic pages").replace("{n}", String(topics.length)) })}
    ${dataTable({
      caption: tr("Every ecosystem topic page, with the public projects mapped to it."),
      columns: [
        { label: tr("Topic"), render: (item) => `<a href="${escapeHtml(slugToHref(`ecosystem/${item.slug}`, currentDir))}">${escapeHtml(lookupTranslation(item.title))}</a>` },
        { label: tr("Projects"), render: (item) => String(item.projects.length) },
        { label: tr("Narrative"), render: (item) => (item.html ? tr("Yes") : tr("No")) },
      ],
      rows: topics,
    })}
  </section>
  <section class="content-band muted" id="resource-groups">
    ${sectionHeading({ eyebrow: "Resource groups", title: "Directory groups" })}
    ${cardGrid((siteData.resources.categories || []).map((category) => ({
      title: `${lookupTranslation(category.label)} (${resources.filter((resource) => resource.category === category.id).length})`,
      text: lookupTranslation(category.description),
      links: [{ label: tr("Open group"), href: `resources.html#${category.id}` }],
    })), currentDir)}
  </section>
  <section class="content-band" id="official-pages">
    ${sectionHeading({ eyebrow: "Official pages", title: tr("{n} official Institute surfaces").replace("{n}", String(official.length)) })}
    ${dataTable({ caption: tr("Official Institute pages and public destinations."), columns: officialColumns, rows: official })}
  </section>
  <section class="content-band muted" id="official-shortlinks">
    ${sectionHeading({ eyebrow: "Official shortlinks", title: tr("{n} compact official destinations").replace("{n}", String(shortlinks.length)) })}
    ${dataTable({ caption: tr("Official public shortlinks."), columns: officialColumns, rows: shortlinks })}
  </section>
  <section class="content-band" id="repositories">
    ${sectionHeading({ eyebrow: "Repositories", title: tr("{n} public repositories").replace("{n}", String(repositories.length)) })}
    ${dataTable({ caption: tr("Public ActiveInferenceInstitute repositories."), columns: repoColumns, rows: repositories })}
  </section>
  <section class="content-band muted" id="verified-links">
    ${sectionHeading({ eyebrow: "Verified links", title: "Rendered external link index" })}
    ${dataTable({ caption: tr("Rendered external links backed by the live source registry."), columns: linkColumns, rows: resources })}
  </section>
  <section class="content-band" id="open-source-map">
    ${sectionHeading({
      eyebrow: "Open Source Map",
      title: tr("{n} structured public rows").replace("{n}", String(knowledgeRows.length)),
      text: "Public-safe table rows for repositories, ideas, ontology relationships, governance, publications, policies, programs, and literature.",
    })}
    ${cardGrid([
      { title: `${tr("Repositories")} (${siteData.instituteos.projects.records.length})`, text: "Public repository rows derived from the ActiveInferenceInstitute GitHub namespace.", links: [{ label: tr("Open repository table"), href: "knowledge.html#projects-table" }] },
      { title: `${tr("Ideas")} (${siteData.instituteos.ideas.records.length})`, text: "Concept, method, tool, value, and application rows from the concept graph.", links: [{ label: tr("Open ideas table"), href: "knowledge.html#ideas-table" }] },
      { title: `${tr("Ontology")} (${siteData.instituteos.ontology.edges.length})`, text: "Directed relationship rows from the concept graph.", links: [{ label: tr("Open ontology table"), href: "knowledge.html#ontology-table" }] },
      { title: `${tr("Governance Members")} (${(siteData.instituteos.entities.people || []).length})`, text: PROFILE_NOTE, links: [{ label: tr("Open governance table"), href: "knowledge.html#members-table" }, ...governanceLinks()] },
      { title: `${tr("Publications")} (${publicationRows().length})`, text: "Approved public communications including reports, announcements, and newsletters.", links: [{ label: tr("Open publications table"), href: "knowledge.html#publications-table" }] },
      { title: `${tr("Governance Policies")} (${(siteData.instituteos.policies.records || []).length})`, text: "Public governance policy registry with category, status, version, and description.", links: [{ label: tr("Open policies table"), href: "knowledge.html#policies-table" }] },
      { title: `${tr("Programs")} (${(siteData.instituteos.programs.records || []).length})`, text: "Public participation and support pathways for volunteers, interns, fellows, mentors, partners, and supporters.", links: [{ label: tr("Open programs table"), href: "knowledge.html#programs-table" }] },
      { title: `${tr("Literature")} (${(siteData.instituteos.citations.records || []).length})`, text: "Public bibliographic records grounding the research-domain pages.", links: [{ label: tr("Open literature table"), href: "knowledge.html#citations-table" }] },
    ], currentDir)}
    ${dataTable({ caption: tr("Every Open Source Map row anchor."), columns: knowledgeColumns, rows: knowledgeRows })}
  </section>`;
  return layout({
    title: tr("Directory"),
    description: tr("Global index of public Active Inference Institute pages, resources, official links, and repositories."),
    currentDir,
    body,
    slug: "directory",
  });
}
