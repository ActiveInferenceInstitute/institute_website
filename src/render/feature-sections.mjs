import { techTreeExplorerSection, governanceGraphSection, ontologyTermsGraphSection } from "./graphs.mjs";
import { dataTable, tableSection, ontologyTermsTable } from "./tables.mjs";
import { knowledgeRowTotal } from "../lib/instituteos.mjs";
import { narrativeSection } from "./narrative.mjs";
import { videoTableSection } from "./video-table.mjs";
import { renderBibliographyList } from "../pages/bibliography.mjs";
import { eventCutoff } from "../pages/calendar.mjs";
import { ecosystemTopicsSection, TOPIC_NARRATIVE_SECTION } from "../pages/ecosystem.mjs";
import { EXPORT_PROVENANCE, siteData, loadProjectsData } from "../data.mjs";
import { escapeHtml, sanitizePublicProse } from "../lib/text.mjs";
import { hrefForSlug } from "../url-taxonomy.mjs";
import { PROFILE_NOTE, sectionHeading } from "./components.mjs";
import { relPrefix, isVerifiedExternalUrl } from "./urls.mjs";
import { sourceAnchor } from "./sources.mjs";
import { formatNumber, tr } from "../i18n/index.mjs";
import { normalizePublicUrl } from "../public-links.mjs";

// Book-cover feature section: renders a page's `books[]` (cover image + title,
// authors, year, status, and a publisher link resolved via sourceId). Covers are
// local assets (img-src 'self'); the publisher anchor is a vetted live source.
function bookCoversSection(page, currentDir = "") {
  const books = Array.isArray(page.books) ? page.books : [];
  if (!books.length) {
    return "";
  }
  const prefix = relPrefix(currentDir);
  const figures = books
    .map(
      (b) => `
      <figure class="book-cover">
        <img src="${escapeHtml(prefix + b.cover)}" alt="${escapeHtml(b.alt || b.title)}" width="${Number(b.width) || 298}" height="${Number(b.height) || 445}" loading="lazy" decoding="async">
        <figcaption>
          <p class="book-cover-title">${escapeHtml(b.title)}</p>
          <p class="book-cover-meta">${escapeHtml(b.authors)}${b.year ? ` · ${escapeHtml(String(b.year))}` : ""}</p>
          ${b.status ? `<p class="book-cover-status">${escapeHtml(b.status)}</p>` : ""}
          ${b.sourceId ? `<p class="book-cover-link">${sourceAnchor(b.sourceId, "View at MIT Press")}</p>` : ""}
        </figcaption>
      </figure>`,
    )
    .join("");
  return `<section class="content-band book-covers-band" id="textbooks">
    ${sectionHeading({ eyebrow: "Textbooks", title: "The books we read", text: "The Textbook Group works cohort-by-cohort through these Active Inference texts." })}
    <div class="book-covers">${figures}</div>
  </section>`;
}

