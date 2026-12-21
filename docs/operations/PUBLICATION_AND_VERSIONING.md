# Publish and verify a change across Institute sites

Use this guide for a correction, annual changeover, new page or versioned
release. A visitor may arrive through a translated page, a shortlink, the
companion site or a public document. Record which of those routes carry the
changed fact and verify each one independently.

## P3IF publication checks

The process **Publishes and versions Institute websites and public pages**
pairs each perspective with a property that a reviewer can verify.

| Perspective | Property | Evidence to retain |
| --- | --- | --- |
| Officer | Approved scope and effective dates | Which facts may appear, which destinations they cover, when the change takes effect and which version can be restored |
| Administrator | Documented build and recovery | Source diff, exact tested revision, build result, deployed revision, last known good revision and rollback steps |
| Editor | Accessible visitor paths | Dated signed-out checks for links, content, heading order, keyboard navigation and narrow screens |
| Translator | Equivalent meaning across languages | Routes reviewed, names and dates compared, terminology reviewed and remaining translation gaps |

Keep public issues, commits and pull requests within the
[public projection contract](../../GATING.md). Keep restricted approvals,
working records and raw receipts outside the public checkout. If the public
scope or effective date is unclear, resolve it before publishing.

## Locate the source and choose the version

1. Identify the last known good revision of each destination. Search existing
   issues and pull requests for the affected route before opening a new one.
   Record the expected visitor-visible result and a way to check it.
2. Edit [page sources](../../src/content/pages/AGENTS.md) or the renderer on
   a topic branch. For generated data, update its owning producer and
   regenerate the approved export. Check the manifest and any related
   [registries](../architecture/REGISTRIES.md). Standalone checks cannot
   establish freshness against an unavailable upstream source.
3. Use the [release policy](../../RELEASING.md) to distinguish a branch
   publication under the existing version from a tagged release. Record
   changes under **Unreleased**. For a release, use patch for corrections,
   minor for additions and major for breaking route changes. Update package
   and lockfile together, date the changelog and follow the tagging steps.
   Preserve inbound URLs through the [redirect map](../MIGRATION_AND_REDIRECTS.md).

### Example for an annual roster

Compare the dated [Structure summary](../../src/content/pages/institute/structure.json)
with the [Scientific Advisory Board](../../src/content/pages/institute/scientific-advisory-board.json)
and [Board of Directors](../../src/content/pages/institute/board-of-directors.json)
sources. Check additions, departures and role changes by name. A matching
count can conceal a substitution. Check the boundary between the outgoing
and incoming terms and distinguish elected directors from non-voting officers.
Keep earlier cohorts under their original years.

For the 2027 changeover, the 2026 Board serves through 31 December 2026.
The next Board term begins on 1 January 2027. The Scientific Advisory Board
uses calendar-year cohorts. The Directory and Open Source Map show selected
public profiles. Use dated appointments to establish who serves.

## Qualify the candidate

Use the [pinned runtime](../RUN_GUIDE.md#pinned-local-runtime) from the repository
root. Update the [locale catalogs](../../INTERNATIONALIZATION.md) for changed
copy. Review the generated diff before committing source and output together.
Repeat the checks on the exact commit proposed for merge.

```sh
set -eu
git rev-parse HEAD
./run.sh runtime
./run.sh build
python3 -m unittest scripts.test_annual_rosters
node --test scripts/test_current_roles.mjs
./run.sh full
git diff --check
test -z "$(git status --porcelain)"
```

The focused tests compare the dated Board and advisor articles across
[all configured locales](../../src/i18n/locales.json), match past cohorts
to the public export and exercise the directory role filters. A synthetic
rollover checks that adding a cohort preserves previous years. It supplies
no new appointments. Review translated term dates, voting status, historical labels
and links in context. Check changed external destinations with the
[live source verifier](../../GATING.md#checking-just-the-sources-in-a-content-change).
Record any unverified result. Recheck a changed candidate before merging.

## Verify each publication

| Destination | Check as a signed-out visitor |
| --- | --- |
| `activeinference.institute` | Confirm the successful Pages deployment SHA. Save the [live export comparison](../../GATING.md#live-release-readback) against that exact commit. Visit the changed routes and their translated variants separately. |
| Shortlinks | Follow the public links, including `sab` and `bod` for a roster change. Check the landing page, year and content against the [forwarding map](../../src/content/inbound-forwards.json). |
| `activeinference.org` | Check the companion site's own revision, the visible summary and links to the relevant Institute pages. Its deployment is independent. |
| Public document | Check the published revision through its public entry point. Follow navigation to the changed section, confirm the same effective dates and verify that links work without editor access. |

For each affected destination, record the public URL, check time in UTC,
expected result, observed result, revision and reviewer. Record the tested
commit and deployed commit separately. The same site version can cover
several deployments. A successful export comparison covers only the files
in its receipt. Keep discrepancies open until the corrected paths pass.

## Recover from a bad publication

If the wrong revision is live, compare the deployment record with the
reviewed commit before changing source. For a content error, revert the
affected change on a new branch or restore the relevant source from the last
known good commit while retaining later unrelated edits. Rebuild, review and
qualify the correction. Preserve published tags and issue a new patch release
if a tagged correction is needed. Restore affected companion pages from
their own history. Repeat the visitor checks and record the correction,
time and verified links before announcing completion.
