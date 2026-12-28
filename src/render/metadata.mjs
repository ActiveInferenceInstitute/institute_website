import { siteData, root, EXPORTED_AT } from "../data.mjs";
import { absoluteUrl } from "./urls.mjs";
import { domainPages } from "./domains.mjs";
import { FACTS_FILE, readInstituteFacts } from "../lib/institute-facts.mjs";
import { GUIDE_PAGES_FILE, readGuidePages } from "../lib/guide-pages.mjs";

export function buildManifest() {
  return (
    JSON.stringify(
      {
        name: siteData.site.name,
        short_name: "AII",
        description: siteData.site.description,
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#050505",
        theme_color: "#050505",
        id: "./",
        icons: [
          // Per W3C guidance, one icon entry declares exactly one purpose, so
          // each PNG size is listed twice: once as a regular icon ("any") and
          // once as a maskable icon for Android adaptive launchers (the PNG art
          // has generous safe-zone padding, verified visually).
          { src: "assets/img/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "assets/img/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "assets/img/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "assets/img/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "assets/img/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        ],
      },
      null,
      2,
    ) + "\n"
  );
}

export function buildSecurityTxt() {
  // Derive Expires from the export date (+1 year) so it stays deterministic with
  // the rest of the build. When EXPORTED_AT is missing or invalid there is no
  // trustworthy expiry, so the Expires line is OMITTED rather than publishing a
  // stale hardcoded date (an expired security.txt is treated as stale by
  // consumers; a magic future date just silently lapses).
  const base = EXPORTED_AT ? new Date(EXPORTED_AT) : null;
  const expires =
    base && !Number.isNaN(base.getTime())
      ? new Date(base.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString()
      : null;
  return [
    `Contact: mailto:${siteData.site.email}`,
    ...(expires ? [`Expires: ${expires}`] : []),
    "Preferred-Languages: en",
    `Canonical: ${absoluteUrl(".well-known/security.txt")}`,
    "",
  ].join("\n");
}

// /llms.txt (llmstxt.org): a short Markdown map for language-model readers,
// pointing at the canonical entry pages. Internal targets come from the URL
// taxonomy and external ones from registered live sources, so the file cannot
// drift from the built site.
export function buildLlmsTxt({ hrefForSlug, sourceFor, publicHrefForSource }) {
  const page = (label, slug, note) => `- [${label}](${absoluteUrl(hrefForSlug(slug, ""))}): ${note}`;
  const source = (id, note) => {
    const entry = sourceFor(id);
    return entry ? `- [${entry.label}](${publicHrefForSource(entry)}): ${note}` : null;
  };
  const lines = [
    `# ${siteData.site.name}`,
    "",
    `> ${siteData.site.description}`,
    "",
    "All learning materials are free. This website's own content is licensed CC BY 4.0 (see the site repository's LICENSE). Other Institute materials, such as courses, livestreams and textbook-group resources, are CC BY-NC-SA 4.0 unless a page says otherwise.",
    "",
    "## Start here",
    "",
    source("newsletter-start-here", "where newcomers begin: programs, learning paths and how to take part"),
    page("Active Inference", "active-inference", "what Active Inference is, with domain overviews"),
    source("institute-guide", "interactive edition with live tables and forms"),
    page("Learning and Research", "learning", "learning pathways, courses and the textbook group"),
    page("Get Involved", "get-involved", "volunteering, working groups and programs"),
    "",
    "## Projects and research",
    "",
    page("Projects", "projects", "every Institute project, with status and links"),
    page("Bibliography", "bibliography", "publications and references"),
    page("Annual Reports", "years", "year-by-year record of Institute activity"),
    "",
    "## Active Inference by field",
    "",
    ...domainPages().map((entry) => page(entry.title, entry.slug, entry.subtitle)),
    "",
    "## Media and updates",
    "",
    page("Videos and Podcasts", "video", "livestream and course recordings"),
    page("Newsletter", "newsletter", "archive of monthly newsletters"),
    source("newsletter-substack", "subscribe to the free newsletter"),
    "",
    "## Optional",
    "",
    page("About the Institute", "about", "mission, history and structure"),
    `- [Institute facts](${absoluteUrl(FACTS_FILE)}): ${readInstituteFacts(root).count} public facts as JSON, including official links and dates of verification`,
    `- [Read the Institute Guide](${absoluteUrl("guide/index.html")}): English articles and public reading lists in HTML. Each guide number N has a stable address at /guide/N/.`,
    `- [Browse the Institute guide](${absoluteUrl("resources/index.html")}#guide): search the guide by chapter, subject or tool`,
    `- [Institute guide page list](${absoluteUrl(GUIDE_PAGES_FILE)}): ${readGuidePages(root).count} pages of the public guide as JSON, with the title, description, section, and address of each`,
    `- [Sitemap](${absoluteUrl("sitemap.xml")}): every public page`,
  ];
  return lines.filter((line) => line !== null).join("\n") + "\n";
}
