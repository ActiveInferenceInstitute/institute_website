> Part of the `institute_website` documentation set — see [README.md](../README.md).
> Curated conceptual view; the authoritative per-folder contracts live in each
> folder's `AGENTS.md`. The `docs/` folder is **not** built into the site.

# Gate & Guard Reference — Institute Website

This document is a complete reference for all gates and guards enforcing the static institute website. Gates are automated verifications run before commit; guards are structural constraints that gates enforce.

---

## Quick Start: Running the Gates

The composable entry point is [`../run.sh`](../../run.sh); see
[RUN_GUIDE.md](../RUN_GUIDE.md) for arms, local runtime pins, GNN setup, deployment
separation and measurement refresh. `./run.sh` defaults to the existing fast
i18n selection. `./run.sh full` delegates to the complete `npm run check`.
The Markdown arm also checks the generated measurements and flat docs index.
Indexability controls run once in Python discovery; `check:indexability` itself
only scans the generated site.


```bash
# Verify the local toolchain and build before running the offline gate
./run.sh runtime
./run.sh build

# Run the deterministic offline gate suite declared in package.json's "check" script
./run.sh full

# Explicitly run a single gate
npm run check:links        # check_internal_links.py
npm run check:md-links     # check_markdown_links.py -- relative links in tracked *.md docs
npm run check:instituteos  # sync_instituteos_public_data.py --check
npm run check:export       # export-manifest, indexing and localized calendar tests
npm run check:design-system  # check_design_system_export.mjs
npm run check:site         # check_site_contract.py
npm run check:release      # check_release_metadata.py
npm run check:feeds        # check_feeds.py -- feed.xml/feed.json structure + sitemap target existence
npm run check:security     # check_static_security.py
npm run check:redirects    # check_redirects.py
npm run check:sources      # check_live_sources.py -- bounded network probe, separate from npm run check
npm run check:sources -- --offline  # manifest-shape validation without network access
npm run check:projects     # check_project_discoverability.py
npm run check:catalog      # check_project_catalog_coverage.mjs
npm run check:i18n         # the four test_i18n_*.mjs files (node --test)
npm run check:standalone   # check_standalone_payloads.py (CI-only sync branch)
# Separate real-browser check; CHROME_BIN must name a Chrome/Chromium executable
npm run check:browser      # calendar filters/counts in all locales + runtime-error control
./run.sh browser          # calendar, interactions, governance, newsletter and project catalog
```

---

## Gate 1: Internal Links (`check:links`)

**File:** `scripts/check_internal_links.py`

**What it enforces:**
- Every generated HTML file has resolvable local references in `href`, `src`, and `poster` attributes, including each candidate URL in a `srcset`
- No broken asset references
- All `#fragment` anchors in same-page links exist as `id` or `name` attributes in the target document
- No email address is used as a page URL in any collected reference; the address is never echoed in the failure output
- Address-shaped asset names such as `icon@2x.png`, `report@3x.pdf` or `diagram@final.svg` are density descriptors or file extensions, not addresses, and are not rejected
- Respects the deployment `baseUrl` from `site.json` and strips it before resolving paths

**How to run:**
```bash
npm run check:links
# or directly:
python3 scripts/check_internal_links.py
```

**Scope:**
- Parses all `*.html` files in the repo root (excluding `.git`, `.cache`, `node_modules`, `scripts`, `src`, `simulations`)
- Skips source files; validates only **generated HTML** at the repo root

**Failure messages:**
```
Broken local references:
- pages/learning/index.html href references missing /path/to/file.html -> missing/file.html
- pages/learning/index.html href references missing anchor #invalid-anchor -> pages/resources/index.html#invalid-anchor
- pages/learning/index.html href escapes project root: ../../../../etc/passwd
- pages/learning/index.html: email address used as a page link. Use an approved contact link or remove the link.
```

**How to fix violations:**
1. **Missing file reference:** Create the file or fix the `href`/`src` attribute in the **source** JSON or template
2. **Missing anchor:** Check the target page's HTML source (after build) and ensure the anchor `id="..."` exists in the target section
3. **Escapes project root:** Remove the reference; it's a security risk
4. **Stale generated HTML:** Rebuild with `node src/build.mjs`

**Example:**
```json
// src/content/pages/example.json
{
  "sections": [
    {
      "links": [
        { "href": "/resources/", "label": "Go to resources" }  // OK after build
      ]
    }
  ]
}
```

---

## Gate 2: InstituteOS Public Data Sync (`check:instituteos`)

**File:** `scripts/sync_instituteos_public_data.py --check`

**What it enforces:**
- Committed sanitized data in `src/content/instituteos/*.json` matches what the sync would produce from InstituteOS source
- No private keys leak into public exports: `email`, `phone`, `contacts`, `slack`, `discord`, `linkedin`, `primary_contact`, etc.
- No forbidden substrings for private workspaces, legacy source-render indexes, or retired document artifacts
- No email-address patterns in any serialized value
- Brand assets in `assets/img/instituteos/` are present and match the export

**How to run:**
```bash
npm run check:instituteos
# or directly:
python3 scripts/sync_instituteos_public_data.py --check
```

**Scope:**
- Validates 8 required JSON files (`REQUIRED_PUBLIC_JSON_FILES`):
  - `src/content/instituteos/{projects.json, ideas.json, ontology.json, entities.json, fellows.json, sab_cohorts.json, policies.json, assets.json}`
  - (`processes.json` was removed 2026-07-05 — process/workflow mechanics are backend governance detail; `communications.json` was removed 2026-07-14 — it was a dead duplicate of the producer-2 `communications_public.json`, which is the file `src/data.mjs` actually reads. See GATING.md.)
- Checks 2 allowed brand assets: `assets/img/instituteos/{ActInferServe.png, Dark_ActInfServe.png}`
- Verifies exact record counts match expected public-safe subsets

**Failure modes:**

| Failure | Cause | Fix |
|---------|-------|-----|
| `stale src/content/instituteos/entities.json` | InstituteOS source changed, committed export is outdated | Run `npm run sync:instituteos` if you have the InstituteOS registry source |
| `missing src/content/instituteos/entities.json` | Export file was deleted | Run `npm run sync:instituteos` or restore from git |
| `orphan src/content/instituteos/<file>.json is claimed by neither producer` | A public content file no producer writes — a retired slice left on disk, or a hand-written file posing as generated data | Delete it, or make a producer own it |
| `contains private field "email"` | Private key accidentally included in sync | Check the sanitize function in `sync_instituteos_public_data.py` and remove the key before re-syncing |
| `contains blocked public term "coda.io"` | A URL or text still references Coda | Strip Coda URLs and replace with `live-sources.json` references |
| `contains blocked email address` | Email leaked into a record value | Remove the email pattern and re-sync |

**Failure messages:**
```
InstituteOS public data sync check failed:
- stale src/content/instituteos/entities.json
- src/content/instituteos/projects.json failed public-safety validation: contains blocked public term "coda.io"
- missing src/content/instituteos/calendar.json (optional, ok if not synced)
```

