import { escapeHtml, sanitizePublicProse, title_case_token_js } from "../lib/text.mjs";
import {
  projectRows,
  ideaRows,
  ontologyRows,
  entityPeopleRows,
  communicationRows,
  policyRows,
  programRows,
  citationRows,
} from "../lib/instituteos.mjs";
import { sectionHeading } from "./components.mjs";
import { sourceAnchor } from "./sources.mjs";
import { listText } from "./text.mjs";
import { isVerifiedExternalUrl } from "./urls.mjs";
import { newsletterIssueHref } from "../pages/newsletter.mjs";
import { liveSourceById } from "../data.mjs";
import { doiFromUrl, resolveCitationSource } from "../lib/citation-links.mjs";
import { tr } from "../i18n/index.mjs";

// Governance board-status badge — a solid pill tinted by the board-status token
// through the design-system .ds-status-<slug> utility class. Class-only (no inline
// style) to stay inside the strict style-src 'self' CSP. Matches the design-system
// StatusBadge component's appearance, sourced from the same tokens.
function statusBadge(status) {
  const raw = String(status || "");
  if (!raw) return "";
  const slug = raw.toLowerCase().replace(/_/g, "-");
  return `<span class="ds-badge ds-badge--solid ds-status-${escapeHtml(slug)}">${escapeHtml(title_case_token_js(raw))}</span>`;
}

// Policy-category chip — a .ds-tag tinted by the policy-category token, mirroring
// the design-system CategoryChip. Class-only for CSP safety.
function categoryTag(category) {
  const raw = String(category || "");
  if (!raw) return "";
  const slug = raw.toLowerCase().replace(/_/g, "-");
  return `<span class="ds-tag ds-category-${escapeHtml(slug)}">${escapeHtml(title_case_token_js(raw.replace(/_/g, " ")))}</span>`;
}

export function tableRows(items, columns) {
  return items
    .map((item) => {
      const cells = columns
        .map((column, index) => {
          const cellTag = column.rowHeader || index === 0 ? "th" : "td";
          const scope = cellTag === "th" ? ' scope="row"' : "";
          return `<${cellTag}${scope}>${column.render(item)}</${cellTag}>`;
        })
        .join("");
      const rowId = item.rowId ? ` id="${escapeHtml(item.rowId)}"` : "";
      const dataAttrs = item.dataAttrs || "";
      return `<tr${rowId}${dataAttrs}>${cells}</tr>`;
    })
    .join("");
}

export function tableHead(columns) {
  return columns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join("");
}

export function dataTable({ caption, columns, rows, className = "directory-table" }) {
  return `<div class="table-wrap"><table class="${className}">
    <caption>${escapeHtml(caption)}</caption>
    <thead><tr>${tableHead(columns)}</tr></thead>
    <tbody>${tableRows(rows, columns)}</tbody>
  </table></div>`;
}

// countPattern is the build-time tr()-translated FULL "{n}" pattern (noun
// pre-inserted) that client-side filtering stamps onto this count; omitted when
// a section's static label carries no runtime count at all.
export function tableSection({ id, eyebrow, title, titleValues, text, countLabel, countPattern, tableHtml }) {
  return `<section class="content-band" id="${escapeHtml(id)}">
    ${sectionHeading({ eyebrow, title, titleValues, text })}
    <p class="category-count" data-knowledge-count="${escapeHtml(id)}"${countPattern ? ` data-msg-count-rows-labeled="${escapeHtml(countPattern)}"` : ""}>${escapeHtml(countLabel)}</p>
    ${tableHtml}
  </section>`;
}

export function projectsTable(rows = projectRows()) {
  const columns = [
    { label: tr("Repository"), render: (item) => sourceAnchor(item.sourceId, item.title) },
    { label: tr("Family"), render: (item) => escapeHtml(item.projectFamily) },
    { label: tr("Type"), render: (item) => escapeHtml(item.repoType) },
    { label: tr("Language"), render: (item) => escapeHtml(item.language || tr("Unspecified")) },
    { label: tr("Stars"), render: (item) => String(Number(item.stars || 0)) },
    { label: tr("Updated"), render: (item) => escapeHtml((item.updatedAt || "").slice(0, 10)) },
    {
      label: tr("Docs"),
      render: (item) => (item.docsSourceId ? sourceAnchor(item.docsSourceId, tr("Open docs")) : tr("Repository")),
    },
  ];
  return dataTable({ caption: tr("Public ActiveInferenceInstitute repositories and open-source project rows."), columns, rows });
}

export function ideasTable(rows = ideaRows()) {
  const columns = [
    { label: tr("Idea"), render: (item) => `<a href="#${escapeHtml(item.rowId)}">${escapeHtml(item.label)}</a>` },
    { label: tr("Type"), render: (item) => escapeHtml(title_case_token_js(item.nodeType)) },
    { label: tr("Maturity"), render: (item) => escapeHtml(item.maturity) },
    { label: tr("Summary"), render: (item) => escapeHtml(item.summary) },
    { label: tr("Tags"), render: (item) => escapeHtml(listText(item.tags)) },
    { label: tr("Tree"), render: (item) => escapeHtml(listText(item.trees)) },
  ];
  return dataTable({ caption: tr("Public ideas and methods from the Active Inference concept graph."), columns, rows });
}

