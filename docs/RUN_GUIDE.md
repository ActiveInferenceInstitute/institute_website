# Gate run guide

Start at [the documentation hub](README.md); the [flat index](documentation-index.md)
lists long-lived guides. Run commands from the repository root with Node and Python
available. This is a dependency-free static website, not a typed application or a
manuscript project: no type checker or `manuscript/` render path exists.

## One entry point

[`../run.sh`](../run.sh) delegates to [`../scripts/gates.mjs`](../scripts/gates.mjs).
`./run.sh --list` prints the actual command arrays. No arguments selects `fast`.

| Arm | Scope | Prerequisite |
| --- | --- | --- |
| `./run.sh runtime` | Exact local Node and CPython check with selected executables and npm version | Node, npm, CPython on `PATH` |
| `./run.sh lint` | Node/Python syntax (`check:syntax`) | Node, Python |
| `./run.sh fast` | Existing i18n helper/terminology test selection (`check:i18n`) | Node; no build |
| `./run.sh full` | Complete offline `npm run check`, including lint and docs | Build first |
| `./run.sh docs` | Markdown links, flat-index coverage and generated measurement freshness | Git, Python, Node |
| `./run.sh gnn` | Pinned parser, syntax and type conformance | Isolated parser environment; see below |
| `./run.sh build` | Static generation (`npm run build`) | Node |
| `./run.sh browser` | Calendar, interaction, governance, newsletter and project catalog checks (`check:browser:all`) | Build and real `CHROME_BIN` |

The default is a focused smoke check, not release acceptance. `full` keeps the
existing offline contract. Python discovery already covers the indexability and
live-URL regression modules, so `check:indexability` no longer runs them a second
time. Python discovery also owns the indexing controls in the full gate.
The full gate runs the Node export tests through `check:export:node`.
For the same indexing coverage in isolation, use `npm run check:export`.
It runs the Python indexing cases followed by the Node suite, including
the comparison of Python and JavaScript URL normalization. To focus on
the file fixtures alone, run `python3 -m unittest scripts.test_indexing_controls`.
Individual `npm run check:*` commands remain available.

The quick gates run first, so most mistakes show within a minute. The five gates that
read every generated page share the work between all processors. Set `CHECK_JOBS=1` to
keep them in one process, for example to debug a check.

## Pinned local runtime

Use Node `24.22.3` and CPython `3.14.10` for local merge qualification. The
versions are tracked in [`.node-version`](../.node-version) and
[`.python-version`](../.python-version). On Linux, put their installed `bin`
directories first on `PATH`. npm runs the site checks with the `python3` resolved
from that same `PATH`. The runtime check reports the selected npm version and
fails when either pinned interpreter differs or a required command is missing.
The gate does not install packages or contact any external service. The
standalone gate arms remain available for other compatibility checks.

```sh
export PATH="/outside/checkout/node-24.22.3/bin:/outside/checkout/python-3.14.10/bin:$PATH"
./run.sh runtime
./run.sh build
./run.sh full
CHROME_BIN=/path/to/chrome WEBSITE_AUDIT_OUTPUT=/outside/checkout/evidence ./run.sh browser
```

The browser suite creates a fresh evidence directory for each run and records
the steps that completed in `suite-result.json`. Keep that directory outside
the public checkout. Missing prerequisites and
nonzero checks fail explicitly. Do not disable the browser sandbox or remove
scenarios to manufacture a pass. The live external-source network probe remains
separate. Use `npm run check:sources` for the full registry or check
[selected registered IDs](../GATING.md#checking-just-the-sources-in-a-content-change) for a content change.

## GNN pin and local environment

The canonical [pin](../.github/gnn-pin.json) uses schema `gnn-importer-pin/v1`:
`ActiveInferenceInstitute/Generalized_Notation_Notation`, tag `v6.0.0`, revision
`fe5f9cc0d717e71e3855e0029843da4cc98ef3d4`. The
[`.github/GNN.md` pointer](../.github/GNN.md) records exactly what is parsed.
The job key is `gnn-conformance`; its display name is `gnn conformance (pinned)`.

Set up once outside the checkout; installation is networked and excluded from
the verification timing:

```sh
python3 -m venv /outside/checkout/gnn-env
/outside/checkout/gnn-env/bin/python scripts/check_gnn_conformance.py --install
GNN_PYTHON=/outside/checkout/gnn-env/bin/python ./run.sh gnn
```

The installer reads the revision from the canonical pin, installs the parser
without its optional extras, and pins the small parser-support dependency set in
the same script. It never changes another repository or the GNN registry.
Conformance parses repository `*.gnn.md` sketches. With none present, it validates
the upstream `input/gnn_files/basics/static_perception.md` at that exact revision;
this is a parser/pin baseline, not evidence of a repository model.
For offline execution, acquire that file before entering the offline runner and
pass `./run.sh gnn --exemplar /outside/checkout/static_perception.md`. The checker
requires a byte-exact SHA-256 match to the reviewed digest for the pin revision;
unknown revisions or unrelated valid models are rejected. A pin update requires
reviewing the new immutable upstream exemplar and recording its digest in the
checker. The default no-sketch path downloads from the pinned revision.

## Local qualification and optional hosted checks

Local runtime, build and full gates provide merge evidence for the exact commit.
The optional [`ci.yml`](../.github/workflows/ci.yml) checks its separate hosted
runtime combinations when manually dispatched. Its `build-and-check` job runs
the build, full check, browser check and committed-output parity. Other runtime
combinations run lint and fast checks, and `gnn-conformance` uses an isolated
parser environment. On pull requests, the advisory
[`pr-smoke.yml`](../.github/workflows/pr-smoke.yml) workflow runs only
`./run.sh lint` and `./run.sh fast` for changes under the site inputs and
build scripts; it never builds, runs browser checks or stages Pages, and it is
not required for merging.

The interaction audit waits up to five seconds for ordinary pages to reach
`document.readyState === "complete"`. Standalone simulation HTML files can
load their own web fonts and have a 15-second limit. The browser receipt
records the wait and deadline. A timeout identifies the route, viewport
and last observed state. The same control and layout assertions still run.

The website uses branch publishing. The optional
[`pages-manual.yml`](../.github/workflows/pages-manual.yml) workflow has a
separate main-only deployment job and requires the reusable checks before that
job runs. The local commands require neither workflow.

## Reproducible measurement document

Measured wall times and exit statuses live in generated
[GATE_MEASUREMENTS.md](GATE_MEASUREMENTS.md), backed by the sanitized
[observation data](gate-measurements.json). Never hand-edit numbers in prose.
The producer records every arm once, continues after failures and saves raw logs
outside the public checkout. Parser installation is never measured, and the GNN
sentence beside the table is derived from each recorded command: an arm without
`--exemplar` fetches the pinned exemplar and its time includes that download.

```sh
GNN_PYTHON=/outside/checkout/gnn-env/bin/python CHROME_BIN=/path/to/chrome \
  python3 scripts/measure_gates.py --measure --output /outside/checkout/after.json \
  --exemplar /outside/checkout/static_perception.md
# Build can be measured separately because it changes committed generated files:
python3 scripts/measure_gates.py --measure --arms build --output /outside/checkout/build.json
# Merge observation records by arm in an external JSON file, then refresh:
python3 scripts/measure_gates.py --refresh --after /outside/checkout/after.json
./run.sh docs
```

`--before FILE` imports retained baseline observations; it does not rerun old
source. `--check` verifies the generated document, command/test source binding
and flat-index coverage without rerunning measurements. A failed/partial baseline
and a passing full run are not comparable timing samples; no speedup is claimed.
