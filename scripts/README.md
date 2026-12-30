# `scripts/` — gates, sync, and i18n tooling

Validation, public-data sync, and offline translation for the Active Inference
Institute website. The build itself lives in [`../src/build.mjs`](../src/build.mjs);
these scripts check and maintain its source. The full `npm run check` is offline.
External-source probes and pinned GNN setup/default exemplar acquisition use
the network; they remain outside that offline umbrella.

The enforced contract and full command table for this folder are in
[`AGENTS.md`](AGENTS.md); this file is a short orientation only.

## What is inside

- **Link/contract gates (Python)** — [`check_internal_links.py`](check_internal_links.py),
  [`check_site_contract.py`](check_site_contract.py),
  [`check_static_security.py`](check_static_security.py),
  [`check_redirects.py`](check_redirects.py),
  [`check_indexability.py`](check_indexability.py),
  [`check_feeds.py`](check_feeds.py),
  [`check_project_discoverability.py`](check_project_discoverability.py),
  [`check_standalone_payloads.py`](check_standalone_payloads.py).
- **Markdown gate** — [`check_markdown_links.py`](check_markdown_links.py)
  (`npm run check:md-links`) resolves every relative link in tracked `*.md`,
  including the per-folder guides.
- **Node gates** — [`check_design_system_export.mjs`](check_design_system_export.mjs),
  [`check_project_catalog_coverage.mjs`](check_project_catalog_coverage.mjs),
  and the `test_*.mjs` controls (which drive the Python helper
  [`check_export_manifest.py`](check_export_manifest.py)).
- **Networked** — [`check_live_sources.py`](check_live_sources.py)
  (`npm run check:sources` / `--offline`) verifies the external-link registry.
- **Sync** — [`sync_instituteos_public_data.py`](sync_instituteos_public_data.py),
  [`sync_video_transcripts.py`](sync_video_transcripts.py),
  [`sync_youtube_publication.py`](sync_youtube_publication.py),
  [`sync_institute_facts.py`](sync_institute_facts.py),
  [`sync_repositories.py`](sync_repositories.py),
  [`generate_bibliography.py`](generate_bibliography.py).
- **i18n** — [`i18n_translate.mjs`](i18n_translate.mjs),
  [`i18n_check_terminology.mjs`](i18n_check_terminology.mjs),
  [`hold_video_titles.py`](hold_video_titles.py).
- **Generators (not gates)** — [`generate-cards.mjs`](generate-cards.mjs),
  [`generate-icons.sh`](generate-icons.sh). Project page JSON is maintained source.
- **Browser checks** — `check_*browser*.mjs` / `browser_*.mjs` need a real
  Chrome via `CHROME_BIN` and run outside `npm run check`.

## Run it

```bash
./run.sh                 # default: existing fast i18n helper tests
./run.sh build
./run.sh full            # complete offline gate
./run.sh docs            # Markdown links, flat index and generated measurements
```

Gate reference with failure messages and fixes:
[`../docs/operations/GATES_AND_VALIDATION.md`](../docs/operations/GATES_AND_VALIDATION.md).

Shared dispatch: [`gates.mjs`](gates.mjs). Pinned conformance:
[`check_gnn_conformance.py`](check_gnn_conformance.py). Measurement producer/check:
[`measure_gates.py`](measure_gates.py). See the [run guide](../docs/RUN_GUIDE.md).