**How to fix violations:**
1. **Stale files:** If you have the InstituteOS source (sibling `../instituteos` or `INSTITUTEOS_ROOT`), run `npm run sync:instituteos`
2. **Private field leaks:** Edit the offending JSON file to remove private data, or re-sync from a clean source
3. **Coda URLs:** Replace direct `coda.io` links with references to `live-sources.json` by `sourceId`
4. **Email patterns:** Manually remove email addresses from record values and re-save

**Public-safety rules:**
- `record_is_public_safe()` checks: all PRIVATE_KEYS, all FORBIDDEN_SUBSTRINGS, and EMAIL_RE pattern
- Single records that fail can be dropped (e.g. an organization named "Discord") via `record_is_public_safe()`
- Entire payloads are validated by `validate_public_payload()` before commit

---

## Gate 3: Design System Export (`check:design-system`)

**File:** `scripts/check_design_system_export.mjs`

**What it enforces:**
- `assets/css/styles.css` token fallbacks stay aligned with the canonical design-system values
- When the design-system source is present (a sibling `library/design-system`
  checkout, or wherever `INSTITUTEOS_DS_ROOT` points), `assets/css/instituteos-ds.css`
  is a fresh byte-for-byte export
- Font file list and bytes match the canonical export

**How to run:**
```bash
npm run check:design-system
# or directly:
node scripts/check_design_system_export.mjs
```

**Scope:**
- Reads `assets/css/styles.css` for `var(--ds-x, <fallback>)` declarations
- Compares fallback values against the canonical dark-mode `:root` tokens from:
  - The design-system source's `src/styles/tokens.css` (if present via
    `INSTITUTEOS_DS_ROOT` or the default sibling checkout)
  - Or `assets/css/instituteos-ds.css` itself (standalone checkout)
- Byte-compares font files in `assets/css/fonts/`

**Failure modes:**

| Failure | Cause | Fix |
|---------|-------|-----|
| `Website design-system CSS is stale` | CSS export in the committed file is outdated | Re-export from the design-system source (`npm run export:website`) and copy the result to `assets/css/instituteos-ds.css`; point `INSTITUTEOS_DS_ROOT` at the source so `check:design-system` can verify freshness |
| `styles.css fallback for --ds-red is not aligned with the design-system value` | Fallback was edited without updating the canonical token | Edit `assets/css/styles.css` `:root` to match the canonical value |
| `Website design-system font is stale` | Font binary has been updated upstream but not synced | Copy fresh fonts from the design-system source's `src/styles/fonts/*.woff2` to `assets/css/fonts/` |
| `Website design-system font list differs from export` | Font filenames have changed | Sync font filenames from the design-system source |

**Failure messages:**
```
- Website design-system CSS is stale: /path/to/assets/css/instituteos-ds.css
- styles.css fallback for --ds-text is not aligned with the design-system value
- Website design-system font is stale: /path/to/assets/css/fonts/Fraunces-Bold.woff2
```

**How to fix violations:**
1. **Stale CSS export:** Re-export from the design-system source and copy the
   result to `assets/css/instituteos-ds.css` (set `INSTITUTEOS_DS_ROOT` to the
   source so `check:design-system` re-verifies the freshness byte-compare)
2. **Fallback mismatch:** Edit `assets/css/styles.css` and update the `:root` block to match the canonical value printed in the error
3. **Stale fonts:** Copy all `.woff2` files from the design-system source's
   `src/styles/fonts/` to `assets/css/fonts/`

**Key insight:**
- The design-system gate ensures the "degraded" state (fallbacks without instituteos-ds.css loaded) still looks correct
- Never edit fallbacks without checking the canonical token first
- Token names like `--ds-font-body`, `--ds-motion`, `--ds-ease` are formatting-sensitive and validated by byte-compare, not value-comparison

---

## Gate 4: Site Contract (`check:site`)

**File:** `scripts/check_site_contract.py`

**What it enforces:**
This is the **largest and most complex gate**. It validates the entire content model, structure, canonical URLs, external links, and design system integration.

### 4a. Versioning

**Enforces:**
- `version.json` `site_version` equals `package.json` `version`
- `version.json` `pages` count matches the number of `<loc>` entries in `sitemap.xml`
- `version.json` `source_fingerprint` matches `data/export-manifest.json` `source_fingerprint`
  (only compared when both fields exist) — a committed source edit without a rebuild is a stale build

**Failure messages:**
```
- version.json site_version "2.5.0" does not match package.json version "2.6.0"
- version.json pages "42" does not match sitemap route count "43"
- version.json source_fingerprint 'df537d1eb072' does not match data/export-manifest.json source_fingerprint 'aabbccddeeff' — stale build: re-run node src/build.mjs after the export changed
```

**Fix:**
- Run `node src/build.mjs` to regenerate `version.json`
- Increment `package.json` version if you changed the site structure
- Never hand-edit `version.json`

### 4b. Content Model

**Enforces:**
- `navigation.json` must define grouped dropdown navigation with `items` in each group
- Required navigation destination slugs exist: `directory`, `resources`, `projects`, `get-involved`, `instituteos`
- `live-sources.json` has no duplicate IDs
- All 23 required source IDs are present and marked `ok: true`:
  - `ecosystem`, `official-activeinference-org`, `official-activities-shortlink`, `official-intern`, `official-measure`, `official-projects-shortlink`, `official-symposium-shortlink`, `official-textbook-group-shortlink`, `official-volunteer`, `shortlink-2025`, `shortlink-fellows`, `shortlink-mentorship`, `shortlink-obsidian`, `shortlink-ontology`, `shortlink-prepare`, `shortlink-rxinfer`, `shortlink-strategy`, `shortlink-wave-hypothesis`, `shortlink-welcome`, `start-docs`, `symposium-2026-register`, `video`, `weekly`
- No blocked governance source IDs: `official-board`, `official-officers`, `official-scientific-advisory-board`, `shortlink-bod`, `shortlink-sab`
- No `"category": "Governance"` in `live-sources.json`
- No direct `coda.io` URLs in `live-sources.json` public `url` field
- `resources.json`, `official-pages.json`, `repositories.json` have valid record shapes:
  - Required fields: `sourceId`, `type`, `category`, `audience`, `tags`, `summary`, `relatedSlugs`, `priority`, `promoted`
  - No `governance` category or audience exposed
- Exactly N repositories in `repositories.json`, where N is the live count asserted in `check_site_contract.py` (currently 35 -- this drifts with `.gitmodules`, so treat the script as the source of truth rather than this doc)
- At least 10 promoted official shortlinks in `official-pages.json`
- `audience-pathways.json` defines exactly 6 required pathways: `newcomer`, `learner`, `researcher`, `developer`, `contributor`, `partner-supporter`
  - Each pathway has non-empty `primaryHref` and `links`
- Every curated page in `src/content/pages/*.json` has non-empty:
  - `audience`, `resourceGroups`, `primaryActions`, `relatedSlugs`, `externalSourceIds`
- Resources/official-pages/repositories entries reference only live source IDs that exist and are reachable (`ok: true`)
- All `externalSourceIds` in page JSON reference valid live sources

