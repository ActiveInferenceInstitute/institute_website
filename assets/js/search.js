// Global site search. Reads window.__SEARCH_INDEX__ (loaded from search-data.js,
// same 'self' origin — no fetch, CSP-safe) and renders ranked results inline.
// The index is NO LONGER shipped on every page; only the /search/ page loads it
// eagerly (search-page.js needs it for the full grouped render + ?q= prefill).
// Here we lazy-inject it on first user engagement (focus/keystroke) so the other
// 10,000+ pages don't pay ~49KB gzipped for an index most visitors never open.
(function () {
  "use strict";
  var input = document.getElementById("site-search-input");
  var results = document.getElementById("site-search-results");
  if (!input || !results) {
    return;
  }
  // Localized UI strings are passed from layout.mjs via data-* attributes on
  // the .site-search region (build-time tr()); fall back to the literals.
  var region = input.closest(".site-search");
  function msg(name, fallback) {
    var value = region ? region.getAttribute(name) : null;
    return value || fallback;
  }
  var MSG_NO_MATCHES = msg("data-msg-no-matches", "No matches found.");
  var MSG_SEE_ALL = msg("data-msg-see-all", "See all results for \u201c{q}\u201d");
  var MSG_ONE_RESULT = msg("data-msg-one-result", "1 result found.");
  var MSG_N_RESULTS = msg("data-msg-n-results", "{n} results found.");
  // Index of the aria-activedescendant option during keyboard navigation —
  // DOM focus stays pinned to the input (APG combobox pattern).
  var selected = -1;
  // Sibling container for non-option content ("See all" link, empty notice) so
  // the role="listbox" element itself only ever holds role="option" children.
  var extra = document.createElement("div");
  extra.className = "site-search-extra";
  results.insertAdjacentElement("afterend", extra);
  // search-data.js path is passed on this script's data-search-data attribute
  // (locale-relative, from layout.mjs). On the /search/ page the index is already
  // present, so this is a no-op there.
  var script = document.currentScript;
  var indexSrc = (script && script.getAttribute("data-search-data")) || "";
  var loadingIndex = false;
  var index = window.__SEARCH_INDEX__;
  var searchPageUrl = window.__SEARCH_PAGE_URL__ || "";
  var synonyms = window.__SEARCH_SYNONYMS__ || {};

  // Load the search index on demand (once). CSP-safe: injects a same-'self'
  // <script src>, satisfying script-src 'self'; no fetch/connect. On the /search/
  // page the index script is already in the document (defer), so we reuse that
  // element instead of injecting a duplicate.
  function ensureIndex(callback) {
    if (index) {
      callback();
      return;
    }
    if (loadingIndex) {
      return;
    }
    // An existing deferred search-data.js element (e.g. on /search/) is still
    // loading — wire into it rather than fetching a second copy.
    var pending = Array.prototype.slice.call(document.scripts).filter(function (s) {
      return s.src.indexOf("search-data.js") !== -1;
    })[0];
    if (pending && !window.__SEARCH_INDEX__) {
      loadingIndex = true;
      pending.addEventListener("load", function () {
        index = window.__SEARCH_INDEX__;
        searchPageUrl = window.__SEARCH_PAGE_URL__ || searchPageUrl;
        synonyms = window.__SEARCH_SYNONYMS__ || synonyms;
        callback();
      });
      return;
    }
    if (!indexSrc) {
      return;
    }
    loadingIndex = true;
    var s = document.createElement("script");
    s.src = indexSrc;
    s.onload = function () {
      index = window.__SEARCH_INDEX__;
      searchPageUrl = window.__SEARCH_PAGE_URL__ || searchPageUrl;
      synonyms = window.__SEARCH_SYNONYMS__ || synonyms;
      callback();
    };
    document.head.appendChild(s);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char];
    });
  }

  // Expand a query term into its aliases (both directions: a term that is a
  // synonym key contributes its values; a term that appears among the values
  // contributes the canonical key). Used only to BOOST matches.
  function expandTerm(term) {
    var out = [];
    var canonical = synonyms[term];
    if (canonical) {
      for (var i = 0; i < canonical.length; i += 1) {
        out.push(canonical[i]);
      }
    }
    for (var key in synonyms) {
      if (Object.prototype.hasOwnProperty.call(synonyms, key)) {
        var values = synonyms[key];
        for (var j = 0; j < values.length; j += 1) {
          if (values[j] === term) {
            out.push(key);
            break;
          }
        }
      }
    }
    return out;
  }

  // In-order subsequence test: every char of term appears in hay in order.
  // Used only as a last-resort fallback when a direct substring match misses.
  // Only applied to terms at least MIN_FUZZY_TERM_LENGTH long — see the matching
  // comment in search-page.js, which shares this exact scoring shape.
  var MIN_FUZZY_TERM_LENGTH = 5;

  function fuzzyContains(hay, term) {
    if (term.length < MIN_FUZZY_TERM_LENGTH) {
      return false;
    }
    var p = 0;
    for (var i = 0; i < hay.length && p < term.length; i += 1) {
      if (hay.charAt(i) === term.charAt(p)) {
        p += 1;
      }
    }
    return p === term.length;
  }

  function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  // Wrap matched substrings in <mark>. Escapes the source text FIRST, then only
  // inserts literal <mark>/</mark> tags — no raw query content reaches innerHTML.
  function highlight(text, terms) {
    var out = escapeHtml(text);
    var sorted = terms.slice().sort(function (a, b) {
      return b.length - a.length;
    });
    for (var i = 0; i < sorted.length; i += 1) {
      if (sorted[i].length < 2) {
        continue;
      }
      var re = new RegExp(escapeRegex(escapeHtml(sorted[i])), "gi");
      out = out.replace(re, function (m) {
        return "<mark>" + m + "</mark>";
      });
    }
    return out;
  }

  // Selection lives on the tracked index (aria-activedescendant + aria-selected
  // + the .is-selected class); DOM focus never moves off the input.
  function syncActive() {
    var list = items();
    if (!list.length) {
      selected = -1;
      input.removeAttribute("aria-activedescendant");
      return;
    }
    if (selected >= list.length) {
      selected = list.length - 1;
    }
    list.forEach(function (item, i) {
      item.setAttribute("aria-selected", i === selected ? "true" : "false");
      item.classList.toggle("is-selected", i === selected);
    });
    if (selected >= 0) {
      input.setAttribute("aria-activedescendant", list[selected].id);
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function open() {
    results.hidden = false;
    input.setAttribute("aria-expanded", "true");
    syncActive();
  }

  function close() {
    results.hidden = true;
    extra.innerHTML = "";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    selected = -1;
  }

  // Tiered score for a single term against one entry. Returns 0 when the term
  // cannot be satisfied (directly, via alias, or via fuzzy fallback).
  function termScore(term, title, hay) {
    if (title.indexOf(term) === 0) {
      return 6;
    }
    if (title.indexOf(term) !== -1) {
      return 4;
    }
    var aliases = expandTerm(term);
    for (var a = 0; a < aliases.length; a += 1) {
      if (hay.indexOf(aliases[a]) !== -1) {
        return 3;
      }
    }
    if (hay.indexOf(term) !== -1) {
      return 1;
    }
    if (fuzzyContains(hay, term)) {
      return 0.5;
    }
    return 0;
  }

  function rank(query) {
    var terms = query.split(/\s+/).filter(Boolean);
    var scored = [];
    for (var i = 0; i < index.length; i += 1) {
      var entry = index[i];
      var title = (entry.t || "").toLowerCase();
      var hay = title + " " + (entry.k || "").toLowerCase() + " " + (entry.c || "").toLowerCase();
      var score = 0;
      var matched = true;
      for (var t = 0; t < terms.length; t += 1) {
        var s = termScore(terms[t], title, hay);
        if (s === 0) {
          matched = false;
          break;
        }
        score += s;
      }
      if (matched) {
        scored.push({ entry: entry, score: score });
      }
    }
    scored.sort(function (a, b) {
      return b.score - a.score || a.entry.t.localeCompare(b.entry.t);
    });
    return scored.slice(0, 12);
  }

  // Visually-hidden aria-live region announcing how many results matched, so a
  // screen-reader user is told when the result set changes while typing.
  var status = document.getElementById("site-search-status");

  function render(rawQuery) {
    var query = rawQuery.trim().toLowerCase();
    if (query.length < 2) {
      close();
      results.innerHTML = "";
      extra.innerHTML = "";
      if (status) status.textContent = "";
      return;
    }
    var terms = query.split(/\s+/).filter(Boolean);
    var matches = rank(query);
    // Non-option content (empty notice, "See all") lives OUTSIDE the listbox:
    // a role="listbox" accepts only option/group children.
    if (!matches.length) {
      results.innerHTML = "";
      extra.innerHTML = '<p class="site-search-empty">' + escapeHtml(MSG_NO_MATCHES) + "</p>";
      selected = -1;
      input.removeAttribute("aria-activedescendant");
      if (status) status.textContent = MSG_NO_MATCHES;
    } else {
      var list = matches
        .map(function (match, i) {
          return (
            '<a class="site-search-result" role="option" id="site-search-option-' +
            i +
            '" aria-selected="false" tabindex="-1" href="' +
            encodeURI(match.entry.u) +
            '"><span class="site-search-kind">' +
            escapeHtml(match.entry.cl || match.entry.c) +
            '</span><span class="site-search-title">' +
            highlight(match.entry.t, terms) +
            "</span></a>"
          );
        })
        .join("");
      results.innerHTML = list;
      // Offer a "See all results" link into the dedicated /search/ page (which
      // renders the FULL grouped result set), prefilled with the current query.
      var seeAll = searchPageUrl
        ? '<a class="site-search-all" href="' +
          searchPageUrl +
          "?q=" +
          encodeURIComponent(query) +
          '">' +
          escapeHtml(MSG_SEE_ALL.replace("{q}", query)) +
          "</a>"
        : "";
      extra.innerHTML = seeAll;
      selected = 0;
      syncActive();
      if (status) {
        status.textContent =
          matches.length === 1 ? MSG_ONE_RESULT : MSG_N_RESULTS.replace("{n}", matches.length);
      }
    }
    open();
  }

  function items() {
    return Array.prototype.slice.call(results.querySelectorAll(".site-search-result"));
  }

  input.addEventListener("input", function () {
    ensureIndex(function () {
      render(input.value);
    });
  });
  input.addEventListener("focus", function () {
    if (input.value.trim().length >= 2) {
      ensureIndex(function () {
        render(input.value);
      });
    }
  });
  // APG combobox (aria-activedescendant pattern): DOM focus stays pinned to the
  // textbox — ArrowUp/ArrowDown/Home/End only move the selection, and Escape
  // closes the popup while focus remains in the input.
  input.addEventListener("keydown", function (event) {
    var list = items();
    var popupOpen = !results.hidden && list.length > 0;
    if (event.key === "Escape") {
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!popupOpen) {
        ensureIndex(function () {
          render(input.value);
        });
      } else {
        selected = selected < 0 ? 0 : (selected + 1) % list.length;
        syncActive();
      }
    } else if (event.key === "ArrowUp" && popupOpen) {
      event.preventDefault();
      selected = selected > 0 ? selected - 1 : 0;
      syncActive();
    } else if ((event.key === "Home" || event.key === "End") && popupOpen) {
      event.preventDefault();
      selected = event.key === "Home" ? 0 : list.length - 1;
      syncActive();
    } else if (event.key === "Enter") {
      var query = input.value.trim();
      if (query.length) {
        event.preventDefault();
        if (popupOpen && selected >= 0 && list[selected]) {
          window.location.href = list[selected].href;
        } else {
          var base = window.__SEARCH_PAGE_URL__ || "/search/";
          window.location.href = base + (base.indexOf("?") === -1 ? "?q=" : "&q=") + encodeURIComponent(query);
        }
      }
    }
  });
  document.addEventListener("click", function (event) {
    if (!event.target.closest(".site-search")) {
      close();
    }
  });
})();
