# Agent Guide — `src/content/` Registries

This directory holds the JSON registries that drive the static site. `src/build.mjs`
reads them, merges sources, and writes HTML to the repo **root** (`index.html`,
`404.html`, `about/index.html`, `projects/<slug>/index.html`, …). Built output is
committed because GitHub Pages serves the repo root of `main`.

**Edit these JSON sources, never the built `*/index.html`.** After any change, run
`npm run build` then `npm run check` (link, instituteos, design-system, site, and
security gates — all local, no network).

The per-page content registry lives in [`pages/`](pages/) and has its own
`AGENTS.md`; this guide covers the flat registries plus the `instituteos/` and
`i18n/` subdirectories.

## Link contract (read first)

A link descriptor on any content page is **either**:

- `{ "sourceId": "..." }` — references an entry in [`live-sources.json`](live-sources.json), **or**
- `{ "label": "...", "href": "..." }` — only for internal clean paths like `/structure/`.

**[`live-sources.json`](live-sources.json) is the allowlist for every external anchor.**
A raw external `href` fails `check:security`, even for vetted hosts — external links must
go through a registered `sourceId`. Each source row carries the `url`, an
`ok`/`statusCode` reachability check, and a `checkedAt` timestamp; only
reachable public links should be promoted. Redirect targets are resolved live by
`check:sources` — a committed `finalUrl` field is an error.

## Registry reference

| File | Drives |
| --- | --- |
| [`site.json`](site.json) | Site identity: `name`, `tagline`, `email`, and the canonical `baseUrl` `https://activeinference.institute/`. Never substitute the old `*.github.io/institute_website` URL. |
| [`navigation.json`](navigation.json) | Header menus: an ordered array of `{label, items[]}`, each item `{label, slug, anchor?}` or, for an external entry, `{label, sourceId}` naming a registered live source. Slugs resolve through `src/url-taxonomy.mjs`. |
| [`live-sources.json`](live-sources.json) | The external-anchor allowlist (see above). Every `sourceId` used anywhere must exist here. |
| [`fact-bindings.json`](fact-bindings.json) | Which public fact in [`data/institute-facts.json`](../../data/institute-facts.json) a live source or a page repeats. `scripts/test_institute_facts.mjs` fails when the two differ, or when a new source repeats a fact that is not listed. Run `node scripts/apply_institute_facts.mjs` to give the links their new addresses. |
| [`official-pages.json`](official-pages.json) | Official Institute pages and subdomain shortlinks, keyed by `sourceId`, with `group`, `category`, `audience`, `priority`, and `promoted`/`shortlink` flags. |
| [`resources.json`](resources.json) | The resource directory: `types`, `categories`, `audiences`, `popularTags`, and `resources[]` (each a `sourceId` with `type`/`category`/`audience`/`tags`/`featured`). Official pages and repositories are merged in at build time. |
| [`repositories.json`](repositories.json) | Public `ActiveInferenceInstitute` GitHub repos refreshed from the GitHub API — `sourceId`, `name`, `category`, `projectFamily`, `repoType`, `language`, `stars`, `relatedSlugs`. **No inline URLs**: repo and docs links resolve through `live-sources.json` via `sourceId`/`docsSourceId` (`check:site` rejects inline `url`/`docsUrl` fields). |
| [`social.json`](social.json) | Ordered social channels as `{label, sourceId}` pairs (resolved through `live-sources.json`). |
| [`metrics.json`](metrics.json) | Headline `{value, label}` stat cards (nonprofit status, verified link count, repo count, community size, recordings). |
| [`audience-pathways.json`](audience-pathways.json) | Audience-specific routes (`newcomer`, `learner`, `researcher`, …), each with a `primaryHref` and `links[]` of `{label, sourceId}`. |
| [`youtube-publication.json`](youtube-publication.json) | Institute videos that are public on YouTube, by YouTube ID: `uploadDate` (Pacific date) and `thumbnailUrl`. A video listed here gets a player and VideoObject markup on its page. Copied from the Institute's resource catalog; correct a date there. |
| [`narrative-corrections.json`](narrative-corrections.json) | Repairs to exported narrative prose with missing words, each tied to the hash of the body it replaces. Fix the private source too. The repair stops applying when the export changes, and can then be deleted. |

Resource-system files compose: `official-pages.json` + `resources.json` +
`repositories.json` all reference `live-sources.json` by `sourceId`, and the build
merges them into the rendered resource directory and shortlink surfaces.

## `instituteos/` — sync-generated public data

[`instituteos/`](instituteos/) holds public-safe JSON produced by
`scripts/sync_instituteos_public_data.py` (`npm run sync:instituteos`). These are
build-time inputs, never served directly. **Do not hand-edit them** — regenerate from
source and verify with `python3 scripts/sync_instituteos_public_data.py --check`.
Most files use a top-level `records` array; `entities.json` uses `people`/`organizations`,
`fellows.json` uses `fellows`, and `ontology.json` uses `trees`/`edges`. Private fields (contacts, email, rosters,
operational detail) are never present. See [`instituteos/README.md`](instituteos/README.md)
for per-file schemas.

## `i18n/` — locale catalogs

[`i18n/`](i18n/) holds translation catalogs (`_strings.json` keys plus per-locale
files like `es.json`, `ja.json`, `zh.json`). Edit `_strings.json` for new keys and keep
locale files in sync. `_english_fallback.json` lists strings held in English until a
speaker of the language reviews a translation.

## Constraints

- **Strict CSP:** no inline script or style, no `iframe`/`object`/`embed`/`form`, no
  client-side fetch. Page-specific JS belongs in `assets/js/*.js` and is referenced
  conditionally from `src/render/layout.mjs`.
- Legacy redirects are authored in `src/url-taxonomy.json`; the build emits static
  stubs plus `assets/js/redirects.js` as the 404 fallback. On-site registrar forwards
  are pinned in `inbound-forwards.json` and rendered as internal links.
- Keep all content visitor-facing; never publish internal paths, private tool names, or
  working-material artifacts in any registry.
