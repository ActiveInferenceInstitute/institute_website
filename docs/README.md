# Institute Website — Documentation

A curated, task-oriented guide to the Active Inference Institute website
(`institute_website`): a **static, zero-dependency Node build** that renders
JSON content into clean-URL HTML for GitHub Pages, under a strict CSP + link +
public-safety contract.

This `docs/` folder is the **conceptual / navigation view**. The authoritative,
enforced contracts live in each folder's `AGENTS.md` — this set cross-references them
rather than duplicating them. `docs/` is **not** built into the published site.

See the [indexing and accessibility follow-up](operations/INDEXING_FOLLOWUP.md) for current redirect, metadata, font and deployment-custody behavior.

Full inventory: [documentation-index.md](documentation-index.md). Gate commands
and CI ownership: [RUN_GUIDE.md](RUN_GUIDE.md). Measured local observations live
only in the generated [GATE_MEASUREMENTS.md](GATE_MEASUREMENTS.md).

## Start here

| If you want to… | Read |
| --- | --- |
| Get the site building locally | [GETTING_STARTED.md](authoring/GETTING_STARTED.md) |
| Understand how the build works | [ARCHITECTURE.md](architecture/ARCHITECTURE.md) |
| Know how a page becomes a URL (**load-bearing**) | [SLUG_AND_URL_TAXONOMY.md](architecture/SLUG_AND_URL_TAXONOMY.md) |
| Add or edit a content page | [CONTENT_AUTHORING.md](authoring/CONTENT_AUTHORING.md) |
| Publish a change, verify a roster or roll back a release | [PUBLICATION_AND_VERSIONING.md](operations/PUBLICATION_AND_VERSIONING.md) |
| Add or update a language | [INTERNATIONALIZATION.md](authoring/INTERNATIONALIZATION.md) |
| Pass `npm run check` | [GATES_AND_VALIDATION.md](operations/GATES_AND_VALIDATION.md) |
| Use the design system / tokens | [DESIGN_SYSTEM.md](authoring/DESIGN_SYSTEM.md) |
| Change a URL or legacy redirect | [MIGRATION_AND_REDIRECTS.md](MIGRATION_AND_REDIRECTS.md) |
| Look up a top-level registry schema (`site.json`, `live-sources.json`, …) | [REGISTRIES.md](architecture/REGISTRIES.md) |
| Fix a cryptic build/gate error | [TROUBLESHOOTING.md](operations/TROUBLESHOOTING.md) |
| Reorganize source folders vs. change a public URL | [SLUG_AND_URL_TAXONOMY.md § Two independent axes](architecture/SLUG_AND_URL_TAXONOMY.md#two-independent-axes-source-organization-vs-output-url) |

## The one rule that explains everything

> **The output URL is derived from a page's `slug`, never from its source file path.**
> Folder nesting under `src/content/pages/` is maintainer-facing only; the root-level
> output folders (`/about/`, `/de/`, `/active-inference/robotics/`) **are** the
> public URLs.

See [SLUG_AND_URL_TAXONOMY.md](architecture/SLUG_AND_URL_TAXONOMY.md) for the full mechanism. The
practical consequence: **regrouping source folders is free; changing output URLs is a
breaking change** that needs redirects (see
[MIGRATION_AND_REDIRECTS.md](MIGRATION_AND_REDIRECTS.md)).

## Authoritative per-folder contracts (`AGENTS.md`)

This conceptual set defers to the implementation contracts that live with the code:

- [`AGENTS.md`](../AGENTS.md) — root agent guide & deployment checklist
- [`src/AGENTS.md`](../src/AGENTS.md) — build entry, data load, URL taxonomy
- [`src/render/AGENTS.md`](../src/render/AGENTS.md) — HTML rendering modules
- [`src/lib/AGENTS.md`](../src/lib/AGENTS.md) — pure helpers
- [`src/content/AGENTS.md`](../src/content/AGENTS.md) — JSON registries
- [`src/content/pages/AGENTS.md`](../src/content/pages/AGENTS.md) — page content + schema
- [`src/pages/AGENTS.md`](../src/pages/AGENTS.md) — registry-derived page renderers (directory, resources, ecosystem, calendar, search, simulations, sitemap, projects, programs, newsletter, bibliography, video-detail)
- [`scripts/AGENTS.md`](../scripts/AGENTS.md) — gates, sync, i18n
- [`assets/AGENTS.md`](../assets/AGENTS.md) — CSS, JS, images, redirects

Canonical longform references at the repo root: [INDEX.md](../INDEX.md) (top-level
repo map), [README.md](../README.md), [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md),
[INTERNATIONALIZATION.md](../INTERNATIONALIZATION.md), [MIGRATION_AND_REDIRECTS.md](MIGRATION_AND_REDIRECTS.md), [GATING.md](../GATING.md) (public-projection
gating contract), [RELEASING.md](../RELEASING.md), [CONTRIBUTING.md](../CONTRIBUTING.md),
[CHANGELOG.md](../CHANGELOG.md), [TODO.md](../TODO.md). The
`.claude/skills/institute-website/` skill and its `Workflows/` are the step-by-step
task runbooks.

## Quick command reference

```bash
./run.sh                 # default: existing fast i18n helper tests
./run.sh build           # render JSON content -> HTML
./run.sh full            # complete offline gate, including lint and docs
npm run check:sources    # network probe of external links; NOT part of `check`
npm run i18n:translate   # update locale catalogs (offline engine)
```

For the 2026-10-25 SEO repair, measured URL dispositions, optional HTTP 308 boundary,
and deferred authenticated checks, read [Indexing repair and browser-agent handoff](operations/INDEXING_REPAIR_2026-10-25.md).

## Archive

- [Review log 2026-08-02](archive/REVIEW_LOG_2026-08-02.md) — historical docs/gates review, kept for provenance only.

## Research manuscript

- [Stable URLs in a Multilingual Static Research Website](manuscript/README.md) — paper source and reproducible PDF build.

## Documentation areas

- [Build and content architecture](architecture/README.md)
- [Content and presentation](authoring/README.md)
- [Validation and migration](operations/README.md)

## When does moving a page change its URL?

Follow a page from its JSON record through the
[locale render loop](manuscript/02_methods.md). Move the record between
content directories in a test copy, preserving its slug. Then change the
slug and compare the generated routes. The
[routing results](manuscript/03_results_and_limitations.md) explain which
change needs a migration entry and what the local checks can establish.
