# Run Gates — Verify a Website Change

Use this workflow after editing any source under [`src/`](../../../../src/) — content
JSON, render templates, CSS, or page JS. The site is static and the built HTML at the
repository root is committed. Check the local runtime, rebuild, and run the
offline gate suite before submitting a change.

## Local qualification

```bash
./run.sh runtime     # verify the pinned Node and CPython
./run.sh build       # regenerate all HTML + crawler files from src/content/
./run.sh full        # complete offline gate
```

Always run the build first. The gates read the generated `*/index.html`, the root
`index.html`/`404.html`, `sitemap.xml`, `robots.txt`, and `version.json` — stale output
makes them fail (or pass) for the wrong reason. Never hand-edit built `*/index.html` to
make a gate pass; fix the source and rebuild.

For focused work use `./run.sh` (existing fast i18n selection), `./run.sh lint`
or `./run.sh docs`. The [run guide](../../../../docs/RUN_GUIDE.md) documents all
arms, pinned GNN setup and generated measurements.

## What `npm run check` runs

`check` first syntax-checks `src/build.mjs` (`node --check`) and `py_compile`s the
checker scripts, then runs these sub-checks, the quick ones first. Any non-zero exit fails the
whole chain. The five checks that read every generated page (`check:links`,
`check:redirects`, `check:security`, `check:indexability` and `check:site`) use every
processor; `CHECK_JOBS=1` keeps them in one process.

| Sub-check | Command | Enforces |
| --- | --- | --- |
| `check:links` | [`scripts/check_internal_links.py`](../../../../scripts/check_internal_links.py) | No broken local links or missing asset references in generated HTML. |
| `check:source-controls` | Python unittest discovery under `scripts/` | Real HTTP, source-discovery and canonical-origin fragment controls. |
| `check:sources:offline` | Live-source checker with `--offline` | Typed manifest and URL safety without network. |
| `check:citations` | Node citation-link controls | DOI labels and work links identify the registered paper. |
| `check:md-links` | [`scripts/check_markdown_links.py`](../../../../scripts/check_markdown_links.py) | No broken relative `[text](path)` links in tracked Markdown docs (incl. `AGENTS.md` guides). |
| `check:instituteos` | [`scripts/sync_instituteos_public_data.py --check`](../../../../scripts/sync_instituteos_public_data.py) | The committed sanitized Open Source Map slices + brand assets match what the sync would produce; drift means re-run `npm run sync:instituteos`. |
| `check:export:node` | Node suite in `package.json` after Python discovery. Run `npm run check:export` for both indexing suites in isolation. | Export provenance, redirect/indexing controls, localized calendar markup and real process failures including a zero-exit timeout. |
| `check:design-system` | [`scripts/check_design_system_export.mjs`](../../../../scripts/check_design_system_export.mjs) | `styles.css` token fallbacks are intact; when the sibling DS source is present, byte-compares `instituteos-ds.css` to catch a stale committed copy. |
| `check:site` | [`scripts/check_site_contract.py`](../../../../scripts/check_site_contract.py) | The resource-hub content contract (see below). |
| `check:release` | [`scripts/check_release_metadata.py`](../../../../scripts/check_release_metadata.py) | `package.json`, the lockfile, `version.json`, `CITATION.cff` and every `v*` tag agree with `data/release-ledger.json`. |
| `check:feeds` | [`scripts/check_feeds.py`](../../../../scripts/check_feeds.py) | Feed structure/dates, unique IDs, and feed/sitemap target existence. |
| `check:security` | [`scripts/check_static_security.py`](../../../../scripts/check_static_security.py) | Strict CSP meta tag (`script-src 'self'`, `connect-src 'none'`), referrer policy, and no `<form>`/`<iframe>`/`<object>`/`<embed>` or inline event-handler attributes. Allows one YouTube player on a video detail page. |
| `check:redirects` | [`scripts/check_redirects.py`](../../../../scripts/check_redirects.py) | `assets/js/redirects.js` entries resolve to real built files and stay consistent with `src/url-taxonomy.json` and the build output. |
| `check:indexability` | [`scripts/check_indexability.py`](../../../../scripts/check_indexability.py) | Canonical, robots, `hreflang` and sitemap signals in the generated site agree. |
| `check:projects` | [`scripts/check_project_discoverability.py`](../../../../scripts/check_project_discoverability.py) | Every public project page is linked from `/projects/` (with an allowlist for intentionally page-less projects). |
| `check:catalog` | [`scripts/check_project_catalog_coverage.mjs`](../../../../scripts/check_project_catalog_coverage.mjs) | `data/projects.json` catalog rows all have rendered project pages. |
| `check:i18n` | `node --test` over the four `scripts/test_i18n_*.mjs` files | Translation-helper behavior, terminology classification, catalog coverage and an extracted string list that matches the rendered text. |
| `check:standalone` | [`scripts/check_standalone_payloads.py`](../../../../scripts/check_standalone_payloads.py) | CI-only public-payload verification without an upstream checkout. |

