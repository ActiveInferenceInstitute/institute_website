const header = document.querySelector(".site-header");

if (header) {
  window.addEventListener(
    "scroll",
    () => {
      header.toggleAttribute("data-scrolled", window.scrollY > 12);
    },
    { passive: true },
  );
}

const navGroups = [...document.querySelectorAll(".nav-group")];

function closeNavGroups(exceptGroup = null) {
  for (const group of navGroups) {
    if (group === exceptGroup) {
      continue;
    }
    group.removeAttribute("data-open");
    group.querySelector("[data-nav-toggle]")?.setAttribute("aria-expanded", "false");
  }
}

for (const group of navGroups) {
  const button = group.querySelector("[data-nav-toggle]");
  if (!button) {
    continue;
  }
  button.addEventListener("click", () => {
    const nextOpen = !group.hasAttribute("data-open");
    closeNavGroups(group);
    group.toggleAttribute("data-open", nextOpen);
    button.setAttribute("aria-expanded", String(nextOpen));
  });
  // Focus is not an open action. Enter/Space/click owns the disclosure state;
  // :focus-within is only the no-JS CSS fallback.
  group.addEventListener("focusin", () => {
    button.setAttribute("aria-expanded", String(group.hasAttribute("data-open")));
  });
  group.addEventListener("focusout", (event) => {
    if (!group.contains(event.relatedTarget)) {
      group.removeAttribute("data-open");
      button.setAttribute("aria-expanded", "false");
    }
  });
}

// Mobile nav disclosure (hamburger). CSP-safe: the listener lives here, the
// collapse styles live in styles.css. Progressive enhancement: data-nav-js is
// stamped only when this script runs — without JS the header never collapses
// and the toggle stays hidden, so the nav remains reachable.
const navToggle = document.querySelector("#nav-toggle");
const siteNav = document.querySelector("#site-nav");

function closeMobileNav() {
  if (header?.hasAttribute("data-nav-open")) {
    header.removeAttribute("data-nav-open");
    navToggle?.setAttribute("aria-expanded", "false");
    return true;
  }
  return false;
}

if (header && navToggle && siteNav) {
  header.setAttribute("data-nav-js", "");
  navToggle.addEventListener("click", () => {
    const open = header.toggleAttribute("data-nav-open");
    navToggle.setAttribute("aria-expanded", String(open));
    if (!open) {
      closeNavGroups();
    }
  });
}

document.addEventListener("click", (event) => {
  if (!event.target.closest(".lang-switcher")) {
    header?.querySelectorAll(".lang-switcher[open]").forEach(menu => { menu.open = false; });
  }
  if (!event.target.closest(".nav")) {
    closeNavGroups();
  }
  // Tapping outside the header also collapses the mobile drawer (but not when
  // the tap is the toggle itself — its own listener owns that transition).
  if (!event.target.closest(".site-header")) {
    closeMobileNav();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    const focusedGroup = document.activeElement?.closest(".nav-group[data-open]");
    const focusedLanguage = document.activeElement?.closest(".lang-switcher[open]");
    header?.querySelectorAll(".lang-switcher[open]").forEach(menu => { menu.open = false; });
    closeNavGroups();
    // Escape also collapses the mobile drawer and hands focus back to the
    // toggle so keyboard users are not left on a hidden element.
    if (closeMobileNav()) {
      navToggle?.focus();
    } else if (focusedGroup) {
      focusedGroup.querySelector("[data-nav-toggle]")?.focus();
    } else if (focusedLanguage) {
      focusedLanguage.querySelector("summary")?.focus();
    }
  }
});

// Filter/count status strings. The owning server markup (knowledge.mjs,
// resources.mjs, calendar.mjs, feature-sections.mjs, projects.mjs) passes the
// build-time tr()-translated FULL pattern via data-* attributes — on the count
// element itself (el) or on <body> — with "{n}" as the only placeholder (the
// noun is pre-inserted by the producer). The English fallbacks below keep the
// pre-existing shape (including the {label} slot, filled from the JS-side noun
// maps) for pages without the attributes.
function countMsg(el, name, fallback, n, label = "") {
  const pattern =
    (el && el.getAttribute(name)) ||
    (document.body && document.body.getAttribute(name)) ||
    fallback;
  return pattern.replace("{n}", Number(n).toLocaleString(document.documentElement.lang || "en")).replace("{label}", label);
}