export function ontologyTable(rows = ontologyRows()) {
  const columns = [
    { label: tr("Relationship"), render: (item) => `<a href="#${escapeHtml(item.rowId)}">${escapeHtml(item.sourceLabel)} -> ${escapeHtml(item.targetLabel)}</a>` },
    { label: tr("Tree"), render: (item) => escapeHtml(item.treeTitle) },
    { label: tr("From"), render: (item) => escapeHtml(item.sourceLabel) },
    { label: tr("Relation"), render: (item) => escapeHtml(item.relationship) },
    { label: tr("To"), render: (item) => escapeHtml(item.targetLabel) },
    { label: tr("Maturity"), render: (item) => `${escapeHtml(item.sourceMaturity)} -> ${escapeHtml(item.targetMaturity)}` },
  ];
  return dataTable({ caption: tr("Public ontology relationship table from the Active Inference concept graph."), columns, rows });
}

// Full Active Inference Ontology term table (v5 CSV): one row per term, each row
// carries id={term-slug} so the companion graph's node links resolve to it.
export function ontologyTermsTable(rows) {
  const columns = [
    { label: tr("Term"), render: (item) => `<a href="#${escapeHtml(item.id)}">${escapeHtml(item.term)}</a>` },
    { label: tr("Tag"), render: (item) => escapeHtml(item.tag) },
    { label: tr("Definition"), render: (item) => escapeHtml(item.definition || item.definition2 || "") },
    { label: tr("Example"), render: (item) => escapeHtml(item.examples || "") },
  ];
  return dataTable({ caption: tr("Active Inference Ontology (v5) terms with tags, definitions, and examples."), columns, rows });
}

export function governanceMembersTable(rows = entityPeopleRows()) {
  const columns = [
    { label: tr("Name"), render: (item) => escapeHtml(item.name) },
    { label: tr("Roles"), render: (item) => escapeHtml((item.roles || []).join(" · ")) },
  ];
  return dataTable({ caption: tr("Public governance members in the Active Inference Institute registry."), columns, rows });
}

export function publicationsTable(rows = communicationRows(), currentDir = "") {
  const columns = [
    {
      label: tr("Title"),
      render: (item) => {
        const title = escapeHtml(item.title);
        return item.route ? `<a href="${escapeHtml(newsletterIssueHref(item.route, currentDir))}">${title}</a>` : title;
      },
    },
    { label: tr("Type"), render: (item) => escapeHtml(title_case_token_js(item.type || "")) },
    { label: tr("Date"), render: (item) => escapeHtml((item.date || "").slice(0, 10)) },
    { label: tr("Author"), render: (item) => escapeHtml(item.author || "") },
    { label: tr("Reference"), render: (item) => escapeHtml(item.referenceNumber || "") },
  ];
  return dataTable({ caption: tr("Approved public communications from the Active Inference Institute."), columns, rows });
}

export function policiesTable(rows = policyRows()) {
  const columns = [
    { label: tr("Policy"), render: (item) => `<a href="#${escapeHtml(item.rowId)}">${escapeHtml(item.title)}</a>` },
    { label: tr("Category"), render: (item) => categoryTag(item.category) },
    { label: tr("Status"), render: (item) => statusBadge(item.status) },
    { label: tr("Version"), render: (item) => escapeHtml(item.currentVersion || "") },
    { label: tr("Description"), render: (item) => escapeHtml(sanitizePublicProse(item.description || "").slice(0, 120)) },
    { label: tr("Tags"), render: (item) => escapeHtml(listText(item.tags)) },
  ];
  return dataTable({ caption: tr("Public governance policy registry for the Active Inference Institute."), columns, rows });
}

export function programsTable(rows = programRows()) {
  const columns = [
    { label: tr("Program"), render: (item) => `<a href="#${escapeHtml(item.rowId)}">${escapeHtml(item.name)}</a>` },
    { label: tr("Category"), render: (item) => categoryTag(item.category) },
    { label: tr("Status"), render: (item) => statusBadge(item.status) },
    { label: tr("Summary"), render: (item) => escapeHtml(sanitizePublicProse(item.summary || item.description || "").slice(0, 140)) },
    { label: tr("Topics"), render: (item) => escapeHtml(listText(item.topics)) },
  ];
  return dataTable({ caption: tr("Public participation and support programs at the Active Inference Institute."), columns, rows });
}

export function citationsTable(rows = citationRows(), sources = liveSourceById) {
  const unavailable = escapeHtml(tr("Verified work link unavailable"));
  const resolved = new Map(rows.map((item) => [item, resolveCitationSource(item, sources)]));
  const anchor = (source, label) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
  const columns = [
    { label: tr("Work"), render: (item) => resolved.get(item) ? anchor(resolved.get(item), item.title) : escapeHtml(item.title) },
    { label: tr("Authors"), render: (item) => escapeHtml(listText(item.authors)) },
    { label: tr("Year"), render: (item) => escapeHtml(item.year || "n.d.") },
    { label: tr("Venue"), render: (item) => escapeHtml(item.venue || "") },
    {
      label: tr("DOI"),
      render: (item) => {
        const source = resolved.get(item);
        const doi = escapeHtml(item.doi || "");
        if (!source) return `${doi}${doi ? " · " : ""}<span data-citation-link="unavailable">${unavailable}</span>`;
        return doiFromUrl(source.url) && item.doi ? anchor(source, item.doi) : doi;
      },
    },
  ];
  return dataTable({ caption: tr("Public bibliography records used by Active Inference research domain pages."), columns, rows });
}
