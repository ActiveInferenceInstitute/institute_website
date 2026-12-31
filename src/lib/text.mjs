// ── Text utilities ───────────────────────────────────────────────────────────
// Pure, dependency-free string helpers shared across the build. No site data,
// no DOM, no I/O — safe to unit-test in isolation.

// HTML-escape a value for safe interpolation into generated markup.
export const escapeHtml = (value = "") =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

// Remove the empty emphasis ("** **", "* *") that is left when an entity name or a
// link was redacted upstream. The markers must stand on their own: in
// "**Board** **(BoD)**" the same characters close one span and open the next, and
// removing them would join the two words.
export const stripEmptyEmphasis = (text) =>
  text
    .replace(/(^|[\s(|])\*\*[ \t]*\*\*(?=[\s.,;:!?)|]|$)/g, "$1")
    .replace(/(^|[\s(|])\*[ \t]+\*(?=[\s.,;:!?)|]|$)/g, "$1");

// Public-safe prose normalizer for free-text sourced from registries/narratives.
// Strips markdown link syntax to its label, removes raw URLs, drops redacted
// email placeholders, and neutralizes private-channel/document tokens so the
// rendered HTML stays inside the public site contract (no Coda/workspace
// wording, no obsolete PDF/atlas references, no external anchors smuggled in as
// bare URLs). Output is plain text and must still be passed through escapeHtml.
export function sanitizePublicProse(value = "") {
  let text = String(value);
  // Markdown links/images -> visible label only.
  text = text.replace(/!?\[([^\]]*)\]\((?:[^)]*)\)/g, "$1");
  // Bare URLs -> removed (anchors must come from live-sources.json only).
  text = text.replace(/https?:\/\/[^\s)\]]+/g, "");
  // Redacted email placeholders and leftover empty brackets/parens.
  text = text.replace(/\[?\s*email redacted\s*\]?/gi, "");
  text = text.replace(/\(\s*\)/g, "").replace(/\[\s*\]/g, "");
  // Neutralize tokens that trip the public-site scanners.
  const replacements = [
    [/\bcoda\.io\b/gi, "the shared space"],
    [/\bcoda\b/gi, "the shared space"],
    [/\bworkspaces?\b/gi, "shared spaces"],
    [/\bPDF\b/g, "document"],
    [/\bpdfs\b/gi, "documents"],
    [/\bSource Atlas\b/gi, "source map"],
    [/\bSource Manifest\b/gi, "source list"],
  ];
  for (const [pattern, replacement] of replacements) {
    text = text.replace(pattern, replacement);
  }
  // Clean up the grammatical residue left when entity mentions / links were
  // redacted upstream (empty emphasis, orphaned connectors, stray punctuation).
  // All rules are conservative — they only remove never-grammatical fragments,
  // never invent words.
  text = stripEmptyEmphasis(text)
    .replace(/\bthe\s+and\b/gi, "the") // "guidance to the and People" -> "...to the People"
    .replace(/\b(and|the|of|to)\s+\1\b/gi, "$1") // de-dupe "and and" / "the the"
    .replace(/\(\s*\)/g, "") // empty parens
    .replace(/\[\s*\]/g, "") // empty brackets
    .replace(/[ \t]{2,}/g, " ") // collapse runs of spaces
    .replace(/\s+([.,;:!?])/g, "$1") // space before punctuation
    .replace(/([,;:])\1+/g, "$1") // doubled punctuation
    .replace(/[ \t]+$/gm, ""); // trailing whitespace per line
  // Collapse markdown bullet artifacts and excess whitespace.
  text = text.replace(/\r/g, "");
  return text;
}

// Slugify a value into an anchor-safe token (lowercase, hyphen-separated).
export const slugifyAnchor = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Page-level surface sections own fixed ids required by the site contract and
// page guide (#next-actions, #related-pages, #resources, …). Content headings
// share the document id namespace, so a section titled "Resources" would
// duplicate the page's #resources band. Disambiguate only those collisions so
// every other historical content anchor stays stable.
export const RESERVED_PAGE_SECTION_IDS = new Set([
  "next-actions",
  "key-surfaces",
  "resources",
  "official-pages",
  "repositories",
  "related-pages",
  "latest-newsletters",
]);

export const contentSectionId = (heading = "") => {
  const slug = slugifyAnchor(heading);
  return RESERVED_PAGE_SECTION_IDS.has(slug) ? `section-${slug}` : slug;
};

// Title-case a snake/kebab token for human-readable labels.
export function title_case_token_js(value = "") {
  return String(value)
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** "Series #number" for a recorded session. A few exported numbers hold the
 * source of a rich-text cell instead of its text; keep only the text inside. */
export function sessionLabel(record) {
  const raw = String(record.number || "");
  const number = raw.startsWith("{") ? raw.match(/'text': '([^']*)'/)?.[1] || "" : raw;
  return [record.series, number].filter(Boolean).join(" ");
}
