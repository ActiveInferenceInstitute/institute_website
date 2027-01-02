# Changelog

All notable changes to the Active Inference Institute website are documented here.
This project follows [Semantic Versioning](https://semver.org/).

## Unreleased

- Keep pymdp in the computational tools guide and send former project links there.
  Check each language's project list for links left behind after a listing is removed.

- Make the full check faster. The five checks that read every generated page now use all
  processors, read each page once and remember the files that links point to. The quick
  checks run first, so most mistakes show within a minute. On one machine with two processors
  the full check went from 533 to 215 seconds. No check, rule or message changed.
  `CHECK_JOBS=1` runs everything in one process.
- Correct headings and introductions of the Board, Officers, and Scientific Advisory Board
  pages in ten languages. Several called the Officers military officers, and some were cut
  off or mixed two scripts. The new texts are machine-drafted.
- Show the seven Directors of the term from 1 January 2027 in the Board directory. Andrew
  Pashea and Pablo Fernandez-Maquieira are new. The four Directors whose term ended keep
  their entry in the public directory as *Board Member (through 2026)*. Project and
  governance data no longer name a current Board role for them or for Daniel Friedman, who
  serves as an Officer.
- Add the 2026 Scientific Advisory Board with 32 advisors to the past cohorts. The cohorts
  of 2022 to 2025 are unchanged. The introduction, the year headings and the member counts of
  that section are now in all twelve languages.
- Keep translated headings when a number in them changes. The headings of the Directory,
  Resources, Open Source Map, Sitemap and past-cohort sections hold the number apart from the
  text, so a new person, project or year needs no new translation. The new headings are
  machine-drafted in eleven languages.
- Describe the 2026 Board in the past tense on the Structure and Board pages, in all
  12 languages, now that its term ended on 31 December 2026.
- Add an advisory pull-request smoke workflow (`.github/workflows/pr-smoke.yml`) that runs only
  `./run.sh lint` and `./run.sh fast` on path-filtered changes. The full build, browser checks
  and manual Pages staging stay in `ci.yml` and `pages-manual.yml`.
- Remove statements about separate hubs and content still being migrated. The 2025 overview,
  Strategy, Project Preparation, Affordances, and Wave Hypothesis pages now say that their short
  link leads to the page itself, or simply what the page holds, and no longer link back to
  themselves. The new texts are machine-drafted in eleven languages.
- Say on the EduActive page which of its 12 Ecosystem projects are active and which are archived.
- Tag the short links to 2025 and 2026 *overview* instead of *planning*.
- Word the pages so that they stay true after the end of 2026. The 2026 overview, the
  History page, the list of annual reports, and the short links to 2025 and 2026 no longer
  speak of an ongoing year, a year ahead, or a separate hub that forwards to the same page.
  Year pages say *Newsletters from 2026* instead of *Latest newsletters*. The Scientific
  Advisory Board page says when applications for 2027 closed.
- Hide events that have ended from the table on the Activities page, by the rule that the
  calendar uses. Before, the table kept every row until the next data refresh.
- Say on the EduActive page which of its 11 projects are active and which are archived.
- Say on the Directory page what it lists, and where recordings and newsletter issues are.
- Correct the *Type* label of filters and tables. Seven languages showed the verb *to type*.
- Keep the space between emphasized words in the public introductions. The Structure,
  Education, and PyMDP pages ran words together, such as *ManagesGrants* and *byandto*.
- Nest the headings inside an introduction under its title. They stood at the level of
  the title or skipped a level, which made the page outline wrong for screen readers.
- Say on the Sitemap page what it lists. It claimed every public page, but recordings
  and newsletter issues are only in the video library, the newsletter archive, and the
  XML sitemap. The new text links both, in all twelve languages.
- Report the result of the video filter in the language of the page. The line changed to
  English as soon as the page loaded.
- Close the filter box on the Open Source Map page, which left its HTML incomplete.
- Name all 19 checks of the full gate in the guides. A test compares the lists with
  `package.json`.
- Show on the Officers page that Daniel Friedman is Principal Investigator of the Research
  Fellows program, with a contact address for him. Every other page keeps the general address.
- Say on the AI²C page that AI²C is an Ecosystem project. The page still said that the
  Institute hosts it, and called AICACP the Institute's other alignment project. The two
  texts change in all twelve languages. They are now in Korean, where they were in English,
  and the opening is complete in Chinese, where it broke off after one sentence.
- List five community-based projects with the Ecosystem projects: AI²C, Myth of Objectivity
  Hypothesis, Perspective Architectures, The Foundations of Ideology, and Wave Hypothesis.
  They were in the list of Institute-hosted projects. Their pages and addresses stay.
- List the Active Inference Cycle Book for Self-Knowing under archived projects. Its page and
  address stay. Correct the notice on archived projects in Japanese and Arabic, and
  translate it into Korean, where it was still in English.
- Refresh the public facts from the settings register: the number of active projects, the
  second edition of the partner terms, and the two working group notices.
- Refresh the stars, languages, update dates, and archived state of the 35 listed
  repositories, which were from July. `scripts/sync_repositories.py` now does this from
  saved GitHub answers and stops when a repository was renamed or is not public.
- Bring the roles in the project data and the governance graph in line with current
  appointments. Three people no longer carry the facilitator role. No role was added.
- Update nine Institute project descriptions in the directory, project feed and detail pages.
  List Alexander Sabine as Seasonal School lead and describe the Textbook Group
  through its recorded discussions now that the first Fundamentals cohort has ended.

- Add a sign-up page at `/signup/`. It explains the Textbook Group form and the newsletter
  before a visitor leaves the site, says what happens after the form is sent, and has a
  plain privacy notice. The page can count sign-ups for the Institute's Google ad grant.
  This is off: no tag, cookie or Google request is on the site. If it is switched on, only
  visitors who come from an ad are asked, and nothing loads unless they choose Allow.
- Correct the address of the CogNarr page. It is now `/projects/cognarr/`, and the misspelled
  `/projects/cognarn/` redirects there in every language. The project list also shows the
  facilitator's new descriptions, and the project data links cognarr.org.
- Describe the CogNarr project in its facilitator's own words, and link the project's site,
  cognarr.org. Both descriptions are new for 2027, and all 12 languages have them. The old
  sentence about a *minimal viable incubation platform* is gone.
- Say on the Fellowship page how a Research Fellow asks for computing resources, facilities, and
  training workshops: by email, with each request handled individually. The Programs page no
  longer promises these to every Fellow. The new section is in English in every language until a
  speaker reviews a translation.
- Refresh the page list of the public guide after its sections were rebuilt and put in
  alphabetical order. It holds 187 pages: four were merged into others and are retired,
  seven have new titles, and most have a new section. Every page keeps its number, so
  older addresses still open.
- Bring the History, About, and Ecosystem texts in line with the corrected public guide.
  Claims without a record are gone, such as *dozens of individuals* and *cutting-edge*.
  The largest Advisory Board cohort is described for its year, 2024. The first Board
  meeting has its date, and the newsletter text says which months the archive holds.
  The eleven translations of the History page match.
- Let links follow the public facts. When a fact has a new address,
  `scripts/apply_institute_facts.mjs` gives it to every link that repeats it, in all
  languages, and keeps the old address working. A changed sentence is only listed, because
  a person approves it with its translations. The facts file can now be refreshed from a
  saved read, which stops if a row is missing or a fact disappeared.
- Compare the site with the public facts. [`src/content/fact-bindings.json`](src/content/fact-bindings.json)
  names the fact behind 121 links and 19 wordings, and the checks fail when the two differ.
  Refresh the facts file from 325 to 390 facts: the archive of all six Symposia, the
  cohort playlists of the Textbook Group, the calendar feeds, and facts on GEO-INFER.
- Link version 3.4.1 of the 2026 Presenter Program, which corrects one abstract at the
  presenter's request. Add the books of abstracts of 2024 and 2025 and the third
  recording of 2021 to the Symposium page.
- Make the refresh of the video list repeatable. A script copies the YouTube dates and
  thumbnails from the Institute's resource catalog and refuses a partial read. Another
  keeps new video titles in English. A transcript run keeps the excerpts that pages
  already have, and the number of recordings no longer needs a new translation.
- Keep the browser check from failing when a redirect page leaves while it is being read,
  and keep the timing of gates that were not measured again.
- Name the release commit of 4.0.4 as it is in the rewritten history, so that the release
  check passes in a new clone. Both commits hold the same files.
- Add the guide's ten new software pages to its page list and sitemap: ActiveInference.jl,
  JAX, NumPyro, PyTorch, Stan, DisCoPy, bnlearn, ngc-learn, cpomdp, and THRML. Refresh two
  descriptions. Document how to confirm a page's number without a browser.
- Translate the programmatic directory, resources, shared tables and link lists in
  every locale; emit a locale-specific search index and search URL; mirror the
  layout with logical CSS properties for right-to-left Arabic; keep titles within
  search length limits without repeating the brand; publish Article structured
  data and a canonical `og:url` on archived newsletter issues; strip archived
  email click-tracker links and replace retired hosts; validate the vendored
  simulation demos' CSP, local fonts and external-anchor safety; and align the
  citation version, release notes and site checks.
- Give every public Institute video a page. The video list grows from 694 to 947
  records, and 929 pages play their video. Existing pages keep their addresses; one
  page of a video that was listed twice redirects to the other. Pages of private
  videos stay, without a player. Fourteen older pages now link to the right recording.
  New titles are held in English until a speaker reviews a translation, and speaker
  labels such as `SPEAKER_00:` no longer appear in new transcript excerpts.
- Help search engines and AI assistants find the pages of the public Institute guide. Its
  host serves no sitemap, and its pages need JavaScript. Publish `sitemap-guide.xml` and
  the page list [`data/guide-pages.json`](data/guide-pages.json), announce them in
  `robots.txt` and `llms.txt`, and link each field page to the guide's page on the same
  field or to its list of fields. Refresh five guide addresses in the public facts file.
  Claude, an AI model, wrote the 22 translations of the two labels.
- Play each public video on its own page, in YouTube's privacy-enhanced player, and
  describe it to search engines with its YouTube date and thumbnail. The player is the
  site's only embedded third party. The security policy opens to it on those pages
  only. Private and unlisted videos get no player. Claude, an AI model, wrote the 11
  translations of its two labels.
- Correct the translated title of the Applied Active Inference Symposium in eight
  languages. Five had an opening quotation mark with no closing one. Claude, an AI
  model, wrote the new titles.
- Link the 2026 year in review from the 2026 page, the annual reports list, and the
  communications page, with the Battleship game and the Battleship, chess, and
  FEP_Formal repositories it features. Register those links and the Institute's Telegram
  channel. Claude, an AI model, wrote the 11 translations.
- Show the Institute's name as "Active Inference Institute" in Arabic, German, French,
  and Russian, where one page carried a wrong machine translation of it.
- Open the Active Inference page with a plain definition, a short account of how the
  theory works and where it comes from, and a "Start learning" button. Search results
  now show it as "What is Active Inference?". Claude, an AI model, wrote the 11
  translations.
- Give every field page "Start learning" and "Get Involved" as its first buttons. The
  first button used to open a source outside the site. Name the overview page
  correctly in their breadcrumbs.
- Name the series, number and, where needed, the date in every video page title. 337
  pages used to share a title with another page, 143 of them Textbook Group sessions.
- Write each search description as a complete text. 317 used to be cut off with an
  ellipsis.
- Prepare the newsletter archive for the move to `newsletter.activeinference.institute`.
  Once a refreshed export names a post at that address, its archive copy names the
  post as the original and leaves the XML sitemap. Nothing changes until then.
- Show the session number on three livestream pages and in the video list, where the
  source of a rich-text cell appeared instead.
- Show the approved description of the Applied Active Inference Symposium, on its page
  and in the project list: one project that has put on the Symposium every year since
  2021. Link its public repository. Claude, an AI model, wrote the 11 translations.
- Publish the Institute's 390 public facts as one file,
  [`data/institute-facts.json`](data/institute-facts.json), and link it from `llms.txt`.
  It includes the legal name, EIN, mailing address, officers, and official links, each
  with the date it was last checked. Approved by the President on 24 December 2026.
  Many are facts that the public guide states, such as the working group rules, the
  terms editions, the addresses of project workspaces, and the version, DOIs, and
  licenses of Generalized Notation Notation.
- Add field pages for Quantum Information and Artificial Intelligence, and extend the
  Neuroscience, Ecology, and Robotics pages with reviews of specific experiments. The
  five pages add 35 papers to the bibliography, each linked by DOI. Titles and summaries
  are translated in 11 locales by Claude, an AI model. The reviews, and five reworded
  passages on the three older pages, show in English until a speaker reviews a translation.
- Link the public guide at its new address, https://guide.activeinference.institute, from
  the Learning page and `llms.txt`.
- Count the projects newly linked to the Active Inference and Free Energy Principle
  topic maps in the public ontology data. No page text changes.
- Show the descriptions that the facilitators approved for Geometric Inquiry Theory,
  cpomdp and Model-Centric Cognition, on their pages and in the project list. Claude,
  an AI model, wrote the 11 translations.
- State on the Internship page that the Institute replies to each application by email
  within two weeks, in all 12 languages. Claude, an AI model, wrote the 11
  translations.
- List the 19 Active Inference field pages in `llms.txt`, each with its one-line
  summary, so that AI assistants can find them. The list follows the field pages
  and updates with them.
- Fix the "Page not found" page at nested addresses such as `/projects/missing/`. It
  loaded without styles and its links led to further missing pages, because they
  were relative to the missing address. They now start at the site root.
- List six Ecosystem projects from the Institute's project proposals: Active
  Inference Loop Architecture, ROC-GIT-EFE, Holographic Active Inference,
  Question42, One Operator, One Live Zone (AlphaDynamics) and the Thermodynamic
  State-Space Model (TSSM). Each page links public materials checked in a browser
  and states that a listing is not funding, partnership or endorsement. Claude, an
  AI model, wrote the 11 translations.
- Show the AEOS resources sentence in Korean. Claude, an AI model, reviewed the
  translation because no Korean speaker was available.
- List the Active Inference Ontology and the Active Entity Ontology for Science
  (AEOS) under EduActive, the education unit, on the Structure, EduActive, Projects
  and AEOS pages, in all 12 languages. The Structure summary also places the Active
  Inference Journal under EduActive, as the unit pages already did. Correct the
  translated name of AEOS where its abbreviation or wording was garbled.
- Show the past year of sessions for repeating calendar events, such as the Textbook
  Group and RxInfer.jl meetings. The calendar page now lists 444 events, up from 308.
- Record that the first Textbook Group cohort on Fundamentals of Active Inference
  finished in December 2026, and link its session recordings. Update the Textbook
  Group, Fundamentals, Learning and 2026 pages and their 11 translations.
- Add Megan Shabram, Michał Piekarski and Victoria Klimaj to the 2027 Scientific
  Advisory Board on the Structure and advisor pages, in all 12 languages. The list
  now has 85 members.
- State the Board term in the 2026 annual report as two years from 1 January 2027,
  in place of "2027–2029", in five summaries and their 11 translations. The archived
  newsletters keep their original wording.
- Refresh the calendar from the public feed. Correct the CogNarr meeting time and
  add recent streams and the January to March sessions. Describe the date on the
  calendar page as the site's last data update.
- Link "Weekly Update" in the introductions to the weekly page.
- Record the 20 December capture date for the newsletter archive. The posts, links
  and images are unchanged.
- Rewrite the RxInfer.jl topic introduction, which had lost words and links in
  the source export, and show project counts on topic pages with the correct
  singular or plural wording in each language.
- Show the English text where a machine translation was garbled, until a speaker of
  the language reviews it. This affects 1,829 current strings in Korean, 65 in
  Japanese, 40 in Chinese and 15 across seven other languages. The translation check now
  rejects stray underscores, a literal `title` and placeholders that differ from
  English, and the translator leaves the held strings alone.
- Fail the translation check when the extracted string list no longer matches the
  text the site renders. Refresh the list and add the 29 strings it was missing to
  all 11 language catalogs.
- Replace placeholder identifiers that appeared as Korean, Japanese and Chinese
  text, such as `surprise_over_value` on the Korean economics page. The translator
  and the translation check now reject such values.
- Point the shared footer, resource directory and media pages to the Active
  Inference Insights playlist on YouTube in place of the discontinued Podbean
  feed. Archived newsletter pages retain their original text and route the two
  retired audio links to the video archive and Insights playlist.
- Document the [localized archive policy](docs/operations/INDEXING_FOLLOWUP.md#localized-archive-policy)
  and distinguish English text fallbacks from canonical URL choices.
- Let the live release checker spend longer on individual files within its
  shared deadline. Keep both default timeouts and both anchor checks.
- Report overlapping YouTube IDs and unresolved watch URLs in the archive
  audit. Reject publication evidence for HTTP links or ambiguous watch IDs.
- Include reviewed governance copy in translation audits and report which
  curated archive sections fall back to English with `--archives`.
- Check Board appointments and past advisory cohorts across all locales.
  Count directory profiles separately in browser reports.
- Record document readiness in browser checks. Give standalone simulation
  files up to 15 seconds to finish loading their resources.

- Translation script: add `I18N_API_OMIT_TEMPERATURE=1` so hosted models that reject
  `temperature: 0` (newer Claude models on Anthropic's OpenAI-compatible endpoint) can be
  used. Default behaviour is unchanged. Covered by the offline translator test and the
  hosted-API recipe in the internationalization guide.

- Label Board and Scientific Advisory Board profile cards as directory selections
  across all locales. Link to dated appointments from both directories. Compare
  the annual advisory list across sources and rendered locales in the offline
  tests. Group the new wording in a single cross-language catalog for review.
  Add the [P3IF publication and versioning guide](docs/operations/PUBLICATION_AND_VERSIONING.md).

- Leave invalid translations for review and show the English source when a
  translation adds, removes or duplicates interpolation slots. This removes
  a visible translation mask from both watch links on 692 Chinese video pages.

- 2026 year page (`/years/2026/`): bring the month-by-month overview up to mid-December 2026.
  Add September, October and December, extend November (Symposium, Working Groups, Board
  2027–2029, SAB 2027, Substack newsletter), list all four Quarterly Roundtables, and correct the
  Roundtable #2 date to June 29. Refresh the Annual Reports index summary and the generated pages.

- Symposium page: register the always-open Symposium get-involved form short
  link (`official-symposium-involved-shortlink`, `ok: false` until the new
  subdomain's certificate is live) and reference it from the Symposium project
  page. Links to a source with `ok: false` are not rendered, so this change
  publishes nothing visible until the live check passes and `ok` is set to true.

- Document the 8 Dec 2026 Search Console review in the indexing follow-up
  runbook: which report reasons are expected and which sit outside the repo.
- Search and discovery (8 Dec 2026 Search Console review): drop the WebSite
  `SearchAction` from the structured data on the root and locale homepages.
  Google retired the sitelinks search box, and the `?q={search_term_string}`
  template was being fetched literally, which produced placeholder `/search/`
  URLs in the Excluded by 'noindex' report. The `/search/` page itself and its
  `noindex` policy are unchanged.
- Search and discovery (DAF's 30 Nov 2026 Search Console audit):
  - The homepage title and meta description lead with Active Inference and what
    visitors get (free courses, livestreams, the textbook group, open research),
    translated in every locale. A title that already starts with the brand no
    longer gets the "| Active Inference Institute" suffix.
  - The Organization `sameAs` and the footer gain the GitHub organization and the
    Substack newsletter.
  - The Learn menu opens with "Start here", which links to the newsletter's Start
    here page. Navigation items can now name a registered live source.
  - `/llms.txt` maps the entry pages for language-model readers. It states that
    this site is CC BY 4.0 and that other Institute materials default to
    CC BY-NC-SA 4.0.
- State in the Open Source program summary that CC BY-NC-SA 4.0 is the
  default, and that GNN from v5.4.0 and GEO-INFER from v0.5.0 use their own
  licenses. Refresh the generated program catalog and export manifest.
- Adopt the published GNN v5.4.0 pin, and state on the open-source page that
  GNN licenses its tooling under Apache-2.0 and its specification and
  documentation under CC BY 4.0 from v5.4.0.
- Refresh the generated public narrative export and manifest.
- Link the final 2026 Symposium book and recordings from the public site.
- Stage each reviewed public export payload with an exact hash and restrict
  staged source paths to the declared manifest contract.
- Add bounded, credential-free live readback for the website version, Board
  page and all declared export files.
- Qualify the GNN importer at v5.1.0 against the pinned exemplar.
- Update interactive calendar filtering from the visitor's clock while
  retaining the deterministic static snapshot. Link the Board page to the
  adopted Bylaws record and add desktop and mobile governance checks.
- Report missing locale keys and multiline drift without writing translations.
- Publish the final 6th Symposium program and book, translate the page into
  all 11 supported locales, and update the home-page pathway after the call
  for presentations closed (#18, #19, #20).
- Bind the website build identity to the reviewed public export manifest and
  declared inputs. At `ae74478729`, the live version, all 44 manifest files,
  and the Board route matched the reviewed commit.
- Add composable local/CI gate arms, keeping the default on existing fast tests.
- Run expensive build/full/browser checks once; reuse the same checks before the separate manual deployment.
- Extract pinned GNN conformance into the shared local/CI command and document its canonical pin schema.
- Add a checked flat documentation index and generated local gate measurements.
- Canonicalize temporary fixture roots on macOS and avoid rerunning indexability controls in the full gate.
- Bind offline GNN exemplar receipts to a reviewed per-revision SHA-256; reject unrelated models before issuing pinned conformance.
- Derive the GNN timing note from the recorded commands, so an arm that fetches the pinned exemplar no longer reads as offline.
- Record the 6th Symposium final program and book updates (#18), their eleven-locale localization (#19), and the homepage pathway improvements (#20).
- Retire the obsolete project-page overwrite generator while preserving maintained page JSON.
- Localize project catalog labels, accessible controls and locale-formatted counts; preserve independent affiliation filters.
- Validate unique ontology ideas separately from per-tree membership and edge counts.
- Review the selected older multiline and UI catalog copy in all eleven locales; preserve scientific qualifications, source identifiers and machine-translation notices. This is not human linguistic certification.
- Render archive text entities and escaped Markdown punctuation once, preserving literal code and fence lengths, producer link destinations and declared image alt text.
- Derive GNN timing claims only from recorded arms; partial measurement sets no longer invent exemplar handling for unmeasured phases.


## v4.0.4 — 2026-11-08

- Publish the ten current directors under their approved names while retaining existing public directory links.
- Direct volunteer inquiries to Discord and internship applications to the current form across all locales.

## v4.0.3 — 2026-11-06

- Project current public memberships from canonical Institute positions, preserving privacy and appointment history.
- Cover malformed position data and historical-role exclusion with producer and renderer regressions.

## v4.0.2 — 2026-11-06

- Keep package and lockfile release versions synchronized, and reject inconsistent metadata in the offline site contract.
- Exercise stale and malformed lock metadata with real-file controls and document the version-before-build release sequence.

## v4.0.1 — 2026-11-05

- Synchronize the public Bylaws record with adopted version 1.1 (September 18, 2026) and rebuild the public site.

- Add full-text newsletter search, year/format filters, shareable filter URLs and no-results/reset states, translated in every locale.
- Link adjacent archived posts and populate year hubs with their latest exported monthly newsletters.
- Improve palette text/button contrast with site-only foreground roles and measured hover checks; preserve the canonical design-system export.
- Run the complete browser suite sequentially with isolated evidence directories, bounded teardown and real subprocess failure controls.
- Add newsletter and focused contrast/interaction browser regressions to every CI runtime job.

- Correct the 2026 Symposium dates to November 12–13 on the year overview and Working Groups pages, including translated copy.
- Refresh the complete Substack mirror through September 2026 and remove the withdrawn June newsletter paragraph.

- Preserve query strings and fragments in JavaScript-enabled HTML aliases; retain explicit no-JS/manual fallbacks and shared mapping controls.
- Add exact-case simulation metadata, remove unsupported video upload-time rich-result claims, align the 2026 Symposium to its current public program, and improve fellowship/newcomer actions.
- Repair keyboard menu dismissal and footer contrast; add measured local font fallbacks and real-browser responsive/interaction checks.
- Separate website source identity from export provenance; prepare a public-only artifact stager, manual Pages workflow and unbound HTTP 308 adapter.

- Run the full offline website gate on Python 3.15 with Node 22 in CI, alongside
  the existing Python 3.12 jobs. Preserve upstream locale and indexing controls
  when integrating public research validation.
- Bibliography titles and DOI labels resolve to registered individual works.
  Collection pages cannot masquerade as paper destinations. Canonical research
  metadata and public projections include verified bibliographic corrections.
- Registry-source discovery supports nested consumer checkouts. Past-cohort
  exports retain names while withholding unregistered or unavailable links.
  Obsolete unreachable source records are retired from the public manifest.
- Offline gates exercise source discovery, citation identity, canonical-origin
  fragments and real local HTTP failures. Live checks validate HTML anchors,
  enforce shared deadlines and provide safe per-source JSON reports. Empty
  inventories fail; partial and bot-blocked checks never refresh evidence.
- Design-system validation discovers upstream sources across nested checkout
  layouts. Explicit missing source overrides fail closed. The offline gate runs
  real-file controls for discovery, stale CSS/fonts, overrides and standalone
  fallback behavior.
- **SAB export freshness reconciliation (2026-10-25).** Regenerate the historical
  cohort projection through its existing sanitizer from the committed source;
  align two verified source records and retain historical aliases. Update six
  public profile URL values without changing cohort membership or private
  registries. Source-bound freshness and producer-2 privacy validation pass.
- **Indexing and route recovery (2026-10-25, prepared for review).** Expand legacy aliases across locales; preserve explicit language and shared asset URLs; restrict 404 recovery to known destinations. Declare English archive bodies, restore newsletter collection sitemap alternates, and omit unevidenced per-page modification dates. Add a generated-output indexability gate, bounded live HTTP inventory tooling, and an optional 308 handler for a separately authorized HTTP boundary. No production or Search Console change is made by this patch. See [the measured handoff](docs/operations/INDEXING_REPAIR_2026-10-25.md).

- **Validator traversal (2026-10-13).** Skip already-excluded tooling trees
  before descending, preserving the existing HTML and simulation coverage.
  Retain diagnostic fixtures and fail on unreadable public paths. Verify the
  file inventory and permission-error controls with real directories and symlinks.
- **Locale completion and translation safeguards (2026-10-13).** Add 39 missing
  source strings in each of 11 catalogs, including working-group governance,
  participation and archive notices. Correct incomplete and mixed-language
  drafts against English while preserving earlier translations and machine
  provenance. Add strict completion, terminology, contact/placeholder and
  selected-key controls to the offline translator; preserve multiline prose,
  lists and existing emphasis. Cover failures with real local HTTP and CLI tests.
- **Localized hero actions (2026-10-13).** Route action labels through translation
  before escaping. Extract the previously missed controls and add 71 entries per
  locale, including the working-group reading and registration actions. Preserve
  registered destinations, proper names and publication titles. Test all locales
  and verify that the English extraction captures the actual action labels.
- **German UI copy (2026-10-13).** Correct the footer navigation's accessible
  name to “Fußzeile”, remove the unclosed quotation mark from the global search
  placeholder and capitalize the “Teilnehmen” participation label. Rebuild all
  German pages from the committed catalog.
- **Verified profile HTTPS variants (2026-10-13).** Repair the missing apex/www
  hostname variants for Adeel Razi, Sandeep Ramesh and Sebastian Alvarado.
  Update their registered destinations to verified HTTPS URLs, preserve historical
  URLs as aliases and align the renderer with the Python validation policy.
  Keep unverified subdomains and the existing HTTP certificate exception unchanged.
- **RCSI profile replacement (2026-10-13).** Replace Mick Thacker's retired
  individual profile with the approved official School of Physiotherapy staff
  page. Resolve historical roster URLs through registered aliases at render
  time, preserving the upstream public export and source identity.
- **CI runtime maintenance (2026-10-13).** Pin Ubuntu 24.04 and verified
  checkout, Node setup and Python setup releases by commit SHA. Use their Node 24
  implementations explicitly, retain the website's Node 20/22 validation matrix
  and disable unused automatic npm caching.
- **Browser process completion guard (2026-10-13).** Reject browser deadlines
  and signal termination even when Chrome returns exit 0. Remove unnecessary
  dump/virtual-time waiting from the synchronous calendar regression: read the
  DOM receipt through Chrome's protocol pipe and close Chrome explicitly.
  Disable fixture caching and record process completion metadata. Add real subprocess controls
  for normal completion, nonzero exit, missing executable, signal termination
  and a zero-exit timeout handler, plus fragmented UTF-8 protocol messages,
  delayed receipts, malformed responses and driver errors.
- **Calendar counts and roadmap reconciliation (2026-10-13).** Fix the
  undefined `scope` runtime error that interrupted calendar count updates.
  Share a count-neutral label between static markup and browser filtering,
  translated in every locale, and localize the upcoming/past count headings.
  Add renderer checks and a real-Chrome regression
  for all locales, with the original runtime error as a negative control;
  run it in both Node CI jobs. Reconcile stale backlog entries, document the
  13 offline sub-gates and correct the non-text contrast threshold reference.
- **DNS, HTTPS and indexing follow-ups (2026-10-12).** Build 450 static legacy
  redirect stubs from the shared taxonomy, including localized simulation filenames;
  fix locale simulation links and check their landing pages. Render on-site forwards
  as internal links, normalize HTTPS and retire dead-host anchors. Pin the 30 inbound
  forwarding destinations, canonicalize untranslated newsletter/video detail bodies
  to English, and exclude utility pages from the sitemap. Preserve deterministic
  lastmod dates and fix bare-GMT ICS offsets. Add redirect, link, domain and indexing
  checks; refresh hosting/DNS docs. Deployment of 4f339c0e passed both Node CI
  jobs and Pages; 13 live acceptance URLs returned HTTP 200 with committed bytes.
  Search Console recrawl remains an owner follow-up.
- **Working Groups go-live (2026-09-30).** The position paper is published on
  Zenodo (DOI 10.5281/zenodo.23066904) and the Working_Groups repository is
  public, so the six `working-groups-*` live sources are promoted to `ok=true`.
  The paper button links the Zenodo record page, matching the site's other
  Zenodo sources.
- **Working Groups page aligned with the position paper (2026-09-30).**
  `/working-groups/` is rewritten to match *Coordinating the Field* (AII Working
  Paper Series v1.0.0, DOI 10.5281/zenodo.23066904): the Field and domain working
  groups, year-one products, formation floor, seven-stage assessment framework,
  founding timeline, safeguards, participation routes, and a short Q&A. It
  replaces the earlier 19-group roster, which predated the paper's founding
  process. New live sources for the DOI and the Working_Groups charter,
  operating procedures, predecessor documents, and issues are recorded
  `ok=false` until the Zenodo record is published and the repository is public;
  a follow-up commit flips them at go-live. `/working_groups` (as cited in the
  paper) redirects to `/working-groups/`, and the Symposium page links the
  Charter Development Session.
- **Verified-findings sweep (2026-09-27).** Committed as `4e8905483a`: 21
  adversarial-review findings fixed (i18n coverage of the video table and
  knowledge page chrome; runtime JS label/count writers now read localized
  data-* attributes instead of clobbering server-rendered text; bibliography
  bars CSP-safe bucket classes replacing inline `style="width:N%"`; calendar
  ICS stamps preserve source UTC offsets; APG combobox pattern for the header
  search; locale-home JSON-LD graph; newsletter per-issue hreflang; feed
  guid `isPermaLink`; heading-order fixes). New `check:feeds` gate and three
  `check:site` arms (locale-subtree completeness, `source_fingerprint`
  staleness, i18n catalog integrity). The two pre-existing export-manifest
  sha256 staleness errors at HEAD were fixed by re-running the sanctioned
  InstituteOS `export-website` for the `projects` and `substack_newsletters`
  slices; the regenerated payloads are byte-normalized re-serializations with
  identical record content (29/29 line changes text-identical). Catalogs
  refilled to 4,743 entries × 11 locales (backlog + 82 new strings).
  Follow-up: floating calendar timestamps (29 records: 24 UTC, 3 Asia/Yerevan,
  2 America/Los_Angeles) now derive their UTC instant from the record's
  `timeZone` at build time via `Intl` (offset for the event's own instant, so
  DST is honored) and stamp as `Z` — previously those `.ics` downloads
  carried ambiguous floating times. Accepted trade-off: the runtime event
  count pattern is plural ("{n} upcoming events shown"); at n=1 a
  singular-aware phrasing is a catalog-content refinement, tracked in
  TODO.md.

- **i18n terminology repair passes (2026-09-25).** The `--fix` sweep ran against the
  committed catalogs via OpenRouter (2 passes `google/gemini-2.5-flash`, 1 pass
  `~z-ai/glm-flash-latest`), reducing findings 4,959 → 573 (85%). Only gate-passing
  candidates (`entryPasses`: protected-term verbatim + degeneration guard) are written, and
  every reduction is re-measured by the sweep's own post-write classification. The residual
  573 `omitted`/`verbatim-missing` entries failed the gate across all three passes and are
  accepted as the documented threshold (see `docs/operations/GATES_AND_VALIDATION.md` Gate 8); fixes
  land opportunistically in future catalog passes. Catalog commits: `fe8ba82011`, `74d7af7603`.
- **i18n terminology QA sweep (2026-09-24).** New
  `scripts/i18n_check_terminology.mjs` (`npm run i18n:check-terms`; unit tests
  wired into `check:i18n`) sweeps all 11 translation catalogs against the
  protected-term glossary (`KEEP_VERBATIM` + "Markov Blanket", with
  established per-locale renderings recognized for the three concept terms).
  First-run report across 11 catalogs (4,694–4,695 entries each): against the
  committed HEAD catalogs, 4,959 findings (2,242 **omitted** — concept term
  lost or garbled in translation, e.g. es "razonamiento activo" for "active
  inference", ja garble "アクティブインフェリエンス" — and 2,717
  **verbatim-missing**: brand/program terms rendered natively, e.g.
  "Instituto de Inferencia Activa"). An uncommitted 2026-09-07 re-translate
  catalog state measured 5,624 findings across 4,871 entries — worse than
  committed HEAD, and it was discarded rather than committed. The 2026-09-27
  sweep (above) superseded this whole question by refilling all 11 catalogs
  from scratch (4,743 entries each). `--fix`
  re-translates flagged entries through the existing masked offline pipeline,
  replacing a value only when the candidate passes the same glossary check;
  the run itself is blocked this sweep on Ollama capacity (server up but
  starved by concurrent GPU jobs) and remains incremental/resumable.
- **Cross-repo deep review pass (2026-09-04).** Findings from an adversarially
  verified review of the site, its gates, and the private export pipeline that
  feeds it; all gates re-run green after the changes.
  - Gates: shipped SVGs are scanned (script/handler/foreignObject); the export
    manifest is verified per entry against disk (existence, sha256,
    `record_count`) instead of only string-printed in HTML; PII scanning now
    covers HTML attribute values, JSON-LD bodies, `feed.json`, and `data/*.json`;
    canonical URLs are checked for exact per-page equality and the sitemap is
    set-equality-checked against the generated clean-URL page set;
    `check_internal_links` parses `srcset` and rejects `javascript:` hrefs;
    `GATES_AND_VALIDATION.md` lists regenerated from the script constants
    (23 required source IDs, 17 vetted hosts, current knowledge-table ids).
  - Private-infrastructure leaks removed from committed public data:
    `live-sources.json` `sourceBasis` strings no longer reference internal
    tool paths or the private wiki ("library/..." paths, "private wiki
    export"); a LinkedIn entry recorded as HTTP 404 is now `ok: false`.
  - Producer-1 gate hardening: the strict registry gate gained the phone-value
    scan; defense-in-depth validation now also covers `data/projects.json` and
    `src/content/pages/domains/*.json`; person/SAB URLs are no longer passed
    through the prose word-replacer (URLs were silently corrupted); records
    dropped by the public-safety filter now warn with the record id.
  - Presentation: `/search/` is `noindex,follow` and excluded from
    `sitemap.xml`/hreflang (JS-only shell was fully indexable across 12
    locales); feeds merge the newsletter archive (59 items, newest first) with
    `<lastBuildDate>` added and invalid-date items skipped; programmatic pages
    (newsletter archive, sitemap, simulations, video detail) wrap visible
    English strings in `tr()`; video records load in sorted (deterministic)
    order; `og:image:alt` no longer stutters on the homepage; PWA icons split
    `any`/`maskable`; `security.txt` omits `Expires` rather than falling back
    to a stale hardcoded date; duplicate nav entries ("START Docs",
    "Global Index") removed from `navigation.json`; site.js repo sorting is
    null-safe and redirects.js no longer double-slashes empty prefix
    destinations; `version.json` `pages` now counts sitemap-routed pages so it
    matches the strengthened sitemap check.

- **Agent-ergonomics docs pass (2026-08-31).** Docs-only; no rendered-output
  change. Root `AGENTS.md` gained a 30-second orientation ladder: repo/deploy
  model, canonical `package.json` command cheat sheet, and an offline gate
  table with observed runtimes and known-noise flags. Verified drift fixed:
  `scripts/AGENTS.md` npm table now includes `check:i18n`/`check:standalone`
  and matches the `check` chain; `docs/operations/GATES_AND_VALIDATION.md` corrected
  (11 sub-checks, 8 required JSON files, 35 repositories, derived record
  counts, complete gate-chain diagram). The completed 2026-08-02 review log
  moved to `docs/archive/REVIEW_LOG_2026-08-02.md` (pointer stub at root).
  Duplicate `## Unreleased` header removed from this file.

- **Deep-review fix pass (2026-08-30).** Verified findings from a full site,
  SEO, accessibility, and export-pipeline review:
  - Homepage stat cards now compute the two derivable metrics (verified public
    links, public repositories indexed) from the live content catalogs instead
    of drifting static values in `metrics.json` (was "52" repos vs 35 indexed).
  - `repositories.json` declared `count` corrected 37 -> 35 (actual array
    length; no consumer reads the field, but it invited drift).
  - Feed items no longer link `#publication-<id>` anchors that never render:
    newsletter-type communications are excluded from `feed.xml`/`feed.json`
    (their content lives under the `substack-newsletter-*` rows).
  - Producer-2 gate coverage widened to the four build-consumed slices
    (`programs.json`, `citations.json`, `calendar.json`, `videos.json`) in
    `sync_instituteos_public_data.py` `PRODUCER2_PUBLIC_JSON_FILES`.
  - Accessibility: all `color: var(--red)` text rules routed through the
    theme-aware `--accent-text` token (dark-theme #dc2626 failed WCAG AA at
    4.10:1); accent-swatch selected-state selector fixed (`aria-checked` ->
    `aria-pressed`); site-search combobox now manages `aria-selected` +
    `aria-activedescendant` and keeps non-option content out of the listbox;
    nav focus outline restored; PWA manifest gains `id` + maskable icons.
  - SEO: `minimalSeo` no longer strips JSON-LD for non-noindex robots
    directives; `twitter:image:alt` added; sitemap hreflang cluster excludes
    noindexed localized sitemap variants; VideoObject `uploadDate` guard.
  - Docs: GATING/TODO/README/INDEX/GATES_AND_VALIDATION counts and lists
    reconciled with `package.json` and checker constants (35 repos, 8 registry
    slices, `check:i18n`/`check:standalone` rows, `strategies_public` retirement,
    GATING list renumbered 1-8).

- **Scientific Advisory Board cohort history.** `/structure/scientific-advisory-board/`
  now carries a Past cohorts section listing the 2022-2025 boards, 108 member
  entries across four years, each linked to their public directory entry where
  the registry knows them and out to their own page where that URL verifies as
  live. Backed by a new InstituteOS registry (`sab_cohorts.json`) with typed
  models, a loader, and tests; the current cohort is deliberately NOT duplicated
  there, it stays derived from the entity role. Ten links are withheld with a
  recorded reason (dead profile, dead site, or liveness unconfirmable) rather
  than shipped broken. `src/render/feature-sections.mjs`, `src/data.mjs`,
  `scripts/sync_instituteos_public_data.py`, `src/content/live-sources.json`.

- **Scientific Advisory Board roster is published.** `/structure/scientific-advisory-board/`
  listed no members at all: the export collapses the registry's "Scientific
  Advisor" / "Scientific Advisory Board" roles into the public label
  "SAB membership", which the governance-roster renderer did not recognise, so
  the section rendered empty. The renderer now accepts the published vocabulary
  and the page carries all 32 current members. Each member also links to their
  own public page, carried through a new public `website` field on the exported
  person record (sourced from the registry's WEBSITE-typed contact; emails and
  every other contact stay private) and registered in `live-sources.json`, so a
  member link is rendered only when the URL is a verified, reachable source.
  `src/render/feature-sections.mjs`, `scripts/sync_instituteos_public_data.py`,
  `src/content/live-sources.json`, `assets/css/styles.css`.

- **`/projects/` catalog split into two separate tables.** Institute-hosted and
  Ecosystem projects are now rendered as fully independent sections — each with
  its own heading, count, search box, topic filter (options computed only from
  that group), and its own Active and Archived & completed `<table>` — instead
  of one mixed card grid driven by a single shared search. Rows carry the
  project handle and slug in their searchable text, so "gnn" now finds
  Generalized Notation Notation. Fixed alongside: a duplicate
  `id="ecosystem-projects"` on the page (the catalog anchors are now
  `catalog-institute` / `catalog-ecosystem`, and the Projects nav items point at
  them), and the project lead being printed twice when the registry also lists
  them under `people`. `src/pages/projects.mjs`, `assets/js/site.js`,
  `assets/css/styles.css`, `src/content/navigation.json`.

- **Docs mega-deep pass (2026-08-02).** Reviewed and hardened all documentation:
  removed private monorepo path references from public docs (`repos/…`,
  `../../library/design-system` → neutral phrasing + `INSTITUTEOS_DS_ROOT`),
  fixed stale content (deterministic-build note in TROUBLESHOOTING, the
  language-switcher markup sample in INTERNATIONALIZATION, the pre-v4.0.0
  hardcoded-routing instructions in SLUG_AND_URL_TAXONOMY, drift-prone line
  references in RELEASING), repaired the npm-script table in `scripts/AGENTS.md`
  (`||` rows) and INDEX.md's top-level map, and added `CITATION.cff`,
  `SECURITY.md`, a README License section, and the `license` field in
  `package.json`/`package-lock.json`. See TODO.md "Docs review — 2026-08-02".
  Docs only — no rendered-output change.

- **Video detail pages with transcript excerpts.** Every video in the Open
  Source Map library now has its own page at `/video/<video-id>/` (slug
  `video-<video-id>`) with a filterable/sortable table, YouTube links, and
  sanitized transcript excerpts synced from ActiveInferenceJournal via
  `scripts/sync_video_transcripts.py`. `src/pages/video-detail.mjs`,
  `src/render/video-table.mjs`, `src/url-taxonomy.json`, search index.

- **Bibliography and citations pages.** `/bibliography/` renders the full
  citation list plus structured outputs (field overview, corpus assessment,
  hypotheses, subfields, topics, citation network, quality) generated from
  `act_inf_metaanalysis` by `scripts/generate_bibliography.py`.
  `src/pages/bibliography.mjs`, `src/render/feature-sections.mjs`.

- **Populate VideoObject `thumbnailUrl`.** Video detail pages now emit a real
  YouTube thumbnail (`https://img.youtube.com/vi/<id>/sddefault.jpg`, with the
  site social card as fallback) instead of an empty `thumbnailUrl`, fixing the
  Google rich-result "Missing field thumbnailUrl" error across ~51 URLs.
  `src/pages/video-detail.mjs`.

- **Lazy-load the site search index.** The 285KB (raw) / ~49KB (gzip) embedded
  search index (`search-data.js`) was shipped on every one of the 10,000+ pages.
  It is now loaded eagerly only on `/search/` (which renders the full grouped set
  and prefills from `?q=`); every other page defers it and injects it lazily on
  first engagement with the header quick-search (CSP-safe: same-`self` `<script
  src>`, no fetch). Verified in-browser: header search loads the 1,322-entry
  index on demand and returns results; `/search/` still renders full grouped
  results. `src/render/layout.mjs`, `assets/js/search.js`.

- **Fix ARIA menu-semantics misuse on the language and accent pickers.** The
  header language switcher used `role="menu"`/`menuitem` and the accent picker
  used `role="menu"`/`menuitemradio`, but neither implemented the roving-tabindex
  + arrow-key navigation those roles legally require. The language switcher is
  now a plain `<nav>` of links; the accent picker is a `role="group"` of
  `aria-pressed` toggle buttons (matching the theme/TTS buttons). Verified
  in-browser: accents still apply and `aria-pressed` tracks correctly.
  `src/render/layout.mjs`, `assets/js/accent.js`.

- **Add Twitter account attribution.** Pages now emit `twitter:site` and
  `twitter:creator` (`@InferenceActive`, sourced from the verified X link in
  `live-sources.json`) so rich Twitter cards attribute the account.
  `src/render/layout.mjs`.

- **Add `Course` + `FAQPage` structured data on course pages.** The two project
  pages that carry a `syllabus` (physics course, social-sciences course) now emit
  schema.org `Course` (with a free online `CourseInstance`/offer) and `FAQPage`
  (from their real `qanda` Q&A) alongside the existing breadcrumb/project/org
  graph. Course rich results are a high-visibility eligibility improvement.
  `src/render/seo.mjs`.

- **Restore keyboard focus visibility on search results.** The site-search,
  "see all", and search-page result links suppressed their focus outline,
  leaving keyboard users with only a faint tint. Each now shows a visible 2px
  focus ring on `:focus-visible`. `assets/css/styles.css`.

- **Announce search result changes to screen readers.** Added an `aria-live`
  "polite" region that announces "N results found" / "No matches found" as the
  header search updates, plus a `.sr-only` utility class.
  `src/render/layout.mjs`, `assets/js/search.js`, `assets/css/styles.css`.

- **Fix broken feed item links.** RSS/JSON feeds pointed every update item at
  the bare `/activities/` page, but each communication's actual rendered anchor
  (`id="publication-<id>"`) lives on the Open Source Map (`/knowledge/`). Feed
  item `link`/`url` now resolve to `/knowledge/#publication-<id>`, so subscribers
  land on the content instead of a page root. `src/feeds.mjs`.

- **Fix newsletter image alt text.** Bare markdown image labels (e.g. `image.png`,
  `Substack image`) previously leaked through as the `<img alt>` value on
  newsletter pages. The newsletter renderer now maps filename-only / boilerplate
  labels to the descriptive `"Newsletter image"` default (keeping non-empty alt
  text required by `check:security`), replacing ~36 meaningless `alt="image.png"`
  across all locales. `src/pages/newsletter-content.mjs`.

- **Docs hygiene.** Marked the TODO i18n-catalog and release-hygiene items done,
  restored the missing `## v2.1.0` CHANGELOG heading (version chain now complete
  v1.0.0–v4.0.0), and removed a duplicate `check:sources` line from the README
  runbook. `TODO.md`, `CHANGELOG.md`, `README.md`.

- **Full translation coverage for all 11 machine-translated locales.** Re-ran
  `npm run i18n:extract` (3,418 strings after the localized-head work) and ran
  the offline Ollama pipeline (`gemma3:4b`, `qwen2.5:3b` for CJK) for every
  locale, filling the ~2,342 previously-missing strings in each of
  es/fr/de/pt/it/ru/hi/ar/zh/ja/ko catalogs — from ~31% to **100% coverage**
  (3,534 entries each). All translated page titles, descriptions, metadata, and
  narrative prose now render in the visitor's chosen language. The ~32 spoken
  transcript-excerpt strings remain English by design (sourced from the
  Journal repos, not translated in the website catalog).

- **Localized `<head>` metadata for all 12 locales.** Page `<title>`, `<meta
  name="description">`, Open Graph (`og:title`/`og:description`), and the
  BreadcrumbList JSON-LD `name` are now routed through `tr()` in
  `src/render/layout.mjs`, so every machine-translated non-English page emits
  its own translated title/description to search engines and social scrapers
  (previously all locales advertised English `<title>`/meta description even
  though their body H1 was localized).

- **Open Graph locale tags.** Every page now emits `og:locale`
  (`en_US`, `es_ES`, `zh_CN`, …) plus an `og:locale:alternate` per translated
  sibling, mirroring the existing `hreflang` alternates so Facebook/Open Graph
  understands and surfaces the page's language and translations.

- **Multilingual sitemap alternates.** `sitemap.xml` now declares the `xhtml`
  namespace and, for each of the 880 routed URLs, `<xhtml:link
  rel="alternate" hreflang>` for all 12 locales plus `x-default`
  (Google's recommended sitemap pairing for multilingual sites). The
  `www.w3.org/1999/xhtml` namespace URI is registered as a non-fetched
  identifier in `scripts/check_site_contract.py`.

- **Design-system token fallback alignment.** The bibliography/transcript
  styles in `assets/css/styles.css` used `var(--ds-accent, #dc2626)` /
  `var(--ds-surface, rgba(255,255,255,0.03))` fallbacks that drifted from the
  canonical tokens (`var(--ds-red)` / `#151515`), failing `check:design-system`;
  corrected so the full `npm run check` gate passes.

- **Strategy map wired onto `/strategy/`.** `strategies_public.json` (the
  public-safe InstituteOS strategy export) gained its first consumer:
  `strategyMapSection()` in `src/render/feature-sections.mjs` renders a
  `#strategy-map` section of department cards with grouped revenue streams
  (streams attach by the department prefix of their `from` node id; an unmapped
  prefix surfaces in a visible "Other revenue streams" card). Loaded through
  `siteData.instituteos.strategies` in `src/data.mjs`.
- **`repositories.json` inline URL dedup.** Repository rows no longer carry
  inline `url`/`docsUrl` fields that duplicated `live-sources.json`; links now
  resolve exclusively by `sourceId`/`docsSourceId`, matching
  `social.json`/`official-pages.json`/`resources.json`. `check:site` now
  rejects a reintroduced inline `url`/`docsUrl`, validates `docsSourceId`
  against the live-source registry, and the resources/directory coverage arms
  resolve expected repository hrefs through live-sources. The synced
  `instituteos/projects.json` slice is byte-identical (its `url`/`docsUrl`
  values were already equal to the registered live-source URLs).

- **Mobile navigation disclosure.** New CSP-safe hamburger toggle (`#nav-toggle`
  in `src/render/layout.mjs`, listeners in `assets/js/site.js`, styles in
  `assets/css/styles.css`): under 720px the sticky header collapses the primary
  nav behind a `tr("Menu")`-labeled button (`aria-expanded` +
  `aria-controls="site-nav"`, Escape closes and refocuses the toggle) and wraps
  into ~3 compact rows instead of stacking ~11. Progressive enhancement: without
  JS the toggle stays hidden and the nav renders expanded. Added
  `@media (pointer: coarse)` overrides giving header controls, disclosure menus,
  tag chips, and footer links ≥44px touch targets.

## v4.0.0 — 2026-07-01

**Breaking URL change.** Two more accretive page families move to nested
URLs, for the same reason as v3.0.0's domain-page move — both add roughly
one new page per year/appointment cycle and would otherwise keep cluttering
the repository root indefinitely:

- `/board-of-directors/`, `/officers/`, `/scientific-advisory-board/` →
  `/structure/board-of-directors/`, `/structure/officers/`,
  `/structure/scientific-advisory-board/` (reusing the existing `/structure/`
  governance hub rather than inventing a new top-level concept)
- `/2025/`, `/2026/` → `/years/2025/`, `/years/2026/` (a new `/years/` hub
  page, [`src/content/pages/institute/years.json`](src/content/pages/institute/years.json),
  was added — `/structure/` and `/active-inference/` already had real hub
  pages before their nested families existed; `/years/` didn't, which broke
  the auto-generated breadcrumb until this page was added)

All across all 12 locales.

### Changed
- **Routing engine generalized**: `_SLUG_SETS` in `src/url-taxonomy.mjs` and
  `scripts/check_site_contract.py` is now built generically from any
  top-level array in `url-taxonomy.json` a `"set"` rule references, rather
  than a hardcoded lookup for `programSubpageSlugs` alone. Adding either
  routing rule type (`"prefix"` or `"set"`) is now purely a JSON edit — no
  code change, ever.
- **Redirects**: `assets/js/redirects.js` gained a `SET_REDIRECTS` mechanism
  (exact-slug-match, locale-aware) alongside the existing `MAP` and
  `PREFIX_REDIRECTS` — for renamed families whose slugs share no common
  string prefix. Two now-superseded `MAP` entries (`board-of-directors`,
  `officers`, `scientific-advisory-board` → generic `structure/`) were
  removed; `bod`/`sab` now point at the precise new pages instead.
- **`scripts/check_redirects.py`** extended to validate `SET_REDIRECTS`
  against `url-taxonomy.json`'s `"set"` rules and the build output.
- Removed the 60 now-orphaned pre-migration output directories (5 pages ×
  12 locales).

### Manual follow-up (outside this repo)
- Repoint the `2025`/`2026`/`sab`/`bod` DNS subdomain shortlinks at their new
  destinations (see `docs/MIGRATION_AND_REDIRECTS.md`).
- Submit a Search Console change-of-address for the 5 renamed URLs.

## v3.0.0 — 2026-07-01

**Breaking URL change.** The 16 "Active Inference and X" domain pages move
from a flat scheme to a nested one, to make room for further domain growth
without cluttering the repository root: `/active-inference-and-<domain>/` →
`/active-inference/<domain>/`, across all 12 locales.

### Changed
- **URL taxonomy** — added one `"prefix"` rule to `src/url-taxonomy.json`
  (`active-inference-and-` → `active-inference/`), read identically by the JS
  build and the Python contract checker. Page `slug` fields are unchanged —
  only the derived output directory moved.
- **Redirects** — `assets/js/redirects.js` gained a locale-aware
  `PREFIX_REDIRECTS` mechanism (distinct from the existing English-only
  Squarespace-era `MAP`): one rule redirects the rename across all 12
  locales, instead of needing per-locale entries.
- **New gate**: `scripts/check_redirects.py` (`npm run check:redirects`, part
  of `npm run check`) validates `redirects.js` against `url-taxonomy.json`
  and the build output, including verifying pre-migration directories were
  actually removed (so old URLs 404 and the redirect fires).
- Removed the 192 now-orphaned pre-migration output directories (16 domains ×
  12 locales).

### Why `/active-inference/` and not `/domains/`
The ecosystem page family (`src/pages/ecosystem.mjs`) already uses several of
the same topic names as bare slugs (`economics`, `education`, `neuroscience`,
`robotics` all exist at `/ecosystem/<name>/`). Nesting under `/domains/`
would have put two differently-authored pages about the same topic at
confusingly similar paths; nesting under the existing `/active-inference/`
hub page avoids the collision entirely. See
[`docs/architecture/SLUG_AND_URL_TAXONOMY.md`](docs/architecture/SLUG_AND_URL_TAXONOMY.md) and
[`docs/MIGRATION_AND_REDIRECTS.md`](docs/MIGRATION_AND_REDIRECTS.md).

## v2.8.0 — 2026-07-01

Ten new "Active Inference and X" domain-knowledge pages, refreshed research on
the existing six, and a full `docs/` cleanup pass.

### Added
- **10 new domain pages** — `/active-inference-and-economics/`,
  `-climate/`, `-education/`, `-law/`, `-neuroscience/`, `-linguistics/`,
  `-urban-planning/`, `-music/`, `-agriculture/`, `-cybersecurity/`. Each is
  sourced from a real Perplexity Sonar Deep Research report (saved in the
  InstituteOS backend's `library/research/active_inference_domains/`), curated
  into the `active_inference_domains.json` registry, and exported via
  `ResearchDomainsExporter` — same pipeline as the existing six.
- **Refreshed content** for the existing six domain pages
  (Healthcare, Robotics, Ecology, Medicine, Psychology, Entomology) — new
  "Why the domain fits" / "State of the literature" / "Key projects and tools"
  / "Open problems" sections synthesized from a fresh deep-research pass.

### Changed
- `docs/` — removed the stale, superseded `REFACTOR_ASSESSMENT.md` (folded its
  durable "source organization vs. output URL" model into
  `SLUG_AND_URL_TAXONOMY.md`); split the oversized `CONTENT_AUTHORING.md` into
  page-authoring guidance plus a new `REGISTRIES.md` reference; fixed a stale
  page-count/folder inventory (missing `domains/`/`communications/` folders);
  removed a dead pre-`docs/`-era section from `DESIGN_SYSTEM.md`; corrected a
  wrong redirect claim in `MIGRATION_AND_REDIRECTS.md` (`/history` is a live
  page, not a redirect).

## v2.7.0 — 2026-06-29

Public launch on GitHub Pages: `activeinference.institute` migrated off
Squarespace, plus a full build-time multilingual site (11 locales). Minor bump —
public URLs were preserved via redirects, so visitors see no breaking change.

### Added
- **Squarespace → GitHub Pages migration** — switch of `activeinference.institute`
  off Squarespace. Adds a `CNAME` and flips `site.json` `baseUrl` to the apex
  domain. Legacy Squarespace page URLs are caught by a base-path-aware,
  CSP-safe redirect script (`assets/js/redirects.js`) loaded only on `404.html`
  (GitHub Pages' catch-all), mapping 30+ old paths (`/fellowship`, `/tnb`,
  `/board-of-directors`, `/about-us`, …) to their new clean-URL homes and falling
  through to the informative 404 otherwise. New on-site pages were authored for
  shortlink topics that previously only existed on Coda — `/strategy/`,
  `/measure/`, `/prepare/`, `/video/`, `/weekly/`, `/2025/`, `/2026/`,
  `/projects/affordances/`, `/projects/wave-hypothesis/` — each linking onward to
  its registered shortlink for materials still being migrated; `/structure/`
  gained live Board/SAB roster links and `/projects/aicacp/` was deepened. Five
  shortlink sources were registered in `live-sources.json`. Full runbook and the
  subdomain-forward repoint table live in [`MIGRATION.md`](MIGRATION.md). The
  site-contract and internal-link checks now read the canonical base from
  `site.json` so they track the domain automatically.
- **Multilingual site (build-time i18n)** — English is canonical; every locale in
  `src/i18n/locales.json` (currently Spanish, French, German, Portuguese,
  Italian, Russian, Chinese, Japanese, Korean, Hindi, Arabic) is pre-rendered
  into its own `/<code>/…` subtree with a CSP-safe `<details>` language switcher,
  per-locale `<html lang dir>`, `hreflang` alternates, and a machine-translation
  provenance note. Routing is locale-aware through a single point
  (`urlDirForSlug` in `src/url-taxonomy.mjs`); render code wraps visible strings
  in `tr()` (`src/i18n/index.mjs`) against committed catalogs at
  `src/content/i18n/<code>.json` with graceful English fallback. Translation is
  an offline step (`scripts/i18n_translate.mjs`) using a local Ollama model by
  default or any OpenAI-compatible hosted API (`I18N_PROVIDER=openai`); the build
  never calls a model, so it stays byte-stable, and the strict CSP
  (`connect-src 'none'`) is preserved. New scripts: `npm run i18n:extract`,
  `npm run i18n:translate`. Arabic exercises the RTL path. The static-security,
  internal-link, and site-contract gates all pass over the full multilingual
  output. See [INTERNATIONALIZATION.md](INTERNATIONALIZATION.md).
- **Link-card icons** — the section/navigation link cards (`info-card`) now
  carry an optional inline-SVG glyph in a small red accent badge to the left of
  the title. A curated, theme-aware icon set lives in `src/render/icons.mjs`
  (`cardIcon(name)`); cards opt in via an `icon` field, and the homepage "Core
  areas" grid (Institute, Programs, Projects, Learning, Ecosystem, Open Source
  Map, Directory) is wired up. Icons are plain markup — no external request, no
  new binary asset, nothing for the strict CSP / static-security gate to flag.
  Cards without an `icon` render unchanged.

### Internal
- **Modularized the static generator** — `src/build.mjs` (a 2691-line monolith)
  was decomposed into 35 focused ES modules under `src/` (`data.mjs` foundation,
  `lib/`, `render/`, `pages/`, `feeds.mjs`), leaving `build.mjs` a ~107-line
  orchestrator. A pure refactor: generated output is byte-identical at every
  step (no version bump, no user-facing change).
- **Enforced public-safety gate on producer-2 data slices** — the 7
  graph/narrative JSON files from the separate private InstituteOS export
  (`*_graph.json`, `narratives_public`, `domain_projects`, `communications_public`,
  `strategies_public`) are now validated by a prose-tuned check in
  `check:instituteos`, closing a gap where they shipped into HTML ungated. See
  [`GATING.md`](GATING.md).
- **Documentation pass** — new top-level [`INDEX.md`](INDEX.md) (repository map),
  [`GATING.md`](GATING.md) (gated public-projection contract), and
  [`RELEASING.md`](RELEASING.md) (versioning + release checklist); de-orphaned the
  `docs/` conceptual guides from the entry points; added per-folder docs for
  `src/pages/`, `data/`, and `simulations/`; deduplicated the root
  `INTERNATIONALIZATION.md` / `DESIGN_SYSTEM.md` against their `docs/` supersets.
- **Mobile fix** — the dropdown nav no longer detaches in the 601–960px viewport
  range (nav menu now goes in-flow at the same breakpoint as its group).

## v2.6.0 — 2026-06-21

Design-system alignment, light-mode accessibility, and build modularization.

### Added
- **`DESIGN_SYSTEM.md`** — documents the CSS layering (generated
  `instituteos-ds.css` token export vs. the hand-edited `styles.css` site layer),
  the token fallback contract, how the light/dark theme class works, and what
  `check:design-system` enforces.
- **Design-system fallback enforcement** — `check:design-system` now verifies
  that every `var(--ds-*, <fallback>)` in `styles.css` matches the canonical
  token value from a fresh export, so the fallbacks can never silently drift.
- **Media-scoped `theme-color`** — a `prefers-color-scheme` `theme-color` meta
  pair (dark/light) so the browser chrome matches the OS-preferred theme on load.
- **`src/url-taxonomy.mjs` + `src/lib/text.mjs`** — the clean-URL slug taxonomy
  and the pure text utilities are now focused, reusable modules. The
  program-subpage slug set is shared with `check_site_contract.py` via
  `src/url-taxonomy.json`, removing cross-language drift.

### Changed
- **Documentation reconciled with the clean-URL architecture** — `README.md` and
  `AGENTS.md` no longer describe the pre-v2.0 flat `*.html` layout; deployment
  verification URLs now point at the real clean URLs (`/resources/` etc.) and
  the generated-file inventory covers feeds, the manifest, `version.json`,
  `security.txt`, `/search/`, and `/sitemap/`.
- **Theme-aware accent text** — links and small labels use light-red on dark
  backgrounds and brand red on light backgrounds so they clear WCAG AA in both
  themes; the always-dark home hero keeps light-red.
- **CSS aligned to design-system tokens** — `:root` fallbacks match the canonical
  dark tokens and off-brand hardcoded backgrounds now use tokens.
- **Deterministic `security.txt` `Expires`** — derived from the export date
  (+1 year) instead of a hardcoded date.

### Fixed
- **Light-mode contrast** — the footer, content/index/next-action bands, the
  page hero, the sticky header, the search dropdown, and several hover/focus
  states no longer render text on a same-tone background in light mode.
- **Keyboard focus parity** — nav-menu links show the same filled state on
  keyboard focus as on pointer hover.

## v2.5.0 — 2026-06-20

Discoverability, theming, and smarter search.

### Added
- **HTML sitemap (`/sitemap/`)** — a human-readable index of every public page,
  generated programmatically and linked from the footer of every page. The XML
  sitemap now also emits `<changefreq>` hints (weekly for top-level pages,
  monthly for deeper collection pages) alongside `<lastmod>`/`<priority>`.
- **CollectionPage + ItemList structured data** — the `/projects/` and
  `/programs/` hub pages now publish a `CollectionPage` with an `ItemList` of
  their child pages, derived at build time so the listing tracks content.
- **Per-domain ecosystem landing pages (`/ecosystem/<domain>/`)** — one page per
  domain of application that has mapped projects, listing each project (linking
  to its page when one exists). The ecosystem overview links into each domain.
- **Light/dark theme toggle** — a CSP-safe header control (`assets/js/theme.js`,
  external + `defer`) that toggles the design-system light tokens, persists the
  choice in `localStorage`, and honors `prefers-color-scheme` in system mode.
- **Fuzzy + synonym search** — both the header quick-search and the `/search/`
  page now expand queries through a synonym/alias map, fall back to a
  subsequence fuzzy match, and highlight matched substrings with `<mark>`.

### Changed
- **Richer Organization JSON-LD** — the Organization node now declares
  `additionalType` (NGO) and a structured `contactPoint`.
- **Reliable link previews** — `og:image:width`/`height` (1200×630) and
  `og:image:alt` are now emitted in every page head.
- **Reduced layout shift** — the brand image on `/knowledge/` carries intrinsic
  `width`/`height` plus `loading="lazy"` and `decoding="async"`.
- **Motion-preference fix** — the back-to-top button now uses an instant scroll
  when `prefers-reduced-motion: reduce` is set.

## v2.4.0 — 2026-06-19

Search depth, richer structured data, and per-page link previews.

### Added
- **Dedicated `/search/` page** — full results grouped by type (pages,
  repositories, concepts, policies, processes, people), deep-linkable via `?q=`,
  with a "See all results" link from the header quick-search.
- **Per-project structured data** — each `/projects/<name>/` page now publishes
  `SoftwareSourceCode` JSON-LD (with `codeRepository` when a public repo exists) or
  `CreativeWork`, alongside its breadcrumb.
- **Per-page social cards** — a unique 1200×630 `og:image` is generated for every
  content page (`scripts/generate-cards.mjs`), so each link preview is distinct.
- **`TODO.md`** roadmap at the repo root to coordinate upcoming work.

## v2.3.0 — 2026-06-19

Brand identity and site-wide search.

### Added
- **Dedicated brand icon + social card.** A square SVG mark (Markov-blanket motif)
  rasterized to favicon, apple-touch, and 192/512 PWA icon sizes, plus a 1200×630
  social-share card now used as `og:image`/`twitter:image` and the schema.org logo —
  replacing the previous non-square brand mark. Regenerate with
  `scripts/generate-icons.sh`.
- **Global site search.** A header search box that searches an embedded index of
  pages, repositories, concepts, policies, processes, and people (324 entries).
  Fully client-side and CSP-safe (no network requests), with keyboard navigation.

## v2.2.0 — 2026-06-19

Subscription, installability, and disclosure.

### Added
- **RSS + JSON feeds** of Institute updates (`/feed.xml`, `/feed.json`) built from
  the public communications, with autodiscovery `<link rel="alternate">` on every page.
- **Installable web app** — a `manifest.webmanifest` (name, theme, icons, standalone
  display) plus favicon and apple-touch-icon links, so the site can be added to a
  home screen.
- **`/.well-known/security.txt`** (RFC 9116) with a responsible-disclosure contact.

### Notes
- The PWA/favicon icons reuse the brand mark (non-square); a dedicated square icon
  can be swapped in later without code changes.

## v2.1.0 — 2026-06-19

Search-engine optimization and discoverability.

### Added
- **Structured data (schema.org JSON-LD).** The home page publishes Organization
  and WebSite data; every other page publishes a BreadcrumbList reflecting its
  section (e.g. Home › Projects › Active Blockference) — improving search results
  and enabling rich breadcrumb display.
- **Social share previews.** Every page now carries an `og:image` and an upgraded
  `summary_large_image` Twitter card with title, description, and image.
- **Richer sitemap.** Each URL now includes `lastmod` and a depth-based `priority`
  (home highest, section pages above deep collection pages) to guide crawlers.

## v2.0.0 — 2026-06-19

Major information-architecture change: the website now uses clean,
section-based URLs.

### Changed
- **Clean URLs everywhere.** Every page now lives at a readable directory path
  instead of a `.html` file. For example, the About page is now at `/about/`
  (previously `/about.html`), projects live under `/projects/<name>/`, and the
  participation programs live under `/programs/<name>/` (fellowship, internship,
  mentorship, partnership, philanthropy). The home page is `/` and the global
  index is `/directory/`.
- All internal links, navigation, the sitemap, and canonical URLs were updated
  to the new clean paths.

### Notes
- This is a hard URL break with no redirect stubs: old `*.html` addresses are no
  longer emitted. Update any external bookmarks to the new section URLs.
- The custom 404 page remains at the site root so it keeps working on
  GitHub Pages.

## v1.0.0 — 2026-06-19

First versioned release of the public website.

### Added
- **Interactive network graphs** — explore the Active Inference tech tree, the
  concept/ontology relationships, and the Institute's governance network as
  navigable node-link diagrams.
- **Narrative content** surfaced across the About, Activities, Structure, and
  Ecosystem pages (mission, history, strategy, and domains of application).
- **Browse projects by domain** on the Ecosystem page, with related-project
  cross-links throughout the project pages.
- **Open Source Map** tables for public people, repositories, ideas, ontology
  relationships, governance, processes, and policies.
- A machine-readable `version.json` and an on-page build stamp for provenance.

### Notes
- The site is a static, dependency-free build with a strict Content Security
  Policy. All public data is generated from a curated, privacy-reviewed source.
