import { urlDirForSlug, hrefForSlug } from "../url-taxonomy.mjs";
import { escapeHtml } from "../lib/text.mjs";
import { siteData, EXPORTED_AT } from "../data.mjs";
import { sectionHeading } from "../render/components.mjs";
import { layout } from "../render/layout.mjs";
import { tr } from "../i18n/index.mjs";

// Public events calendar (/calendar/). Server-baked from the InstituteOS public
// calendar export (src/content/instituteos/calendar.json), which is in turn
// pulled from the public Google Calendar iCal feed by InstituteOS. The site CSP
// forbids iframes and client-side fetches, so every event is rendered into static
// HTML at build time; the only external links are the registered subscribe URLs.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Format an ISO start string deterministically (no Date()/locale, timezone-stable).
// Timed events arrive as "YYYY-MM-DDTHH:MM:SS[+00:00]"; all-day as "YYYY-MM-DD".
function formatEventDate(event) {
  const start = String(event.start || "");
  const y = start.slice(0, 4);
  const m = MONTHS[Number(start.slice(5, 7)) - 1] || "";
  const d = String(Number(start.slice(8, 10)) || "");
  if (event.allDay || start.length <= 10) {
    return `${m} ${d}, ${y} · all day`;
  }
  const time = start.slice(11, 16);
  const tz = event.timeZone ? ` ${event.timeZone}` : "";
  return `${m} ${d}, ${y} · ${time}${tz}`;
}

// Offset for an IANA zone at a fixed instant (build-time, deterministic):
// Intl reports e.g. "+04:00" (longOffset) or a legacy name ("GMT+4"); both
// normalize to a numeric "+HHMM". Returns "" when the zone is unresolvable.
function zoneOffset(event, iso) {
  const zone = String(event.timeZone || "").trim();
  if (!zone) return "";
  // Floating starts under timeZone "UTC" also resolve here ("+0000"), so
  // they stamp as Z rather than staying ambiguous. The zone's DST rules are
  // honored because the offset is derived for the event's own instant.
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour12: false, timeZoneName: "longOffset",
    }).formatToParts(new Date(iso));
    const name = (parts.find((p) => p.type === "timeZoneName")?.value || "").replace(/^GMT/, "UTC");
    if (name === "UTC") return "+0000";
    const m = name.match(/UTC([+-])(\d{1,2})(?::?(\d{2}))?/);
    if (!m) return "";
    const hh = String(Math.abs(Number(m[2]))).padStart(2, "0");
    const mm = (m[3] || "00").padStart(2, "0");
    return `${m[1]}${hh}${mm}`;
  } catch {
    return "";
  }
}

// Re-label a floating ISO time ("YYYY-MM-DDTHH:MM:SS", no offset) as a
// UTC-equivalent instant using the record's timeZone. The offset must be
// evaluated at the event's true instant, not at wall-time-as-UTC: for wall
// times within a zone's own offset of a DST transition the two differ by an
// hour, so the derivation iterates until the offset is stable (converges in
// 1 extra step for real zones; for nonexistent gap times it resolves to the
// pre-transition offset, the conventional IANA interpretation). This matches
// the RFC 5545 model (one absolute instant) and keeps the .ics unambiguous
// for subscribers in any zone; the rendered page keeps the zone-name display
// from formatEventDate.
function floatToUtc(event, iso) {
  const wall = new Date(`${iso}Z`);
  if (Number.isNaN(wall.getTime())) return "";
  let shifted = wall;
  let offset = "";
  for (let i = 0; i < 3; i += 1) {
    const next = zoneOffset(event, shifted.toISOString());
    if (!next || !/^[+-]\d{4}$/.test(next) || next === offset) break;
    offset = next;
    const sign = offset[0] === "-" ? -1 : 1;
    const mins = sign * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(3, 5)));
    shifted = new Date(wall.getTime() - mins * 60000);
  }
  if (!offset) return "";
  return shifted.toISOString().replace(/\.\d{3}Z$/, "Z");
}

