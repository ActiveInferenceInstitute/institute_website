> Part of the `institute_website` documentation set — see [README.md](../README.md).
> Curated conceptual view; the authoritative per-folder contracts live in each
> folder's `AGENTS.md`. The `docs/` folder is **not** built into the site.

# Internationalization & Locales

Run `npm run i18n:audit` after extracting source keys to count missing, empty,
and obsolete keys, placeholder mismatches, and changed paragraph counts.
Use `npm run i18n:audit -- --json` to review the source keys per locale.
Findings are review inputs. The audit writes no translations.

The audit includes the separately reviewed governance catalog used by the
renderer. Run `npm run --silent i18n:audit -- --archives --json` to compare current
curated section bodies with the actual build-time lookup, even when a new
body is absent from the last extraction. Each locale groups landing pages
and details separately. `different` means the lookup differs from English,
`identical` means the catalog explicitly repeats English and `fallback`
identifies missing, empty or filtered entries. Review the route and heading
for each fallback. This measures text coverage only. Check generated routes
against the [localized archive policy](../operations/INDEXING_FOLLOWUP.md#localized-archive-policy).

The 22 December 2026 audit found 64 English fallbacks among 2,673 curated
section bodies: 59 in Korean and one each in Arabic, Chinese, Hindi, Japanese
and Portuguese. All are [held for review](#english-held-for-review). These text
gaps do not change which URL is canonical.

During a build, `tr()` falls back to the English source for any translation
whose interpolation slots differ in name or multiplicity. Their order may
change. This guard also applies to plain source strings, so an unrecovered
model mask such as `{K1}` cannot appear in a translated link label. The
original catalog entry stays in the source file, but `npm run check:i18n`
rejects it. Correct or remove it, then rebuild and check the generated pages.


## Overview

The institute_website is a fully multilingual static site built at compile time. English is the canonical source; every other language is pre-rendered at build time into its own URL subtree (`/<code>/…`), with a language switcher on every page. This design ensures:

- **Language metadata** includes `<html lang>`, canonical URLs and `hreflang` links for eligible pages.
- **Instant, offline-ready**: No runtime translation or API calls (CSP forbids `connect-src` entirely)
- **Reviewable translations**: All translation catalogs are committed JSON, reviewable in pull requests
- **Deterministic builds**: The build process is pure—no model runs during `npm run build`

The only place a translation model runs is the **offline** script `scripts/i18n_translate.mjs`, which you invoke deliberately.

## Locale List & Registry

Locales are registered in **`src/i18n/locales.json`** with the following structure:

```json
{
  "defaultLocale": "en",
  "locales": [
    { "code": "en", "name": "English", "nativeName": "English", "dir": "ltr", "machine": false },
    { "code": "es", "name": "Spanish", "nativeName": "Español", "dir": "ltr", "machine": true },
    { "code": "fr", "name": "French", "nativeName": "Français", "dir": "ltr", "machine": true },
    { "code": "de", "name": "German", "nativeName": "Deutsch", "dir": "ltr", "machine": true },
    { "code": "pt", "name": "Portuguese", "nativeName": "Português", "dir": "ltr", "machine": true },
    { "code": "it", "name": "Italian", "nativeName": "Italiano", "dir": "ltr", "machine": true },
    { "code": "ru", "name": "Russian", "nativeName": "Русский", "dir": "ltr", "machine": true },
    { "code": "zh", "name": "Chinese", "nativeName": "中文", "dir": "ltr", "machine": true },
    { "code": "ja", "name": "Japanese", "nativeName": "日本語", "dir": "ltr", "machine": true },
    { "code": "ko", "name": "Korean", "nativeName": "한국어", "dir": "ltr", "machine": true },
    { "code": "hi", "name": "Hindi", "nativeName": "हिन्दी", "dir": "ltr", "machine": true },
    { "code": "ar", "name": "Arabic", "nativeName": "العربية", "dir": "rtl", "machine": true }
  ]
}
```

**12 locales total**: English (default) + Spanish, French, German, Portuguese, Italian, Russian, Chinese, Japanese, Korean, Hindi, Arabic.

| Field | Meaning |
| --- | --- |
| `code` | BCP-47 language code; becomes URL prefix (`/es/`, `/fr/`, etc.) and `<html lang>` attribute |
| `name` | English name; also the target language name the translator prompts toward |
| `nativeName` | Shown in the language switcher dropdown |
| `dir` | `ltr` (left-to-right) or `rtl` (right-to-left, e.g., Arabic); sets `<html dir>` |
| `machine` | `true` shows a machine-translation provenance notice linking to the English original; set `false` after human review |

## Locale String Storage

All translatable strings are stored as **committed JSON** catalogs in `src/content/i18n/`:

```
src/content/i18n/
├── _strings.json       (extracted work list: all unique English source strings)
├── ar.json             (Arabic translations)
├── de.json             (German translations)
├── es.json             (Spanish translations)
├── fr.json             (French translations)
├── hi.json             (Hindi translations)
├── it.json             (Italian translations)
├── ja.json             (Japanese translations)
├── ko.json             (Korean translations)
├── pt.json             (Portuguese translations)
├── ru.json             (Russian translations)
└── zh.json             (Chinese translations)
```

### Catalog Format

### Governance wording

Maintain the distinction between directory profiles and appointments in
[`_governance.json`](../../src/content/i18n/_governance.json). Each exact English
key groups all its translations for side-by-side review in one change. The
offline translator skips these keys even with `--force`. The build uses the
same `tr()` lookup and placeholder checks for both catalogs. Keep each key
in one place. When adding a language, supply its wording here as well.
Run `npm run i18n:extract`, `npm run check:i18n` and rebuild. The review tests
reject missing translations, unused keys and duplicates in locale files.

### General catalog entries

Each locale catalog (e.g., `es.json`) is a flat JSON object mapping English source strings to translations:

```json
{
  "10 compact official destinations": "10 destinos oficiales compactos",
  "About": "Acerca de",
  "A 2023 course — 'Active Inference for the Social Sciences' — was produced…": "Un curso de 2023 - «Inferencia Activa para las Ciencias Sociales» - fue producido…",
  …
}
```

Keys are the **exact English source strings** as they appear in the code (wrapped in `tr()`). Values are translations. If a key is missing from a catalog, the build gracefully falls back to English via the `tr()` function.

### Extracted Strings File

`src/content/i18n/_strings.json` is a flat array of every unique English source string that appears in the codebase:

```json
[
  "10 compact official destinations",
  "17 research and paper rows",
  "About",
  "A 2023 course — 'Active Inference for the Social Sciences'…",
  …
]
```

This file is generated by `npm run i18n:extract` and serves as the work list for the translator.
`npm run check:i18n` renders the English pages again and fails when the committed list differs
from the text the site uses. Run `npm run i18n:extract` after changing visible text, then add each
new string to every catalog. Repeat the English text for a string without a reliable translation.

## How Locale Strings Are Used at Build Time

### `tr()` Function

Located in **`src/i18n/index.mjs`**, the `tr()` function is the single access point for translations:

```js
import { tr } from "../i18n/index.mjs";

export function myComponent() {
  return `<h2>${escapeHtml(tr("Open Source Map"))}</h2>`;
}
```

**Behavior**:
- If the active locale is English (default), returns the source string unchanged
- If the active locale is non-default, looks up the source string in the active locale's catalog (e.g., `es.json`)
- If the key is found and non-empty, returns the translation
- If the key is missing or empty, falls back to the English source (graceful degradation)
- In extraction mode (`I18N_EXTRACT=1`), records every source string for the translate pipeline

**Rules for wrapping**:
- Wrap **each visible string once**, at the point the final English text exists
- Do **not** translate DOM IDs, anchors, URLs, slugs, or class names
- Helpers like `sectionHeading`, `cardGrid`, `breadcrumb`, `pageGuide` already call `tr()` internally—pass them raw English
- For interpolated values: `tr("View all {n} public repositories").replace("{n}", count)` so the whole sentence translates

### Active Locale Context

The build switches the active locale once per pass through all pages:

```js
// In src/build.mjs
for (const locale of LOCALES) {
  setActiveLocale(locale.code);
  // Render every routed page once; tr() now returns translations for this locale
  for (const [slug, render] of slugRenderers) {
    writeFile(outputPathForSlug(slug), render());
  }
}
```

This means **every page is rendered once per locale**, and all `tr()` calls inside that render return the appropriate translation.

## How the Translate Script Works

**`scripts/i18n_translate.mjs`** is the offline translator. It runs **outside the build** and produces the JSON catalogs that the build then reads.

### Workflow

1. **Extract**: Run `npm run i18n:extract` to collect all `tr()` source strings into `_strings.json`
2. **Translate**: Run `npm run i18n:translate --locale <code>` to translate missing keys
3. **Build**: Run `npm run build` to render every locale using the committed catalogs
4. **Check**: Run `npm run check` to verify the build

### Translation Providers

The translator supports two backends, configurable via `I18N_PROVIDER`:

#### Ollama (Default)

Local, free, no API key required. Requires `ollama serve` running with a model pulled:

```bash
# Pull models (CJK-optimized + generalist)
ollama pull qwen2.5:3b    # for Chinese, Japanese, Korean
ollama pull gemma3:4b     # for all other languages

# Translate one locale
npm run i18n:translate -- --locale es

# Translate all non-default locales
npm run i18n:translate -- --all

# Override model per-run
npm run i18n:translate -- --locale zh --model qwen2.5:3b

# Re-translate from scratch
npm run i18n:translate -- --locale de --force

# Test with a limit
npm run i18n:translate -- --locale fr --limit 50
```

Per-locale model defaults (from `DEFAULT_MODEL_BY_LOCALE` in the script):
- **CJK** (`zh`, `ja`, `ko`): `qwen2.5:3b` (stronger on non-Latin scripts)
- **All others**: `gemma3:4b` (solid multilingual generalist)

For higher quality, pull a larger model like `aya-expanse:8b` and pass `--model`:

```bash
ollama pull aya-expanse:8b
npm run i18n:translate -- --all --force --model aya-expanse:8b
```

#### Hosted OpenAI-Compatible API

For higher quality or when no local Ollama is available:

```bash
# OpenAI
I18N_PROVIDER=openai I18N_API_KEY=sk-... I18N_API_MODEL=gpt-4o-mini \
  npm run i18n:translate -- --all

# OpenRouter (e.g., Claude, Llama, Mistral)
I18N_PROVIDER=openai \
  I18N_API_BASE=https://openrouter.ai/api/v1 \
  I18N_API_KEY=$OPENROUTER_KEY \
  I18N_API_MODEL=anthropic/claude-3.5-sonnet \
  npm run i18n:translate -- --all

# Anthropic's OpenAI-compatible endpoint (newer Claude models reject temperature below 1)
I18N_PROVIDER=openai \
  I18N_API_BASE=https://api.anthropic.com/v1/ \
  I18N_API_KEY=$ANTHROPIC_API_KEY \
  I18N_API_MODEL="${ANTHROPIC_MODEL:?Choose a Claude model available to your account}" \
  I18N_API_OMIT_TEMPERATURE=1 \
  npm run i18n:translate -- --all
```

Configuration environment variables:
- `I18N_PROVIDER`: `ollama` (default) or `openai`
- `I18N_API_BASE`: API endpoint (default `https://api.openai.com/v1`)
- `I18N_API_KEY`: Required for hosted APIs
- `I18N_API_MODEL`: Model identifier (default `gpt-4o-mini`)
- `I18N_API_OMIT_TEMPERATURE` applies only to hosted requests. Set it to `1`, `true` or `yes`
  (case-insensitive) to omit the field. Unset it or use `0` to send the default `temperature: 0`.
  Local Ollama requests always keep their temperature setting.

### Translation Process

Both providers use the **same prompt and cleanup strategy**:

1. **Delimiter-framed prompt**: Each source string is wrapped in guillemets (`«…»`) with an engine-style instruction to translate **only** the wrapped text. This prevents verbose models from answering or expanding short labels.

2. **Output sanitization** (`cleanTranslation`):
   - Cuts at the first line break (every source string is single-line)
   - Strips echoed wrapping (guillemets, CJK brackets, quotes, bold/italic markers)
   - Removes leaked prefixes like `English:`, `<Language>:`, `Translation:`
   - Preserves internal punctuation and legitimate markup

3. **Brand and program term preservation**: Terms in `KEEP_VERBATIM` (e.g. "Active Inference",
   "InstituteOS", "Research Fellows", "Open Source Map", "Discord", "GitHub") survive translation
   verbatim. They are **masked before the request**, not merely named in the prompt: each occurrence
   is replaced with a `{K0}`-style placeholder and restored afterwards. Asking a small local model to
   "keep these exactly" does not hold — gemma3:4b turned "Research Fellows" into "Investigadores de
   Investigación" and "Forschungsprofessoren", inventing an appointment the Institute does not offer.
   Placeholders survive reliably; English phrases do not.

4. **Degeneration guard**: a translation is discarded (and the English source kept) when it is
   empty, a placeholder identifier such as `surprise_over_value`, carries leftover prompt pieces
   (an underscore English does not have, the literal word `title`, or placeholders that differ from
   English), more than 3× the source length, or contains a short substring repeated back-to-back —
   the shape a small local model produces when it falls into a repetition loop. qwen2.5:3b emitted
   several hundred characters of `…tuuteutuute…` for a one-sentence Japanese string; that output is
   well-formed text, so nothing downstream would have rejected it before it reached a public page.
   An English fallback always beats a corrupt page.

### English held for review

[`_english_fallback.json`](../../src/content/i18n/_english_fallback.json) lists, for each language,
current strings that are deliberately left out of the catalog because the machine translation was
garbled. The site shows the English text for them until a speaker of the language reviews a
translation. The Institute's President made this decision on 22 December 2026
([issue #117](https://github.com/ActiveInferenceInstitute/institute_website/issues/117)).

The titles of recordings added since 24 December 2026 are also held here. The recordings
are in English, and nobody has reviewed a translation of their titles.
[`hold_video_titles.py`](../../scripts/hold_video_titles.py) adds new titles after `npm run i18n:extract`.

- A routine translation run skips these strings, so a model cannot refill them. Name them with
  `--keys-file` to draft them for a reviewer.
- After a speaker approves a translation, add it to `<code>.json` and delete the string from
  `_english_fallback.json` in the same change. `npm run check:i18n` fails if a string is in both, in
  neither, or no longer on the site.
- One exception, decided by the Institute's President on 23 December 2026: with no Korean speaker
  available, Claude (an AI model) reviewed the Korean sentence about the AEOS repository and
  Zenodo record. A Korean speaker has not checked it. The other held strings still need a speaker.
- English text shown this way has no separate `lang` attribute: `tr()` returns plain text that is
  also used in attributes, so the page keeps the language of its route.

### Running against OpenRouter (recommended)

Local models are adequate for short labels and unreliable on prose. For a catalog
that ships to public pages in ten languages, use a hosted frontier model:

```bash
export I18N_PROVIDER=openai
export I18N_API_BASE=https://openrouter.ai/api/v1
export I18N_API_KEY=$OPENROUTER_API_KEY          # never commit this
export I18N_API_MODEL=anthropic/claude-sonnet-4.5 # or another strong multilingual model

npm run i18n:extract                              # refresh the English source set
node scripts/i18n_translate.mjs --locale es --sample 15   # READ THIS before going further
node scripts/i18n_translate.mjs --all             # writes every locale catalog
npm run build && npm run check
```

`--sample N` translates and prints without writing anything, which is the step to
actually perform rather than skip: catalogs ship straight to public pages, and a
plausible-looking mistranslation of a program name is not visible in a diff of
3,400 strings.

The hosted path sends OpenRouter's requested `HTTP-Referer` / `X-Title`
attribution headers (ignored by other backends), retries 408/409/429/5xx with
exponential backoff while failing fast on 401/403/404 so a bad key never looks
like load, and runs 6 requests in parallel (`--concurrency N`). Ollama defaults to
1 — a local single-GPU queue gains nothing from parallelism.

**Model choice matters.** `gemma3:4b` is adequate for short UI labels but uneven on multi-sentence
prose, and `qwen2.5:3b` degenerates on it. Run a larger model (`aya-expanse:8b`, `gemma3:12b`) or a
hosted API before regenerating catalogs for anything longer than a label, and read a sample of the
diff before committing — these files ship directly to public pages.

### Incremental & Resumable

The translator is **incremental**: it only translates keys missing from the catalog (unless `--force`). It **checkpoints every 25 strings**, so a crash or interrupt loses almost nothing. Safe to run in the background.

```bash
npm run i18n:translate -- --all    # translates only missing keys
npm run i18n:translate -- --all --force  # re-translate everything
```

## Terminology QA

Machine-translated catalogs are swept for glossary violations with
`scripts/i18n_check_terminology.mjs` (report by default; `--fix` re-translates
flagged entries through the same offline pipeline):

```bash
npm run i18n:check-terms                  # per-locale violation report, all locales
npm run i18n:check-terms -- --locale ja   # one locale
npm run i18n:check-terms -- --fix         # re-translate flagged entries (Ollama default)
npm run i18n:check-terms -- --json        # machine-readable report
```

The glossary derives from `KEEP_VERBATIM` in `scripts/i18n_translate.mjs`
(brand and program names that must survive translation verbatim) plus
"Markov Blanket". "Markov Blanket" is QA-only: every locale's scientific
literature renders it with the proper name retained ("manto de Markov",
"马尔可夫毯"), so it is deliberately **not** masked during translation — the QA
check instead requires the Markov root to survive. Entries whose value equals
their English key are skipped: that is the documented missing-key fallback,
not a mistranslation.

Findings come in two classes:

- **omitted** — a concept term ("Active Inference", "Free Energy Principle",
  "Markov Blanket") whose translated value contains neither the English term
  nor an established per-locale rendering (the renderings live in the
  script's `RECOGNIZED` table, derived from the catalogs themselves). These
  are real losses or garbles — e.g. a locale rendering "active inference" as
  "active reasoning" — and `--fix` re-translates them with protected-term
  masking, replacing a value only when the candidate passes the same check.
- **verbatim-missing** — a brand/program term rendered natively (e.g.
  "Instituto de Inferencia Activa" for "Active Inference Institute").
  Reported for policy review; new translations mask these terms, so catalogs
  converge on the verbatim form as keys are re-translated.

The scan is a sweep tool, not a gate: it is not part of `npm run check` (a red
gate on translation data would block unrelated content work), but it exits 1
while findings remain, so a completed sweep can be promoted to a gate by
adding it to the check chain. Unit tests for the classification rules run
under `check:i18n`.

## How Localized Pages Are Generated

### Routing Architecture: One Central Point

All URL routing flows through **`urlDirForSlug()`** in `src/url-taxonomy.mjs`:

```js
// Locale-agnostic base dir
baseDirForSlug("about") → "about"
baseDirForSlug("project-foo") → "projects/foo"

// Active-locale-aware output dir
urlDirForSlug("about")     // English (default) → "about"
urlDirForSlug("about")     // Spanish active → "es/about"
urlDirForSlug("about")     // German active → "de/about"
```

Helper functions:
- **`localePrefix(code)`**: Returns `"<code>/"` for non-default locales, `""` for English
- **`baseDirForSlug(slug)`**: Locale-agnostic clean directory (no prefix)
- **`localeDirForSlug(slug, code)`**: Output dir under a specific locale
- **`stripLocalePrefix(currentDir)`**: Strip locale prefix for code inferring page structure

Because the prefix is applied to **both** the current page dir and every link target, relative-link math stays correct within a locale automatically, and `relPrefix` (asset paths) still counts the extra segment so images/CSS reach the true site root.

### Build Loop

In **`src/build.mjs`**:

```js
let pageCount = 0;
for (const locale of LOCALES) {
  setActiveLocale(locale.code);
  // Render every routed page once per locale
  for (const [slug, render] of slugRenderers) {
    writeFile(outputPathForSlug(slug), render());
    pageCount += 1;
  }
}
setActiveLocale(DEFAULT_LOCALE);

// Root-level singletons (emitted once, in default locale)
writeFile("404.html", layout(…));
writeFile("robots.txt", …);
writeFile("sitemap.xml", …);
writeFile("version.json", …);
writeFile("feed.xml", buildRssFeed());
writeFile("feed.json", buildJsonFeed());
writeFile("manifest.webmanifest", buildManifest());
writeFile("assets/js/search-data.js", buildSearchIndex());
```

**Result**: Every routed page is rendered `locales.length` times (currently 12). Root-level singletons (sitemap, feeds, search index, robots.txt, 404, version) are emitted once in the default locale.

## Locale Output URL Structure

### Current URL Structure

English (default): `/<path>/`
- Example: `/about/`, `/projects/foo/`, `/directory/`

Non-default locales: `/<code>/<path>/`
- Spanish: `/es/about/`, `/es/projects/foo/`, `/es/directory/`
- German: `/de/about/`, `/de/projects/foo/`, `/de/directory/`
- Arabic: `/ar/about/`, `/ar/projects/foo/`, `/ar/directory/`
- … (same pattern for all 12 locales)

### Sitemap & SEO

The [build](../../src/build.mjs) writes one English `<loc>` per included
route in `sitemap.xml`. For example, the `/video/` entry lists `/es/video/`
as an `xhtml:link` alternate. Video and newsletter detail entries list only
the English URL. The language switcher still links to the localized routes.

### Per-Page Alternate Links

Pages that advertise translations include all locales and `x-default` in
the `<head>`. The [renderer](../../src/render/layout.mjs) omits these links
on video and newsletter details, including the English originals.

```html
<link rel="alternate" hreflang="en" href="https://…/about/">
<link rel="alternate" hreflang="es" href="https://…/es/about/">
<link rel="alternate" hreflang="fr" href="https://…/fr/about/">
…
<link rel="alternate" hreflang="x-default" href="https://…/about/">
```

### Language Switcher

On every page, a CSP-safe `<details>`-based language switcher in the header (pure HTML, no JavaScript) allows users to jump between locales:

```html
<details class="lang-switcher">
  <summary>🌐 EN</summary>
  <nav class="lang-menu" aria-label="Language">
    <a hreflang="en" lang="en" href="../" aria-current="true">English</a>
    <a hreflang="es" lang="es" href="../../es/about/">Español</a>
    <a hreflang="fr" lang="fr" href="../../fr/about/">Français</a>
    …
  </nav>
</details>
```

Links are plain `<a>` elements (no ARIA `menu`/`menuitem` roles — the widget is a
disclosure, not a menu) with relative `href`s calculated by `crossLocaleHref()`,
so they work regardless of nesting depth.

### Machine-Translation Notice

Pages in locales with `"machine": true` display a visible provenance notice:

```
🌐 This page was machine-translated from English. View the English original.
```

The notice appears only on routed pages (not 404, feeds, or metadata) and links back to the English version.

## How to Add or Update a Locale

### Step 1: Register the Locale

Edit **`src/i18n/locales.json`** and add an entry under `locales`:

```json
{
  "code": "nl",
  "name": "Dutch",
  "nativeName": "Nederlands",
  "dir": "ltr",
  "machine": true
}
```

The `code` must be a valid BCP-47 language code (2–3 characters, lowercase). It becomes the URL prefix and `<html lang>` value.

### Step 2: Extract Source Strings (if Needed)

If no visible text has changed since the last extract, skip this. Otherwise:

```bash
npm run i18n:extract
```

This runs the build with `I18N_EXTRACT=1`, collecting every `tr()` source string into `src/content/i18n/_strings.json`.

### Step 3: Translate

Use the offline translator to generate the locale catalog:

```bash
# Local Ollama (default)
npm run i18n:translate -- --locale nl

# Or hosted API
I18N_PROVIDER=openai I18N_API_KEY=sk-... npm run i18n:translate -- --locale nl
```

The translator reads `_strings.json` and writes `src/content/i18n/nl.json`. It is incremental, so you can re-run it to fill in any missing keys.

For higher quality on larger models:

```bash
ollama pull aya-expanse:8b
npm run i18n:translate -- --locale nl --model aya-expanse:8b
```

### Step 4: Build & Verify

```bash
npm run build
npm run check
```

The build renders every page in every locale, and `check` verifies links, site contract, design system, and security policies. A partially translated locale is fine—missing keys fall back to English.

### Step 5: Set `machine: false` (Optional)

Once the translation is human-reviewed, edit `src/i18n/locales.json` and change `"machine": true` to `"machine": false` to remove the machine-translation notice.

### Step 6: For Subsequent Updates

If content or UI text changes and you want to re-translate:

```bash
npm run i18n:extract        # if strings changed
npm run i18n:translate -- --locale nl --force   # re-translate all keys
npm run build
npm run check
```

Or to incrementally fill in new keys:

```bash
npm run i18n:translate -- --locale nl   # translates only new keys
npm run build
```

## Writing Translatable Strings (for Contributors)

When adding visible UI text in a renderer:

1. **Wrap the English source once**, at the point the final text exists:

```js
import { tr } from "../i18n/index.mjs";
export function mySection() {
  return `<h2>${escapeHtml(tr("Open Source Map"))}</h2>`;
}
```

2. **Do not wrap**:
   - DOM IDs, anchors, URLs, slugs, class names
   - Arguments to helper functions that already call `tr()` internally (e.g., `sectionHeading`, `cardGrid`, `breadcrumb`)

3. **For interpolated values**, keep a placeholder:

```js
tr("View all {n} public repositories").replace("{n}", count)
```

This ensures the entire sentence translates as a unit, not individual fragments.

4. **After adding strings**, always run:

```bash
npm run i18n:extract        # updates _strings.json
npm run i18n:translate -- --locale <code>   # translates new keys
```

## Right-to-Left (RTL) Support

A locale with `"dir": "rtl"` (currently only Arabic) renders `<html lang="ar" dir="rtl">`, and layout uses logical CSS properties so the interface mirrors correctly. Full visual RTL polish of every component is a follow-up; the direction and content are correct, layout mirroring is best-effort.

## Limitations & Notes

- **Machine-translated locales** are flagged on-page with a link to the English original. Set `"machine": false` per locale after human review.
- **Search** uses a single English index (`assets/js/search-data.js`). Localized search is a future enhancement.
- **Coverage** varies: highest on the home page, curated content pages, and global chrome (nav, footer, buttons, breadcrumbs). Some specialized pages (directory, knowledge, resources tables) still contain English strings not yet wrapped in `tr()`; they fall back gracefully and can be wrapped incrementally.
- **Narrative registry bands are English-only by design, not staleness.** `narrativeSection()` in [`src/render/narrative.mjs`](../../src/render/narrative.mjs) — used for `id="about-narratives"` on About, `id="structure-narratives"` on Structure, and `id="ecosystem-narratives"` on Ecosystem (see [`src/render/feature-sections.mjs`](../../src/render/feature-sections.mjs)) — renders each narrative entry's title and body straight from `narrativesForTarget()` through `sanitizePublicProse()`/`renderNarrativeBody()` only; neither ever calls `tr()`. So headings like "Directions for the Institute," "Focus Areas for the Institute," "Communications," and "Newsletter," plus markdown sub-headings inside the bodies, are unconditionally English in every locale. This is unlike the coverage gaps above (which are wrap-it-when-you-get-to-it backlog): the narrative registry's prose is long-form, sourced from the Coda/narratives pipeline, and machine-translating it is a deliberate scope decision, not yet made. Extracting and translating it is possible (wrap `entry.title` / the rendered body in `tr()`), but is out of scope until that decision is made.
- **All gates pass** with the full multilingual output: `npm run check` (links, site contract, design system, security).

## File Reference

| Path | Role |
| --- | --- |
| [`src/i18n/locales.json`](../../src/i18n/locales.json) | Locale registry (code, name, native name, dir, machine flag) |
| [`src/i18n/index.mjs`](../../src/i18n/index.mjs) | `tr()` function, active-locale context, catalog loading, extraction |
| [`src/content/i18n/_strings.json`](../../src/content/i18n/_strings.json) | Extracted English source strings (translator's work list) |
| [`src/content/i18n/<code>.json`](../../src/content/i18n/) | Committed translation catalogs (e.g., `es.json`, `de.json`) |
| [`src/url-taxonomy.mjs`](../../src/url-taxonomy.mjs) | Locale-aware routing (single point: `urlDirForSlug()`) |
| [`src/url-taxonomy.json`](../../src/url-taxonomy.json) | Routing rule table: `programSubpageSlugs`/`orgPageSlugs`/`yearPageSlugs` slug sets + `routing.rules` (`prefix`/`set` rules) |
| [`src/build.mjs`](../../src/build.mjs) | Build loop: renders every routed page once per locale |
| [`src/render/layout.mjs`](../../src/render/layout.mjs) | Page chrome: `<html lang dir>`, `hreflang` alternates, language switcher, MT notice |
| [`scripts/i18n_translate.mjs`](../../scripts/i18n_translate.mjs) | Offline translator (Ollama or hosted API) |
| [`scripts/i18n_check_terminology.mjs`](../../scripts/i18n_check_terminology.mjs) | Terminology QA sweep over the catalogs (`i18n:check-terms`) |
| [`scripts/check_site_contract.py`](../../scripts/check_site_contract.py) | Locale-aware contract checker (reads `locales.json`) |
