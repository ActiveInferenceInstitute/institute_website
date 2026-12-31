import { siteData, liveSourceById } from "../data.mjs";
import { escapeHtml } from "../lib/text.mjs";
import { activeLocale, isDefaultLocale, tr } from "../i18n/index.mjs";

const text = value => escapeHtml(tr(value));

// Narrow this pilot to the English exercise. No translation, signup,
// URL fragment, outbound link or generic visit may initialize the tag.
export function measurementFor(slug, config = siteData.adMeasurement) {
  if (!config.tagId && !config.conversionLabel) return null;
  if (config.slug !== "learning" || !/^AW-\d{6,}$/.test(config.tagId) || !/^[\w-]{6,}$/.test(config.conversionLabel)) {
    throw new Error("Expected learning and a valid Google Ads tag and conversion label, or neither identifier");
  }
  return isDefaultLocale(activeLocale()) && slug === config.slug ? config : null;
}

function measurementControl(config) {
  if (!config) return "";
  return `<div id="ad-measurement" data-tag-id="${escapeHtml(config.tagId)}" data-conversion-label="${escapeHtml(config.conversionLabel)}" hidden>
    <p><strong>${text("May Google Ads count this exercise when you finish?")}</strong></p>
    <p>${text(config.notice)}</p>
    <div class="hero-actions">
      <button type="button" class="button secondary" data-choice="allow" aria-pressed="false">${text("Allow")}</button>
      <button type="button" class="button secondary" data-choice="deny" aria-pressed="false">${text("No thanks")}</button>
    </div>
    <p role="status" id="ad-measurement-status" data-allow="${text("Allowed for this exercise. You can change your choice until you finish.")}" data-deny="${text("Off. You can still finish the exercise.")}"></p>
  </div>`;
}

export function exercise(slug, section, nextUrl) {
  if (slug !== "learning" || section !== "How to Start" || !isDefaultLocale(activeLocale())) return "";
  const steps = [
    ["1 / 3 · Predict", "Suppose the tapping is rain. What would you expect to find?", "Drops scattered over the window", "A dry window with one fresh scratch", "Think of the traces that many falling drops would leave.", 0],
    ["2 / 3 · Choose an action", "What could help you tell the two explanations apart?", "Repeat your first guess", "Watch the glass as you hear the tapping", "Look for evidence that would differ between rain and a branch.", 1],
    ["3 / 3 · Update", "The glass is dry. Each tap coincides with a twig touching the window. Which explanation fits better now?", "Rain", "A branch", "Which event happens at the same moment as each tap?", 1],
  ];
  return `
    <section id="tapping-exercise" hidden aria-labelledby="exercise-title">
      <h3 id="exercise-title">${text("Rain or a branch?")}</h3>
      <p>${text("What is active inference? It is a way to model how we use predictions to interpret what we sense and choose what to do next. In psychology, looking for a clue is one example. Karl Friston’s free energy principle provides a mathematical framework for these ideas.")}</p>
      <p>${text("Try three questions. You can retry each one. No registration is needed.")}</p>
      ${measurementControl(measurementFor(slug))}
      ${steps.map(([title, prompt, a, b, hint, answer], i) => `
      <div data-step="${i}"${i ? " hidden" : ""}>
        <h4 tabindex="-1">${text(title)}</h4>
        <p>${text(prompt)}</p>
        <div class="hero-actions">${[a,b].map((option,j) => `<button type="button" class="button secondary" data-answer="${j === answer ? "yes" : "retry"}">${text(option)}</button>`).join("")}</div>
        <p data-hint="${text(hint)}" role="status"></p>
      </div>`).join("")}
      <div data-step="3" hidden>
        <h4 tabindex="-1">${text("Exercise complete")}</h4>
        <p>${text("You predicted what rain would look like, chose a way to check and revised your explanation. Looking was an action that reduced uncertainty. Active inference also asks how we choose actions that bring about outcomes we prefer.")}</p>
        <div class="hero-actions"><a class="button primary" href="${escapeHtml(nextUrl)}">${text("Sign Up for Updates")}</a></div>
      </div>
      <h4>${text("Study the book with others")}</h4>
      <p>${text("Request information about the Active Inference textbook group. You can use the form without completing the exercise or sharing an ad referral. A request does not reserve a place.")}</p>
      <div id="group-referral" hidden>
        <p>${text("Would you like Google Ads to count your group request? This is separate from exercise measurement. If you choose to participate, reveal the code and paste it into Referral on the form. The Institute stores your Google click ID and a random reference with your request. After review we may send Google those two items, the conversion name and the time we received your request. We do not send your name, email or answers.")}</p>
        <p>${text("Leave Referral blank or remove the code before submitting to opt out. Keep the code private. If you copy it, it stays on your clipboard until replaced.")}</p>
        <div class="hero-actions">
          <button type="button" class="button secondary" id="referral-show" aria-controls="referral-code" aria-expanded="false">${text("Show my optional code")}</button>
          <button type="button" class="button secondary" id="referral-clear">${text("Continue without a code")}</button>
        </div>
        <input id="referral-code" aria-label="${text("Optional referral code to copy")}" type="text" readonly hidden autocomplete="off" spellcheck="false">
      </div>
      <div class="hero-actions"><a class="button secondary" id="group-request" href="${escapeHtml(liveSourceById.get("textbookregister").url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${text("Open the group request form")}</a></div>
    </section>`;
}