The complete offline chain is declared in `package.json:scripts.check`. After
changing interactive assets or newsletter renderers, run
`npm run check:browser:all` with `CHROME_BIN` set to a working Chrome/Chromium
binary and `WEBSITE_AUDIT_OUTPUT` set outside the public checkout. The suite
runs each browser check sequentially and creates a new evidence directory.
For focused calendar work, run `npm run check:browser` with the same
browser binding. It starts its own loopback server, exercises the actual built pages
in all 12 locales and proves that restoring the original `scope` ReferenceError
fails the check. It leaves JSON receipts in its temporary browser profile.
CI runs calendar, newsletter and focused interaction checks once on its primary
runtime. Compatibility jobs run lint/fast; missing prerequisites fail explicitly.

### What `check:site` covers

`check_site_contract.py` is the largest gate. It validates, against `CANONICAL_BASE`
read from [`src/content/site.json`](../../../../src/content/site.json) `baseUrl`:

- **Versioning** — `version.json` `site_version` matches `package.json`, and its `pages`
  count matches the `<loc>` count in `sitemap.xml`.
- **Content model** — required nav slugs, required live-source ids, registry record
  counts derived from the resource, official-page and public-data registries,
  and that every content page has non-empty `audience`, `resourceGroups`,
  `primaryActions`, `relatedSlugs`, and `externalSourceIds`.
- **Curated pages** — each page renders the `next-actions`, `resources`,
  `official-pages`, `repositories`, and `related-pages` sections with cards, an `On this
  page` guide, and at least one verified external action.
- **Directory / knowledge / resources / instituteos** pages render their expected
  sections, filters, and row anchors.
- **Canonical + external links** — every page's `<link rel=canonical>` and `og:url`
  start with `CANONICAL_BASE`; sitemap/robots point at it. Every external anchor is
  either a registered live source (`sourceId`) or a vetted host suffix.
- **Hygiene** — no obsolete artifacts, no stale theme tokens, no direct `coda.io` URLs,
  no hardcoded external URLs in `build.mjs`.

## Reading failures

Each script prints a header then a `- ` bulleted list of every violation to stderr, e.g.:

```text
Site contract check failed:
- get-involved: missing required public content field primaryActions
- structure/index.html external anchor is not in live-sources.json: https://example.org/x
```

Fix the first cause, rebuild, and re-run — many bullets often share one root (a missing
content field, an unregistered external link, or stale built HTML). For an external-link
failure, add a `{sourceId}` entry to [`live-sources.json`](../../../../src/content/live-sources.json)
and reference it; a raw `href` to an external host fails even for vetted domains.

## Network verifier (not in the default gate)

`check:sources` (`python3 scripts/check_live_sources.py src/content/live-sources.json`)
is a **separate network probe** that re-fetches every live source to confirm it is still
reachable. It is intentionally excluded from `npm run check` so the gate stays offline
and deterministic. Run it when adding or editing a live source and review its
per-source report. `--write` refreshes verified records only after success;
bot responses remain explicitly unverified. Resolved redirects are never committed.