// Current Research Fellows, generated from the InstituteOS fellows roster
// (library/registries/entities.json -> fellows.json). The roster is data, never
// prose: adding or ending a fellowship is a registry edit, not a page edit.
// ORCID iDs render as text, not anchors — orcid.org is not in the live-source
// allowlist and per-fellow identifiers are data, so the external-anchor gate
// would (correctly) reject one anchor per row.
export function fellowsSection(currentDir = "") {
  const fellows = (siteData.instituteos.fellows.fellows || []).filter((fellow) => fellow.status === "current");
  if (!fellows.length) {
    return "";
  }
  const columns = [
    { label: tr("Fellow"), render: (item) => {
      const name = escapeHtml(sanitizePublicProse(item.name));
      if (!item.projectSlug) return name;
      const projectHref = escapeHtml(hrefForSlug(item.projectSlug, currentDir));
      const focus = escapeHtml(sanitizePublicProse(item.focus));
      const label = focus ? ` aria-label="${name} — ${focus}"` : "";
      return `<a href="${projectHref}"${label}>${name}</a>`;
    } },
    { label: tr("Position"), render: (item) => escapeHtml(sanitizePublicProse(item.position)) },
    { label: tr("Fellow since"), render: (item) => escapeHtml(item.start || "—") },
    { label: tr("Focus"), render: (item) => escapeHtml(sanitizePublicProse(item.focus)) || "—" },
    { label: tr("ORCID"), render: (item) => escapeHtml(item.orcid) || "—" },
    { label: tr("Research"), render: (item) => escapeHtml(sanitizePublicProse(item.overview)) || "—" },
  ];
  // Deliberately NOT tableSection(): that helper stamps the Open Source Map's
  // data-knowledge-count plumbing onto the markup, and /programs/fellowship/ ships
  // none of the filter JS that reads it — an affordance the page cannot honour.
  return `<section class="content-band" id="current-fellows">
    ${sectionHeading({
      eyebrow: "Current Research Fellows",
      title: `${fellows.length} current Research Fellows`,
      text: "Each fellow works on a defined scope of research and reports on it publicly. Rows come from the Institute's Research Fellows roster.",
    })}
    ${dataTable({
      caption: "Current Research Fellows at the Active Inference Institute.",
      columns,
      rows: fellows,
    })}
  </section>`;
}

// ── InstituteOS feature sections (graphs, narratives, domains, related projects) ──

function formatCount(value) {
  return formatNumber(value || 0);
}

function manifestFiles() {
  return Array.isArray(EXPORT_PROVENANCE.files) ? EXPORT_PROVENANCE.files : [];
}

function shortHash(value) {
  const hash = String(value || "");
  return hash ? hash.slice(0, 12) : tr("not recorded");
}

function gateMetric({ label, value, text, href }) {
  const body = `<strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span><p>${escapeHtml(text)}</p>`;
  if (href) {
    return `<a class="gate-metric" href="${escapeHtml(href)}">${body}</a>`;
  }
  return `<div class="gate-metric">${body}</div>`;
}

export function homeInstituteosGate(currentDir = "") {
  const exportedRecords = manifestFiles().reduce((total, file) => total + Number(file.record_count || 0), 0);
  return `<section class="content-band interface-gate-home" id="public-interface">
    ${sectionHeading({
      eyebrow: "InstituteOS interface",
      title: "Private source, public-safe surface",
      text: "The public site now makes its export boundary visible: private docs and library records inform the site only through authored copy, public sync output, and the strict export gate.",
    })}
    <div class="gate-home-grid">
      ${gateMetric({
        label: tr("public export artifacts"),
        value: formatCount(manifestFiles().length),
        text: tr("{n} records tracked in the public export manifest.").replace("{n}", formatCount(exportedRecords)),
        href: hrefForSlug("instituteos", currentDir, "export-snapshot"),
      })}
      ${gateMetric({
        label: tr("Open Source Map rows"),
        value: formatCount(knowledgeRowTotal()),
        text: tr("Searchable public rows for repositories, ideas, ontology relationships, governance, publications, policies, programs, and literature."),
        href: hrefForSlug("knowledge", currentDir),
      })}
      ${gateMetric({
        label: tr("gate version"),
        value: EXPORT_PROVENANCE.gate_version || tr("tracked"),
        text: tr("The export manifest records the public-safety gate version and source fingerprint."),
        href: hrefForSlug("instituteos", currentDir, "public-export-gate"),
      })}
    </div>
  </section>`;
}

