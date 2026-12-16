/*
 * Home page: the published-report count after the trust line in the hero
 * ([data-report-count], index.html), e.g. " 12 reports published." From
 * GET /api/research/count/ (api/research/count.js), the research API's own
 * total; never a token's name. Shown only for a whole number above 0:
 * nothing shows when there are none, or when the count can't be read.
 * A file of its own because the Content-Security-Policy refuses inline
 * script (Coframe audit, 2026-12-15).
 */
(function () {
  var slot = document.querySelector("[data-report-count]");
  if (!slot || !window.fetch) return;
  fetch("/api/research/count/", { headers: { accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (body) {
      var n = body && body.published;
      if (typeof n !== "number" || !isFinite(n) || n < 1 || Math.floor(n) !== n) return;
      slot.textContent = " " + n.toLocaleString("en-US") + (n === 1 ? " report published." : " reports published.");
      slot.hidden = false;
    })
    .catch(function () {});
})();
