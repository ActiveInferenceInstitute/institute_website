# Public Projection Contract

This website publishes curated public resources and sanitized InstituteOS
projections. It is a visitor-facing resource hub. Canonical sources and the
sanitizing producers determine what may cross into this public repository.

## Public boundary

Exclude nonpublic rosters, contact details, stewardship records, operational
fields, task mechanics, working documents, drafts, input artifacts, generated
traces, demos, recordings and internal screenshots. Publicly named people and
governance bodies may appear; private workflow descriptions may not.

Render registered Institute shortlinks rather than resolved Coda destinations.
Redirect targets are transient network evidence and must never be committed as
`finalUrl`. Public prose may be informed by private research, but raw research
reports, provider responses and working references remain outside the export.

The governance glossary is withheld. A reviewed editorial decision is required
before selecting any of its terms for a new public projection.

## Producers and ownership

- `scripts/sync_instituteos_public_data.py` projects field-allowlisted registry
  slices and brand assets. Its `REQUIRED_PUBLIC_JSON_FILES` declaration owns the
  sync inventory.
- The guarded InstituteOS CLI prepares SDK graph, narrative, newsletter, program,
  citation, calendar, video, project and domain-page projections. Its
  `data/export-manifest.json` owns the export inventory.

- `scripts/sync_institute_facts.py` publishes `data/institute-facts.json`: every
  setting that the Institute marks Public in its settings register, including the
  EIN and the mailing address. It reads a reviewed capture and writes no
  notes or sources. It refuses any other visibility, repeated keys, and blank values.
  Links in this file keep the exact registered destination.

- `scripts/sync_guide_pages.py` publishes `data/guide-pages.json`: the number, title,
  description, section, and address of every visible page of the public guide. It reads
  a reviewed capture and refuses hidden pages, repeated numbers, and blank text.