function instituteosInterfaceSection(currentDir = "") {
  const files = manifestFiles();
  const exportedRecords = files.reduce((total, file) => total + Number(file.record_count || 0), 0);
  const generatedAt = EXPORT_PROVENANCE.generated_at
    ? new Date(EXPORT_PROVENANCE.generated_at).toISOString().replace(".000Z", "Z")
    : tr("Not recorded");
  const artifactRows = files
    .map((file) => `<article class="export-artifact">
      <strong>${escapeHtml(file.name)}</strong>
      <span>${escapeHtml(tr("{n} records").replace("{n}", formatCount(file.record_count)))}</span>
      <em>${escapeHtml(file.output_path || "")}</em>
      <code class="export-artifact-hash" title="SHA-256 ${escapeHtml(file.sha256 || tr("not recorded"))}">sha256:${escapeHtml(shortHash(file.sha256))}</code>
    </article>`)
    .join("");

  return `<section class="content-band interface-gate-section" id="public-export-gate">
    ${sectionHeading({
      eyebrow: "Public export gate",
      title: "The private-to-public boundary is explicit",
      text: "Private InstituteOS sources are projected into public artifacts only after the exporter, privacy gate, website checks, and browser inspection agree that the output is public-safe.",
    })}
    <div class="gate-ladder" aria-label="${escapeHtml(tr("Private to public export steps"))}">
      <article>
        <span>01</span>
        <h3>${escapeHtml(tr("Author privately"))}</h3>
        <p>${escapeHtml(tr("Docs and library registries remain the source of truth for operational and governance work."))}</p>
      </article>
      <article>
        <span>02</span>
        <h3>${escapeHtml(tr("Project publicly"))}</h3>
        <p>${escapeHtml(tr("Exporter modules choose only public fields, public summaries, graph nodes, and approved brand assets."))}</p>
      </article>
      <article>
        <span>03</span>
        <h3>${escapeHtml(tr("Gate payloads"))}</h3>
        <p>${escapeHtml(tr("PublicGate rejects direct private-platform destinations, contact details, private keys, raw tasks, and working artifacts."))}</p>
      </article>
      <article>
        <span>04</span>
        <h3>${escapeHtml(tr("Build and verify"))}</h3>
        <p>${escapeHtml(tr("The website rebuilds clean URLs, search data, feeds, sitemap files, and provenance before release."))}</p>
      </article>
    </div>
    <div class="export-snapshot" id="export-snapshot">
      <div>
        <p class="eyebrow">${escapeHtml(tr("Current public snapshot"))}</p>
        <h3>${escapeHtml(tr("{artifacts} artifacts, {records} manifest records").replace("{artifacts}", formatCount(files.length)).replace("{records}", formatCount(exportedRecords)))}</h3>
        <p>${escapeHtml(tr("Gate version {version}; source fingerprint {fingerprint}; generated {date}.").replace("{version}", EXPORT_PROVENANCE.gate_version || tr("not recorded")).replace("{fingerprint}", EXPORT_PROVENANCE.source_fingerprint || tr("not recorded")).replace("{date}", generatedAt))}</p>
        <div class="mini-links">
          <a href="${hrefForSlug("knowledge", currentDir)}">${escapeHtml(tr("Open Source Map"))}</a>
          <a href="${hrefForSlug("directory", currentDir, "open-source-map")}">${escapeHtml(tr("Directory rows"))}</a>
          <a href="${hrefForSlug("sitemap", currentDir)}">${escapeHtml(tr("Sitemap"))}</a>
        </div>
      </div>
      <div class="export-artifacts" aria-label="${escapeHtml(tr("Export manifest artifacts"))}">
        ${artifactRows}
      </div>
    </div>
  </section>`;
}

// InstituteOS feature blocks injected into a curated public page, keyed by slug.
// Returns markup inserted between the article stack and the key-surfaces band so
// the required curated section ordering stays intact.
function ontologyTermsFeature(currentDir = "") {
  const data = siteData.ontologyTerms;
  const rows = (data.terms || []).map((term) => ({ ...term, rowId: term.id }));
  return (
    ontologyTermsGraphSection(currentDir) +
    tableSection({
      id: "ontology-terms-table",
      eyebrow: "Ontology terms",
      title: `All ${rows.length} Active Inference Ontology terms`,
      text: "The full public ontology (v5): each term with its tag, definition, and a correct example. The graph above shows how the terms connect.",
      countLabel: `${rows.length} terms across ${(data.tags || []).length} tags`,
      tableHtml: ontologyTermsTable(rows),
    })
  );
}

