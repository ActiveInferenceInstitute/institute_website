import { siteData } from "../data.mjs";
import { escapeHtml } from "../lib/text.mjs";
import { sourceFor } from "../render/links.mjs";
import { relPrefix } from "../render/urls.mjs";
import { normalizePublicUrl } from "../public-links.mjs";

const TEXT_ENTITIES = { amp: "&", lt: "<", gt: ">" };
// Archived newsletters can contain email-provider click tracking redirectors.
// They are never published as anchors; the readable link text is kept.
const TRACKING_HOSTS = new Set(["clicks.aweber.com", "click.convertkit-mail.com", "email.mg.substack.com"]);
const FRIENDLY_HOSTS = [
  [/^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)$/i, "YouTube"],
  [/^(?:www\.)?github\.com$/i, "GitHub"],
  [/^(?:open\.)?spotify\.com$/i, "Spotify"],
  [/^(?:[a-z0-9-]+\.)?substack\.com$/i, "Substack"],
  [/^(?:[a-z0-9-]+\.)?activeinference\.(?:institute|org)$/i, "the Institute website"],
];
function trackingHost(target) {
  try {
    return TRACKING_HOSTS.has(new URL(target).hostname.toLowerCase());
  } catch {
    return false;
  }
}
const TRACKING_HOST_PATTERN = [...TRACKING_HOSTS].map((host) => host.replace(/\./g, "\\.")).join("|");
// Remove email-provider click trackers from searchable archive text. Anchors
// already drop tracker destinations; the archive hub's data-search attribute
// must not republish the tracker URLs either.
export function sanitizeNewsletterSearch(text) {
  return String(text || "")
    .replace(/https?:\/\/[^\s)\]"'<>]+/gi, (raw) => (trackingHost(raw) ? " " : raw))
    .replace(new RegExp(`\\b(?:${TRACKING_HOST_PATTERN})\\b`, "gi"), " ")
    .replace(/\s+/g, " ")
    .trim();
}
function friendlyHost(target) {
  try {
    const host = new URL(target).hostname;
    return FRIENDLY_HOSTS.find(([pattern]) => pattern.test(host))?.[1] || host.replace(/^www\./, "");
  } catch {
    return "the linked page";
  }
}
// Replace generic "here" link text with the destination name so screen readers
// and search engines get a meaningful link label.
function descriptiveLabel(label, href) {
  const text = String(label || "");
  if (!/\b(?:here|this link|click here)\b/i.test(text)) return text;
  const host = friendlyHost(href);
  if (text.toLowerCase().includes(host.toLowerCase())) return text;
  const replaced = text
    .replace(/\b(?:this link|click here)\b/gi, `on ${host}`)
    .replace(/\bhere\b/gi, `on ${host}`);
  return /^on\b/i.test(replaced) ? `Open ${host}` : replaced;
}

function decodeTextEntities(value) {
  return String(value || "").replace(/&(amp|lt|gt);/g, (_match, name) => TEXT_ENTITIES[name]);
}

function formatText(value) {
  let text = escapeHtml(decodeTextEntities(value));
  text = text.replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*([^*\s][^*]*?)\*/g, "<em>$1</em>");
  return text;
}

function restoreTokens(text, tokens, prefix, field = "html") {
  return tokens.reduceRight((result, token, index) => result.replaceAll(`${prefix}${index}\uE001`, () => token[field]), text);
}

function mediaHref(target, record, currentDir) {
  const media = new Set(Array.isArray(record.media) ? record.media : []);
  if (!target.startsWith("media/") || !media.has(target)) {
    return "";
  }
  return `${relPrefix(currentDir)}assets/img/newsletters/${target.slice("media/".length)}`;
}

