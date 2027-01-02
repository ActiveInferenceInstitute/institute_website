# INDEX.md — institute_website

Static, zero-runtime-dependency site for the Active Inference Institute. `node src/build.mjs` renders JSON content into clean-URL HTML that is **committed at the repo root** and served by GitHub Pages. Local qualification rebuilds the committed site and runs the offline gate.

> **Load-bearing invariant:** a page's output URL derives from its `slug`, **not** its source file path. Never hand-edit built `*.html` — edit `src/` and rebuild. See [docs/architecture/SLUG_AND_URL_TAXONOMY.md](docs/architecture/SLUG_AND_URL_TAXONOMY.md).

## Top-level map

| Entry | Kind | Edit? | Purpose |
| --- | --- | --- | --- |
| `src/` | SOURCE | yes | Build engine + content. `build.mjs`, `data.mjs`, `feeds.mjs`, `render/`, `pages/`, `lib/`, `i18n/`, `content/`. See [src/AGENTS.md](src/AGENTS.md) |
| `scripts/` | SOURCE | yes | Build/gate/sync scripts (`check_*.py`, `sync_instituteos_public_data.py`, `i18n_translate.mjs`). See [scripts/AGENTS.md](scripts/AGENTS.md) |
| `assets/` | SOURCE | yes | CSS / JS / images (`css/styles.css`, `css/graphs.css`, `js/site.js`). See [assets/AGENTS.md](assets/AGENTS.md) |
| `data/` | CONFIG | yes | Build provenance (`export-manifest.json`) + `projects.json` feed + `institute-facts.json` (public facts) + `guide-pages.json` (page list of the public guide). See [data/README.md](data/README.md) |
| `docs/` | DOCS | yes | Conceptual guides — **start at [docs/README.md](docs/README.md)**; flat inventory in [documentation-index.md](docs/documentation-index.md) |
| `.agents/` | TOOLING | yes | `skills/institute-website/` skill + Workflows |
| `.github/` | CONFIG | yes | CI (builds, runs `npm run check`, asserts committed HTML parity) |
| `node_modules/` | TOOLING | never | npm-managed, gitignored — not build output |
| **all other tracked root dirs** — `about/`, `active-inference/`, `activities/`, `bibliography/`, `calendar/`, `communications/`, `directory/`, `ecosystem/`, `eduactive/`, `get-involved/`, `grants/`, `history/`, `instituteos/`, `knowledge/`, `learning/`, `measure/`, `newsletter/`, `open-source/`, `prepare/`, `programs/`, `projects/`, `reinference/`, `resources/`, `search/`, `simulations/`, `sitemap/`, `strategy/`, `structure/`, `video/`, `volunteer/`, `weekly/`, `years/`, and locales `ar/ de/ es/ fr/ hi/ it/ ja/ ko/ pt/ ru/ zh/` | OUTPUT | **never** | **Generated, tracked HTML — regenerate via `node src/build.mjs`** |
| `index.html` `404.html` `sitemap.xml` `feed.json` `feed.xml` `version.json` `manifest.webmanifest` `robots.txt` `.nojekyll` | OUTPUT | never | Generated root files |
| `CNAME` `package.json` `package-lock.json` `.gitignore` `LICENSE` `CITATION.cff` | CONFIG | yes | Domain + npm/build config, license, citation metadata |
| `run.sh` `.node-version` `.python-version` | TOOLING | yes | Local gate entry point and merge qualification runtime pins |
| `README.md` `AGENTS.md` `INDEX.md` `CHANGELOG.md` `CONTRIBUTING.md` `CODE_OF_CONDUCT.md` `TODO.md` `RELEASING.md` `MIGRATION.md` `SWITCHOVER.md` `GATING.md` `DESIGN_SYSTEM.md` `INTERNATIONALIZATION.md` `SECURITY.md` | DOCS | yes | Root docs (see Doc map) |

## Build & gates

Legacy redirect directories and localized simulation filename stubs are generated
output, inventoried in [`data/redirects.json`](data/redirects.json). Edit
[`src/url-taxonomy.json`](src/url-taxonomy.json) and rebuild; the same source
generates the 404 fallback script. On-site registrar forwards are pinned in
[`src/content/inbound-forwards.json`](src/content/inbound-forwards.json).

```bash
./run.sh runtime           # verify the local Node and CPython pins
./run.sh build             # render content -> committed HTML
./run.sh full              # complete offline gate, including lint/docs
```

