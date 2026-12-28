// English reading edition. Page numbers, unlike names or parents, survive moves.
import fs from "node:fs";
import path from "node:path";
import { root, siteData } from "../data.mjs";
import { readGuidePages } from "../lib/guide-pages.mjs";
import { readInstituteFacts } from "../lib/institute-facts.mjs";
import { escapeHtml as esc, sanitizePublicProse } from "../lib/text.mjs";
import { layout } from "../render/layout.mjs";
import { resolveLink, linkAttrs } from "../render/links.mjs";
import { metaDescription } from "../render/seo.mjs";
import { hrefForSlug } from "../url-taxonomy.mjs";

const guide = readGuidePages(root);
const edition = JSON.parse(fs.readFileSync(path.join(root, "data/guide-articles.json"), "utf8"));
const name = s => s.replace(/\bworkspaces?\b/gi, "project materials");
const routes = new Map();
const pages = guide.pages.map((p, i) => {
  const article = edition.articles[i];
  if (p.number !== article?.number || !article.blocks?.length || edition.edition !== guide.exportedAt)
    throw new Error("Guide edition does not match the public outline at " + p.number);
  const parent = routes.get(p.section);
  if (p.section && !parent) throw new Error("Guide ancestor missing for " + p.title);
  const page = { ...p, title: name(p.title), description: name(p.description), blocks: article.blocks,
    ancestors: parent ? [...parent.ancestors, parent] : [], children: [] };
  parent?.children.push(page);
  routes.set([p.section, p.title].filter(Boolean).join(" › "), page);
  return page;
});
const byNumber = new Map(pages.map(p => [p.number, p]));
if (byNumber.size !== edition.articles.length) throw new Error("Unexpected guide article");
const chapters = pages.filter(p => !p.section);
const facts = readInstituteFacts(root);
const directory = resolveLink({ sourceId: "institute-guide" });
if (!directory || directory.href !== guide.guideUrl) throw new Error("Guide host mismatch");

// Do not make arbitrary strings from the capture into anchors.
export function reference(item) {
  if (item.page) {
    const page = byNumber.get(item.page);
    if (!page || (item.heading && !page.blocks.some(b => b.kind === "heading" && b.index === item.heading)))
      throw new Error("Unresolved Guide reference");
    return `../${page.number}/${item.heading ? "#part-" + item.heading : ""}`;
  }
  if (item.source) {
    const known = resolveLink({sourceId: item.source});
    if (!known) throw new Error("Unknown source " + item.source);
    return known.href;
  }
  const url = new URL(item.url);
  const trusted = /(^|\.)(doi\.org|arxiv\.org|github\.com|youtube\.com|youtu\.be|zenodo\.org|mdpi\.com|readthedocs\.io)$/i;
  if (!trusted.test(url.hostname) || url.protocol !== "https:" || url.username || url.password || url.port ||
      /[\\\s<>"\u0000-\u001f]|[?&](token|key|sig|auth|pwd)=/i.test(item.url)) throw new Error("Unapproved reading link");
  return url.href;
}

const plain = items => items.map(v => typeof v === "string" ? v : v.label).join("").replaceAll("**", "");
const format = text => esc(text).replace(/\\([_[\]*])/g, "$1")
  .replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,:;)]|$)/g, "$1<em>$2</em>").replace(/\n/g, "<br>");
const anchor = (href, label) => `<a href="${esc(href)}"${linkAttrs(href)}>${esc(label)}</a>`;
function rich(items, original) {
  return items.map(item => {
    if (typeof item !== "string") return anchor(reference(item), item.label.replaceAll("**", ""));
    return format(item).replace(/Source in the interactive guide|Open the interactive guide|the contact listed in the interactive guide|Institute contact/g,
      s => s === "Institute contact" ? anchor("mailto:" + siteData.site.email, siteData.site.email) : anchor(original, s));
  }).join("").replace(/\*\*(<a [^>]+>[^<]*<\/a>)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|>)([^<]*)/g, (_, start, text) => start + text.replaceAll("**", ""));
}
const local = p => anchor(`../${p.number}/`, p.title);
const pathFor = p => `guide/${p.number}/index.html`;
const factRows = facts.facts.map(f => {
  const sensitive = /@|coda\.io|docs\.superhuman\.com|workspace|[?&](key|pwd|token)=/i;
  const label = s => name(sanitizePublicProse(String(s)));
  const show = s => sensitive.test(s) ? "See public facts" : label(s);
  return [show(f.setting), show(f.key), show(f.category),
    (/^(?:address\/|officers\/|people\/|contact\/|org\/ein|board\/members_|governance\/members)/.test(f.key)
      || sensitive.test(f.value) || f.type === "URL") ? "See public facts" : show(f.value), f.lastVerified || ""];
});