// Activities feature section — replaces the raw-markdown Coda narrative dump with
// two data-driven, scannable blocks: (1) upcoming public activities from the
// calendar snapshot, (2) a searchable list of active Institute/Ecosystem projects
// to get involved with. Both read public-gated InstituteOS exports.
const ACT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function formatActivityDate(start) {
  const s = String(start || "");
  if (s.length < 10) {
    return s;
  }
  const month = ACT_MONTHS[Number(s.slice(5, 7)) - 1] || "";
  const day = String(Number(s.slice(8, 10)) || "");
  const year = s.slice(0, 4);
  if (s.length <= 10) {
    return `${month} ${day}, ${year}`;
  }
  return `${month} ${day}, ${year} · ${s.slice(11, 16)} UTC`;
}

function activitiesFeatureSection(currentDir = "") {
  // (1) Upcoming activities: calendar events on/after the public export date,
  // sorted ascending and capped. Reference date is the export stamp (data, not
  // Date.now()) so the build stays deterministic. site.js hides the rows whose
  // cutoff has passed, by the same rule as the calendar page.
  const ref = String(EXPORT_PROVENANCE.generated_at || "").slice(0, 10);
  const records = (siteData.instituteos && siteData.instituteos.calendar && siteData.instituteos.calendar.records) || [];
  const upcoming = records
    .filter((e) => e && e.title && (!ref || String(e.start || "").slice(0, 10) >= ref))
    .sort((a, b) => String(a.start).localeCompare(String(b.start)))
    .slice(0, 12);
  const calRows = upcoming
    .map(
      (e) => `<tr data-upcoming-cutoff="${eventCutoff(e)}"><td class="activity-when">${escapeHtml(formatActivityDate(e.start))}</td><td>${escapeHtml(e.title)}</td></tr>`,
    )
    .join("");
  const calendarBlock = `<section class="content-band" id="upcoming-activities">
    ${sectionHeading({ eyebrow: "Calendar", title: "Upcoming public activities", text: "Recurring meetings, learning sessions, and streams from the Institute calendar. Browse the full schedule and subscribe on the calendar page." })}
    ${
      calRows
        ? `<div class="table-wrap" data-upcoming-table><table class="activities-table"><thead><tr><th scope="col">When (UTC)</th><th scope="col">Activity</th></tr></thead><tbody>${calRows}</tbody></table></div>
    <p data-upcoming-empty hidden>${escapeHtml(tr("No upcoming activities are listed here right now. Open the full calendar for the complete schedule."))}</p>`
        : `<p>See the full calendar for upcoming activities.</p>`
    }
    <p class="section-link"><a href="${hrefForSlug("calendar", currentDir)}">Open the full calendar &amp; subscribe</a></p>
  </section>`;

  // (2) Searchable list of active Institute/Ecosystem projects open to participation.
  const projects = (loadProjectsData().projects || [])
    .filter((p) => p && p.status === "active")
    .sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
  const projRows = projects
    .map((p) => {
      const title = escapeHtml(p.title || p.id || "");
      const summary = escapeHtml(p.summary || p.description || "");
      const slug = p.website_slug || "";
      const titleCell = slug ? `<a href="${hrefForSlug(slug, currentDir)}">${title}</a>` : title;
      const search = escapeHtml(`${p.title || ""} ${p.summary || ""} ${p.description || ""} ${(p.topics || []).join(" ")}`.toLowerCase());
      return `<tr data-activity-row data-search="${search}"><td>${titleCell}</td><td>${summary}</td></tr>`;
    })
    .join("");
  const projectsBlock = `<section class="content-band" id="active-projects">
    ${sectionHeading({ eyebrow: "Get involved", title: "Active projects", text: "Active Institute and Ecosystem projects open to participation. Search to find one that fits, then open its page to see how to join." })}
    <div class="activities-search">
      <input id="activities-project-search" type="search" placeholder="${escapeHtml(tr("Search {n} active projects by name or topic…").replace("{n}", String(projects.length)))}" autocomplete="off" aria-label="${escapeHtml(tr("Search active projects"))}">
      <span id="activities-project-count" aria-live="polite" data-msg-count-projects-shown="${escapeHtml(tr("{n} projects shown"))}"></span>
    </div>
    <div class="table-wrap"><table class="activities-table"><thead><tr><th scope="col">Project</th><th scope="col">About</th></tr></thead><tbody>${projRows}</tbody></table></div>
    <p class="section-link"><a href="${hrefForSlug("projects", currentDir)}">Browse all projects</a></p>
  </section>`;

  return calendarBlock + projectsBlock;
}