// Back-to-top control for long pages (created client-side; CSP-safe, no inline).
const toTop = document.createElement("button");
toTop.type = "button";
toTop.className = "to-top";
toTop.setAttribute(
  "aria-label",
  // Localized by layout.mjs on <body data-backtotop-label> (build-time tr());
  // fall back to the English literal when absent.
  (document.body && document.body.getAttribute("data-backtotop-label")) || "Back to top",
);
toTop.textContent = "↑";
toTop.hidden = true;
document.body.appendChild(toTop);
window.addEventListener(
  "scroll",
  () => {
    toTop.hidden = window.scrollY < 600;
  },
  { passive: true },
);
toTop.addEventListener("click", () => {
  // Respect prefers-reduced-motion: the smooth scroll behavior option is not
  // governed by the CSS scroll-behavior rule, so honor the preference here.
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
});

const resourceSearch = document.querySelector("#resource-search");
const resourceType = document.querySelector("#resource-type");
const resourceCategory = document.querySelector("#resource-category");
const resourceAudience = document.querySelector("#resource-audience");
const resourceTag = document.querySelector("#resource-tag");
const resourceCount = document.querySelector("#resource-count");
const resourceCards = [...document.querySelectorAll(".resource-card[data-category]")];
const categoryCounts = [...document.querySelectorAll("[data-category-count]")];
const tagButtons = [...document.querySelectorAll("[data-tag-filter]")];
const repoSort = document.querySelector("#repo-sort");
const repositoryList = document.querySelector("[data-repository-list]");
const knowledgeSearch = document.querySelector("#knowledge-search");
const knowledgeKind = document.querySelector("#knowledge-kind");
const knowledgeCount = document.querySelector("#knowledge-count");
const knowledgeRows = [...document.querySelectorAll("[data-knowledge-row]")];
const knowledgeSectionCounts = [...document.querySelectorAll("[data-knowledge-count]")];

function cardMatchesFilters(card, filters) {
  const tags = (card.dataset.tags || "").split(/\s+/).filter(Boolean);
  const matchesQuery = !filters.query || (card.dataset.search || "").includes(filters.query);
  const matchesType = !filters.type || card.dataset.type === filters.type;
  const matchesCategory = !filters.category || card.dataset.category === filters.category;
  const matchesAudience = !filters.audience || card.dataset.audience === filters.audience;
  const matchesTag = !filters.tag || tags.includes(filters.tag);
  return matchesQuery && matchesType && matchesCategory && matchesAudience && matchesTag;
}

function updateCategoryCounts() {
  for (const count of categoryCounts) {
    const category = count.dataset.categoryCount;
    const visible = resourceCards.filter((card) => card.dataset.category === category && !card.hidden).length;
    count.textContent = countMsg(count, "data-msg-count-resources-group", "{n} resources shown in this group", visible);
  }
}

function syncTagButtons(value = "") {
  for (const button of tagButtons) {
    button.setAttribute("aria-pressed", String((button.dataset.tagFilter || "") === value));
  }
}

function updateResourceFilters() {
  if (!resourceCards.length) {
    return;
  }
  const filters = {
    query: (resourceSearch?.value || "").trim().toLowerCase(),
    type: resourceType?.value || "",
    category: resourceCategory?.value || "",
    audience: resourceAudience?.value || "",
    tag: resourceTag?.value || "",
  };
  let visible = 0;

  for (const card of resourceCards) {
    const show = cardMatchesFilters(card, filters);
    card.hidden = !show;
    if (show) {
      visible += 1;
    }
  }

  if (resourceCount) {
    resourceCount.textContent = countMsg(resourceCount, "data-msg-count-resources", "{n} resources shown", visible);
  }
  syncTagButtons(filters.tag);
  updateCategoryCounts();
}