**Failure messages:**
```
Site contract check failed:
- live-sources.json missing required official sources: ['shortlink-strategy', 'shortlink-welcome']
- live-sources.json contains duplicate ids: ['ecosystem']
- required source shortlink-strategy is not promoted as reachable
- live-sources.json public url may not point directly to Coda: ecosystem
- repositories.json expected 35 public repositories, found 33
- get-involved: missing required public content field primaryActions
- official-pages.json expected at least 10 promoted non-governance official shortlinks, found 9
- audience-pathways.json expected ['contributor', 'developer', 'learner', 'newcomer', 'partner-supporter', 'researcher'], found ['contributor', 'developer', 'learner']
```

**Fix:**
- Add missing required sources to `live-sources.json` with `ok: true`
- Remove duplicate source IDs (rename one)
- Remove or unmark blocked governance source IDs
- Replace direct `coda.io` URLs with shortlinks in `live-sources.json`
- Ensure `repositories.json` has exactly as many entries as `check_site_contract.py` expects (currently 35)
- Add required fields to page JSON files
- Re-run `npm run check:sources` to update live-source reachability

### 4c. Curated Pages

**Enforces:**
- Each page renders sections with IDs: `next-actions`, `key-surfaces`, `resources`, `official-pages`, `repositories`, `related-pages`
- Each page includes an "On this page" guide with links to those sections
- `next-actions` section contains at least one external verified action (regex `href="https?://`)
- `next-actions` links to both `resources` and `directory` pages
- `related-pages` section contains at least one link to another curated page
- `resources` section contains at least one external verified link
- `official-pages` and `repositories` sections render resource cards
- Every external anchor on a page is either:
  - In `live-sources.json` with `ok: true`, or
  - On a vetted host: `youtube.com`, `youtu.be`, `activeinference.institute`, `github.com`, `zoom.us`, `meet.google.com`, `twitch.tv`, `odysee.com`, `substack.com`, `doi.org`, `zenodo.org`, `arxiv.org`, `mdpi.com`, `readthedocs.io`, `ollama.com`, `future.com`, `beren.io`

**Failure messages:**
```
- learning: missing section ids {'key-surfaces', 'related-pages'}
- learning: missing page-local guide label
- learning: best next actions must link to resources and directory
- learning: best next actions lacks a verified external action
- learning: related-pages section lacks a related internal page link
- learning: resources section lacks an external verified link
- learning: official-pages section does not render resource cards
- learning: external anchor is not represented in live-sources.json: https://example.org/whitepaper
```

**Fix:**
- Rebuild with `node src/build.mjs` (sections are generated)
- Check the page JSON structure in `src/content/pages/`
- Add missing `primaryActions` with verified external links via `sourceId`
- Ensure pages reference live sources by `sourceId` (not raw `href`)
- Run `npm run check:sources` to ensure referenced sources are marked `ok: true`

### 4d. Resource Directory, Knowledge, and Directory Pages

**Enforces:**
- `resources/index.html` renders:
  - All required view IDs: `resource-views`, `featured`, `official-pages`, `official-shortlinks`, `repositories-view`, `learning-research`, `participation-view`, `full-directory`
  - All required filter IDs: `resource-search`, `resource-type`, `resource-category`, `resource-audience`, `resource-tag`, `resource-count`
  - Resource cards with data attributes: `data-type`, `data-category`, `data-audience`, `data-tags`, `data-search`
  - Popular tag chip filters with `data-tag-filter`
  - Repository sorting attributes: `data-repository-list`, `data-repo-card`
  - All categories as anchors (for deep links)
  - All promoted official pages and repositories as links
- `knowledge/index.html` renders:
  - 5 table section IDs: `projects-table`, `ideas-table`, `ontology-table`, `programs-table`, `citations-table`
  - Filter IDs: `knowledge-search`, `knowledge-kind`, `knowledge-count`
  - Proper table structure: `<caption>`, `<thead>`, `scope="row"`
  - Data attributes: `data-knowledge-row`, `data-knowledge-kind`, `data-knowledge-search`
  - Row anchors matching records from InstituteOS data (e.g., `person-{id}`, `project-{id}`)
  - Signpost links to resources, directory, projects, and learning pages
- `directory/index.html` includes:
  - All required section IDs: `site-pages`, `resource-groups`, `official-pages`, `official-shortlinks`, `repositories`, `verified-links`, `open-source-map`
  - Links to all curated pages by slug
  - Links to all page sections by anchor
  - All promoted official pages and repositories
  - All Open Source Map row links (people, projects, ideas, edges)
- Every generated page (except directory itself) links to both `directory/` and `knowledge/` using caller-relative clean URLs

**Failure messages:**
```
- resources.html missing resource view ids ['featured', 'full-directory']
- resources.html missing filter ids ['resource-tag']
- knowledge.html missing table section ids ['research-table']
- knowledge.html row counts {'people': 8, 'projects': 12} do not match sanitized registries {'people': 8, 'projects': 14}
- knowledge.html missing row anchor #project-cerebrum
- directory.html missing page learning
- pages/learning/index.html does not link to directory
- pages/learning/index.html does not link to knowledge
```

**Fix:**
- Rebuild with `node src/build.mjs` (renders are generated)
- Update `src/content/pages/institute/resources.json` or knowledge page source if custom structure is needed
- Ensure InstituteOS sync has the latest data (`npm run sync:instituteos`)
- Check that `relatedSlugs` in curated pages are set correctly

### 4e. InstituteOS Public Interface

**Enforces:**
- `instituteos/index.html` exists and renders:
  - Section IDs: `source-ownership`, `export-boundary`, `best-public-interfaces`, `release-checks`, `public-export-gate`, `export-snapshot`
  - Export manifest totals: artifact count and record count displayed
  - Gate version displayed
  - Source fingerprint displayed
  - All artifacts and paths from `data/export-manifest.json` listed
- `data/export-manifest.json` includes:
  - `gate_version` field
  - `source_fingerprint` field
  - `generated_at` timestamp
  - `files[]` array with `name`, `output_path`, `record_count`
- `index.html` (home page) surfaces the public interface:
  - `id="public-interface"` section
  - Links to `instituteos/#export-snapshot` and `instituteos/#public-export-gate`
  - Open Source Map row count (`{people + projects + ideas + ontology}`)
  - Artifact count

**Failure messages:**
```
- instituteos/index.html is missing
- data/export-manifest.json missing gate_version
- instituteos/index.html missing interface ids ['export-snapshot']
- instituteos/index.html does not surface export gate version
- instituteos/index.html missing manifest artifact name projects.json
- index.html missing InstituteOS interface homepage snippet 'href="../instituteos#export-snapshot"'
```

**Fix:**
- Run `node src/build.mjs` to regenerate pages
- Ensure `src/content/pages/institute/instituteos.json` exists
- Populate `data/export-manifest.json` with gate metadata and file listings

### 4f. Design System & Canonical URLs

**Enforces:**
- Every generated page has both CSS links in order:
  1. `assets/css/instituteos-ds.css` (design system)
  2. `assets/css/styles.css` (website overrides)
