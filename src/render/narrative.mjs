import { createHash } from "node:crypto";
import { siteData } from "../data.mjs";
import { escapeHtml, sanitizePublicProse, slugifyAnchor, stripEmptyEmphasis } from "../lib/text.mjs";
import { sectionHeading } from "./components.mjs";
import { autolinkInternal } from "./autolink.mjs";

// Inline markdown -> safe HTML. Text is escaped FIRST; only **bold**/*italic*
// structure is then converted, and empty emphasis left behind by entity/link
// scrubbing (e.g. "** **") is removed. No raw HTML from the source ever passes.
function inlineMarkdown(text) {
  let t = stripEmptyEmphasis(escapeHtml(String(text)));
  t = t.replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/\*([^*\s][^*]*?)\*/g, "<em>$1</em>");
  t = t.replace(/\*+/g, ""); // strip any leftover stray asterisks
  t = t.replace(/(^|\s)#{1,6}(?=\s|$)/g, "$1"); // orphan heading markers (keeps "#1", "#001.1")
  return t.replace(/\s{2,}/g, " ").trim();
}

// Render a markdown pipe-table (with or without a --- separator row) as a table.
function renderNarrativeTable(rows) {
  const cells = rows.map((r) => r.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim()));
  const isSeparator = (r) => r.length > 0 && r.every((c) => /^:?-{1,}:?$/.test(c));
  let head = null;
  let body = cells;
  if (cells.length >= 2 && isSeparator(cells[1])) {
    head = cells[0];
    body = cells.slice(2);
  } else {
    body = cells.filter((r) => !isSeparator(r));
  }
  body = body.filter((r) => r.some((c) => c)); // drop fully-empty rows
  if (!body.length && !head) {
    return "";
  }
  const thead = head
    ? `<thead><tr>${head.map((c) => `<th scope="col">${inlineMarkdown(c)}</th>`).join("")}</tr></thead>`
    : "";
  const tbody = `<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inlineMarkdown(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
  return `<div class="table-wrap"><table class="narrative-table">${thead}${tbody}</table></div>`;
}

// Render a transposed narrative body (light markdown: headings, pipe-tables,
// ordered/unordered lists, bold/italic, paragraphs) into safe, structured HTML.
// Replaces the previous behaviour of dumping each markdown line into an escaped
// <p>.
//
// `headingLevel` is the level for the outermost headings in the body: one below the
// heading that encloses it (3 under an <h2>, 4 under an <h3>). Deeper markers nest
// below it by depth, not by their number of hashes, because some bodies start at
// "#" and others at "###". The page outline therefore never skips a level.
export function renderNarrativeBody(rawBody, { headingLevel = 3 } = {}) {
  const clean = sanitizePublicProse(String(rawBody || ""))
    // Put a heading marker that runs on mid-line onto its own line so it parses
    // as a heading instead of leaking "## Title" into a paragraph. Requires a
    // space after the hashes, so inline references like "#1"/"#001.1" are kept.
    // The character before the marker must not be a hash itself, or a heading that
    // already starts its line would lose its first one.
    .replace(/([^\s#])[ \t]*(#{1,6}[ \t]+)/g, "$1\n\n$2");
  const lines = clean.split("\n");
  const out = [];
  const lists = [];
  const openHeadings = [];
  let table = [];
  const closeList = () => {
    const context = lists.pop();
    if (!context) {
      return;
    }
    if (context.liOpen) {
      out.push("</li>");
    }
    out.push(`</${context.type}>`);
  };
  const flushLists = () => {
    while (lists.length) {
      closeList();
    }
  };
  const openList = (type, indent) => {
    out.push(`<${type}>`);
    lists.push({ type, indent, liOpen: false });
  };
  const appendListItem = (type, indent, value) => {
    while (lists.length && indent < lists[lists.length - 1].indent) {
      closeList();
    }
    if (!lists.length || indent > lists[lists.length - 1].indent) {
      openList(type, indent);
    } else if (lists[lists.length - 1].type !== type) {
      closeList();
      openList(type, indent);
    }
    const current = lists[lists.length - 1];
    if (current.liOpen) {
      out.push("</li>");
    }
    out.push(`<li>${inlineMarkdown(value)}`);
    current.liOpen = true;
  };
  const flushTable = () => {
    if (table.length) {
      const html = renderNarrativeTable(table);
      if (html) {
        out.push(html);
      }
      table = [];
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushLists();
      flushTable();
      continue;
    }
    if (line.startsWith("|")) {
      flushLists();
      table.push(line);
      continue;
    }
    flushTable();
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushLists();
      const txt = inlineMarkdown(heading[2]);
      if (txt) {
        const depth = heading[1].length;
        while (openHeadings.length && openHeadings[openHeadings.length - 1] >= depth) {
          openHeadings.pop();
        }
        const level = Math.min(headingLevel + openHeadings.length, 6);
        openHeadings.push(depth);
        out.push(`<h${level}>${txt}</h${level}>`);
      }
      continue;
    }
    const item = raw.match(/^(\s*)(?:([-*])|(\d+)\.)\s+(.*)$/);
    if (item) {
      const value = item[4];
      if (inlineMarkdown(value)) {
        const indent = item[1].replace(/\t/g, "    ").length;
        appendListItem(item[2] ? "ul" : "ol", indent, value);
      }
      continue;
    }
    flushLists();
    const para = inlineMarkdown(line);
    if (para) {
      out.push(`<p>${para}</p>`);
    }
  }
  flushLists();
  flushTable();
  return out.join("\n");
}

// The export is generated, so repairs to damaged prose live in
// narrative-corrections.json. Each one names the hash of the exported body it
// replaces: once the export changes, the correction stops applying and the new
// export is shown.
export function correctedNarrativeBody(entry, corrections = siteData.narrativeCorrections.corrections) {
  const body = entry.body || "";
  const match = corrections.find((item) => item.section === entry.section && item.title === entry.title);
  return match && createHash("sha256").update(body).digest("hex") === match.replacesSha256 ? match.body : body;
}

// Public guide pages the introductions name in plain text. Elsewhere on the site
// "Weekly Update" means a series of announcements, so the link stays local here.
const GUIDE_PAGES = [{ name: "Weekly Update", slug: "weekly" }];

// Narrative entries sanitized and grouped for a given target page. Bodies are
// transposed public Institute prose; markdown is rendered to safe HTML, and
// links/PII are scrubbed by sanitizePublicProse. `headingLevel` as in
// renderNarrativeBody.
export function narrativesForTarget(targetPage, { headingLevel = 3 } = {}) {
  return (siteData.instituteos.narratives.narratives || [])
    .filter((entry) => entry.target_page === targetPage)
    .map((entry) => ({
      section: entry.section,
      title: sanitizePublicProse(entry.title || entry.section || ""),
      html: renderNarrativeBody(correctedNarrativeBody(entry), { headingLevel }),
    }))
    .filter((entry) => entry.html);
}

// Render a narrative collection as one content-band with stacked prose blocks.
// `excludeSections` drops narratives that are rendered elsewhere (e.g. the
// per-topic ecosystem narratives, which each own a page under /ecosystem/).
export function narrativeSection({ id, eyebrow, title, text, targetPage, currentDir = "", excludeSections = [] }) {
  const excluded = new Set(excludeSections);
  // Each body sits under its own <h3> title.
  const entries = narrativesForTarget(targetPage, { headingLevel: 4 }).filter((entry) => !excluded.has(entry.section));
  if (!entries.length) {
    return "";
  }
  const blocks = entries
    .map((entry) => {
      return `<article class="article-block" id="${escapeHtml(slugifyAnchor(`narrative-${entry.section}-${entry.title}`))}">
            <h3>${escapeHtml(entry.title)}</h3>
            ${autolinkInternal(entry.html, currentDir, GUIDE_PAGES)}
          </article>`;
    })
    .join("\n          ");
  return `<section class="content-band" id="${escapeHtml(id)}">
    ${sectionHeading({ eyebrow, title, text })}
    <div class="article-stack">
          ${blocks}
    </div>
  </section>`;
}
