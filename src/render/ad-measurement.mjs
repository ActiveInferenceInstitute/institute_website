// Google Ads conversion measurement. One page only, and off until
// src/content/ad-measurement.json holds both IDs of the Institute's grant account.
// While it is off, the page has the same strict policy as every other page.
import { siteData } from "../data.mjs";
import { escapeHtml } from "../lib/text.mjs";
import { tr } from "../i18n/index.mjs";

export function measurementFor(slug, config = siteData.adMeasurement) {
  if (!config.tagId && !config.conversionLabel) return null;
  if (!/^AW-\d{6,}$/.test(config.tagId) || !/^[\w-]{6,}$/.test(config.conversionLabel)) {
    throw new Error("ad-measurement.json needs a valid tagId and conversionLabel, or neither");
  }
  return slug === config.slug ? config : null;
}

// Sits under the page heading, where a visitor from an ad sees it before signing up.
// Hidden until ad-measurement.js finds an ad click or an earlier choice.
export function measurementControl(config) {
  if (!config) return "";
  return `
  <section class="content-band muted" id="ad-measurement" data-tag-id="${escapeHtml(config.tagId)}" data-conversion-label="${escapeHtml(config.conversionLabel)}" aria-labelledby="ad-measurement-status" hidden>
    <p id="ad-measurement-status" role="status" data-on="${escapeHtml(tr("Google may count your sign-up."))}" data-off="${escapeHtml(tr("Google does not count your sign-up."))}" data-ask="${escapeHtml(tr("May Google count your sign-up?"))}"></p>
    <div class="hero-actions">
      <button type="button" class="button secondary" data-choice="allow">${escapeHtml(tr("Allow"))}</button>
      <button type="button" class="button secondary" data-choice="deny">${escapeHtml(tr("No thanks"))}</button>
      <a href="#privacy-on-this-page">${escapeHtml(tr("What this means"))}</a>
    </div>
  </section>`;
}