- Every CSS variable alias in `styles.css` `:root` maps to design-system names:
  - `--ink` → `--ds-text`
  - `--muted` → `--ds-text-muted`
  - `--paper` → `--ds-bg`
  - `--surface` → `--ds-surface`
  - `--surface-strong` → `--ds-surface-2`
  - `--line` → `--ds-glass-border`
  - `--red` → `--ds-red`
  - `--shadow` → `--ds-shadow`
  - `--radius` → `--ds-radius-sm`
- Every page's `<link rel=canonical>` and `og:url` start with the canonical `CANONICAL_BASE` from `site.json`
- `robots.txt` points to the canonical sitemap: `Sitemap: {CANONICAL_BASE}sitemap.xml`
- `sitemap.xml` includes canonical URLs for:
  - Root: `{CANONICAL_BASE}`
  - Core pages: `directory/`, `knowledge/`, `search/`, `sitemap/`
  - No obsolete entries: `source.html`, `assets/source`, `atlas`
- `sitemap.xml` includes `<changefreq>` hints
- Every routed page exists in every non-default locale subtree (`/<locale>/…`,
  locales from `src/i18n/locales.json`) — a stale partial locale tree fails

**Failure messages:**
```
- assets/css/styles.css does not alias --ink to var(--ds-text)
- pages/learning/index.html missing required CSS links ['assets/css/instituteos-ds.css', 'assets/css/styles.css']
- pages/learning/index.html must link instituteos-ds.css before styles.css
- index.html has invalid canonical URL ['https://old-domain.com/']
- index.html has invalid og:url ['']
- robots.txt does not point at the canonical sitemap URL
- sitemap.xml does not include the canonical root URL
- sitemap.xml contains obsolete entry source.html
- locale subtrees are missing generated pages: ['es/about/index.html', 'ru/projects/learning/index.html']
```

**Fix:**
- Run `node src/build.mjs` (sets canonical URLs)
- Edit `src/content/site.json` `baseUrl` if deploying to a new domain
- Update `assets/css/styles.css` to add missing CSS aliases
- Ensure `robots.txt` and `sitemap.xml` are regenerated by the build

### 4g. Hygiene & Safety

**Enforces:**
- No obsolete public artifacts remain on disk:
  - Legacy source-render paths, source-image patterns, and deprecated extractor scripts
- No stale theme tokens from prior designs:
  - Legacy host references, hardcoded brand colors, and pre-design-system CSS variable names
- No obsolete text in public files:
  - Legacy source-render labels, deprecated generated-page registry names, and old page-count wording
- No direct `coda.io` URLs in:
  - Generated HTML files
  - `assets/css/styles.css`
  - `assets/js/site.js`
  - `robots.txt`, `sitemap.xml`
  - `README.md`, `AGENTS.md`
- No hardcoded external URLs in `src/build.mjs` (except allowed schema/feed URLs)
- `site.json` `sourcePdf` field removed (obsolete)
- No `Governance` category or blocked governance sources in registries

**Failure messages:**
```
- obsolete public artifact remains: atlas
- obsolete public source-render image remains
- assets/css/styles.css contains a stale legacy theme value
- about/index.html contains visible Coda/workspace wording
- src/build.mjs hardcodes external URLs instead of live-sources.json: ['https://example.org/x']
- site.json still contains the obsolete sourcePdf field
```

