// The visible pages of the public guide, published as data/guide-pages.json.
// scripts/sync_guide_pages.py writes the file. The build only reads it, and
// stops when a page is blank, repeated or outside the guide.
import fs from "node:fs";
import path from "node:path";

export const GUIDE_PAGES_FILE = "data/guide-pages.json";
export const GUIDE_SITEMAP_FILE = "sitemap-guide.xml";

export function readGuidePages(root) {
  const payload = JSON.parse(fs.readFileSync(path.join(root, GUIDE_PAGES_FILE), "utf8"));
  const pages = payload.pages || [];
  const urls = new Set(pages.map((page) => page.url));
  const wrong = pages.find(
    (page) =>
      !String(page.title || "").trim() ||
      !String(page.description || "").trim() ||
      !/^https:\/\/guide\.activeinference\.institute\/[a-z0-9-]+-\d+$/.test(page.url || ""),
  );
  if (wrong) {
    throw new Error(`${GUIDE_PAGES_FILE} has an incomplete page: ${JSON.stringify(wrong.number)}`);
  }
  if (!pages.length || urls.size !== pages.length || payload.count !== pages.length) {
    throw new Error(`${GUIDE_PAGES_FILE} has missing, repeated or miscounted pages`);
  }
  return payload;
}

// The guide's host serves no sitemap, so the main site lists its pages in a file
// of their own. One domain property in Search Console covers both hosts. Each
// address is plain [a-z0-9-], so it needs no escaping.
export function buildGuideSitemap(root) {
  const { pages } = readGuidePages(root);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
    .map((page) => `  <url><loc>${page.url}</loc></url>`)
    .join("\n")}\n</urlset>\n`;
}