// Short, human label for a known event URL host (the URL itself is shown as
// selectable text, not a clickable external anchor — see eventCard).
function linkLabel(url) {
  const host = url.includes("//") ? url.split("/", 3)[2].toLowerCase() : "";
  if (host.endsWith("youtube.com") || host === "youtu.be") return "YouTube livestream";
  if (host.endsWith("zoom.us")) return "Zoom";
  if (host === "meet.google.com") return "Google Meet";
  if (host.endsWith("twitch.tv")) return "Twitch";
  if (host.endsWith("activeinference.institute")) return "Institute page";
  return host || "Link";
}

// Escape iCal text per RFC 5545 (backslash, semicolon, comma, newline).
function icalText(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

// Format a sanitized ISO start/end to an iCal stamp. All-day → YYYYMMDD (DATE);
// timed → YYYYMMDDTHHMMSS. The source offset is preserved: UTC ("Z" or
// "+00:00") gets a trailing Z, other offsets get a numeric suffix (+0400).
// A floating time is converted to its UTC instant when the record carries an
// IANA timeZone (offset derived at build time via Intl) — one unambiguous
// RFC 5545 stamp; without a resolvable zone it stays floating rather than
// being silently re-labelled as UTC.
export function icalStamp(iso, allDay, event) {
  const s = String(iso || "");
  const date = s.slice(0, 10).replace(/-/g, "");
  if (!/^\d{8}$/.test(date)) return allDay ? "19700101" : "19700101T000000Z";
  if (allDay || s.length <= 10) return date;
  const time = s.slice(11, 19).replace(/:/g, "");
  if (!/^\d{6}$/.test(time)) return `${date}T000000`;
  const rest = s.slice(19);
  if (rest === "Z" || rest === "z" || rest === "+00:00" || rest === "+0000") {
    return `${date}T${time}Z`;
  }
  const offset = rest.match(/^[+-]\d{2}:?\d{2}$/);
  if (offset) return `${date}T${time}${offset[0].replace(":", "")}`;
  const utc = floatToUtc(event || {}, s);
  if (utc) return utc.replace(/[-:]/g, "");
  return `${date}T${time}`;
}

function safeToken(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function eventUid(event) {
  const id = safeToken(event.id) || safeToken(`${event.start || ""}-${event.title || ""}`) || "event";
  return `${id}@activeinference.institute`;
}

function eventIcsFilename(event) {
  const date = safeToken(String(event.start || "").slice(0, 10).replace(/-/g, "")) || "event";
  const title = safeToken(event.title).slice(0, 48) || "active-inference-event";
  return `${date}-${title}.ics`;
}

// Build a minimal, public-safe VEVENT from SANITIZED fields only: title, start,
// optional end, all-day flag, and the already-hashed event id as UID. Never emits
// DESCRIPTION, the raw calendar UID, or any event URL (allowlisted or not) — so a
// downloaded .ics can carry no private free-text or unvetted link.
export function buildEventIcs(event) {
  const allDay = Boolean(event.allDay) || String(event.start || "").length <= 10;
  const uid = eventUid(event);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Active Inference Institute//Public Calendar//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${icalStamp(EXPORTED_AT, false)}`,
    `${allDay ? "DTSTART;VALUE=DATE:" : "DTSTART:"}${icalStamp(event.start, allDay, event)}`,
  ];
  if (event.end) {
    lines.push(`${allDay ? "DTEND;VALUE=DATE:" : "DTEND:"}${icalStamp(event.end, allDay, event)}`);
  }
  lines.push(`SUMMARY:${icalText(event.title || "Untitled event")}`, "END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

// Same-origin data: URI download — CSP-safe (the static-security gate skips
// non-http(s) anchor schemes), so no external host and no build-time file needed.
function icsDownloadLink(event) {
  const uri = `data:text/calendar;charset=utf-8,${encodeURIComponent(buildEventIcs(event))}`;
  return `<p class="event-ics"><a href="${uri}" download="${escapeHtml(eventIcsFilename(event))}">📅 Add to calendar (.ics)</a></p>`;
}

// Timed events stay upcoming through their published end, using the start if
// no valid end is available. Date-only events end at local midnight after
// their last day, with the iCal end date already exclusive.
export function eventCutoff(event) {
  const start = String(event.start);
  if (event.allDay || start.length === 10) {
    const day = start.slice(0, 10);
    const midnight = Date.parse(`${day}T00:00:00Z`);
    if (!Number.isFinite(midnight)) return "";
    const end = String(event.end || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(end) && end > day) return end;
    return new Date(midnight + 86_400_000).toISOString().slice(0, 10);
  }
  const instant = (value) => {
    const iso = String(value || "");
    if (!iso.includes("T")) return NaN;
    if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso)) return Date.parse(iso);
    return Date.parse(floatToUtc(event, iso) || `${iso}Z`);
  };
  const startsAt = instant(start);
  const endsAt = instant(event.end);
  if (!Number.isFinite(startsAt)) return "";
  return String(endsAt > startsAt ? endsAt : startsAt);
}

function eventCard(event, kind) {
  const title = escapeHtml(event.title || "Untitled event");
  const when = escapeHtml(formatEventDate(event));
  const status = String(event.status || "").toUpperCase();
  const cancelled = status === "CANCELLED";
  const statusTag = cancelled ? '<span class="event-status cancelled">Cancelled</span>' : "";
  // Per-event links are clickable anchors. The sync gate restricts event URLs to
  // a public-host allowlist (YouTube/Zoom/Meet/Institute/…), and the static-security
  // checker accepts those vetted hosts as external-anchor backing — so these pass
  // the contract without a per-URL live-sources entry. target/rel are mandatory.
  const link = event.url
    ? `<p class="event-link"><a href="${escapeHtml(event.url)}" target="_blank" rel="noopener noreferrer">▶ ${escapeHtml(linkLabel(event.url))} ↗</a></p>`
    : "";
  // data-calendar-search powers the on-page filter (site.js); data-calendar-kind
  // ("upcoming"/"past") drives the kind selector. Search blob is pre-lowercased.
  const blob = `${event.title || ""} ${formatEventDate(event)} ${event.status || ""} ${linkLabel(event.url || "")}`
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return `<li class="event-row${cancelled ? " is-cancelled" : ""}" data-calendar-row data-calendar-kind="${kind}" data-calendar-cutoff="${eventCutoff(event)}" data-calendar-search="${escapeHtml(blob)}">
    <div class="event-when"><time datetime="${escapeHtml(String(event.start || ""))}">${when}</time>${statusTag}</div>
    <div class="event-body"><h3>${title}</h3>${link}${cancelled ? "" : icsDownloadLink(event)}</div>
  </li>`;
}

export function calendarPage({
  calendar = siteData.instituteos.calendar || { records: [] },
  exportedAt = EXPORTED_AT,
} = {}) {
  const currentDir = urlDirForSlug("calendar");
  const events = (calendar.records || []).filter((event) => event.start);
  // The static split is anchored to the export date for no-script visitors.
  const reference = (exportedAt || "").slice(0, 10) || "0000-00-00";
  const upcoming = events.filter((event) => String(event.start).slice(0, 10) >= reference);
  const past = events.filter((event) => String(event.start).slice(0, 10) < reference).reverse();
  const calName = escapeHtml(calendar.calendarName || "Active Inference Institute");
  // {calendarName} placeholder keeps the brand/calendar name out of the
  // translation key (its value comes from the live public Google Calendar
  // and isn't a fixed proper noun) — same convention as ecosystem.mjs's
  // {n}/{domain} placeholders.
  const introLine = tr(
    "Livestreams, roundtables, model streams, and open hours from the public {calendarName} calendar. Times are shown as published (UTC unless a timezone is noted). Use the read-aloud button to listen, or subscribe to get updates.",
  ).replace("{calendarName}", `<strong>${calName}</strong>`);

  const subscribe = [];
  if (calendar.icsUrl) {
    subscribe.push(
      `<a class="button primary" href="${escapeHtml(calendar.icsUrl)}" target="_blank" rel="noopener noreferrer">Subscribe (iCal) ↗</a>`,
    );
  }
  if (calendar.embedUrl) {
    subscribe.push(
      `<a class="button" href="${escapeHtml(calendar.embedUrl)}" target="_blank" rel="noopener noreferrer">Open in Google Calendar ↗</a>`,
    );
  }

  const upcomingLabel = tr("Upcoming ({n})");
  const pastLabel = tr("Past ({n})");
  const group = (rows, kind, id, eyebrow, label) => {
    const first = rows.length ? formatEventDate(rows[0]) : "";
    const last = rows.length ? formatEventDate(rows.at(-1)) : "";
    const range = first === last ? first : `${first} — ${last}`;
    return `<div data-calendar-group="${kind}"${rows.length ? "" : " hidden"}>
      <div class="section-heading">
        <p class="eyebrow">${escapeHtml(tr(eyebrow))}</p>
        <h2 data-calendar-total="${escapeHtml(label)}">${escapeHtml(label.replace("{n}", rows.length))}</h2>
        <p data-calendar-range${range ? "" : " hidden"}>${escapeHtml(range)}</p>
      </div>
      <ul class="event-list" id="${id}">${rows.map((event) => eventCard(event, kind)).join("")}</ul>
    </div>`;
  };
  const list = events.length
    ? `${group(upcoming, "upcoming", "calendar-list", "Upcoming", upcomingLabel)}
       <p data-calendar-empty${upcoming.length ? " hidden" : ""}>${escapeHtml(tr("No upcoming events are published right now. Subscribe above to be notified when new ones are added."))}</p>
       ${group(past, "past", "calendar-list-past", "Archive", pastLabel)}`
    : `<p>${escapeHtml(tr("No events are currently published. Subscribe above to be notified when new events are added."))}</p>`;

  const shownCount = tr("Events shown: {n}");

  // The build has no live clock: "upcoming" is computed against the export date,
  // so a reader deserves to know which date that was rather than trusting a list
  // that may have aged since publication.
  const snapshotNote = reference !== "0000-00-00"
    ? `<p class="result-count" data-calendar-snapshot>${escapeHtml(tr("Upcoming and past events are split at the site's last data update, {date}.").replace("{date}", reference))}</p>`
    : "";

  const filterBar = events.length
    ? `<div class="calendar-tools" aria-label="${escapeHtml(tr("Event filters"))}">
        <label>
          <span>${escapeHtml(tr("Search events"))}</span>
          <input id="calendar-search" type="search" placeholder="${escapeHtml(tr("Search by title, date, or topic"))}" autocomplete="off" spellcheck="false">
        </label>
        <label>
          <span>${escapeHtml(tr("Show"))}</span>
          <select id="calendar-kind">
            <option value="upcoming" data-calendar-total="${escapeHtml(upcomingLabel)}">${escapeHtml(upcomingLabel.replace("{n}", upcoming.length))}</option>
            <option value="past" data-calendar-total="${escapeHtml(pastLabel)}">${escapeHtml(pastLabel.replace("{n}", past.length))}</option>
            <option value="all">${escapeHtml(tr("All events ({n})").replace("{n}", events.length))}</option>
          </select>
        </label>
        <p id="calendar-count" class="result-count" aria-live="polite" data-msg-count-events="${escapeHtml(shownCount)}">${escapeHtml(shownCount.replace("{n}", upcoming.length))}</p>
      </div>`
    : "";

  const body = `
  <section class="page-hero compact">
    <nav class="breadcrumb" aria-label="${escapeHtml(tr("Breadcrumb"))}"><a href="${hrefForSlug("index", currentDir)}">${escapeHtml(tr("Home"))}</a><span aria-hidden="true">/</span><span>${escapeHtml(tr("Calendar"))}</span></nav>
    <p class="eyebrow">${escapeHtml(tr("Public events"))}</p>
    <h1>${escapeHtml(tr("Calendar"))}</h1>
    <p>${introLine}</p>
    ${subscribe.length ? `<div class="hero-actions">${subscribe.join("")}</div>` : ""}
  </section>
  <section class="content-band">
    ${sectionHeading({ eyebrow: "Schedule", title: "Find an event", text: "Pulled from the Institute's public Google Calendar and rendered statically — no tracking, no third-party embeds. Type to search across all events." })}
    ${filterBar}
    ${snapshotNote}
    ${list}
  </section>`;

  return layout({
    title: "Calendar",
    description: "Upcoming Active Inference Institute livestreams, roundtables, and open events from the public Institute calendar.",
    currentDir,
    body,
    slug: "calendar",
  });
}
