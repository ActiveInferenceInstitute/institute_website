import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hrefForSlug, urlDirForSlug } from "../url-taxonomy.mjs";
import { escapeHtml, sessionLabel } from "../lib/text.mjs";
import { sectionHeading } from "../render/components.mjs";
import { layout } from "../render/layout.mjs";
import { publishedVideo } from "../render/youtube.mjs";
import { tr } from "../i18n/index.mjs";

const _dir = path.dirname(fileURLToPath(import.meta.url));
const transcriptDir = path.join(_dir, "..", "content", "video-transcripts");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDate(iso) {
  const s = String(iso || "");
  if (s.length < 10) return s || tr("Undated");
  const month = tr(MONTHS[Number(s.slice(5, 7)) - 1]) || "";
  const day = String(Number(s.slice(8, 10)) || "");
  const year = s.slice(0, 4);
  return `${month} ${day}, ${year}`;
}

/** Load all video transcript records keyed by video id. */
export function loadVideoRecords() {
  const records = [];
  if (!fs.existsSync(transcriptDir)) return records;
  for (const entry of fs.readdirSync(transcriptDir).sort()) {
    if (!entry.endsWith(".json")) continue;
    const full = path.join(transcriptDir, entry);
    try {
      const data = JSON.parse(fs.readFileSync(full, "utf8"));
      if (data.id) records.push(data);
    } catch {
      // skip malformed files
    }
  }
  return records;
}

/** Map from video page slug (video-<id>) to record. */
let _recordsBySlug = null;
export function videoRecordBySlug(slug) {
  if (_recordsBySlug === null) {
    _recordsBySlug = new Map(
      loadVideoRecords().map((r) => [`video-${r.id}`, r]),
    );
  }
  return _recordsBySlug.get(slug) || null;
}

/** All video page slugs registered for sitemap/build. */
export function allVideoSlugs() {
  return loadVideoRecords().map((r) => `video-${r.id}`);
}

// Some source titles end in a detached full stop.
const sessionTitle = (record) => tr(record.title || "Untitled session").trim().replace(/\s+\.$/, "");
const isTextbookSession = (record) => Boolean(record.number && record.title?.startsWith("Textbook Group meeting for "));
// Sessions of one series share a title, and repeat sessions share a label too.
let _labelCounts = null;
function isRepeatedLabel(record) {
  if (_labelCounts === null) {
    _labelCounts = new Map();
    for (const { title, ...rest } of loadVideoRecords()) {
      const key = `${title}\n${sessionLabel(rest)}`;
      _labelCounts.set(key, (_labelCounts.get(key) || 0) + 1);
    }
  }
  return _labelCounts.get(`${record.title}\n${sessionLabel(record)}`) > 1;
}

/** A page title that names the session, so no two sessions share one. */
export function videoSearchTitle(record) {
  const title = sessionTitle(record);
  const label = sessionLabel(record);
  const date = isRepeatedLabel(record) ? formatDate(record.date) : "";
  // The Textbook Group title only repeats the book, so lead with the session.
  if (isTextbookSession(record)) {
    const book = record.series.replace(/\s+Textbook$/, "");
    return `Textbook ${record.number.trim()}: ${book}${date ? ` (${date})` : ""}`;
  }
  const detail = [label, date].filter(Boolean).join(", ");
  return detail ? `${title} (${detail})` : title;
}

/**
 * A deterministic search description from the record's structured fields, never
 * from the transcript. Take the fullest version that fits a search snippet.
 */
export function videoSearchDescription(record) {
  const guests = (record.guests || []).filter(Boolean);
  const session = sessionLabel(record) ? `${sessionLabel(record)} ${tr("session")}` : tr("Recorded session");
  const when = record.date ? `${session}, ${tr("recorded")} ${formatDate(record.date)}` : session;
  const people = guests.length ? `, ${tr("with")} ${guests.join(", ")}` : "";
  const title = sessionTitle(record);
  const options = isTextbookSession(record) ? [`${when}${people}.`, `${when}.`] : [`${title} — ${when}${people}.`, `${title} — ${when}.`, `${title} (${formatDate(record.date)}).`, `${when}${people}.`, `${when}.`];
  return options.find((text) => text.length <= 160) || options.at(-1);
}

/**
 * Render a single video detail page.
 * @param {object} record - The video transcript record
 * @returns {string} HTML
 */