- `scripts/sync_guide_articles.py` writes the [reading edition](data/README.md#refresh-the-public-reading-edition) from the same reviewed outline and public views. It retains the article text, public references and selected table columns. Captures, access links, formula source, credentials, contact fields, member-only documents and temporary media addresses stay outside the projection. The build checks page order, edition, destinations and table width.

Each public file has one producer. Unknown slices and overlapping ownership
fail validation. Edit canonical sources or generators, then regenerate;
`src/content/instituteos/*.json` is generated data.

Current governance membership comes only from canonical `institute_roles`
Position Names. The sync maps those names to the public `roles` labels; an empty
or missing current list never falls back to internal role history. For two
explicitly approved Board appointments, the sync reuses existing public
directory entries and projects only the approved display name and current Board
membership from the matching active roster record. Imported records, contact
details and other imported roles remain outside the public entity export.
Published fellowship appointments and past SAB cohorts retain their separate histories.

An approved `previousUrls` entry may replace a historical roster URL with its
current registered destination. Both URLs must pass the source URL rules, the
destination must have `ok: true`, and ambiguous replacements fail before probing
or writing. Public slices contain the current destination; historical source
records remain unchanged.

Source selection is explicit CLI selection, then `INSTITUTEOS_ROOT`, then the
nearest ancestor containing `library/registries`, then the supported sibling
checkout. Invalid explicit selections fail. Automatic discovery without a
source permits standalone validation of committed payloads, which establishes
consistency and safety but cannot establish upstream freshness.

## Data and manifest gates

`npm run check:instituteos` validates both producers in every layout. With a
source checkout it also compares regenerated registry bytes. Export validation
runs before sync writes.

The manifest accepts its closed versioned envelope and entry fields. Target
paths must be unique, normalized, flat, regular files without symlinks. Required
slices, the project catalog, domain pages and newsletter images must be covered.
Hashes, record counts and the aggregate fingerprint must match exact bytes.
The fingerprint is the first 12 hexadecimal digits of SHA-256 over the
newline-joined sorted artifact hashes.

Newsletter assets permit PNG, WebP, JPEG and GIF with matching raster signatures.
SVG, disguised images, nested files and unsupported output types fail. The
maintained public-data README is the non-JSON content-directory exception.

Field allowlists are the primary privacy boundary. Strict registry checks and
prose checks also reject private keys, email addresses, phone-like content,
Coda destinations and local paths. Key matching covers camel-case, delimiters
and contact/address aliases. The prose gate permits public platform labels and
the common word “workspace”; newsletter prose permits numeric public Authorea
profile URLs while continuing to reject unrelated local paths. Formatted phone
numbers and explicit phone/tel contexts are blocked; unlabeled numeric
identifiers are not classified as phone numbers solely by length.
Denylist matching cannot infer the meaning of arbitrary innocuously named prose.

Staging and release readback require unique artifact names and paths. Both
check the payload record counts and media signatures. Every export JSON file
must use UTF-8 with unique keys in each object and finite numbers, including
nested values. Matching hashes alone cannot establish those properties.

The [Pages artifact stager](scripts/stage_public_assets.py) includes every
manifested export at its declared path. It verifies hashes and privacy on the
bytes it stages. Unlisted source files stay outside the artifact.

## Live release readback

Use the exact reviewed Git commit identified by the successful deployment.
The commit and all its release artifact blobs must be available locally. An
unfiltered shallow checkout of that commit provides these objects.

```bash
reviewed_commit=FULL_REVIEWED_DEPLOYMENT_SHA
python3 scripts/check_live_export.py --commit "$reviewed_commit" > /path/to/live-export-direct.json
```

The checker reads the version, manifest, Board page and payload hashes from
Git. It compares the version and manifest before and after the bounded public
HTTPS read. The JSON receipt records the SHA, selected transport, release
artifact scope and expected file hashes. A stale version, missing path,
changed bytes or incomplete read exits nonzero.

The canonical site serves the current deployment. Later deployments can change
artifact bytes while keeping the same site version. Save the readback for each
reviewed deployment while its bytes are current.

The default `direct` transport connects without a proxy. To compare the same
files through the runner's configured HTTPS route, pass `--transport configured`
and save that receipt independently. A direct-network acceptance step requires
a verified receipt labeled `direct`.

Each file has a 15-second request limit within a shared 90-second network
deadline. For slow transfers of large newsletter images, pass
`--request-timeout 90 --timeout 180` to the same command. Both limits are
in seconds and capped at 180. The receipt records both settings. A longer
request still ends at the shared deadline. Keep each run intact, including
its opening and closing anchor checks. Never combine partial runs.

## Research identity and links

Citation metadata comes from the canonical bibliography. Paper links reference
registered, reachable sources. DOI labels link only to the exact DOI resolver
URL. A registered alternative paper landing page needs an explicit matching DOI
and a source ID bound to that citation; it links the title while the DOI remains
plain text. General journals and paper collections cannot stand in for an
individual DOI. Unavailable work links are visibly labeled.

The application exporter rejects unresolved or duplicate citation identities
before projection. Archived research references are candidate sources for
editorial reconciliation, not automatic publication authority.

`npm run check:sources:offline` validates every registered source's shape and
URL without network access. `npm run check:sources` independently probes live
HTTP, bounded redirects and HTML fragment targets. Transport failures,
unresolved redirects, missing anchors and incomplete checks fail. Bot responses
are counted as unverified and retain their prior evidence dates. Non-HTML fragments
are explicitly unverifiable. `--report PATH` records source IDs, registered
URLs, statuses and outcomes without resolved redirect URLs or response bodies.
`--write` updates evidence only after a successful run and never refreshes
unverified bot records.

### Checking just the sources in a content change

Run the native verifier from the repository root and use one `--id` for
each changed source. Store reports outside the public tree.

```sh
report_dir="$(mktemp -d)"
npm run check:sources -- --id learning-active-inference-skills \
  --id repo-aii-active-inference-skills --report "$report_dir/selected.json"
```

The checker validates the entire registry first, including historical URL
replacements. It requests only the selected entries and reports them in
registry order. A duplicate or unknown ID fails before any request. Selection
is read-only and incompatible with `--write` and `--shortlinks`. For the
periodic audit, omit the IDs and keep the full report. Compare IDs across
networks before changing the registry.

The report includes `scope` (`selected` or `full`) and a per-source `category`.
A `transport` error means verification did not finish, even if a partial
response had a 200 status. An `http` error records an unexpected complete
HTTP response. Either error still fails the command. A repeated 403 alone
cannot establish a moved destination. Inspect the public link independently.
Known bot responses (`bot`) and client-rendered anchors (`fragment`) require
manual verification. Other probe errors use `validation`. Offline and
verified entries have a null category. Redirect checks apply in both modes.

## Independent checks

`npm run check` runs source-control regressions, citation identity tests,
manifest/privacy checks, generated-site contracts, local links, feeds, security,
design-system parity, locales and standalone validation. It is offline.
`npm run check:links` validates canonical-origin absolute URLs as local routes,
including fragments. External targets belong to the network gate.

The rendered security gate independently enforces CSP, vetted external anchors,
safe link attributes, local scripts/styles/assets and public contact rules.
Passing HTML checks does not establish source JSON safety, or the reverse.
Real local HTTP and disposable-file negative controls demonstrate that broken
anchors, deadline overruns, unsafe payloads and mismatched paper links fail.