**Fix:**
- Delete obsolete files (they're dead code)
- Search and replace old hex colors and theme variables in CSS
- Replace direct Coda URLs with shortlinks in `live-sources.json`
- Move all external URLs to `live-sources.json` and reference by `sourceId`
- Remove the `sourcePdf` field from `site.json`

### 4h. Navigation

**Enforces:**
- Every generated page has dropdown navigation buttons:
  - `class="nav-menu-button"` present
  - `aria-expanded` and `data-nav-toggle` attributes for disclosure behavior

**Failure messages:**
```
- pages/learning/index.html lacks dropdown navigation buttons
- pages/learning/index.html lacks accessible navigation disclosure attributes
```

**Fix:**
- Rebuild with `node src/build.mjs` (navigation is rendered)

### 4i. i18n Catalog Integrity

**Enforces:**
- Every non-default locale catalog `src/content/i18n/<code>.json` (codes from
  `src/i18n/locales.json`, currently 11) parses as valid JSON and carries at
  least one entry
- The build's `catalogFor()` deliberately swallows a corrupted catalog
  (`catch { catalog = {} }`) so the build keeps rendering instead of throwing —
  the cost is that a corrupted locale silently renders English. The build cannot
  be the detection point, so this arm is.

**Failure messages:**
```
- src/content/i18n/de.json is not valid JSON: Expecting value: line 1 column 1 (char 0)
- src/content/i18n/ru.json has no translation entries
```

**Fix:**
- Restore the catalog from git (`git checkout -- src/content/i18n/<code>.json`)
  or re-translate it with `npm run i18n:translate -- --locale <code>`

---

## Gate 5: Static Security (`check:security`)

**File:** `scripts/check_static_security.py`

**What it enforces:**
The strict **Content Security Policy (CSP)** and static-asset safety contract. All external interactions go through explicitly vetted channels.

### 5a. Content Security Policy (CSP) Meta Tag

**Enforces:**
- Every page has a CSP meta tag: `<meta http-equiv="Content-Security-Policy" content="...">`
- CSP includes all required directives:
  - `default-src 'self'` — default to same-origin, block everything else
  - `script-src 'self'` — only same-origin scripts
  - `style-src 'self'` — only same-origin stylesheets
  - `img-src 'self' data:` — images from same-origin or data URLs (for inline icons)
  - `font-src 'self'` — fonts from same-origin only
  - `connect-src 'none'` — no network requests (fetch, XMLHttpRequest, WebSocket)
  - `object-src 'none'` — no `<embed>`, `<object>`, `<applet>`
  - `base-uri 'self'` — `<base href>` only to same-origin
  - `form-action 'none'` — no form submissions
  - `upgrade-insecure-requests` — auto-upgrade `http://` to `https://`
- `frame-src https://www.youtube-nocookie.com` appears on the pages that hold the video player, and on no others
- Only the English `/learning/` page can carry the Google Ads policy. It does so only with both identifiers configured. All translations and `/signup/` retain their normal policies.

**Exercise completion** uses the three questions under `/learning/#how-to-start`.
A wrong answer gives a hint. A visitor may retry or finish without allowing measurement.
The script waits for a single supported ad click parameter on the canonical page,
an explicit opt-in, and three correct answers before requesting a Google tag.
Global Privacy Control overrides consent. No answers, outbound clicks, page visits,
URL fragments, group requests or newsletter starts count as completions.
The browser checks the interaction locally. Only Google Ads can validate attribution.
Use a manual event set to count once per click and keep enhanced conversions off.

To enable reporting, copy both public identifiers from that action's event snippet
into `src/content/ad-measurement.json`. To disable reporting, clear both values.
For either change, extract strings, check locale coverage, rebuild, run the full
and browser gates and verify the deployed policy. The exercise remains usable
when reporting is off. Test with `node --test scripts/test_ad_measurement.mjs`,
which intercepts tag requests locally without sending an event to Google.

**Failure messages:**
```
- index.html: missing Content-Security-Policy meta tag
- pages/learning/index.html: CSP missing directives ['connect-src', 'form-action']
```

**Fix:**
- Add the meta tag to the page template in `src/render/layout.mjs`
- Ensure `src/render/security.mjs` exports the correct CSP string
- Rebuild with `node src/build.mjs`

### 5b. Referrer Policy

**Enforces:**
- Every page has a referrer policy meta tag: `<meta name="referrer" content="strict-origin-when-cross-origin">`
- This prevents leaked URLs in the Referer header on cross-origin navigation

**Failure messages:**
```
- pages/learning/index.html: missing strict referrer policy
```

**Fix:**
- Add to page template in `src/render/layout.mjs`

### 5c. Disallowed Tags

**Enforces:**
- No `<form>` tags (CSP forbids `form-action`)
- No `<iframe>` tags, except one sandboxed `youtube-nocookie.com` player on a `video/<id>/` page
- No `<object>` or `<embed>` tags (CSP forbids object-src)
- No inline event handlers (`onclick=`, `onmouseover=`, etc.)

**Failure messages:**
```
- learning/index.html: a frame is allowed only once, on a video detail page
- pages/learning/index.html: inline event handler attribute onclick
```

**Fix:**
- Remove the tag from the HTML (never in generated files — fix the source JSON or template)
- Replace inline handlers with `data-*` attributes + external JS

### 5d. Scripts & Assets

**Enforces:**
- No inline `<script>` content (CSP forbids it)
  - Exception: JSON-LD `<script type="application/ld+json">` (not executable, allowed for schema.org data)
- No external scripts (`<script src="https://...">`; must be same-origin)
- No external stylesheets (`<link rel=stylesheet href="https://...">`; must be same-origin)
- No external images (`<img src="https://..."`; must be same-origin or `data:`)
  - Exception: `assets/img/instituteos/` brand images (pre-approved whitelist)
- Every image must have `alt` text
- No InstituteOS images outside the approved set: `ActInferServe.png`, `Dark_ActInfServe.png`

**Failure messages:**
```
- pages/learning/index.html: inline script content is not allowed
- pages/learning/index.html: external script is not allowed: https://cdn.example.org/lib.js
- pages/learning/index.html: external stylesheet is not allowed: https://fonts.googleapis.com/css
- pages/learning/index.html: external image is not allowed: https://example.org/logo.png
- pages/learning/index.html: image missing alt text: assets/img/diagram.png
- pages/learning/index.html: InstituteOS image is not an approved brand asset: assets/img/instituteos/custom-logo.png
```

**Fix:**
- Move inline scripts to external files in `assets/js/`
- Load fonts from `assets/css/fonts/` (managed by design-system)
- Use local or data URLs only for images
- Add `alt` attributes to all `<img>` tags
- Restrict InstituteOS images to the approved whitelist

### 5e. External Anchors (Links)

**Enforces:**
- Every external HTTP(S) link must be **backed**:
  - Exact match (or `/`-trimmed/suffixed variants) in `live-sources.json` with `ok: true`, OR
  - Host on the public vetted allowlist:
    - `youtube.com`, `youtu.be`, `activeinference.institute`, `github.com`, `zoom.us`, `meet.google.com`, `twitch.tv`, `odysee.com`, `substack.com`, `doi.org`, `zenodo.org`, `arxiv.org`, `mdpi.com`, `readthedocs.io`, `ollama.com`, `future.com`, `beren.io`
- No direct `coda.io` links (banned outright)
- Every external anchor must have `target="_blank"` (open in new tab)
- Every external anchor must have `rel="noopener noreferrer"` (prevent tab hijacking)
- Local and `mailto:` links are exempt

**Failure messages:**
```
- pages/learning/index.html: external anchor is not backed by live-sources.json or a vetted host: https://example.org/paper
- pages/learning/index.html: direct Coda anchor is not allowed: https://coda.io/d/abc123
- pages/learning/index.html: external anchor missing target=_blank: https://github.com/example
- pages/learning/index.html: external anchor missing noopener noreferrer: https://github.com/example
```

**Fix:**
- Register the URL in `live-sources.json` with `ok: true` (then run `npm run check:sources` to verify)
- Reference it from page JSON by `sourceId`, not raw `href`
- Or use the vetted host list for data-driven links (YouTube, GitHub, etc.)
- Renderer adds `target="_blank" rel="noopener noreferrer"` automatically for registered sources

---

## Live Sources & External Links: The Full Workflow

**File:** `src/content/live-sources.json`

External links are **not** raw `href` values. They're registered once in a manifest, then referenced by `sourceId`.

### Why This Matters

1. **Security gate** checks that anchors are "backed" — they must exist in `live-sources.json` or be on a vetted host
2. **Reachability gate** (`npm run check:sources`) verifies they still resolve
3. **Stale-link protection** — if a source is marked `ok: false` (dead), the renderer drops it silently instead of shipping a broken link

### Adding a New External Link

1. Add an entry to `src/content/live-sources.json`:
   ```json
   {
     "id": "learning-guide",
     "label": "Learning guide",
     "category": "Learning",
     "url": "https://example.org/guide",
     "sourceBasis": "Public guide verified on example.org",
     "statusCode": 200,
     "ok": true,
     "checkedAt": "2026-06-28T00:00:00Z"
   }
   ```

2. Reference it from a page in `src/content/pages/`:
   ```json
   {
     "externalSourceIds": ["learning-guide"],
     "sections": [
       {
         "links": [{ "sourceId": "learning-guide", "label": "Read the guide" }]
       }
     ]
   }
   ```

3. Run the gates:
   ```bash
   node src/build.mjs
   npm run check:sources  # verify reachability (network)
   npm run check         # verify it's registered
   ```

### The `%40` Encoding Caveat

Google Calendar URLs and other resources with `@` characters are `%40`-encoded in the rendered HTML. Store the **`%40`-encoded** form in `url` so it matches the gate check:
```json
{
  "url": "https://calendar.google.com/calendar/...%40group.calendar.google.com"
}
```

---

## Gate 6: Project Discoverability (`check:projects`)

**File:** `scripts/check_project_discoverability.py`

**What it enforces:**
- Every backend project in `data/projects.json` (the InstituteOS export) with a `website_slug` set actually has a matching page under `src/content/pages/projects/` (matched by the page's own `slug` field, not its filename).
- Every backend project *without* a `website_slug` is on the script's `NO_PAGE_EXPECTED` allowlist, with a one-line reason in the script's comment — otherwise the gate fails with a note (not a hard error for that project alone) pointing at it.
- The allowlist itself doesn't reference a project id that no longer exists in `data/projects.json`.

**Why it exists:** `website_slug` is the only link between the two independently-edited surfaces (backend registry export vs. hand-authored website pages), and `src/pages/projects.mjs`'s related-projects cross-linking filters strictly on a truthy `website_slug` — so a project can have a fully working, published page and still be invisible to that feature if `website_slug` was never set. This exact drift happened to 6 projects before this gate existed.

**To fix a failure:**
1. Missing/wrong `website_slug` on a real project: set `library/registries/projects.json`'s `website_slug` field for that project id to match the page's `slug` (convention: `project-<id>`, but not required — some pages use a shorter slug), then re-run `instituteos export-website --only projects` from the InstituteOS root to regenerate `data/projects.json`.
2. New backend project that's legitimately data-only (no page needed): add its id to `NO_PAGE_EXPECTED` in `check_project_discoverability.py` with a reason.
3. New backend project that *should* get a page: author `src/content/pages/projects/project-<slug>.json` (see `docs/authoring/CONTENT_AUTHORING.md`), then set `website_slug` per (1).

---

## Gate 7: Project Catalog Coverage (`check:catalog`)

**File:** `scripts/check_project_catalog_coverage.mjs`

**What it enforces:**
- Each locale in `src/i18n/locales.json` has a built project index. The default locale uses `projects/index.html` and the others use `<code>/projects/index.html`.
- Every public project page with a `website_slug` in `data/projects.json` has an `href="<slug>/"` link in a built `data-catalog-row` for each locale. The slug is the value without its `project-` prefix.

**Why it exists:** before the project catalog section existed, `/projects/index.html` only linked 21 of 61 public project pages -- the rest were hand-curated into narrative "sections" one at a time, reachable only via `/directory/` or another project's related-projects panel. This gate makes that class of silent regression fail CI.

**How to run:**
```bash
npm run build          # regenerate every locale's project index
npm run check:catalog
# or directly:
node scripts/check_project_catalog_coverage.mjs
```

If an index is missing, rebuild the site. For a reported slug, restore its
catalog row link in the affected locale, rebuild, and run the gate again.
Gate 6 (`check:projects`) verifies that each destination page exists.

## Gate 8: Translation Pipeline Helpers (`check:i18n`)

**Files:** `scripts/test_i18n_translate.mjs`, `scripts/test_i18n_terminology.mjs`, `scripts/test_i18n_catalog_review.mjs` and `scripts/test_i18n_extraction.mjs` (run with `node --test`, no dependencies)

**What it enforces:**
- Protected terms (`KEEP_VERBATIM`) round-trip through masking unchanged, and the longest term
  masks before its own substring, so "Active Inference Institute" cannot decay into
  "{K0} Institute".
- The degeneration guard rejects empty output, output more than 3x the source length, and output
  built from a short repeated substring, while letting ordinary translations (including short
  labels that legitimately grow) through.
- `cleanTranslation()` strips prompt echo, wrapping delimiters, and any hallucinated continuation
  after the first line break.
- The terminology-QA classification rules (`scripts/i18n_check_terminology.mjs`): recognized
  per-locale renderings pass, lost/garbled concept terms flag as `omitted`, English fallbacks
  (value equals key) and brand-term renderings classify per the `KEEP_VERBATIM`-derived glossary.
- `src/content/i18n/_strings.json` lists exactly the strings the site renders. The check renders
  the English pages with `I18N_EXTRACT=check`, compares the strings with the committed list and
  writes no files. Every listed string also needs an entry in every language catalog, or a place in
  `src/content/i18n/_english_fallback.json`, which lists strings held in English until a speaker
  reviews a translation.
- A translation cannot be a placeholder identifier such as `surprise_over_value` when its source
  text has no underscores. `looksLikeIdentifier()` flags a value that is one run of words joined
  by underscores or contains a run of four or more.
- No catalog entry can carry leftover prompt pieces. `translationDefects()` flags an underscore
  that English does not have, the literal word `title`, a bare `n`, `count`, `date` or `name` inside
  non-Latin text, and placeholders or braces that differ from English. Code, handles and names keep
  the underscores they have in English. This checks structure, not language quality.

**Why it exists:** these helpers decide what reaches a public page in ten languages, and each one
exists because a small local model failed in a specific way — gemma3:4b rendered "Research Fellows"
as "Forschungsprofessoren", and qwen2.5:3b emitted several hundred characters of a repeated syllable
for one Japanese string. Both are well-formed text, so nothing downstream would have rejected them,
and neither is easy to spot in a diff of 3,400 strings. The gate runs no model and touches no
network: it pins the pure logic only.

**How to run:**
```bash
npm run check:i18n
# or directly:
node --test scripts/test_i18n_*.mjs
```

**If the string list is out of date:** run `npm run i18n:extract`, add the new strings to every
language catalog (repeat the English text where no reliable translation is available), then rebuild.

**To fix another failure:** a change to `KEEP_VERBATIM`, the masking functions, or the degeneration
thresholds broke one of the pinned behaviours. Re-read the failing assertion before loosening a
threshold — the bounds exist to keep corrupt output off public pages, not to be tuned until they
pass.

**Accepted residual threshold (owner decision, 2026-09-25):** the sweep reports 573 residual
`omitted`/`verbatim-missing` findings across the 11 committed catalogs, down from 4,959. Three
model passes (OpenRouter `google/gemini-2.5-flash` x2, `~z-ai/glm-flash-latest`) reached a
plateau: each remaining entry's re-translated candidates failed the `entryPasses` glossary/degeneracy
gate twice per model. The threshold is accepted — `check:i18n` does not run the sweep, so CI stays
green; future catalog passes should fix these opportunistically rather than force re-translation.

---

## Gate 9: Standalone Payload Check (`check:standalone`)

**File:** `scripts/check_standalone_payloads.py`

**What it enforces:** that the CI-only branch of `sync_instituteos_public_data.py --check`
actually runs. That checker has two branches: with the private InstituteOS registries present
(every local checkout) it regenerates each payload and compares bytes; without them — the CI
situation, where this repo is checked out standalone — it falls back to
`check_committed_public_payloads()` and validates the committed files in place. This gate copies
the committed public tree into a temp directory with no InstituteOS root above it and runs the
checker there.

**Why it exists:** the fallback is unreachable from a normal local run, so a defect inside it
survives a completely clean `npm run check` and fails only in CI. Retiring the calendar slice from
the sync left a dangling `OPTIONAL_PUBLIC_JSON_FILES` reference in that branch; local checks were
green and CI died with a `NameError`. Any code touching the sync's file lists must keep both
branches consistent, and this gate is what notices when it does not.

**How to run:**
```bash
npm run check:standalone
# or directly:
python3 scripts/check_standalone_payloads.py
```

**To fix a failure:** the reported traceback comes from the standalone branch. Do not "fix" it by
reaching for the registries — the whole point is that they are absent. Make the fallback consistent
with whatever changed in the sync's payload or required-file lists.

---

---

## Gate 10: Feeds & Output Targets (`check:feeds`)

**File:** `scripts/check_feeds.py`

**What it enforces:** the machine-readable outputs that no other gate fully
gates:

- `feed.xml` (RSS 2.0) is XML-parsed (`xml.etree`) and must carry the structure
  the writer in `src/feeds.mjs` emits: channel `title`/`link`/`description`/`language`,
  and per-item `title`/`link`/`guid`/`pubDate`. `pubDate` values must match the
  RFC-822 shape the build emits (`Date.prototype.toUTCString()`, e.g.
  `Mon, 31 Aug 2026 00:00:00 GMT`) and parse as dates.
- `feed.json` (JSON Feed 1.1) is `json.loads`-ed and must carry the emitted
  fields: `version`/`title`/`home_page_url`/`feed_url`/`description`/`language`
  at the top level and `id`/`title`/`content_text`/`date_published`/`url`/`tags`
  per item. `date_published` must match the ISO-8601 shape the build emits
  (`Date.prototype.toISOString()`, e.g. `2026-08-31T00:00:00.000Z`) and parse.
- RSS guids and JSON Feed ids must be unique across their items.
- Every `<link>`/`url` target in both feeds must resolve to an existing
  generated file **and** to a real `id`/`name` anchor when it carries a
  `#fragment` — this covers the knowledge-page
  `/knowledge/#publication-<id>` entries and the `/newsletter/<route>/` issue
  pages. Resolution mirrors `check_internal_links.py` (canonical base from
  `site.json`, trailing slash → `index.html`).
- `sitemap.xml` target existence: the `<loc>` set-equality against the routed
  page set stays in `check_site_contract.py` (Gate 4f); this gate adds the
  other half — every `<loc>` and every `<xhtml:link rel="alternate">`
  hreflang href must resolve to an existing generated file.

**Why it exists:** `feed.xml`/`feed.json` previously had zero format gating — a
malformed item, a non-`toUTCString()` date, a duplicated guid, or a feed link
pointing at a page/anchor that no longer exists all shipped silently. The
knowledge-page anchors and per-locale newsletter pages are exactly the targets
that drift when content moves.

**How to run:**
```bash
npm run check:feeds
# or directly:
python3 scripts/check_feeds.py
```

**Failure messages:**
```
- feed.xml item #7 is missing required <guid>
- feed.xml item #3 repeats guid 'https://activeinference.institute/newsletter/2026-june/'
- feed.json item #12 date_published '31/08/2026' is not the ISO-8601 shape the build emits (e.g. '2026-08-31T00:00:00.000Z')
- feed.json item #5 link 'https://activeinference.institute/knowledge/#publication-missing' references missing anchor knowledge/index.html#publication-missing
- sitemap.xml <loc> 'https://activeinference.institute/removed-page/' references missing output removed-page/index.html
- sitemap.xml hreflang 'es' href '.../es/removed-page/' references missing output es/removed-page/index.html
```

**Fix:**
- Fix the source data (`src/content/instituteos/communications_public.json`,
  `newsletter.json`) or the writer (`src/feeds.mjs`), then rebuild
- If a feed link's target page/anchor legitimately moved, rebuild — the feeds
  are regenerated from the routed page set, so a stale feed is a build staleness
  signal, never something to hand-edit

---

---

## Additional Offline Gates

`check:md-links` runs `scripts/check_markdown_links.py` over tracked Markdown,
including agent guides. It rejects relative targets that do not exist and leaves
external URLs to separate network verification.

The standalone `check:export` runs the Python indexing cases followed by
`check:export:node`. In the full gate, `check:source-controls` discovers those
Python cases and `check:export:node` runs the JavaScript suite once.
Real temporary files exercise manifest hashes,
inventories, public-data safety, redirects, internal links, domain configuration,
sitemap dates and indexing policy. The suite also checks UTC ICS stamps and the
shared calendar count pattern in all locales. Negative controls must fail before
the corresponding valid fixture is trusted. Real subprocesses cover normal
completion, nonzero exit, unavailable executables and timeout with an exit-zero
SIGTERM handler; a timeout must never count as successful browser completion.
The Chrome protocol controls also use real process pipes to exercise fragmented
UTF-8 frames, delayed receipts, malformed JSON, command/evaluation errors and
premature exit. Newsletter tests check archive completeness, chronological
neighbors, localized routes and year summaries. Browser-suite controls verify
sequential execution, early failure, bounded teardown and external evidence paths.

`check:redirects` runs `scripts/check_redirects.py`. It independently enumerates
the taxonomy's legacy source paths across locales and simulation filenames,
requires exact manifest coverage and validates canonical/refresh/fallback/noindex
markup. Destinations must be real built pages, without chains or overwritten
routes. The runtime map and generated forwarding documentation must match their
sources; pinned forwarding targets must retain self-canonicals, and rendered
on-site forwarding hosts must be replaced with internal URLs.

## Gate Chaining: What Gates Depend on Each Other

The build must run first. After it, no gate needs another one. The chain stops at the
first failure, so the gates that take a second or less come first, then the test suites,
and last the five gates that read every generated page. This mirrors the `check` script
order in `package.json`:

```
build (generates HTML)
  ↓
check:syntax (parses the build and gate scripts)
  ↓
check:md-links (validates relative links in tracked Markdown docs)
  ↓
check:sources:offline (validates live-source registry integrity without network)
  ↓
check:release (validates version metadata and tags against the release ledger)
  ↓
check:feeds (validates feed.xml/feed.json structure + feed/sitemap target existence)
  ↓
check:projects (validates backend project ↔ website page discoverability)
  ↓
check:design-system (validates CSS exports)
  ↓
check:citations (validates citation/DOI identity + rendered bibliography)
  ↓
check:instituteos (validates public data sync)
  ↓
check:standalone (validates the CI-only fallback branch of the sync check)
  ↓
check:catalog (validates every public project page is linked from the built catalog)
  ↓
check:i18n (validates translation helpers, catalog coverage and the extracted string list)
  ↓
check:export:node (validates export provenance, indexing policy and calendar markup)
  ↓
check:source-controls (offline Python/Node control + public-link-policy tests)
  ↓
check:links (validates generated HTML has no broken refs)
  ↓
check:redirects (validates legacy-URL redirect coverage)
  ↓
check:security (validates CSP, no disallowed tags, external anchors backed)
  ↓
check:indexability (validates canonical/robots policy + hreflang/sitemap coverage)
  ↓
check:site (validates content model, external links, structure)
```

`check:browser` runs the focused calendar control separately from the offline
merge gate. With `CHROME_BIN` set, it starts a loopback
server and uses headless Chrome on the actual built calendar pages in every
locale. It checks initial/upcoming/past/all counts, zero results, one past-event
search result, clearing the search and group visibility, while capturing runtime
errors. Restoring the original undefined `scope` expression must fail as a
negative control. Missing Chrome, missing receipts or failed assertions fail
the command; JSON receipts remain in its temporary browser profile. The runner
reads its DOM receipt over Chrome's protocol pipe and closes Chrome explicitly;
killed, signalled or incomplete processes fail even if their exit code is zero.
Timeouts and driver failures first request termination, then force termination
after a one-second grace period; either path remains a failed check.

For interactive asset or newsletter changes, run `./run.sh browser`
with `CHROME_BIN` set and `WEBSITE_AUDIT_OUTPUT` outside the public checkout.
It delegates to `npm run check:browser:all` for calendar, interaction, governance,
newsletter and project catalog checks. Each run creates a new evidence
directory. Newsletter checks cover full-text
search, year/format filters, URL restoration, reset, empty results, localized
counts, Arabic layout, adjacent-post navigation and the complete archive with
JavaScript disabled. Accent measurements cover seven palettes in both themes
on selected solid surfaces and primary-button hover; restoring the previous
white-on-bright-fill pairing must fail. These measurements are scoped checks,
not whole-site accessibility certification. `check:browser:archive` runs only
the newsletter scenarios while developing that surface.
The optional hosted primary job calls this same browser suite after its full
offline gate. Compatibility jobs run lint and fast tests, and the advisory
pull-request smoke workflow runs only lint and fast.

The optional `check:sources` probe is deliberately outside this deterministic
chain: network outages must not make a reproducible local build hang or fail.
Run it with its bounded per-source and batch timeouts when internet access is
available. A fragment that cannot exist in static HTML because the target is a
JavaScript-rendered document (200 response, `<noscript>` notice requiring
JavaScript, no matching static anchor) is reported as `unverified` with that
reason; missing anchors on any other page, non-HTML targets, and non-200
responses still fail the probe. **Key dependency:** `check:site` and `check:security` both validate external anchors against `live-sources.json`. If either fails, check:

1. Is the source in `live-sources.json`?
2. Is `ok: true`?
3. Does the `url` exactly match (or `/`-trimmed/suffixed variant)?
4. Was `node src/build.mjs` run after adding/editing the source?

---

## Refactoring Constraints

### Internal Links & Folder Restructuring

If you rename or move a folder (e.g., `projects/learning` → `courses/learning`), **all gates fire**:

| Gate | What Breaks | What to Update |
|------|-------------|-----------------|
| `check:links` | All relative `href` attributes | The build regenerates these automatically; just rebuild |
| `check:site` | `url_dir_for_slug()` mappings if the program subpage set changes | Only if you rename program subpages; update `src/url-taxonomy.json` |
| `check:site` | Canonical URLs in `sitemap.xml` and page `<link rel=canonical>` | Regenerated by build; update `site.json` `baseUrl` if domain changes |
| `check:security` | No impact (asset paths are absolute from repo root) | None |

**Safe refactorings** (don't require gate updates):
- Rename a JSON file in `src/content/pages/` — the slug in the JSON is the source of truth
- Move a JSON file to a different directory — same as above
- Add new page slugs — just add them to the JSON and run the build

**Breaking refactorings** (require gate updates):
- Change `baseUrl` in `site.json` — updates all canonical URLs site-wide
- Rename a program subpage slug (e.g., `programs/learning` → `programs/courses`) — update `src/url-taxonomy.json` `programSubpageSlugs`
- Change the clean-URL mapping in `src/url-taxonomy.mjs` — regenerate and update the JSON version

### Live Sources & External Links

**Never** rename or delete a `live-sources.json` entry ID that's referenced from pages:
- It breaks the page (missing link)
- The security gate fails (`sourceId` not found)
- Solution: Add a new source with the new ID, update pages to reference it, then delete the old entry

**Renaming a source ID:**
```bash
# 1. Edit src/content/live-sources.json: rename "old-id" → "new-id"
# 2. Find all references: grep -r "old-id" src/content/pages/
# 3. Update each page JSON to use "new-id"
# 4. Update externalSourceIds array in those pages
# 5. Rebuild and check
node src/build.mjs
npm run check
```

### URL & Canonical Changes

If you change the **deployment domain** (e.g., GitHub Pages → apex domain):
1. Update `site.json` `baseUrl`
2. Run `node src/build.mjs` — this regenerates:
   - All canonical URLs in pages
   - `sitemap.xml` with the new base
   - `robots.txt` with the new sitemap URL
   - `version.json` with page count verification
3. Run `npm run check` — gates verify canonical URLs match the new base

All relative links, internal references, and CSS imports are unaffected (they're path-relative or root-relative).

### Design System & CSS

If you **reorganize CSS imports** (e.g., move fonts or change the link order):
1. `check:design-system` verifies fonts byte-match and are listed in the right order
2. `check:site` verifies the required link order: `instituteos-ds.css` → `styles.css`
3. Update `REQUIRED_CSS_LINK_ORDER` in `check_site_contract.py` if the order changes
4. Update `REQUIRED_STYLE_ALIASES` in `check_site_contract.py` if token names change

### Data & Record Counts

Most InstituteOS record counts are **derived, not hardcoded**: the gate's
self-consistency arm compares rendered row counts against the committed
registries, and idea/ontology-edge counts are checked against each tree's own
`nodeCount` summaries (`check_site_contract.py`). The one hardcoded count is
**exactly 35 entries in `repositories.json`** (`check_site_contract.py`; treat
the script as the source of truth — the roster drifts with the private
registry).

If these change:
1. Update `src/content/instituteos/*.json` via `npm run sync:instituteos`
2. The gate automatically detects stale counts and fails
3. Fix the source (add/remove entries in the registries) or update the hardcoded count in `check_site_contract.py`

---

## Common Failure Scenarios & Fixes

| Scenario | Gates That Fail | Root Cause | Fix |
|----------|-----------------|-----------|-----|
| Added a new page but it doesn't show in navigation | `check:site` | Page slug not in `navigation.json` | Add `{ "slug": "new-page" }` to a nav group in `src/content/navigation.json` |
| External link on a page fails the security gate | `check:security` | Link not in `live-sources.json` or not marked `ok: true` | Add source to `live-sources.json`, run `npm run check:sources`, update page to use `sourceId` |
| Broken internal link after rebuild | `check:links` | Stale HTML or wrong `href` | Run `node src/build.mjs` again; if it persists, check the source JSON for typos in `slug` or `href` |
| Design-system CSS is stale | `check:design-system` | Didn't sync the export | Run `npm run export:website` in the sibling `design-system` repo |
| Public data contains private email | `check:instituteos` | Email leaked during sync | Remove the email from the source JSON in InstituteOS registries and re-sync |
| Page won't render its sections correctly | `check:site` | Missing required page fields | Ensure page JSON has `audience`, `resourceGroups`, `primaryActions`, `relatedSlugs`, `externalSourceIds` |
| Canonical URL is wrong | `check:site` | `site.json` `baseUrl` doesn't match deployment | Update `site.json` `baseUrl` to match where the site is served |

---

## Updating the Gates

Gates are read-only validation. To update a gate's rules:

1. **Add a new required field?** Update the checker script and `REQUIRED_*` constants
2. **Change CSP directives?** Edit `src/render/security.mjs` and `REQUIRED_CSP_DIRECTIVES` in `check_static_security.py`
3. **Rename/move a live source?** Update all references in `src/content/pages/*.json` and `externalSourceIds`
4. **Update design-system tokens?** Re-export CSS and sync fonts
5. **Change the content model (e.g., record counts)?** Update the checker constants and sync new data

All changes go through the gate suite before merge — gates are your guard rails.

---

## Summary Checklist

Before committing any change:

```bash
# 1. Make changes to source (JSON, templates, CSS, JS)
# 2. Rebuild
node src/build.mjs

# 3. Run the offline gate suite (no network)
npm run check

# 4. If gates pass and you've added/updated external links:
npm run check:sources  # verify they're reachable (optional, one-time after adding)

# 5. Commit
git add .
git commit -m "..."
```

All gates must pass. The gates enforce:
- **Links integrity:** no broken refs
- **Public safety:** no private data leaks
- **Design system alignment:** CSS exports and tokens fresh
- **Content contract:** proper structure, required fields, verified external links
- **Security:** strict CSP, no inline scripts, all external anchors backed and safe