`npm run check` runs 19 offline sub-gates in this order, the quick ones first:
`check:syntax`, `check:md-links`, `check:sources:offline`, `check:release`,
`check:feeds`, `check:projects`, `check:design-system`, `check:citations`,
`check:instituteos`, `check:standalone`, `check:catalog`, `check:i18n`,
`check:export:node`, `check:source-controls`, `check:links`, `check:redirects`,
`check:security`, `check:indexability`, and `check:site`. See
[the gate reference](docs/operations/GATES_AND_VALIDATION.md) for contracts and failures.
`./run.sh browser` runs the separate browser checks. See
[the run guide](docs/RUN_GUIDE.md) for the local runtime and optional hosted checks.
Other commands: `npm run sync:instituteos`, `npm run check:sources`,
`npm run i18n:extract`, `npm run i18n:translate`.

## Doc map

- **Start here for concepts:** [docs/README.md](docs/README.md) → ARCHITECTURE, SLUG_AND_URL_TAXONOMY (load-bearing), CONTENT_AUTHORING, REGISTRIES, GATES_AND_VALIDATION, MIGRATION_AND_REDIRECTS, INTERNATIONALIZATION, DESIGN_SYSTEM, GETTING_STARTED, TROUBLESHOOTING.
- **Operating contracts:** per-folder `AGENTS.md` in root, `src/`, `src/render/`, `src/lib/`, `src/content/`, `src/content/pages/`, `scripts/`, `assets/`.
- **Root longform:** [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md), [CHANGELOG.md](CHANGELOG.md), [TODO.md](TODO.md), [RELEASING.md](RELEASING.md), [GATING.md](GATING.md).
- **Skill:** `.agents/skills/institute-website/SKILL.md` + Workflows.
- **Doc precedence:** per-folder `AGENTS.md` = enforced contract · root longform = canonical narrative · `docs/` = conceptual guide.

## Gated public-release relationship

This repo is a **gated, sanitized public projection** of the private InstituteOS docs and library. It must EXCLUDE nonpublic rosters, private operational fields, raw task detail, working documents, demos/recordings, internal UI captures, and resolved Coda destinations (render `*.activeinference.institute` shortlinks instead). Structured public data lands in `src/content/instituteos/*.json` via **two producers**: (1) `scripts/sync_instituteos_public_data.py` emits 8 registry slices through field-whitelist sanitizers + `validate_public_payload` (PRIVATE_KEYS / FORBIDDEN_SUBSTRINGS / email denylist), enforced by `check:instituteos`; (2) a separate private InstituteOS export emits the graph/narrative slices (`*_graph.json`, `narratives_public.json`, `domain_projects.json`, `communications_public.json`, `newsletter.json`, plus build-consumed `programs.json`, `citations.json`, `calendar.json`, `videos.json`). A second independent gate, `check_static_security.py`, blocks direct `coda.io` anchors and forces external links through the `live-sources.json` allowlist in rendered HTML. See [GATING.md](GATING.md) and [src/content/instituteos/README.md](src/content/instituteos/README.md).

## How to version & improve

- **Single source of truth:** `package.json` `version` → `src/data.mjs` `SITE_VERSION` → `src/build.mjs` writes `version.json` `{site_version, built_at, exported_at, source_fingerprint (from data/export-manifest.json), pages, commit}` and stamps every page. `built_at`/`exported_at` mirror the export timestamp (byte-stable, not a live clock) and `commit` is always `null`. `feed.json`/`feed.xml` (`src/feeds.mjs`) carry no version. `check:site` asserts `version.json` site_version == `package.json` version.
- **SemVer policy (content site):** patch = copy/link/data fix + rebuild · minor = new pages/sections/locale · major = URL-taxonomy or domain/baseUrl change requiring redirects.
- **Release checklist:** prepare any version bump before building, commit source and generated output together, and qualify the exact pull request commit using the local runtime, build and full gates. See [RELEASING.md](RELEASING.md).
- **Improve loop:** reproduce/observe → edit `src/` → verify runtime → rebuild → run full gate → commit source and HTML → submit pull request.
- **Submodule push:** this repo is a git submodule of the private monorepo but commits/pushes **directly to its public upstream `origin`** (github.com/ActiveInferenceInstitute/institute_website). Never include private paths, tool names, or internal context in any committed file.