export function videoDetailPage(record) {
  const slug = `video-${record.id}`;
  const currentDir = urlDirForSlug(slug);
  const seriesLabel = sessionLabel(record);
  const dateStr = formatDate(record.date);

  const guestNames = (record.guests || []).filter(Boolean);
  const guestList = guestNames.length
    ? guestNames.map((n) => escapeHtml(n)).join(", ")
    : "";

  // YouTube link
  const youtubeLink = record.youtubeUrl
    ? `<a class="button primary" href="${escapeHtml(record.youtubeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tr("▶ Watch on YouTube ↗"))}</a>`
    : "";

  // Present in the served HTML, not added by a script, so crawlers find the video.
  const published = publishedVideo(record);
  const player = published
    ? `
    <iframe class="video-player" src="${escapeHtml(published.embedUrl)}" title="${escapeHtml(`${tr("Video player")}: ${record.title || seriesLabel}`)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>
    <p class="video-note">${escapeHtml(tr("This player loads from YouTube."))}</p>`
    : "";

  // Transcript section
  let transcriptSection = "";
  if (record.hasTranscript && record.transcriptExcerpt) {
    transcriptSection = `
  <section class="content-band" id="transcript">
    ${sectionHeading({
      eyebrow: "Transcript",
      title: "AI-generated transcript excerpt",
      text: "The full transcript is available on GitHub. This excerpt is generated by automated speech recognition and may contain errors.",
    })}
    <div class="transcript-block">
      <p>${escapeHtml(record.transcriptExcerpt)}</p>
    </div>
    ${
      record.transcriptSource
        ? `<p class="section-link"><a href="${escapeHtml(record.transcriptSource)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tr("View full transcript on GitHub ↗"))}</a></p>`
        : ""
    }
  </section>`;
  } else if (record.hasTranscript) {
    transcriptSection = `
  <section class="content-band" id="transcript">
    ${sectionHeading({
      eyebrow: "Transcript",
      title: "Transcript available",
      text: "A transcript is available for this session.",
    })}
    ${
      record.transcriptSource
        ? `<p class="section-link"><a href="${escapeHtml(record.transcriptSource)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tr("View transcript on GitHub ↗"))}</a></p>`
        : ""
    }
  </section>`;
  }

  // Keywords/topics
  const keywords = (record.keywords || []).filter(Boolean);
  const ontologyTerms = (record.ontologyTerms || []).filter(Boolean);
  const topicTags = [...keywords, ...ontologyTerms.map((t) => t.replace(/^term-/, "").replace(/-/g, " "))];
  const topicSection =
    topicTags.length > 0
      ? `<div class="tag-row">${topicTags.map((t) => `<span>${escapeHtml(t)}</span>`).join("")}</div>`
      : "";

  const body = `
  <section class="page-hero compact${published ? " watch" : ""}">
    <nav class="breadcrumb" aria-label="${escapeHtml(tr("Breadcrumb"))}">
      <a href="${hrefForSlug("index", currentDir)}">${escapeHtml(tr("Home"))}</a>
      <span aria-hidden="true">/</span>
      <a href="${hrefForSlug("video", currentDir)}">${escapeHtml(tr("Videos and Podcasts"))}</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">${escapeHtml(record.title || tr("Untitled"))}</span>
    </nav>
    <p class="eyebrow">${escapeHtml(seriesLabel || tr("Video session"))}</p>
    <h1>${escapeHtml(record.title || tr("Untitled"))}</h1>
    <p>${escapeHtml(dateStr)}${guestList ? ` · ${tr("with")} ${guestList}` : ""}</p>${player}
    ${youtubeLink}
  </section>

  <section class="content-band muted">
    <div class="resource-grid compact-grid">
      <article class="info-card">
        <h2>${escapeHtml(tr("Session details"))}</h2>
        <p><strong>${escapeHtml(tr("Date"))}:</strong> ${escapeHtml(dateStr)}</p>
        ${seriesLabel ? `<p><strong>${escapeHtml(tr("Series"))}:</strong> ${escapeHtml(seriesLabel)}</p>` : ""}
        ${guestList ? `<p><strong>${escapeHtml(tr("Guests"))}:</strong> ${escapeHtml(guestList)}</p>` : ""}
        ${record.paperTitle ? `<p><strong>${escapeHtml(tr("Paper"))}:</strong> ${escapeHtml(record.paperTitle)}</p>` : ""}
      </article>
      <article class="info-card">
        <h2>${escapeHtml(tr("Watch and follow up"))}</h2>
        ${record.youtubeUrl ? `<p><a href="${escapeHtml(record.youtubeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tr("▶ Watch on YouTube ↗"))}</a></p>` : ""}
        ${record.githubUrl ? `<p><a href="${escapeHtml(record.githubUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tr("View on GitHub ↗"))}</a></p>` : ""}
        <p><a href="${hrefForSlug("video", currentDir)}">${escapeHtml(tr("← Back to video library"))}</a></p>
      </article>
    </div>
    ${topicSection}
  </section>

  ${transcriptSection}

  <section class="content-band" id="related">
    ${sectionHeading({
      eyebrow: "Continue",
      title: "More from the video library",
      text: "Browse the complete library or find more sessions in this series.",
    })}
    <div class="link-chips">
      <a href="${hrefForSlug("video", currentDir)}"><span>${escapeHtml(tr("All videos"))}</span></a>
      <a href="${hrefForSlug("activities", currentDir)}"><span>${escapeHtml(tr("Activities"))}</span></a>
      <a href="${hrefForSlug("learning", currentDir)}"><span>${escapeHtml(tr("Learning"))}</span></a>
    </div>
  </section>`;

  return layout({
    title: record.title || tr("Video session"),
    searchTitle: videoSearchTitle(record),
    searchDescription: videoSearchDescription(record),
    currentDir,
    body,
    slug,
    ogType: "video.other",
    video: record,
  });
}
