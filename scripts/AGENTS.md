# Agent Guide — `scripts/`

Tooling for the static Active Inference Institute website. The build itself is
[`../src/build.mjs`](../src/build.mjs) (`node src/build.mjs`) — it reads JSON
under [`../src/content/`](../src/content/) and writes HTML to the repo **root**
(`about/index.html`, `projects/<slug>/index.html`, flat `index.html`, `404.html`,
…). That built output is committed because GitHub Pages serves the repo root of
`main`. **Edit source, never the built `*/index.html`.** These scripts validate,
sync, and translate that source. Run gates with no network access.

## npm scripts ([`../package.json`](../package.json))

Use [`../run.sh`](../run.sh) for composable arms; its default is the existing i18n
helper selection. [`../docs/RUN_GUIDE.md`](../docs/RUN_GUIDE.md) documents the
local runtime pins and the measurement producer. No separate Python/JavaScript type checker exists.

| Command | Runs |
| --- | --- |
| `npm run build` | `node src/build.mjs` — render HTML + crawler files |
| `npm run check` | Complete offline pipeline declared in `package.json:scripts.check`, the quick gates first |
| `npm run check:export` | Python indexing controls followed by `check:export:node` |
| `npm run check:export:node` | Node export tests used by the full gate after Python discovery |
| `npm run check:browser` | [`check_calendar_browser.mjs`](check_calendar_browser.mjs) — actual Chrome calendar filters/counts in all locales; requires `CHROME_BIN`, runs separately in CI |
| `npm run check:browser:all` | [`check_browser_suite.mjs`](check_browser_suite.mjs) — sequential calendar, interaction, governance, newsletter archive and project catalog checks |
| `npm run check:browser:archive` | Newsletter search, URL/history state, adjacent-post navigation and no-JS rendering |
| `npm run check:links` | [`check_internal_links.py`](check_internal_links.py) |
| `npm run check:md-links` | [`check_markdown_links.py`](check_markdown_links.py) |
| `npm run check:instituteos` | [`sync_instituteos_public_data.py`](sync_instituteos_public_data.py) `--check` |
| `npm run check:design-system` | [`test_design_system_export.mjs`](test_design_system_export.mjs), then [`check_design_system_export.mjs`](check_design_system_export.mjs) |
| `npm run check:site` | [`check_site_contract.py`](check_site_contract.py) |
| `npm run check:feeds` | [`check_feeds.py`](check_feeds.py) — `feed.xml`/`feed.json` structure + dates + guid uniqueness, and `feed`/`sitemap.xml` link targets |
| `npm run check:security` | [`check_static_security.py`](check_static_security.py) |
| `npm run check:redirects` | [`check_redirects.py`](check_redirects.py) |
| `npm run check:indexability -- --archives` | [Offline archive review](../docs/operations/INDEXING_FOLLOWUP.md#offline-archive-review) by section, route depth, locale and publisher evidence |
| `npm run check:indexability` | [`check_indexability.py`](check_indexability.py); regression modules run once in `check:source-controls` |
| `npm run check:sources` | [`check_live_sources.py`](check_live_sources.py) — **network; NOT part of `check`** |
| `npm run check:sources:offline` | Source manifest shape and URL validation without network |
| `npm run check:source-controls` | Real HTTP, canonical-link and source-discovery regression controls |
| `npm run check:citations` | Exact paper/DOI identity and rendered bibliography controls |
| `npm run check:projects` | [`check_project_discoverability.py`](check_project_discoverability.py) — every project page linked from `/projects/` |
| `npm run check:catalog` | [`check_project_catalog_coverage.mjs`](check_project_catalog_coverage.mjs) — `data/projects.json` vs rendered project pages |
| `npm run sync:instituteos` | `sync_instituteos_public_data.py` (writes) |
| `python3 scripts/sync_institute_facts.py` | [`sync_institute_facts.py`](sync_institute_facts.py) `--input` writes the public facts file from a reviewed capture, and `--pages` from the saved pages of one read; `--check` validates it. Tests run in `check:source-controls` |
| `node scripts/apply_institute_facts.mjs` | [`apply_institute_facts.mjs`](apply_institute_facts.mjs) — gives a link its new address when its public fact changed, binds new repeats, and lists the wording that a person has to approve; `--check` only reports |
| `npm run i18n:extract` | `I18N_EXTRACT=1 node src/build.mjs` → `src/content/i18n/_strings.json` |
| `npm run i18n:translate` | [`i18n_translate.mjs`](i18n_translate.mjs) |
| `npm run i18n:check-terms` | [`i18n_check_terminology.mjs`](i18n_check_terminology.mjs) — terminology QA report over the committed catalogs (`--fix` re-translates findings offline) |
| `npm run sync:transcripts` | [`sync_video_transcripts.py`](sync_video_transcripts.py) — syncs video transcript excerpts from ActiveInferenceJournal; keeps existing excerpts unless `--refresh-excerpts` is given |
| `python3 scripts/sync_youtube_publication.py` | [`sync_youtube_publication.py`](sync_youtube_publication.py) — copies YouTube dates and thumbnails from a saved read of the resource catalog; `--check` reports differences |
| `python3 scripts/hold_video_titles.py` | [`hold_video_titles.py`](hold_video_titles.py) — keeps new video titles in English after `npm run i18n:extract` |
| `npm run check:transcripts` | `sync_video_transcripts.py --check` — validates published transcript records and their provenance |
| `npm run check:i18n` | `node --test` over the `test_i18n_*.mjs` files: translation-helper logic (masking, degeneration guard), terminology-QA classification rules, catalog review and [`test_i18n_extraction.mjs`](test_i18n_extraction.mjs), which fails when `_strings.json` no longer matches the text the site renders |
| `npm run check:standalone` | [`check_standalone_payloads.py`](check_standalone_payloads.py) — exercises the CI-only (no-InstituteOS-root) fallback branch of the sync `--check` |

`npm run check` is the offline gate (Python + Node, no network). Run it before
committing any content or build change.

## Journal transcript projection

`npm run check:transcripts` verifies each published transcript record against
the website video registry without opening another checkout. Use
`npm run check:transcripts -- --journal-root /path/to/ActiveInferenceJournal`
to compare those records with a selected Journal's current public index and
transcripts. Review any drift before using `npm run sync:transcripts` with the
same source. The projector joins by valid YouTube video ID, prefers the
canonical item over duplicate index rows, and uses only transcripts declared
in that item.

## The check gates

A check that reads every generated page uses [`page_pool.py`](page_pool.py):
`map_batches(check, pages, *shared)` splits the pages between all processors and returns
the results in page order. `check` must be a module-level function that returns a list.

### [`check_internal_links.py`](check_internal_links.py) (`check:links`)
Parses generated `*.html` (skipping source/tooling and vendored simulation bodies,
but including every locale's simulation landing page)
and resolves each `href`/`src`/`poster` (and each `srcset` candidate) against
the repo root. Flags references to missing files and `#fragment` links whose
anchor does not exist in the target document. Every collected URL is also
checked by `public_link_policy.email_as_page`, so an address used as a page
path fails without echoing the address; address-shaped asset names such as
`icon@2x.png` are exempt because a density descriptor or real file extension is
not an address. It derives the deployment base prefix from `site.json`'s `baseUrl`
(`site_base_prefix`) and strips it before resolving absolute paths, so it tracks
the canonical domain automatically.

### [`check_markdown_links.py`](check_markdown_links.py) (`check:md-links`)
Scans every git-tracked `*.md` file (including the per-folder `AGENTS.md`
guides) for inline Markdown links `[text](target)` and fails with `file:line`
on relative targets that do not resolve to an existing file or directory.
External `http(s)`/`mailto:` targets and bare `#anchor` links are skipped;
fragments on relative targets are ignored (file existence is what is gated).
Fenced code blocks and inline code spans are excluded from scanning.

### [`check_site_contract.py`](check_site_contract.py) (`check:site`)
The large content/structure gate. Reads the canonical origin from
`site.json` `baseUrl` (`_canonical_base`, single source of truth — never
hardcoded). Mirrors the clean-URL taxonomy from
[`../src/url-taxonomy.json`](../src/url-taxonomy.json) and i18n locales from
`../src/i18n/locales.json`. Enforces, among much else:
- `version.json` matches `package.json` version and the sitemap route count, and its
  `source_fingerprint` matches `data/export-manifest.json`'s (a committed source edit
  without a rebuild fails as a stale build).
- Content model: `navigation.json` dropdowns, required `live-sources.json` ids,
  no Coda/Governance sources, registry field shapes, audience pathways, exact
  record counts in the synced `instituteos/*.json`, and the curated/resource/
  knowledge/directory page contracts.
- Locale completeness: every routed page must exist in every non-default locale
  subtree (`/<locale>/…` from `src/i18n/locales.json`) — a stale partial locale tree fails.
- `src/content/i18n/<code>.json` catalogs parse and carry at least one entry (the build
  deliberately swallows a corrupted catalog, so this arm is the detection point).
- Canonical/`og:url` URLs, required `instituteos-ds.css` → `styles.css` link
  order, and that every external anchor on a content page is backed by
  `live-sources.json` (or a vetted host).

### [`check_static_security.py`](check_static_security.py) (`check:security`)
The strict CSP/static-safety gate. Every generated page must carry the
`Content-Security-Policy` meta (`default-src 'self'`, `script-src 'self'`,
`connect-src 'none'`, `object-src 'none'`, `form-action 'none'`,
`upgrade-insecure-requests`, …) and a `strict-origin-when-cross-origin`
referrer. Rejects inline `<script>`/style, inline `on*` handlers,
`<form>/<iframe>/<object>/<embed>` (except one `youtube-nocookie.com` player on a
video detail page), external scripts/stylesheets/images, images
without `alt`, direct Coda anchors, and external anchors missing
`target="_blank"` + `rel="noopener noreferrer"` or not backed by
`live-sources.json` / a vetted host (`youtube.com`, `zoom.us`, `github.com`, …).
Page-specific JS must be an external `assets/js/*.js` file referenced from
`src/render/layout.mjs`.

### [`check_feeds.py`](check_feeds.py) (`check:feeds`)
The machine-readable-output gate for `feed.xml`, `feed.json`, and `sitemap.xml`
targets. `feed.xml` is XML-parsed (`xml.etree`) and `feed.json` is
`json.loads`-ed; each item must carry the fields the writer in
[`../src/feeds.mjs`](../src/feeds.mjs) emits (RSS `<item>` title/link/guid/pubDate;
JSON Feed `id`/`title`/`content_text`/`date_published`/`url`/`tags`), dates must
match the emitted shapes (RFC-822 `toUTCString()` / ISO-8601 `toISOString()`),
guids/ids must be unique, and every `<link>`/`url` target must resolve to an
existing generated file **and** a real anchor when it carries `#fragment`
(covers the `/knowledge/#publication-<id>` and `/newsletter/<route>/` entries).
For `sitemap.xml` this gate resolves every `<loc>` and every
`<xhtml:link rel="alternate">` hreflang href to an existing generated file; the
`<loc>` set-equality against the routed page set stays in `check_site_contract.py`.

### [`check_redirects.py`](check_redirects.py) (`check:redirects`)
Independently enumerates taxonomy aliases and localized simulation paths;
checks static stubs, real destinations and generated runtime-map parity. Pins
all on-site registrar destinations, rejects rendered forwarding shortlinks,
and checks the generated documentation table. `test_indexing.mjs` exercises
preservation, missing/chain targets, HTTPS/dead-host normalization, canonical
policy and ICU-independent ICS stamps. Python discovery runs the link and
domain negative controls in `test_indexing_controls.py` once per full gate.

### [`check_design_system_export.mjs`](check_design_system_export.mjs) (`check:design-system`)
Validates `assets/css/styles.css` token fallbacks against the committed
`assets/css/instituteos-ds.css`. When the design-system source is present,
it re-exports and byte-compares to catch stale committed CSS and fonts. See the
[source discovery contract](../DESIGN_SYSTEM.md#what-the-gate-enforces) for ancestor
lookup, explicit overrides and standalone behavior. The package command also runs
real-file controls that require stale exports and invalid overrides to fail.

## [`sync_instituteos_public_data.py`](sync_instituteos_public_data.py)

Projects public-safe slices of the InstituteOS registries into
`src/content/instituteos/*.json` plus brand-only assets into
`assets/img/instituteos/`. Locates the registry source via `INSTITUTEOS_ROOT`
(or `--instituteos-root`, else the nearest valid ancestor or supported sibling).

- **write** (`sync:instituteos`): emits the declared registry slices and brand
  assets after validating the existing producer-2 export. Only registered,
  reachable public URLs survive into past-cohort roster fields.
- **`--check`** (`check:instituteos`): rebuilds payloads in memory and fails on
  any stale/missing file. With no registry source available and no explicit
  root, it falls back to validating the already-committed payloads.

**Public-safety payload validation** (`validate_public_payload`) is the boundary
guard: it serializes each payload and raises on any blocked private key
(`email`, `phone`, `contacts`, `slack`, …), forbidden substring (`coda.io`,
`/users/`, `workspace`, `aii.pdf`, …), or email-pattern match. `public_text`
scrubs sensitive wording, and per-record `record_public_unsafe_reason` drops a single
colliding row (printing the record id and reason to stderr) so the surviving
payload passes untouched.

## [`check_live_sources.py`](check_live_sources.py) (`check:sources`)

The **only networked** checker, deliberately excluded from `npm run check`.
`curl`s every entry in `src/content/live-sources.json` and compares the live
HTTP result against the recorded `ok`/`statusCode` and checks HTML fragments.
A fragment that cannot exist in static HTML because the target is a
JavaScript-rendered document (200 response, `<noscript>` notice requiring
JavaScript, no matching static anchor) is reported as `unverified` with that
reason; missing anchors on any other page, non-HTML targets, and non-200
responses still fail the run.
Redirects are bounded; resolved destinations and bodies are never persisted.
A committed `finalUrl` is rejected. `--write` updates verified evidence only
after a successful run; unverified bot records retain prior dates.
`--report PATH` records safe per-source outcomes. Every request shares the
batch deadline as well as its per-source timeout. Use
`--offline` in a disconnected environment to validate all source-record ids and
URLs without making network requests.

## [`i18n_translate.mjs`](i18n_translate.mjs) (`i18n:translate`)

Offline translation: turns `src/content/i18n/_strings.json` (from
`npm run i18n:extract`) into per-locale `src/content/i18n/<code>.json`. Runs
**only outside** the build, so the build stays pure, deterministic, and
CSP-safe. Default engine is local Ollama; an OpenAI-compatible provider can be
selected via `I18N_PROVIDER`/`I18N_API_*`. Catalogs merge incrementally — a
re-run only fills missing keys (`--force` re-does all). Flags: `--locale`,
`--all`, `--model`, `--limit`, `--force`.

## Other scripts

`generate-cards.mjs` and `generate-icons.sh` are asset generators, not gates;
they are not part of `npm run check`. Project page JSON is maintained source.

## Indexing follow-up tools

- `npm run check:audit-browser`: measured viewports, URL tails, disclosure/contrast/audio state, RTL and simulation control scenarios; set real Chrome and a private evidence output.
- `stage_public_assets.py --output NEW_DIRECTORY`: stage the public HTML inventory, validated export manifest and its complete payload, and explicit public assets.
- `check_live_export.py --commit FULL_SHA`: compare the public version, manifest, payloads and Board route against a reviewed Git commit; the bounded HTTPS read emits a JSON receipt.
- `source_identity.py` independently checks the website source fingerprint against the JavaScript build.
- Keep raw browser/GSC/provider evidence outside this public checkout. See [the current follow-up](../docs/operations/INDEXING_FOLLOWUP.md).
