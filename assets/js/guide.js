// All articles and rows already exist in the HTML. Search is optional.
(() => {
  "use strict";
  const normalize = text => text.normalize("NFKD").toLowerCase().replace(/\p{Mark}/gu,"")
    .replace(/[^\p{Letter}\p{Number}]+/gu," ").trim();
  const terms = input => normalize(input.value).split(" ").filter(Boolean);
  const match = (tokens, text) => tokens.every(t => text.includes(t));
  const summarize = (n, total) => `${n.toLocaleString()} of ${total.toLocaleString()}`;
  function bind(input, action) {
    let frame;
    input.addEventListener("input", () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(action);
    });
    action();
  }
  const search = document.getElementById("reading-search");
  const data = window.guideSearchData;
  if (search && data) {
    const field = search.querySelector("input");
    const status = search.querySelector("output");
    const rows = data.rows.map(normalize);
    const records = data.entries.map(([n, text, ids]) => ({
      el: document.querySelector(`[data-reading="${n}"]`), text: normalize(text), ids
    }));
    const chapters = document.querySelectorAll(".reading-chapter");
    const jumps = document.querySelector(".reading-jumps");
    field.value = new URL(location.href).searchParams.get("q") || "";
    search.hidden = false;
    bind(field, () => {
      const tokens = terms(field);
      let count = 0;
      for (const {el, text, ids} of records) {
        const missing = tokens.filter(t => !text.includes(t));
        const hit = missing.length ? ids.find(id => match(missing, rows[id])) : undefined;
        el.hidden = missing.length > 0 && hit === undefined;
        el.querySelector("span").textContent = hit === undefined ? "" : data.rows[hit];
        if (!el.hidden) count++;
      }
      for (const section of chapters) {
        const n = section.querySelectorAll("li:not([hidden])").length;
        section.hidden = !n;
        section.querySelector("h2 small").textContent = n;
      }
      jumps.hidden = tokens.length > 0;
      status.textContent = count ? summarize(count, records.length) + " pages" : "No matching pages. Try fewer words.";
    });
  }
  for (const tools of document.querySelectorAll(".reading-filter")) {
    const body = document.getElementById(tools.querySelector("input").getAttribute("aria-controls"));
    if (body.rows.length < 10) continue;
    const field = tools.querySelector("input");
    const status = tools.querySelector("output");
    const entries = Array.from(body.rows, row => [row, normalize(Array.from(row.cells,c => c.textContent).join(" "))]);
    tools.hidden = false;
    bind(field, () => {
      const tokens = terms(field);
      let shown = 0;
      for (const [row,text] of entries) {
        row.hidden = !match(tokens,text);
        if (!row.hidden) shown++;
      }
      status.textContent = summarize(shown, entries.length);
    });
  }
})();
