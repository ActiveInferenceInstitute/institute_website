# Indexing, accessibility and visitor-journey follow-up

This source update extends the [released indexing repair](INDEXING_REPAIR_2026-10-25.md).
It preserves honest 404s, deliberate utility noindex, English consolidation of
untranslated archives, exact simulation filename case and independent shortlinks.
Local checks establish source/build behavior; deployment and search-engine
recrawl remain separate evidence.

## Localized archive policy

On 21 December 2026, the maintainers chose to keep the existing archive URLs
in [all 11 non-English locales](../../src/i18n/locales.json)
([#62](https://github.com/ActiveInferenceInstitute/institute_website/issues/62)).
Readers can follow existing links and keep navigating in their chosen language.
Individual videos and newsletter posts share an English body across locales,
so their canonical links identify a single version.

On 24 December 2026, the maintainers chose Substack as the original version of
each newsletter issue and announcement, from the date when the publication moves
to `newsletter.activeinference.institute`. Until then each archive copy keeps its
English page as canonical. The switch follows the `url` of the record in
`newsletter.json`: refresh the export after the move, and every archive copy, in
all 12 languages, names its post as canonical and leaves the XML sitemap.

| Localized route | Canonical URL | `hreflang` in the page head and XML sitemap |
| --- | --- | --- |
| Section indexes for projects, strategy, grants, years, ecosystem, video and newsletter | The localized page itself | All locales and `x-default` |
| Project, ecosystem and year details | The localized page itself | All locales and `x-default` |
| Video details | The corresponding English page | Omitted |
| Newsletter details | The corresponding English page; after the move, the original post | Omitted |

For example, `/es/video/` is its own canonical. A reader opening
`/es/video/roundtable-2026-4/` stays on that URL with Spanish navigation,
and the page declares `/video/roundtable-2026-4/` as canonical.

Accept “Alternate page with proper canonical” and “Crawled - currently not
indexed” reports when the [route checks](#offline-archive-review) match this
policy. Investigate unexpected targets separately. The decision calls for
no pruning, redirects or new translations. Any future change needs a
separate review of the affected sections and languages.

## Offline archive review

After a build, use the committed public registries and generated pages to
compare the section indexes with individual archive records. Keep the summary
outside the public checkout.

```sh
npm run check:indexability -- --archives --summary ../archive-audit.json
```

Read `archives.groups` by section, level and locale. These rows cover
projects, strategy, grants, years, ecosystem, video and newsletter. Each
page contributes to one canonical category. The `self` count means the
canonical URL matches the page. The `default_language` count requires the
same route in the default locale. The `original` count covers newsletter copies
that name their original post. The `other` count includes missing,
ambiguous and unexpected targets. Review the main audit errors alongside
these counts.

The `sitemap_loc` field counts direct sitemap locations. The `hreflang`
field counts pages that declare alternates in their HTML. A translated
page can appear in a sitemap cluster through an alternate link without an
individual location. A localized URL or canonical tag alone does not
establish translation quality.

For video and newsletter details, `archives.coverage` reports matched
records, missing routes and unlisted routes in every configured locale.
Redirects remain visible in the page totals and cannot satisfy registry
coverage. Gaps are observations for review. The optional report does not
change which routes are built, translated or retained.

- `archives.video.identity` groups public records by the YouTube ID parsed
  from each URL. Check `missing_url` and `unsupported_url` against the
  publisher's records. Review each local record in `shared_ids` separately
  before projecting evidence. A match alone cannot confirm publication.
- `archives.video.publication_pairs` counts public records containing an
  admitted upload timestamp and thumbnail for the same video ID. Compare
  that record count with `pages_with_video_object`, which counts rendered
  detail pages across locales. Session dates and local images alone do not
  meet the publication contract.
- `archives.newsletter.snapshot_date` dates the public snapshot.
  `latest_by_type` separates the most recent newsletter from announcements.
  The number of tagged records describes the snapshot contents. Check for
  missing issues through the approved export workflow before changing links.

The report uses no live publisher, indexing or HTTP data. Keep the existing
publication and localization decisions separate from these measurements.

## Redirects and hosting

HTML aliases load the shared generated redirect runtime synchronously. A
JavaScript-enabled request preserves its query string, repeated query keys and
fragment. The zero-delay static refresh is inside `noscript`, so it cannot race
the script. Without JavaScript, the static fallback reaches the canonical path
but cannot recover the request's dynamic query/fragment. If the script fails to
load, the visible continuation link remains available. These are HTTP 200 HTML
stubs on GitHub Pages, not permanent server redirects.

The [optional Workers adapter](../../edge/README.md) supplies a concrete HTTP 308
deployment option using the same generated map and a Static Assets origin.
It is unbound. A provider/zone and apex/www binding migration requires separate
authorization. Keep independent subdomain forwards outside that boundary, retain
GitHub Pages during migration, and verify all redirect headers and rollback
bindings before changing traffic. Apex robots rules cannot repair another
host's availability or downstream form/document crawler policy.

## Simulation and video metadata

The Institute domain, `https://activeinference.institute/`, is the confirmed
canonical home for these demos (decision confirmed October 26, 2026).
The twelve mirrored simulations use their exact-case HTTPS Institute URLs as
canonical, `lang=en` and individual descriptions. Their original provenance at
ActiveInference.org is retained. The original site's metadata is independently
owned; this change does not claim to alter it. Mobile-only presentation patches stack overlapping panels and restore reachable
controls in seven demos. Original model scripts and desktop calculations remain
unchanged. Simulation bodies retain their vendored security behavior, while indexability checks now
require their metadata instead of exempting it.

Video detail pages are transcript/reference archives linking to external watch
pages. Their current public records contain session dates, not verified upload
timestamps. The renderer no longer invents a default upload date, appends a
fabricated timezone, assumes a thumbnail exists, or substitutes a generic social
card into VideoObject metadata. Normal page metadata and English archive
canonicals remain. Restoring rich-result markup requires authentic publication
timestamps, verified representative thumbnails and a deliberate watch-page
experience; metadata alone cannot establish eligibility or Google indexing.

The public export may supply `youtubePublication` on a `videos.json` record
after the publisher confirms the exact `youtubeId`, original `uploadDate`
(timestamp with seconds and a UTC offset or `Z`), and a representative
`thumbnailUrl` (HTTPS `i.ytimg.com/vi/<same-id>/<size>.jpg`). Omit the whole
object until all three fields are confirmed. Do not edit the generated registry
or infer a URL from the video ID. The transcript projection preserves the
reviewed object even for sessions without a Journal transcript.

`npm run check:transcripts` detects stale or partial evidence. After a build,
`npm run check:indexability` checks each JSON-LD VideoObject against the public
registry for that route, including localized archives. These offline checks
cannot verify the publisher's timestamp or thumbnail availability.

The renderer adds a video description to the existing JSON-LD graph only
when the registry and transcript projection agree on the reviewed fields,
the session has a title and the HTTPS watch link identifies that video.
The transcript checker rejects publication evidence on HTTP links and
on watch URLs with repeated video parameters, including blank duplicates.
The graph uses the public watch URL. The watch link remains prominent in
the page header. The site embeds no player and supplies no direct media URL.
The archive retains its English canonical across locales.

Run `node --test scripts/test_video_metadata.mjs` to exercise both outcomes
in memory. The synthetic pair checks the renderer without adding examples
to the public export. Before publication, review each real date and image
at the source, rebuild, run the offline gates and inspect the rendered page.
Assess watch-page eligibility separately after deployment.

## Current participation information

The [current public Symposium program](https://2026symposium.activeinference.institute/)
confirms November 12–13, 2026. Both streams start at 12:00 UTC; the Day 1 keynote
starts at 13:00 UTC. The registration wording matches those two days. The
presentation call closes at the end of October; no unverified cutoff timezone
is invented. The website's current-edition copy, cards and translation keys are
aligned; historical edition dates remain unchanged. The public calendar is
refreshed from its source feed rather than hand-edited to invent schedule data.

Fellowship's primary action reaches its application requirements, alongside an
email action with the documented subject. Its informational shortlink remains
unchanged. The homepage prioritizes learning, projects, events and audience
pathways; export mechanics remain on the sources/methods page. Interns, fellows, donors
and Symposium participants have explicit next steps. Undated membership and
recording estimates have been replaced by public catalog counts labeled as
indexed resources, repositories, project guides and video sessions. On narrow
screens, the hero no longer reserves empty viewport height above those actions.
The tablet header also wraps its search and controls horizontally, avoiding a
608 px header that previously pushed content below the fold.

## Accessibility and font loading

The footer build stamp uses opaque theme-aware muted text, retaining its
secondary role without the former 0.55 opacity. Real-browser checks calculate
normal-text contrast after each theme transition settles.

Focused menus now keep ARIA state consistent with visible disclosure state.
Escape dismisses a focused menu and restores the disclosure button; focus
alone does not claim expansion. The focus-within CSS fallback is limited to
navigation without JavaScript.

Local fallback font metrics were derived from the shipped Inter Tight and
Fraunces font tables and the corresponding Arial/Times New Roman advances.
Site-only fallback faces leave the canonical design-system export untouched.
Three cold profiles per viewport, with 600 ms font-response delay, reproduced
a desktop layout shift around 0.093 (one 0.168 sample). Measured regular and
bold fallbacks reduced it to about 0.0011; mobile remained below 0.001. These
are controlled local font stress tests, not PageSpeed or field-performance
measurements. There is no claim that a production Lighthouse score or CrUX
population improved before deployment and observation.

## Build identity and deployment custody

`version.json` separates `source_fingerprint` (the institutional export) from
`website_source_fingerprint` (website source, authored assets and vendored demo bytes). The
latter changes for source/CSS changes even when the export is unchanged. The
checker independently recomputes it, including Unicode path ordering. Export
timestamps remain reproducible; no build clock is fabricated as page `lastmod`.

`data/public-html-files.json` records the generated HTML and retained demos.
[Public artifact staging](../../scripts/stage_public_assets.py) includes that
inventory, public assets, explicit crawler outputs and the verified public
export manifest with every payload. It refuses stale source identity, unsafe
paths, symlinks, source-tree output locations and an existing destination.
Unlisted source, documentation, audit evidence and credentials stay outside
the artifact.

The [manual Pages workflow](../../.github/workflows/pages-manual.yml) is a prepared
owned-workflow option. It does not run on pushes. It builds and checks source,
requires unchanged committed output, stages a public artifact and writes
`deployment.json` containing the actual workflow commit/run and source
fingerprints. Adoption requires selecting Actions as the Pages source and
retiring concurrent branch publishing. It has not been dispatched here.
Managed-workflow runtime warnings are distinct from a deployment failure.

## Triage an indexing alert

1. Confirm the property and exact host. Filter the domain report by the
   [website sitemap](https://activeinference.institute/sitemap.xml) to
   isolate submitted pages. Also review unsubmitted examples by host.
   Inspect the current URL before acting on an older report.
2. Compare the affected path with that host's Googlebot rules. The
   [website rules](https://activeinference.institute/robots.txt) allow
   crawling. [Substack's rules](https://activeinferenceinstitute.substack.com/robots.txt)
   exclude the subscription flow. Keep working signup links. Check that
   the [publication sitemap](https://activeinferenceinstitute.substack.com/sitemap.xml)
   lists public posts and omits the signup path. Escalate a blocked public
   post to the publication owner with its public URL and matching rule.
3. For a shop URL or shortlink, check the forwarding host and final
   destination separately. Use [shortlink monitoring](#shortlink-monitoring)
   to investigate a failed forward. Avoid changing the website's crawler
   files to address another host.
4. For a missing post, inspect the referring page. A relative email link
   can resolve as a post slug. Check the published original and the local
   archive independently. Fix a live link at its source using an approved
   contact or plain text. Keep addresses, query strings and raw inspection
   reports out of public issues. The offline `npm run check:links` check
   flags email-shaped local page links and publication post slugs without
   printing their destinations.
5. For an eligible page still awaiting indexing, verify the canonical,
   sitemap membership and incoming links. Request a crawl once if warranted.
   A queued request does not confirm indexing. Use URL Inspection to check
   the outcome. Reserve validation for a specific problem that was fixed.

## Search Console review, 8 December 2026

A full read of the Page indexing, Sitemaps, HTTPS, Security, Manual actions,
Core Web Vitals, Breadcrumbs and Video indexing reports found one source fix
(the `SearchAction` placeholder, #58). These findings describe that review.
Recheck new examples against the current deployment.

- **Server error (5xx)** came from Squarespace subdomain forwards pointing at
  Working_Groups files that had moved to `docs/governance/`. The forwards were
  repointed at the new paths. Run `npm run check:shortlinks` first for a 5xx on
  a shortlink host. A first-hop mismatch on either Working Groups shortlink
  indicates a registrar configuration difference. A matching hop followed by
  a non-2xx result points to the destination or a subsequent hop.
- **Blocked by robots.txt / indexed though blocked** (shortlink subdomains that
  forward to Coda/Superhuman forms) depend on the destination host's robots
  policy, which this repository cannot change.
- **Not found (404)** examples checked then were stale. The redirect stubs
  returned HTTP 200 with intentional `noindex`. Verify new examples before
  classifying them as stale.
- For **Alternate page with proper canonical** and **Crawled - currently not
  indexed**, check the reported URL's `rel="canonical"` against the
  [localized archive policy](#localized-archive-policy). A locale prefix
  alone does not identify an alternate.
- **Video isn't on a watch page** concerns the viewing experience. A valid
  canonical alone does not establish watch-page eligibility.
- **Fourthwall shop pages** (`shop.activeinference.institute`) are served by
  Fourthwall; their indexing is outside this repository.
- Sitemaps, HTTPS, Security, Manual actions and Breadcrumbs showed no issues.
  Core Web Vitals has too little field data to report.

## Shortlink monitoring

The monitor combines the [on-site mapping](../../src/content/inbound-forwards.json)
with the [public external inventory](../../src/content/shortlink-forwards.json).
The Institute website maintainers own this inventory. The external registrar
configuration remains the source of truth for all configured forwards. Keep
private or opaque redirect targets out of the inventory and reports.

```bash
npm run check:shortlinks -- --report /outside/checkout/shortlinks.json
```

Start here if Search Console reports a server error on a forwarding host.
The checker requires the recorded first redirect status even for private
destinations. This catches a forwarding rule replaced by a generic HTTP 200
page. It also checks exact public destinations when recorded and follows
each chain to require an HTTP 2xx final response. A changed private target
that keeps the same status and reaches a working page still needs manual review.

The on-site inventory shares one `redirectStatus` across its hosts. External
records carry individual statuses. `observedAt` dates the first-hop survey.
An external `lastCheckedAt` records the latest confirmed end-to-end check
retained for that host. Leave it unchanged or absent after an inconclusive
probe. Compare any changed status with the registrar before updating either
inventory. Never store a private resolved URL in the repository.
Responses of 403, 429 or 999 on explicitly marked bot-blocked forward records
remain unverified and require human confirmation. The JSON report contains the
public shortlink, status, result and check time. Record confirmed registrar
repairs in the inventory and rerun the check. A failed
[shortlink workflow](../../.github/workflows/shortlink-monitor.yml) calls for
triage in its job log. It runs weekly and can be dispatched manually.
GitHub Actions also annotates failed hosts as errors and inconclusive hosts
as warnings. The annotations use only the public shortlink and response
status. The job summary lists every public host label, its matched first
redirect, the stage that supplied the last observation, HTTP status, outcome
and category. It omits destination URLs and response bodies. A queued run
with no jobs supplies no live evidence.

In a shortlink JSON report, `matchedRedirect` records the first status only
after the configured status and any public destination match. A null value
means that no matching redirect was confirmed, including in offline mode.
A destination transport error after a matched redirect leaves destination
availability unresolved. Recheck from an independent network before asking
for a forwarding change. A matched redirect alone cannot establish that a
private target is correct.

## Reproduce

```bash
npm run build
npm run check
CHROME_BIN=/path/to/chrome npm run check:browser
CHROME_BIN=/path/to/chrome WEBSITE_AUDIT_OUTPUT=/private/evidence npm run check:audit-browser
python3 scripts/stage_public_assets.py --output /new/public-artifact
python3 scripts/check_live_export.py --commit <40-character-sha> > /private/evidence/live-export.json
```

The browser check verifies actual viewport dimensions, URL-tail redirects,
no-JS/script-failure behavior, themes, keyboard disclosure, resource and search
surfaces, RTL navigation, audio stop state and simulation controls. Preserve
its receipts and original failures. It is scoped acceptance, not a blanket
WCAG conformance or scientific-validation claim. Google validation/indexing
requests must follow verified deployment and target only repaired categories.
