// Self-contained learning exercise. The optional Google request is deferred
// until a real ad visitor both opts in and finishes all three steps.
(function () {
  "use strict";
  var lesson = document.getElementById("tapping-exercise");
  if (!lesson) return;
  var steps = lesson.querySelectorAll("[data-step]");
  if (steps.length !== 4) return;
  var box = document.getElementById("ad-measurement");
  var status = document.getElementById("ad-measurement-status");
  var query = new URLSearchParams(window.location.search);
  var keys = ["gclid", "wbraid", "gbraid"].filter(function (key) { return query.has(key); });
  var key = keys[0];
  var clickId = query.get(key);
  var eligible = box && status && window.location.origin === "https://activeinference.institute" &&
    window.location.pathname === "/learning/" && !navigator.globalPrivacyControl &&
    keys.length === 1 && query.getAll(key).length === 1 && /^[A-Za-z0-9_-]{8,512}$/.test(clickId);
  var step = 0;
  var allowed = false;
  var sent = false;

  function report() {
    if (sent || !eligible || !allowed || navigator.globalPrivacyControl || step !== 3) return;
    sent = true;
    // The browser stores no answers. Only the named exercise result is sent.
    // Google Ads also uses Count = One to deduplicate the same ad interaction.
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag("consent", "default", {
      ad_storage: "granted", ad_user_data: "granted",
      ad_personalization: "denied", analytics_storage: "denied"
    });
    gtag("js", new Date());
    gtag("config", box.dataset.tagId, {
      allow_ad_personalization_signals: false, allow_enhanced_conversions: false,
      send_page_view: false, page_referrer: "", cookie_expires: 2592000,
      page_location: window.location.origin + "/learning/?" + key + "=" + encodeURIComponent(clickId)
    });
    gtag("event", "conversion", { send_to: box.dataset.tagId + "/" + box.dataset.conversionLabel });
    var script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(box.dataset.tagId);
    document.head.appendChild(script);
  }

  lesson.addEventListener("click", function (event) {
    if (!event.isTrusted || step >= 3) return;
    var button = event.target.closest("button");
    if (!button) return;
    if (eligible && button.dataset.choice && box.contains(button)) {
      allowed = button.dataset.choice === "allow";
      status.textContent = status.dataset[allowed ? "allow" : "deny"];
      box.querySelectorAll("[data-choice]").forEach(function (control) {
        control.setAttribute("aria-pressed", String(control === button));
      });
      return;
    }
    var panel = steps[step];
    if (!panel.contains(button)) return;
    if (button.dataset.answer === "retry") {
      var hint = panel.querySelector("[data-hint]");
      hint.textContent = hint.dataset.hint;
      return;
    }
    if (button.dataset.answer !== "yes") return;
    panel.hidden = true;
    step += 1;
    steps[step].hidden = false;
    if (step === 3 && box) box.hidden = true;
    steps[step].querySelector("h4").focus();
    report();
  });
  lesson.hidden = false;
  if (eligible) box.hidden = false;
})();