function sortRepositories() {
  if (!repositoryList || !repoSort) {
    return;
  }
  const cards = [...repositoryList.querySelectorAll("[data-repo-card]")];
  const mode = repoSort.value;
  cards.sort((a, b) => {
    if (mode === "stars") {
      return Number(b.dataset.repoStars || 0) - Number(a.dataset.repoStars || 0) || (a.dataset.repoLabel || "").localeCompare(b.dataset.repoLabel || "");
    }
    if (mode === "language") {
      return (a.dataset.repoLanguage || "").localeCompare(b.dataset.repoLanguage || "") || (a.dataset.repoLabel || "").localeCompare(b.dataset.repoLabel || "");
    }
    if (mode === "category") {
      return (a.dataset.repoCategory || "").localeCompare(b.dataset.repoCategory || "") || (a.dataset.repoLabel || "").localeCompare(b.dataset.repoLabel || "");
    }
    return (b.dataset.repoUpdated || "").localeCompare(a.dataset.repoUpdated || "") || (a.dataset.repoLabel || "").localeCompare(b.dataset.repoLabel || "");
  });
  for (const card of cards) {
    repositoryList.append(card);
  }
}

function updateKnowledgeFilters() {
  if (!knowledgeRows.length) {
    return;
  }
  const query = (knowledgeSearch?.value || "").trim().toLowerCase();
  const kind = knowledgeKind?.value || "";
  let visible = 0;

  for (const row of knowledgeRows) {
    const matchesQuery = !query || (row.dataset.knowledgeSearch || "").includes(query);
    const matchesKind = !kind || row.dataset.knowledgeKind === kind;
    const show = matchesQuery && matchesKind;
    row.hidden = !show;
    if (show) {
      visible += 1;
    }
  }

  if (knowledgeCount) {
    knowledgeCount.textContent = countMsg(knowledgeCount, "data-msg-count-rows", "{n} rows shown", visible);
  }

  for (const count of knowledgeSectionCounts) {
    const section = count.closest("section");
    const sectionRows = [...(section?.querySelectorAll("[data-knowledge-row]") || [])];
    const visibleRows = sectionRows.filter((row) => !row.hidden).length;
    const label = count.dataset.knowledgeCount || "rows";
    const sectionLabel = {
      "people-table": "people",
      "projects-table": "repositories",
      "ideas-table": "ideas",
      "ontology-table": "relationships",
      "research-table": "research links",
    }[label] || "rows";
    count.textContent = countMsg(count, "data-msg-count-rows-labeled", "{n} {label} shown", visibleRows, sectionLabel);
  }
}

resourceSearch?.addEventListener("input", updateResourceFilters);
resourceType?.addEventListener("change", updateResourceFilters);
resourceCategory?.addEventListener("change", updateResourceFilters);
resourceAudience?.addEventListener("change", updateResourceFilters);
resourceTag?.addEventListener("change", () => {
  syncTagButtons(resourceTag.value);
  updateResourceFilters();
});
for (const button of tagButtons) {
  button.addEventListener("click", () => {
    if (resourceTag) {
      resourceTag.value = button.dataset.tagFilter || "";
    }
    updateResourceFilters();
  });
}
const calendarSearch = document.querySelector("#calendar-search");
const calendarKind = document.querySelector("#calendar-kind");
const calendarCount = document.querySelector("#calendar-count");
const calendarRows = [...document.querySelectorAll("[data-calendar-row]")];

// A cutoff is the instant an event ends, in milliseconds, or the date on which an
// all-day event is over, which starts at the visitor's own midnight.
function calendarCutoffPassed(cutoff, now) {
  if (!cutoff) return false;
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0")).join("-");
  return cutoff.includes("-") && cutoff.length === 10 ? today >= cutoff : now.getTime() >= Number(cutoff);
}

