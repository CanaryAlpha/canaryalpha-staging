/*
 * Pricing: the Monthly / Yearly switch above the plan cards (index.html,
 * [data-billing-toggle]). It shows the prices for the chosen period only:
 * each element with data-billing="monthly" or "yearly" in #pricing is shown
 * or hidden. Nothing else changes: the plan buttons keep their links, and
 * the period is chosen again at checkout (account/, Stripe). Monthly is the
 * default; the choice isn't stored. The switch stays hidden without this
 * script (Coframe audit, 2026-12-15). A file of its own because the
 * Content-Security-Policy refuses inline script.
 */
(function () {
  var group = document.querySelector("[data-billing-toggle]");
  var section = document.getElementById("pricing");
  if (!group || !section) return;
  var options = group.querySelectorAll("[data-billing-choice]");
  function show(period) {
    Array.prototype.forEach.call(options, function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-billing-choice") === period));
    });
    Array.prototype.forEach.call(section.querySelectorAll("[data-billing]"), function (el) {
      el.hidden = el.getAttribute("data-billing") !== period;
    });
  }
  group.addEventListener("click", function (e) {
    var b = e.target.closest("[data-billing-choice]");
    if (b) show(b.getAttribute("data-billing-choice"));
  });
  show("monthly");
  group.hidden = false;
})();