function safeHref(target, record, currentDir) {
  const clean = String(target || "").trim();
  if (trackingHost(clean)) {
    return "";
  }
  if (clean === "site-contact") {
    return `mailto:${siteData.site.email}`;
  }
  const localMedia = mediaHref(clean, record, currentDir);
  if (localMedia) {
    return localMedia;
  }
  if (/^(https?:\/\/|mailto:|#)/i.test(clean)) {
    return normalizePublicUrl(clean);
  }
  return "";
}

function linkMarkup(label, target, record, currentDir, image = false) {
  const href = safeHref(target, record, currentDir);
  if (!href) {
    return image ? escapeHtml(label) : formatText(label);
  }
  if (image) {
    // A bare filename (e.g. "image.png", "Screenshot 2023-...png") or the
    // auto-generated "Substack image" boilerplate label is not meaningful alt
    // text for screen readers, so fall back to the issue context.
    // (Non-empty alt is required by the static-security gate.)
    const alt = meaningfulAlt(label, record);
    return `<img class="newsletter-image" src="${escapeHtml(href)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">`;
  }
  // Keep the historical platform name as text. The current link should
  // describe the destination, even in an issue written before the move.
  const legacyAudio = label === "Podbean" && sourceFor("video")?.previousUrls?.includes(target);
  const external = /^https?:\/\//i.test(href);
  const attrs = external
    ? ' data-newsletter-link="true" target="_blank" rel="noopener noreferrer"'
    : "";
  const shown = descriptiveLabel(label, href);
  const anchor = `<a href="${escapeHtml(href)}"${attrs}>${legacyAudio ? "video archive" : formatText(shown)}</a>`;
  return legacyAudio ? `${formatText(label)} (see the ${anchor})` : anchor;
}

// Return descriptive alt text for a newsletter image. When the label is a bare
// image filename or the generic "image"/"Substack image" boilerplate (no real
// description), fall back to the meaningful site-wide default so every image has
// non-empty, sensible alt text (required by check:security).
function meaningfulAlt(label, record) {
  const clean = String(label || "").trim();
  const fallback = `${record?.title || "Newsletter issue"} illustration`;
  if (!clean) return fallback;
  if (/^[\w\-. ]+\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(clean)) return fallback;
  if (/^(image|substack image|picture|photo|screenshot)$/i.test(clean)) return fallback;
  return clean;
}

function inlineMarkdown(value, record, currentDir) {
  let source = String(value || "");
  // Escapes/entity decoding cannot manufacture this punctuation-free namespace.
  let prefix = "\uE000NEWSLETTER";
  while (source.includes(prefix)) prefix += "X";
  const tokens = [];
  const stash = (html, plain) => {
    const marker = `${prefix}${tokens.length}\uE001`;
    tokens.push({ html, plain });
    return marker;
  };
  const plainText = (text) => restoreTokens(text, tokens, prefix, "plain");
  // Protect literal punctuation and code before recognizing Markdown structure.
  // Code retains its literal entities and backslashes; ordinary prose does not.
  source = source.replace(/\\([\u0021-\u002f\u003a-\u0040\u005b-\u0060\u007b-\u007e])|(`+)(?!`)([\s\S]*?)(?<!`)\2(?!`)/g, (match, escaped, _fence, code) => {
    if (escaped) return stash(escapeHtml(escaped), escaped);
    const text = code.startsWith(" ") && code.endsWith(" ") && /\S/.test(code)
      ? code.slice(1, -1) : code;
    return stash(`<code>${escapeHtml(text)}</code>`, match);
  });
  source = source.replace(/!\[([^\]]*)\]\(([^)\n]+)\)/g, (match, label, target) =>
    stash(linkMarkup(decodeTextEntities(plainText(label)), plainText(target), record, currentDir, true), match));
  source = source.replace(/\[([^\]]+)\]\(([^)\n]+)\)/g, (match, label, target) =>
    stash(linkMarkup(label, plainText(target), record, currentDir), match));
  source = source.replace(/https?:\/\/[^\s<>]+/gi, (raw) => {
    const trailing = raw.match(/[.,;:!?]+$/)?.[0] || "";
    const label = trailing ? raw.slice(0, -trailing.length) : raw;
    const target = decodeTextEntities(plainText(label));
    if (trackingHost(target)) return formatText(trailing);
    return `${stash(linkMarkup(label, target, record, currentDir), label)}${formatText(trailing)}`;
  });
  return restoreTokens(formatText(source), tokens, prefix);
}

function renderNewsletterBody(markdown, record, currentDir) {
  const lines = String(markdown || "").replace(/\r/g, "").split("\n");
  const output = [];
  let paragraph = [];
  let list = null;
  let quote = [];
  let code = null;
  // The issue page's section heading is an h2, so body headings start at h2 and
  // never skip a level (e.g. ## followed directly by ####).
  let lastHeading = 2;

  const flushParagraph = () => {
    if (paragraph.length) {
      const text = paragraph.join(" ").trim();
      if (text) {
        output.push(`<p>${inlineMarkdown(text, record, currentDir)}</p>`);
      }
      paragraph = [];
    }
  };
  const flushList = () => {
    if (!list) {
      return;
    }
    output.push(`</${list.type}>`);
    list = null;
  };
  const flushQuote = () => {
    if (!quote.length) {
      return;
    }
    const text = quote.join(" ").trim();
    if (text) {
      output.push(`<blockquote><p>${inlineMarkdown(text, record, currentDir)}</p></blockquote>`);
    }
    quote = [];
  };
  const flushAll = () => {
    if (code) {
      output.push(`<pre><code>${escapeHtml(code.lines.join("\n"))}</code></pre>`);
      code = null;
    }
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (code) {
      const closing = line.match(/^\s*(`{3,})\s*$/);
      if (closing && closing[1].length >= code.fence) {
        output.push(`<pre><code>${escapeHtml(code.lines.join("\n"))}</code></pre>`);
        code = null;
      } else {
        code.lines.push(line);
      }
      continue;
    }
    const opening = line.match(/^\s*(`{3,})([^`]*)$/);
    if (opening) {
      flushAll();
      code = { fence: opening[1].length, lines: [] };
      continue;
    }
    if (!line.trim()) {
      flushAll();
      continue;
    }
    const heading = line.match(/^\s*(#{1,6})\s+(.+)$/);
    if (heading) {
      flushAll();
      let level = Math.min(heading[1].length + 1, 6);
      level = Math.max(2, Math.min(level, lastHeading + 1));
      lastHeading = level;
      output.push(`<h${level}>${inlineMarkdown(heading[2], record, currentDir)}</h${level}>`);
      continue;
    }
    if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      flushAll();
      output.push("<hr>");
      continue;
    }
    const quoteLine = line.match(/^\s*>\s?(.*)$/);
    if (quoteLine) {
      flushParagraph();
      flushList();
      quote.push(quoteLine[1]);
      continue;
    }
    const item = line.match(/^\s*(?:[-*+]\s+|\d+\.\s+)(.+)$/);
    if (item) {
      flushParagraph();
      flushQuote();
      const type = /^\s*\d+\./.test(line) ? "ol" : "ul";
      if (!list || list.type !== type) {
        flushList();
        output.push(`<${type}>`);
        list = { type };
      }
      output.push(`<li>${inlineMarkdown(item[1], record, currentDir)}</li>`);
      continue;
    }
    flushList();
    flushQuote();
    paragraph.push(line.trim());
  }
  flushAll();
  return output.join("\n");
}

export function newsletterBody(record, currentDir) {
  const html = renderNewsletterBody(record.body_markdown, record, currentDir);
  return html ? `<div class="newsletter-body">${html}</div>` : "<p>Full archived content is unavailable for this record.</p>";
}
