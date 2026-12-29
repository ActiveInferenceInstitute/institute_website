// Counts a sign-up for the Institute's Google Ads grant, on the sign-up page only.
// Nothing here contacts Google until the visitor chooses Allow.
(function () {
  "use strict";
  var box = document.getElementById("ad-measurement");
  if (!box) return;

  var CHOICE = "aii-ad-measurement";
  var COUNTED = "aii-ad-counted";
  var CONFIRMED = "#request-received";
  var status = document.getElementById("ad-measurement-status");
  var adClick = /[?&](gclid|gbraid|wbraid)=/.test(window.location.search);
  var loaded = false;

  function read(key) {
    try { return localStorage.getItem(key); } catch (error) { return null; }
  }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (error) { /* Storage is blocked: the choice lasts for this visit only. */ }
  }
  function gtag() { window.dataLayer.push(arguments); }

  function load() {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    gtag("consent", "default", {
      ad_storage: "granted", ad_user_data: "granted",
      ad_personalization: "denied", analytics_storage: "denied"
    });
    gtag("js", new Date());
    gtag("config", box.dataset.tagId, { allow_ad_personalization_signals: false });
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(box.dataset.tagId);
    document.head.appendChild(script);
  }

  function count() {
    if (!loaded || window.location.hash !== CONFIRMED || read(COUNTED)) return;
    write(COUNTED, "1");
    gtag("event", "conversion", { send_to: box.dataset.tagId + "/" + box.dataset.conversionLabel });
  }

  function forget() {
    document.cookie.split(";").forEach(function (pair) {
      var name = pair.split("=")[0].trim();
      if (name.indexOf("_gcl") !== 0) return;
      ["", "; domain=" + window.location.hostname, "; domain=." + window.location.hostname].forEach(function (domain) {
        document.cookie = name + "=; path=/; max-age=0" + domain;
      });
    });
    ["_gcl_ls", COUNTED].forEach(function (key) { write(key, null); });
  }

  function show(choice) {
    box.hidden = false;
    status.textContent = status.dataset[choice === "allow" ? "on" : choice === "deny" ? "off" : "ask"];
    box.querySelectorAll("[data-choice]").forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.choice === choice));
    });
  }

  function choose(choice) {
    write(CHOICE, choice);
    show(choice);
    if (choice === "allow") {
      load();
      count();
      return;
    }
    forget();
    if (loaded) window.location.reload();
  }

  var choice = read(CHOICE);
  // A browser that signals Global Privacy Control has already said no.
  if (navigator.globalPrivacyControl) {
    if (choice === "allow") { write(CHOICE, null); forget(); }
    return;
  }
  if (!choice && !adClick) return;
  if (adClick) write(COUNTED, null);
  show(choice);
  if (choice === "allow") {
    load();
    count();
  }
  window.addEventListener("hashchange", count);
  box.addEventListener("click", function (event) {
    var button = event.target.closest("[data-choice]");
    if (button) choose(button.dataset.choice);
  });
})();