function reclassifyCalendarRows() {
  if (!calendarRows.length) return;

  const upcoming = document.querySelector('[data-calendar-group="upcoming"]');
  const past = document.querySelector('[data-calendar-group="past"]');
  const upcomingList = upcoming.querySelector(".event-list");
  const pastList = past.querySelector(".event-list");
  // The snapshot orders upcoming oldest-first and the archive newest-first.
  const chronological = [...[...pastList.children].reverse(), ...upcomingList.children];
  const now = new Date(Date.now());
  const groups = { upcoming: [], past: [] };
  for (const row of chronological) {
    const cutoff = row.dataset.calendarCutoff;
    if (cutoff) {
      row.dataset.calendarKind = calendarCutoffPassed(cutoff, now) ? "past" : "upcoming";
    }
    groups[row.dataset.calendarKind].push(row);
  }
  groups.past.reverse();

  for (const [kind, group, list] of [["upcoming", upcoming, upcomingList], ["past", past, pastList]]) {
    const rows = groups[kind];
    if (rows.length !== list.children.length || rows.some((row, index) => row !== list.children[index])) {
      list.replaceChildren(...rows);
    }
    for (const label of [group.querySelector("[data-calendar-total]"), calendarKind.querySelector(`[value="${kind}"]`)]) {
      label.textContent = label.dataset.calendarTotal.replace("{n}", rows.length);
    }
    const range = group.querySelector("[data-calendar-range]");
    const first = rows[0]?.querySelector("time").textContent || "";
    const last = rows.at(-1)?.querySelector("time").textContent || "";
    range.textContent = first === last ? first : `${first} — ${last}`;
    range.hidden = !first;
  }
  const snapshot = document.querySelector("[data-calendar-snapshot]");
  if (snapshot) snapshot.hidden = true;
}

function updateCalendarFilters() {
  if (!calendarRows.length) {
    return;
  }
  const query = (calendarSearch?.value || "").trim().toLowerCase();
  const kind = calendarKind?.value || "upcoming";
  let visible = 0;

  for (const row of calendarRows) {
    const matchesQuery = !query || (row.dataset.calendarSearch || "").includes(query);
    // A non-empty query searches across every event; an empty query respects the
    // kind selector (default: upcoming) so the page opens clean, not 277 rows.
    const matchesKind = query ? true : kind === "all" || row.dataset.calendarKind === kind;
    const show = matchesQuery && matchesKind;
    row.hidden = !show;
    if (show) {
      visible += 1;
    }
  }

  // Hide a whole group (heading + list) once every row inside it is filtered out,
  // so choosing "Past" cannot leave an "upcoming events" heading over nothing.
  for (const group of document.querySelectorAll("[data-calendar-group]")) {
    const rows = [...group.querySelectorAll("[data-calendar-row]")];
    group.hidden = rows.every((row) => row.hidden);
  }

  const emptyUpcoming = document.querySelector("[data-calendar-empty]");
  if (emptyUpcoming) emptyUpcoming.hidden = Boolean(query || kind !== "upcoming" || visible);

  if (calendarCount) {
    calendarCount.textContent = countMsg(calendarCount, "data-msg-count-events", "Events shown: {n}", visible);
  }
}

repoSort?.addEventListener("change", sortRepositories);
knowledgeSearch?.addEventListener("input", updateKnowledgeFilters);
knowledgeKind?.addEventListener("change", updateKnowledgeFilters);
calendarSearch?.addEventListener("input", updateCalendarFilters);
calendarKind?.addEventListener("change", updateCalendarFilters);
updateResourceFilters();
sortRepositories();
updateKnowledgeFilters();
reclassifyCalendarRows();
updateCalendarFilters();

// Activities page — the upcoming table is built at the export date, so hide the
// rows that have ended since, and say so when none is left.
const upcomingActivityRows = [...document.querySelectorAll("[data-upcoming-cutoff]")];
if (upcomingActivityRows.length) {
  const now = new Date(Date.now());
  for (const row of upcomingActivityRows) {
    row.hidden = calendarCutoffPassed(row.dataset.upcomingCutoff, now);
  }
  const noneLeft = upcomingActivityRows.every((row) => row.hidden);
  document.querySelector("[data-upcoming-table]").hidden = noneLeft;
  document.querySelector("[data-upcoming-empty]").hidden = !noneLeft;
}

// Activities page — filter the searchable "active projects" table.
const activitiesProjectSearch = document.querySelector("#activities-project-search");
const activitiesProjectRows = [...document.querySelectorAll("[data-activity-row]")];
const activitiesProjectCount = document.querySelector("#activities-project-count");
if (activitiesProjectSearch && activitiesProjectRows.length) {
  const applyActivitiesProjectFilter = () => {
    const query = (activitiesProjectSearch.value || "").trim().toLowerCase();
    let shown = 0;
    for (const row of activitiesProjectRows) {
      const match = !query || (row.dataset.search || "").includes(query);
      row.hidden = !match;
      if (match) {
        shown += 1;
      }
    }
    if (activitiesProjectCount) {
      activitiesProjectCount.textContent = countMsg(activitiesProjectCount, "data-msg-count-projects-shown", "{n} projects shown", shown);
    }
  };
  activitiesProjectSearch.addEventListener("input", applyActivitiesProjectFilter);
  applyActivitiesProjectFilter();
}

