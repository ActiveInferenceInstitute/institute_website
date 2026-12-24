import path from "node:path";
import fs from "node:fs";
import { outputPathForSlug, hrefForSlug } from "./url-taxonomy.mjs";
import {
  SITE_VERSION,
  SOURCE_FINGERPRINT,
  EXPORTED_AT,
  siteData,
  root,
} from "./data.mjs";
import { CHECK_EXTRACTION, LOCALES, DEFAULT_LOCALE, setActiveLocale, writeExtracted, extractedStrings, checkExtracted } from "./i18n/index.mjs";
import { writeFile as writeOutput } from "./lib/output.mjs";
import { absoluteUrl } from "./render/urls.mjs";
import { layout } from "./render/layout.mjs";
import { buildSearchIndex } from "./render/search.mjs";
import { buildLlmsTxt, buildManifest, buildSecurityTxt } from "./render/metadata.mjs";
import { publicHrefForSource, sourceFor } from "./render/links.mjs";
import { buildRssFeed, buildJsonFeed } from "./feeds.mjs";
import { homePage, publicPage } from "./render/pages.mjs";
import { knowledgePage } from "./render/knowledge.mjs";
import { ecosystemTopicPages } from "./pages/ecosystem.mjs";
import { directoryPage } from "./pages/directory.mjs";
import { resourcesPage } from "./pages/resources.mjs";
import { searchPage } from "./pages/search.mjs";
import { simulationsPage } from "./pages/simulations.mjs";
import { buildRedirects } from "./redirects.mjs";
import { websiteSourceFingerprint } from "./build-identity.mjs";
import { calendarPage } from "./pages/calendar.mjs";
import { sitemapPage } from "./pages/sitemap.mjs";
import { newsletterIssuePages, newsletterPage, newsletterIssueOutputPath } from "./pages/newsletter.mjs";
import { videoDetailPage, videoRecordBySlug, allVideoSlugs } from "./pages/video-detail.mjs";

