/*
 * Starts whichever dashboard page this is, from <main data-dash-page="...">:
 *   free     Free dashboard, in the owner's order (2026-12-30):
 *            Cryptocurrencies (Bitcoin and Ethereum), Market map, Fear &
 *            Greed Index with the ETF flows, Leave a review
 *   pro      Pro dashboard: the same order, with every token we cover
 *   enterprise  Enterprise dashboard: the Pro dashboard plus "Your bespoke
 *            reports" (dashboard-reports.js) after Cryptocurrencies
 *   detail   Asset detail: data-asset="btc" (Free pages) or ?id=... (Pro)
 *   bubbles  The three bubble map variations, for comparison
 * data-pro marks Pro pages; the Free BTC/ETH pages also show the Pro
 * sections to a logged-in Pro or Enterprise user. Access: the server
 * (middleware.js and the api/ functions) decides; components/auth-gate.js
 * asks it first, and this starts once CA_ACCESS.ready says the page may
 * show (it never resolves for a login redirect or a paywall). Load after
 * the dashboard components.
 */
(function () {
  var main = document.querySelector("[data-dash-page]");
  if (!main) return;
  var ready = window.CA_ACCESS && window.CA_ACCESS.ready ? window.CA_ACCESS.ready : Promise.resolve(null);
  ready.then(function (user) { caDashStart(main, user); });
})();

function caDashStart(main, user) {
  var tier = user && user.tier;
  // Pro and Enterprise members have their own dashboards.
  if (main.getAttribute("data-dash-page") === "free" && (tier === "pro" || tier === "enterprise")) {
    location.replace(tier + "/");
    return;
  }
  var page = main.getAttribute("data-dash-page"), pro = main.hasAttribute("data-pro");
  var UI = window.CA_DASH_UI;
  function q(sel) { return main.querySelector(sel); }

  if (q("[data-sample-note]")) UI.sampleNote(q("[data-sample-note]"));
  if (q("[data-market-strip]")) UI.marketStrip(q("[data-market-strip]"));

  // The market map: one bubble map per style, the "Map style" drop-down
  // shows one at a time. only: the asset ids to show (all when left out).
  function mapSwitcher(href, only) {
    var styles = q("[data-map-style]"), maps = {};
    styles.closest(".dash-map").insertAdjacentHTML("beforebegin", UI.summary("marketMap"));
    Array.prototype.forEach.call(main.querySelectorAll("[data-map]"), function (box) {
      maps[box.getAttribute("data-map")] = box;
      window.CA_BUBBLES.mount(box, box.getAttribute("data-map"), { href: href, only: only });
    });
    function showMap() {
      Object.keys(maps).forEach(function (k) { maps[k].hidden = k !== styles.value; });
    }
    styles.addEventListener("change", showMap);
    showMap();
  }

  if (page === "free") {
    window.CA_DASH_ASSETS.mount(q("[data-assets]"), {
      pro: false, storageKey: "ca-dash-view-free", defaultView: "list", modeSlot: q("[data-mode-slot]"),
      href: function (a) { return encodeURIComponent(a.id) + "/"; },
      only: ["btc", "eth"],
      redacted: true
    });
    mapSwitcher(function (a) { return encodeURIComponent(a.id) + "/"; }, ["btc", "eth"]);
    // While paid plans are closed, the upgrade link goes to the waitlist.
    var up = q(".dash-upsell a");
    if (up && window.CA_AUTH) window.CA_AUTH.config().then(function (c) {
      if (!c.paidPlans) { up.href = window.CA_AUTH.urls.waitlist + "?plan=pro"; up.textContent = "All researched tokens come with Pro. Coming soon: join the list"; }
    });
  }

  if (page === "enterprise") window.CA_DASH_REPORTS.mount(q("[data-reports]"), { account: "../../account/" });

  if (page === "pro" || page === "enterprise") {
    mapSwitcher(function (a) { return "asset/?id=" + encodeURIComponent(a.id); });
    window.CA_DASH_ASSETS.mount(q("[data-assets]"), {
      pro: true, storageKey: "ca-dash-view-" + page, defaultView: "list", customOrder: true, modeSlot: q("[data-mode-slot]"),
      href: function (a) { return "asset/?id=" + encodeURIComponent(a.id); }
    });
  }

  if (page === "detail") {
    var id = main.getAttribute("data-asset") || new URLSearchParams(location.search).get("id") || "";
    // "Switch token": the Free pages have a folder each for Bitcoin and
    // Ethereum; a paid member there is taken to their own plan's pages.
    var tokenHref = function (t) {
      var ask = "?id=" + encodeURIComponent(t.id);
      return pro ? ask : tier === "pro" || tier === "enterprise" ? "../" + tier + "/asset/" + ask : "../" + encodeURIComponent(t.id) + "/";
    };
    window.CA_DASH_DETAIL.render(q("[data-detail]"), id.toLowerCase(), {
      tokenHref: tokenHref,
      pro: pro || tier === "pro" || tier === "enterprise", back: "../", backLabel: main.getAttribute("data-back-label") || (pro ? "Pro dashboard" : "Your dashboard")
    });
  }

  if (page === "bubbles") {
    Array.prototype.forEach.call(main.querySelectorAll("[data-map]"), function (box) {
      window.CA_BUBBLES.mount(box, box.getAttribute("data-map"), { href: function (a) { return "../pro/asset/?id=" + encodeURIComponent(a.id); } });
    });
  }
}