function table(block, original, index) {
  const isFacts = block.kind === "facts";
  const cols = isFacts ? ["Setting", "Key", "Category", "Value", "Last verified"] : block.columns;
  const label = isFacts ? "Public Institute settings" : block.name;
  const rows = isFacts ? factRows : block.rows.map(id => edition.rows[id]);
  const id = "list-" + index;
  const renderRow = row => {
    if (row.length !== cols.length) throw new Error("Guide row width mismatch");
    return "<tr>" + row.map((cell, i) => {
      const value = isFacts ? (cell === "See public facts" ? anchor("../../data/institute-facts.json", cell) : esc(cell)) : rich(cell, original);
      return i === 0 ? `<th scope="row">${value}</th>` : `<td>${value}</td>`;
    }).join("") + "</tr>";
  };
  return `<details class="reading-table" id="${id}"${rows.length <= 12 ? " open" : ""}>
    <summary>${esc(label)} <span>${rows.length.toLocaleString("en-US")} entries</span></summary>
    <div class="reading-filter" hidden><label>Filter this table <input type="search" aria-controls="${id}-rows" autocomplete="off"></label><output aria-live="polite"></output></div>
    <div class="reading-scroll" tabindex="0" role="region" aria-label="${esc(label)}">
    <table><caption>${esc(label)} · ${edition.edition}</caption><thead><tr>${cols.map(c => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>
    <tbody id="${id}-rows">${rows.map(renderRow).join("\n")}</tbody></table></div>
  </details>`;
}

function article(p, i) {
  const currentDir = path.posix.dirname(pathFor(p));
  const headings = p.blocks.filter(b => b.kind === "heading");
  const toc = headings.length < 2 ? "" : `<nav class="reading-jumps" aria-label="On this page">${headings.map(b =>
    anchor("#part-" + b.index, plain(b.items))).join(" ")}</nav>`;
  const content = p.blocks.map((b, index) => {
    switch (b.kind) {
      case "heading": return `<h2 id="part-${b.index}">${rich(b.items, p.url)}</h2>`;
      case "text": {
        const s = rich(b.items, p.url);
        return `<p>${s.replace(/^- /,"• ")}</p>`;
      }
      case "code": return `<pre><code>${esc(b.text)}</code></pre>`;
      case "facts": case "table": return table(b, p.url, index);
      default: throw new Error("Unknown guide block");
    }
  }).join("\n");
  const children = p.children.length ? `<section class="reading-children"><h2>Explore this section</h2><ul>${p.children.map(c =>
    `<li>${local(c)}<small>${esc(c.description)}</small></li>`).join("")}</ul></section>` : "";
  const around = [[pages[i-1], "Previous"], [pages[i+1], "Next"]].filter(([v]) => v)
    .map(([v,label]) => `<div><small>${label}</small>${local(v)}</div>`).join("");
  const body = `<article class="reading">
    <nav aria-label="Guide path" class="reading-path"><a href="../">Guide</a>${p.ancestors.map(a => " / " + local(a)).join("")}</nav>
    <header><h1>${esc(p.title)}</h1><p>${esc(p.description)}</p>
    <div class="reading-source">${anchor(p.url, "Open the interactive guide")}<span>Reading edition · <time datetime="${edition.edition}">${edition.edition}</time></span></div></header>
    ${toc}<div class="reading-body">${content}</div>${children}
    <nav class="reading-pager" aria-label="Adjacent guide pages">${around}</nav>
    <p class="reading-end"><a href="../">Search the Guide</a> · ${anchor(hrefForSlug("resources",currentDir,"guide-page-"+p.number), "Resource directory")}</p>
  </article>`;
  return layout({ title:p.title, description:p.description, currentDir, body, bodyClass:"guide-reading",
    searchTitle:p.title + " · Guide", searchDescription:metaDescription(p.description), ogType:"article", hreflang:false });
}

function indexPage() {
  const title = "Institute Guide";
  const description = "Find courses, field reviews, software, public projects and ways to participate in the Active Inference Institute.";
  const nav = chapters.map(c => anchor("#chapter-" + c.number, c.title)).join(" ");
  const sections = chapters.map(chapter => {
    const group = pages.filter(p => (p.ancestors[0] || p) === chapter);
    return `<section id="chapter-${chapter.number}" class="reading-chapter"><h2>${esc(chapter.title)} <small>${group.length}</small></h2>
      <ul>${group.map(p => `<li data-reading="${p.number}">${anchor(p.number+"/",p.title)}
      <small>${esc(p.description)}</small><span></span></li>`).join("")}</ul></section>`;
  }).join("\n");
  return layout({title,description,currentDir:"guide",bodyClass:"guide-reading",hreflang:false,searchDescription:description,
    body:`<div class="reading reading-home"><header><div class="eyebrow">${pages.length} pages · ${chapters.length} sections</div>
      <h1>${title}</h1><p>${description}</p></header>
      <div id="reading-search" hidden><label for="reading-q">Search articles and reading lists</label>
      <input type="search" id="reading-q" autocomplete="off"><output aria-live="polite"></output></div>
      <nav class="reading-jumps" aria-label="Guide sections">${nav}</nav>${sections}
      <p>${anchor(directory.href,"Interactive guide")} · ${anchor("../resources/#guide","Resource directory")}</p></div>`});
}

export function readingPages() {
  return [{file:"guide/index.html", render:indexPage}, ...pages.map((p,i) => ({file:pathFor(p),render:() => article(p,i)}))];
}

// The dedicated index is loaded on the Guide landing page alone. Shared titles
// are stored once even when a paper appears on many reading lists.
export function readingIndex() {
  const rows = edition.rows.map(row => row.map(plain).join(" "));
  const entries = pages.map(p => [p.number, [p.title,p.description,...p.blocks.map(b =>
    b.items ? plain(b.items) : b.kind === "facts" ? factRows.flat().join(" ") : b.name || b.text)].join(" "),
    p.blocks.flatMap(b => b.rows || [])]);
  return "window.guideSearchData = " + JSON.stringify({rows,entries}).replaceAll("<","\\u003c") + ";\n";
}
