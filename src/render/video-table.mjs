import { escapeHtml, sessionLabel } from "../lib/text.mjs";
import { tr } from "../i18n/index.mjs";
import { tableRows } from "./tables.mjs";
import { sectionHeading } from "./components.mjs";
import { listText } from "./text.mjs";
import { hrefForSlug } from "../url-taxonomy.mjs";

// /video/ page: full searchable table of the Institute's public video/podcast
// library (backed by InstituteOS's videos.json export). The Page column links
// to the per-video detail page (/video/<id>/); the Video column links directly
// to YouTube — every youtubeUrl in the export resolves to a youtube.com/youtu.be
// host, which the site's external-anchor gate accepts without a per-URL
// live-sources.json entry. isYoutubeHost() re-checks the host defensively at
// render time so a future non-YouTube URL falls back to plain text instead of
// silently failing the gate.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const YOUTUBE_HOST_SUFFIXES = ["youtube.com", "youtu.be"];

// Deterministic ISO-date formatter (no Date()/locale — matches calendar.mjs's
// formatEventDate convention). Video dates are date-only ("YYYY-MM-DD").
function formatVideoDate(iso) {
  const s = String(iso || "");
  if (s.length < 10) {
    return s || tr("Undated");
  }
  const month = tr(MONTHS[Number(s.slice(5, 7)) - 1] || "");
  const day = String(Number(s.slice(8, 10)) || "");
  const year = s.slice(0, 4);
  return `${month} ${day}, ${year}`;
}

function sortKeyText(value) {
  return String(value || "").toLowerCase().trim();
}