// Projects page — the catalog is two totally separate tables, one per
// canonical affiliation (Institute-hosted, Ecosystem), each split again into
// Active and Archived & completed. Every section owns its search box, topic
// filter, per-table counts, empty states, and total; filtering one section never
// touches the other's rows or numbers.
const catalogSections = ["catalog-institute", "catalog-ecosystem"]
  .map((anchor) => ({
    anchor,
    search: document.querySelector(`#${anchor}-search`),
    topic: document.querySelector(`#${anchor}-topic`),
    total: document.querySelector(`#${anchor}-count`),
    tables: ["active", "archived"]
      .map((status) => ({
        body: document.querySelector(`#${anchor}-${status}-body`),
        wrap: document.querySelector(`#${anchor}-${status}-table`)?.closest(".table-wrap") || null,
        count: document.querySelector(`#${anchor}-${status}-count`),
        empty: document.querySelector(`#${anchor}-${status}-empty`),
      }))
      .filter((table) => table.body),
  }))
  .filter((section) => section.tables.length);
for (const section of catalogSections) {
  const pluralize = (n) => countMsg(section.total, "data-msg-count-projects", "{n} projects", n);
  const applyCatalogFilter = () => {
    const query = (section.search?.value || "").trim().toLowerCase();
    const topic = section.topic?.value || "";
    let shown = 0;
    for (const table of section.tables) {
      let tableShown = 0;
      for (const row of table.body.querySelectorAll("[data-catalog-row]")) {
        const matchesQuery = !query || (row.dataset.search || "").includes(query);
        const matchesTopic = !topic || ` ${row.dataset.topics || ""} `.includes(` ${topic} `);
        const match = matchesQuery && matchesTopic;
        row.hidden = !match;
        if (match) tableShown += 1;
      }
      shown += tableShown;
      if (table.count) table.count.textContent = pluralize(tableShown);
      if (table.empty) table.empty.hidden = tableShown !== 0;
      if (table.wrap) table.wrap.hidden = tableShown === 0;
    }
    // Only speak when a filter is actually narrowing something; at rest the
    // section's own static count already states the total, and repeating it
    // here just prints the same number twice.
    if (section.total) section.total.textContent = query || topic ? countMsg(section.total, "data-msg-count-projects-shown", "{n} projects shown", shown) : "";
  };
  section.search?.addEventListener("input", applyCatalogFilter);
  section.topic?.addEventListener("change", applyCatalogFilter);
  applyCatalogFilter();
}

// Enhance the native guide disclosures only when the directory is present.
// With scripting off, every chapter still has a normal link and description.
(function () {
  const input = document.getElementById("guide-search");
  if (!input) return;
  const tools = document.getElementById("guide-tools");
  const status = tools.querySelector("output");
  const normalize = text => text.normalize("NFKD").toLowerCase().replace(/\p{Mark}/gu, "")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ").trim();
  const groups = Array.from(document.querySelectorAll("#guide-entries details"), group => ({
    group,
    badge: group.querySelector("summary span"),
    entries: Array.from(group.querySelectorAll("li"), item => [item, normalize(item.textContent)]),
    expanded: group.open,
  }));
  let filtering = false;
  function filterGuide() {
    const query = normalize(input.value);
    const terms = query.split(" ").filter(Boolean);
    let count = 0;
    for (const view of groups) {
      if (!filtering) view.expanded = view.group.open;
      let size = 0;
      for (const [item, text] of view.entries) {
        item.hidden = !terms.every(term => text.includes(term));
        if (!item.hidden) size++;
      }
      view.badge.textContent = "(" + size + ")";
      view.group.hidden = size === 0;
      view.group.open = query ? size > 0 : view.expanded;
      count += size;
    }
    filtering = Boolean(query);
    status.textContent = count === 0 ? status.dataset.none :
      count === 1 ? status.dataset.one : status.dataset.many.replace("{n}", String(count));
  }
  tools.hidden = false;
  input.addEventListener("input", filterGuide);
  filterGuide();
})();