function build() {
  // Use the production page list, redirects and singletons for the read-only
  // extraction check. No HTML, metadata, docs or catalogs are written there.
  const writeFile = CHECK_EXTRACTION ? () => {} : writeOutput;
  // Every routed page maps to <dir>/index.html via the clean-URL taxonomy.
  // The home page is the only root index.html; 404.html is the only flat file.
  const slugRenderers = [
    ["index", homePage],
    ...siteData.pages.map((page) => [page.slug, () => publicPage(page)]),
    ["knowledge", knowledgePage],
    ["resources", resourcesPage],
    ["directory", directoryPage],
    ["search", searchPage],
    ["simulations", simulationsPage],
    ["calendar", calendarPage],
    ["newsletter", newsletterPage],
    ["sitemap", sitemapPage],
    ...ecosystemTopicPages().map((page) => [page.slug, page.render]),
  ];
  // Render every routed page once per locale. The default locale writes to the
  // site root; each non-default locale writes to its own /<code>/ subtree. The
  // active-locale switch is the ONLY thing that moves: every renderer derives
  // its currentDir from urlDirForSlug, which is now locale-aware, so all internal
  // links and asset prefixes resolve correctly within each locale with no
  // per-renderer changes. Root-level singletons (sitemap, feeds, search index,
  // 404, …) are emitted once, below, in the default-locale pass only.
  let pageCount = 0;
  const realFiles = new Set();
  for (const locale of LOCALES) {
    setActiveLocale(locale.code);
    // Only the default pass contributes source text. Keep every route in
    // realFiles so redirect detection sees the same targets in both modes.
    const page = (file, render) => {
      if (!CHECK_EXTRACTION || locale.code === DEFAULT_LOCALE) writeFile(file, render());
      realFiles.add(file);
      pageCount += 1;
    };
    for (const [slug, render] of slugRenderers) {
      page(outputPathForSlug(slug), render);
    }
    for (const issue of newsletterIssuePages()) {
      page(newsletterIssueOutputPath(issue.route), issue.render);
    }
    // Per-video detail pages: each carries its own transcript excerpt and
    // metadata from the ActiveInferenceJournal. All video-* slugs route under
    // /video/ per url-taxonomy.json.
    for (const slug of allVideoSlugs()) {
      const record = videoRecordBySlug(slug);
      if (record) page(outputPathForSlug(slug), () => videoDetailPage(record));
    }
  }
  setActiveLocale(DEFAULT_LOCALE);
  const aliases = buildRedirects(realFiles, writeFile);
  // 404 stays a flat root file (GitHub Pages requires /404.html). Its links use
  // the root-relative clean paths (currentDir "").
  writeFile(
    "404.html",
    layout({
      title: "Page not found",
      currentDir: "",
      canonicalPath: "404.html",
      robots: "noindex",
      redirects: true,
      body: `<section class="page-hero compact"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="${hrefForSlug("index", "")}">Home</a><span aria-hidden="true">/</span><span aria-current="page">404</span></nav><p class="eyebrow">404</p><h1>Page not found</h1><p>That page has moved or never existed. Use the search box above, or jump to a main destination:</p><div class="mini-links"><a href="${hrefForSlug("index", "")}">Home</a><a href="${hrefForSlug("directory", "")}">Directory</a><a href="${hrefForSlug("resources", "")}">Resources</a><a href="${hrefForSlug("knowledge", "")}">Open Source Map</a><a href="${hrefForSlug("get-involved", "")}">Get involved</a><a href="${hrefForSlug("search", "")}">Search</a></div><a class="button primary" href="${hrefForSlug("index", "")}">Back to home</a></section>`,
    }),
  );
  writeFile(
    "robots.txt",
    `User-agent: *\nAllow: /\nSitemap: ${absoluteUrl("sitemap.xml")}\n`,
  );
  // Sitemap + version urls: one clean directory URL per routed page (404 excluded).
  // absoluteUrl collapses <dir>/index.html to /<dir>/ (and root to /).
  const urls = [
    ...slugRenderers.map(([slug]) => outputPathForSlug(slug)),
    ...newsletterIssuePages().map((issue) => newsletterIssueOutputPath(issue.route)),
    ...allVideoSlugs().map((slug) => outputPathForSlug(slug)),
  ];
  // No lastmod: a shared registry-export date does not establish when each
  // page's substantive content changed. Add it only with per-page evidence.
  // Priority by depth: home 1.0, top-level sections 0.8, deeper pages 0.6.
  const sitemapPriority = (url) => {
    const depth = url.split("/").filter((part) => part && part !== "index.html").length;
    return depth === 0 ? "1.0" : depth >= 2 ? "0.6" : "0.8";
  };
  // changefreq hint keyed on the same depth metric: home + top-level sections
  // change weekly; deep project/program collection pages change monthly.
  const sitemapChangefreq = (url) => {
    const depth = url.split("/").filter((part) => part && part !== "index.html").length;
    return depth >= 2 ? "monthly" : "weekly";
  };
  // Every page is rendered once per locale (home -> /, en/about -> /about/,
  // es/about -> /es/about/). Google's recommended pairing for a multilingual
  // site advertises the alternate language versions inside each sitemap <url>
  // via <xhtml:link rel="alternate" hreflang="..."/>. The default-locale output
  // path is the <loc>; the alternate for locale code C is the same path under
  // the C-prefixed subtree (default-locale paths already carry no prefix, so we
  // only prepend for non-default locales). x-default mirrors the English root.
  // Utility pages whose non-default-locale variants are deliberately noindexed
  // (e.g. the human sitemap: src/pages/sitemap.mjs) must NOT advertise those
  // noindex targets in the hreflang cluster — hreflang pointing at a noindex
  // page is a conflicting signal (see src/render/layout.mjs head comments).
  const HREFLANG_EXCLUDED_SLUG_PATHS = new Set(["sitemap/index.html", "search/index.html"]);
  const localeAlternatesFor = (defaultPath) => {
    if ((defaultPath.startsWith("newsletter/") && defaultPath !== "newsletter/index.html") || (defaultPath.startsWith("video/") && defaultPath !== "video/index.html")) return "";
    const eligible = LOCALES.filter(
      (locale) =>
        locale.code === DEFAULT_LOCALE ||
        !HREFLANG_EXCLUDED_SLUG_PATHS.has(defaultPath),
    );
    const alternates = eligible.map(
      (locale) =>
        `  <xhtml:link rel="alternate" hreflang="${locale.code}" href="${absoluteUrl(
          locale.code === DEFAULT_LOCALE ? defaultPath : `${locale.code}/${defaultPath}`,
        )}"/>`,
    ).join("\n");
    return `${alternates}\n  <xhtml:link rel="alternate" hreflang="x-default" href="${absoluteUrl(defaultPath)}"/>`;
  };
  // Noindex utility pages (see HREFLANG_EXCLUDED_SLUG_PATHS above) are also
  // dropped from the XML sitemap's <url> list entirely: a sitemap entry
  // advertising a noindex page is a conflicting signal.
  const SITEMAP_EXCLUDED_SLUG_PATHS = new Set(["search/index.html", "sitemap/index.html"]);
  const sitemapUrls = urls.filter((url) => !SITEMAP_EXCLUDED_SLUG_PATHS.has(url));
  writeFile(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${sitemapUrls
      .map(
        (url) =>
          `  <url><loc>${absoluteUrl(url)}</loc><changefreq>${sitemapChangefreq(url)}</changefreq><priority>${sitemapPriority(url)}</priority>\n${localeAlternatesFor(url)}  </url>`,
      )
      .join("\n")}\n</urlset>\n`,
  );
  // Subscription (RSS + JSON Feed of Institute updates), installable web app
  // manifest, and a responsible-disclosure contact.
  writeFile("feed.xml", buildRssFeed());
  writeFile("feed.json", buildJsonFeed());
  writeFile("manifest.webmanifest", buildManifest());
  writeFile(path.join(".well-known", "security.txt"), buildSecurityTxt());
  writeFile("llms.txt", buildLlmsTxt({ hrefForSlug, sourceFor, publicHrefForSource }));
  writeFile(path.join("assets", "js", "search-data.js"), buildSearchIndex());
  const simulationFiles = fs.readdirSync(path.join(root, "simulations")).filter(name => name.endsWith(".html") && name !== "index.html").map(name => `simulations/${name}`);
  writeFile("data/public-html-files.json", JSON.stringify([...new Set([...realFiles, "404.html", ...aliases.map(entry => entry.file), ...simulationFiles])].sort(), null, 2) + "\n");
  const stringsFile = path.join(root, "src/content/i18n/_strings.json");
  if (CHECK_EXTRACTION) {
    const strings = extractedStrings();
    checkExtracted(fs.readFileSync(stringsFile, "utf8"), strings);
    console.log(`Checked ${strings.length} extracted source strings without writing files.`);
    return;
  }
  if (process.env.I18N_EXTRACT === "1") {
    const count = writeExtracted(stringsFile);
    console.log(`Extracted ${count} translatable strings -> ${path.relative(process.cwd(), stringsFile)} (${extractedStrings().length} unique)`);
  }
  // The worklist is part of the source fingerprint. Compute it after extraction.
  writeFile(
    "version.json",
    JSON.stringify(
      {
        site_version: SITE_VERSION,
        built_at: EXPORTED_AT || null,
        exported_at: EXPORTED_AT || null,
        source_fingerprint: SOURCE_FINGERPRINT || null,
        website_source_fingerprint: websiteSourceFingerprint(root),
        pages: sitemapUrls.length,
        commit: null,
      },
      null,
      2,
    ) + "\n",
  );
  const localeNote = LOCALES.length > 1 ? ` across ${LOCALES.length} locales (${LOCALES.map((l) => l.code).join(", ")})` : "";
  console.log(`Built ${aliases.length} static redirect stubs; preserved real routes.`);
  console.log(`Built ${pageCount} public pages${localeNote} plus 404.html`);
}

build();