function isYoutubeHost(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return YOUTUBE_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

function videoLinkCell(url) {
  if (!url) {
    return "";
  }
  return isYoutubeHost(url)
    ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tr("▶ Watch ↗"))}</a>`
    : `<span class="event-url">${escapeHtml(url)}</span>`;
}

function videoColumns(currentDir) {
  return [
    { label: tr("Date"), sortKey: "date", render: (v) => escapeHtml(formatVideoDate(v.date)) },
    { label: tr("Series"), sortKey: "series", render: (v) => escapeHtml(sessionLabel(v)) },
    { label: tr("Title"), sortKey: "title", render: (v) => `<a href="${escapeHtml(hrefForSlug(`video-${v.id}`, currentDir))}">${escapeHtml(v.title || tr("Untitled"))}</a>` },
    { label: tr("Guests"), sortKey: "guests", render: (v) => escapeHtml(listText((v.guests || []).map((g) => g.name), "")) },
    { label: tr("Video"), render: (v) => videoLinkCell(v.youtubeUrl) },
  ];
}

// Local head builder (not tables.mjs's shared tableHead): sortable columns are
// a video-table-only feature, so this stays out of the 10-table-shared helper.
function videoTableHead(columns) {
  return columns
    .map((column) => {
      if (!column.sortKey) {
        return `<th>${escapeHtml(column.label)}</th>`;
      }
      return `<th aria-sort="none"><button type="button" class="th-sort" data-sort-key="${escapeHtml(column.sortKey)}">${escapeHtml(column.label)}<span class="sort-icon" aria-hidden="true"></span></button></th>`;
    })
    .join("");
}

function videoDataTable({ caption, columns, rows, className }) {
  return `<div class="table-wrap"><table class="${className}">
    <caption>${escapeHtml(caption)}</caption>
    <thead><tr>${videoTableHead(columns)}</tr></thead>
    <tbody>${tableRows(rows, columns)}</tbody>
  </table></div>`;
}

// Distinct format tags across the dataset, for the Type filter dropdown. Only
// ~7 values exist (Context, Solo, Dyad, Group, Paper, Presentation, Roundtable;
// see instituteos.core.models.video.VideoEntry.types), so a plain <select> is
// the whole affordance — no need for a multi-tag chip picker.
function distinctTypes(videos) {
  const set = new Set();
  for (const video of videos) {
    for (const type of video.types || []) {
      if (type) {
        set.add(type);
      }
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

// Humanize an Active Inference Ontology term id ("term-active-inference") into a
// display label ("Active Inference"). The id itself is the stable filter value.
function humanizeTopic(termId) {
  return String(termId || "")
    .replace(/^term-/, "")
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// Top ontology topics across the dataset for the Topic <select>. Ordered by
// frequency; only topics shared by >1 video earn an option (everything else
// stays reachable through free-text search, which now includes topic labels).
function topTopics(videos, limit = 16) {
  const counts = new Map();
  for (const video of videos) {
    for (const termId of video.ontologyTerms || []) {
      if (termId) {
        counts.set(termId, (counts.get(termId) || 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([termId, count]) => ({ termId, label: humanizeTopic(termId), count }));
}

export function videoTableSection(videos, currentDir = "") {
  const rows = videos.map((v) => {
    const seriesLabel = sessionLabel(v);
    const guestNames = (v.guests || []).map((g) => g.name).filter(Boolean);
    const types = (v.types || []).filter(Boolean);
    const topicIds = (v.ontologyTerms || []).filter(Boolean);
    // Humanized topic labels are joined into the searchable text (topics are not
    // a visible column) so free-text search matches on topic; the raw ids drive
    // the exact Topic <select> filter.
    const topicText = topicIds.map(humanizeTopic).join(" ");
    const dataAttrs =
      ` data-types="${escapeHtml(types.join("|"))}"` +
      ` data-topics="${escapeHtml(topicIds.join("|"))}"` +
      ` data-topic-text="${escapeHtml(topicText.toLowerCase())}"` +
      ` data-sort-date="${escapeHtml(v.date || "")}"` +
      ` data-sort-series="${escapeHtml(sortKeyText(seriesLabel))}"` +
      ` data-sort-title="${escapeHtml(sortKeyText(v.title))}"` +
      ` data-sort-guests="${escapeHtml(sortKeyText(guestNames.join(", ")))}"`;
    return { ...v, rowId: v.id, dataAttrs };
  });
  const typeOptions = distinctTypes(videos)
    .map((type) => `<option value="${escapeHtml(type)}">${escapeHtml(type)}</option>`)
    .join("");
  const topics = topTopics(videos);
  const topicOptions = topics
    .map((t) => `<option value="${escapeHtml(t.termId)}">${escapeHtml(t.label)} (${t.count})</option>`)
    .join("");
  const topicField = topics.length
    ? `
      <div class="table-filter-field">
        <label class="table-filter-label" for="video-table-topic">${escapeHtml(tr("Topic"))}</label>
        <select id="video-table-topic" class="table-filter-select">
          <option value="">${escapeHtml(tr("All topics"))}</option>
          ${topicOptions}
        </select>
      </div>`
    : "";
  // assets/js/video-table.js rewrites the status line while a visitor filters. It
  // cannot translate, so every sentence it needs is handed over here.
  const countPattern = tr("{n} videos");
  const statusMessages = Object.entries({
    count: countPattern,
    match: tr("{n} of {total} videos match: {filters}"),
    type: tr("type “{value}”"),
    topic: tr("topic “{value}”"),
    text: tr("text “{value}”"),
  })
    .map(([name, message]) => ` data-msg-${name}="${escapeHtml(message)}"`)
    .join("");
  const filterBar = `
    <div class="table-filter" role="search" aria-label="${escapeHtml(tr("Video filters"))}">
      <div class="table-filter-field">
        <label class="table-filter-label" for="video-table-filter">${escapeHtml(tr("Filter videos"))}</label>
        <input type="search" id="video-table-filter" class="table-filter-input" placeholder="${escapeHtml(tr("Filter by title, series, guest, topic, date…"))}" autocomplete="off" spellcheck="false">
      </div>
      <div class="table-filter-field">
        <label class="table-filter-label" for="video-table-type">${escapeHtml(tr("Type"))}</label>
        <select id="video-table-type" class="table-filter-select">
          <option value="">${escapeHtml(tr("All types"))}</option>
          ${typeOptions}
        </select>
      </div>${topicField}
      <p id="video-table-filter-status" class="table-filter-status" role="status" aria-live="polite"${statusMessages}>${escapeHtml(countPattern.replace("{n}", String(rows.length)))}</p>
    </div>`;
  return `<section class="content-band" id="video-library">
    ${sectionHeading({
      eyebrow: tr("Video & podcast library"),
      title: "All {n} recorded sessions",
      titleValues: { n: rows.length },
      text: tr("Every recorded livestream, learning-group session, interview, and presentation the Institute has published, in one searchable, sortable table. Select ▶ Watch to open a session on YouTube."),
    })}
    <div id="video-table-mount">
      ${filterBar}
      ${videoDataTable({ caption: tr("Active Inference Institute video and podcast library."), columns: videoColumns(currentDir), rows, className: "directory-table video-table" })}
    </div>
  </section>`;
}