// Directory profiles are a subset of people with a public role record, each
// linked to its knowledge-page member row. Role-slot placeholder entities (whose
// name is composed entirely of role words, e.g. "Board Secretary") are excluded
// so only real members appear.
const GOVERNANCE_ROSTERS = {
  "board-of-directors": { roles: ["Board of Directors"], title: "Board of Directors" },
  officers: { roles: ["Officer"], title: "Current Officers" },
  // The producer maps exact current Position Names to these public labels.
  "scientific-advisory-board": {
    roles: ["SAB membership"],
    title: "Scientific Advisory Board",
  },
};
const ROLE_WORDS = new Set(
  "board secretary president vice director officer lead coordinator manager compliance data protection hr it security eduactive reinference procurement communications esg unit member chief executive treasurer advisory scientific advisor"
    .split(" "),
);
function isRoleSlotPlaceholder(name) {
  const words = String(name || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return words.length > 0 && words.every((word) => ROLE_WORDS.has(word));
}
// "https://www.adamsafron.com/" -> "adamsafron.com". The bare host is a better
// link label than the full URL: it fits a roster cell, and it still tells the
// visitor exactly which site they are about to open.
function externalHostLabel(url) {
  try {
    return new URL(url, siteData.site.baseUrl).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
function governanceRosterSection(slug, currentDir = "", details = []) {
  const config = GOVERNANCE_ROSTERS[slug];
  if (!config) {
    return "";
  }
  const members = (siteData.instituteos.entities.people || [])
    .filter((person) => person && person.name && person.active !== false && !isRoleSlotPlaceholder(person.name))
    .filter((person) => (person.roles || []).some((role) => config.roles.includes(role)))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  if (!members.length) {
    return "";
  }
  const cards = members
    .map((person) => {
      const href = hrefForSlug("knowledge", currentDir, `member-${person.id}`);
      const role = person.title ? `<span class="roster-role">${escapeHtml(person.title)}</span>` : "";
      // The member's own public page, carried through the registry's website
      // contact. Rendered only when the URL is a registered, reachable live
      // source, so a dead or unvetted link can never reach a visitor; the host
      // is shown as the label so the destination is visible before the click.
      const site = normalizePublicUrl(person.website || "");
      const link = site && isVerifiedExternalUrl(site)
        ? `<a class="roster-link" href="${escapeHtml(site)}" target="_blank" rel="noopener noreferrer">${escapeHtml(externalHostLabel(site))}</a>`
        : "";
      // A line and an address that the page itself publishes for this person
      // (rosterDetails in the page file). check_static_security.py lists the pages.
      const detail = details.find((entry) => entry.personId === person.id) || {};
      const note = detail.note ? `<span class="roster-role">${escapeHtml(tr(detail.note))}</span>` : "";
      const email = detail.email
        ? `<a class="roster-link" href="mailto:${escapeHtml(detail.email)}">${escapeHtml(detail.email)}</a>`
        : "";
      return `<li class="roster-member"><a href="${href}">${escapeHtml(person.name)}</a>${role}${note}${email}${link}</li>`;
    })
    .join("");
  // Preserve existing fragment links. Only the dated articles establish who serves.
  const profiles = slug !== "officers";
  const heading = profiles
    ? { eyebrow: config.title, title: "Directory", text: PROFILE_NOTE }
    : { eyebrow: "Members", title: config.title, text: `${members.length} current ${members.length === 1 ? "member" : "members"}, each linked to the public directory.` };
  const structureLink = profiles
    ? `<p class="section-link"><a href="${hrefForSlug("structure", currentDir, slug)}">${escapeHtml(tr("Institute Structure"))}</a></p>`
    : "";
  const bylaws = slug === "board-of-directors" && (siteData.instituteos.policies.records || [])
    .find((policy) => policy.id === "bylaws" && policy.status === "accepted");
  const bylawsLink = bylaws
    ? `<p class="section-link"><a href="${hrefForSlug("knowledge", currentDir, "policy-bylaws")}">${escapeHtml(bylaws.title)}</a></p>`
    : "";

  return `<section class="content-band" id="current-members">
    ${sectionHeading(heading)}${structureLink}
    <ul class="roster-grid">${cards}</ul>${bylawsLink ? `\n    ${bylawsLink}` : ""}
  </section>`;
}

// Past Scientific Advisory Board cohorts. The SAB is re-formed each year, so its
// history is a set of year-scoped rosters rather than a property of any one
// person. They come from the sab_cohorts registry. The dated article above
// names the annual cohort. Members link to their public directory entry when the registry
// knows them, and out to their own page when that URL is a verified live source.
function sabCohortHistorySection(slug, currentDir = "") {
  if (slug !== "scientific-advisory-board") {
    return "";
  }
  const cohorts = (siteData.instituteos.sabCohorts?.cohorts || []).filter((cohort) => cohort.members?.length);
  if (!cohorts.length) {
    return "";
  }
  const publicPeople = new Set((siteData.instituteos.entities.people || []).map((person) => person.id));
  const blocks = cohorts
    .map((cohort) => {
      const items = cohort.members
        .map((member) => {
          const name = escapeHtml(sanitizePublicProse(member.name || ""));
          const label = member.entityId && publicPeople.has(member.entityId)
            ? `<a href="${hrefForSlug("knowledge", currentDir, `member-${member.entityId}`)}">${name}</a>`
            : `<span>${name}</span>`;
          const site = member.url || "";
          const link = site && isVerifiedExternalUrl(site)
            ? `<a class="roster-link" href="${escapeHtml(site)}" target="_blank" rel="noopener noreferrer">${escapeHtml(externalHostLabel(site))}</a>`
            : "";
          return `<li class="roster-member">${label}${link}</li>`;
        })
        .join("");
      return `<div class="cohort-block" id="sab-${cohort.year}">
      <div class="catalog-subhead"><h3>${escapeHtml(tr("{year} cohort").replace("{year}", cohort.year))}</h3><span class="catalog-subcount">${escapeHtml(tr("{n} members").replace("{n}", cohort.members.length))}</span></div>
      <ul class="roster-grid">${items}</ul>
    </div>`;
    })
    .join("");
  const years = cohorts.map((cohort) => cohort.year);
  const span = years.length > 1 ? `${Math.min(...years)}–${Math.max(...years)}` : String(years[0]);
  return `<section class="content-band muted" id="past-cohorts">
    ${sectionHeading({
      eyebrow: "History",
      title: "Past cohorts",
      text: "The Scientific Advisory Board is formed anew each year. These are the cohorts of {span}, as the Institute recorded them. People are listed under every year they served. A name here does not mean that the person serves today.",
      textValues: { span },
    })}
    ${blocks}
  </section>`;
}

// Ecosystem organizations: external peer/community organizations flagged
// `ecosystem: true` in the InstituteOS entity registry — arXiv, Zenodo,
// Obsidian, Bluesky, an independent community bibliography maintainer, and
// current ecosystem partners. Distinct from governed technology vendors
// (GitHub, YouTube) that carry policy_links and are therefore not flagged.
// Each org links out only through a registered live source; orgs with no
// public URL on record (e.g. partners without a published site) render as
// plain, unlinked cards rather than a fabricated href.
const ECOSYSTEM_ORG_SOURCE_IDS = {
  arxiv: "arxiv",
  zenodo: "zenodo",
  obsidian: "obsidian",
  bluesky: "bluesky",
  "beren-millidge-fep-papers": "learning-beren-papers",
};
// An earlier registry export can still flag a former partner. Preserve its
// historical references without restoring its card on the current directory.
const WITHDRAWN_ECOSYSTEM_LISTINGS = new Set(["first-principles-first"]);

function ecosystemOrganizationsSection(currentDir = "") {
  const orgs = (siteData.instituteos.entities.organizations || [])
    .filter((org) => org && org.ecosystem && !WITHDRAWN_ECOSYSTEM_LISTINGS.has(org.id))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  if (!orgs.length) {
    return "";
  }
  const cards = orgs
    .map((org) => {
      const sourceId = ECOSYSTEM_ORG_SOURCE_IDS[org.id];
      const heading = sourceId ? sourceAnchor(sourceId, org.name) : escapeHtml(org.name);
      const description = escapeHtml(sanitizePublicProse(org.description || ""));
      return `<article class="info-card" id="${escapeHtml(org.id)}">
        <h3>${heading}</h3>
        <p>${description}</p>
      </article>`;
    })
    .join("");
  return `<section class="content-band" id="ecosystem-organizations">
    ${sectionHeading({
      eyebrow: "Organizations",
      title: "Ecosystem organizations",
      text: "External peer and community organizations the Institute participates in as part of the open Active Inference ecosystem — open-access research infrastructure, knowledge-commons platforms, and current and past ecosystem partners.",
    })}
    <div class="card-grid">${cards}</div>
  </section>`;
}

export function instituteosFeatureSections(page, currentDir = "") {
  if (GOVERNANCE_ROSTERS[page.slug]) {
    return governanceRosterSection(page.slug, currentDir, page.rosterDetails) + sabCohortHistorySection(page.slug, currentDir);
  }
  switch (page.slug) {
    case "instituteos":
      return instituteosInterfaceSection(currentDir);
    case "project-textbook-group":
      return bookCoversSection(page, currentDir);
    case "project-active-inference-ontology":
      return ontologyTermsFeature(currentDir);
    case "learning":
      return techTreeExplorerSection(currentDir);
    case "fellowship":
      return fellowsSection(currentDir);
    case "structure":
      return (
        governanceGraphSection(currentDir) +
        narrativeSection({
          id: "structure-narratives",
          eyebrow: "Institute structure",
          title: "How the Institute is organized",
          text: "Public narrative content describing how the Institute is structured and organized.",
          targetPage: "structure",
          currentDir,
        })
      );
    case "ecosystem":
      return (
        ecosystemOrganizationsSection(currentDir) +
        ecosystemTopicsSection(currentDir) +
        narrativeSection({
          id: "ecosystem-narratives",
          eyebrow: "Ecosystem",
          title: "The Active Inference ecosystem",
          text: "Public narrative content describing the ecosystem as a whole. Each domain of application has its own topic page above.",
          targetPage: "ecosystem",
          currentDir,
          excludeSections: [TOPIC_NARRATIVE_SECTION],
        })
      );
    case "about":
      return narrativeSection({
        id: "about-narratives",
        eyebrow: "Institute narrative",
        title: "Mission, history, and direction",
        text: "Public mission, vision, values, history, strategy, and focus-area prose for the Institute.",
        targetPage: "about",
        currentDir,
      });
    case "activities":
      return activitiesFeatureSection(currentDir);
    case "video":
      return videoTableSection(siteData.instituteos.videos.videos || [], currentDir);
    case "bibliography":
      return renderBibliographyList();
    default:
      return "";
  }
}
