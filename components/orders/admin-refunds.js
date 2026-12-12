/*
 * Admin: the refund a member may have ([data-refund-admin], /admin/refunds/;
 * item 472, added 2026-12-12).
 *
 * The page holds nothing itself. Every figure comes from
 * GET /api/admin/refunds/?email=..., which checks on the server that the
 * caller is an admin and only READS Stripe. Nothing here refunds or cancels:
 * the owner does both in Stripe, in one sitting. Anyone else sees "This page
 * isn't available."
 *
 * The first call is made with no email: an admin is answered 400
 * (bad_email), which opens the form; anyone else 401 (to log in) or 404.
 */
(function () {
  var root = document.querySelector("[data-refund-admin]");
  if (!root || !window.CA_AUTH) return;
  var q = function (s) { return root.querySelector(s); };
  var form = q("[data-refund-form]"), out = q("[data-refund-result]");
  var PLAN = { pro: "Pro", enterprise: "Enterprise" };
  var WHY = {
    no_plan: "No running Pro or Enterprise plan on this Stripe customer.",
    monthly: "A monthly plan: not refundable (Terms, section 6). Renewal can be turned off; the plan runs to the end of the month paid for.",
    first_month: "In the first month of the yearly term: no refund yet. Renewal can be turned off now.",
    ended: "This yearly term has ended.",
    nothing_left: "The months used, at the monthly price, already cost what was paid: no refund is due.",
    unreadable: "A date or an amount couldn't be read from Stripe: look at the customer in Stripe before refunding anything."
  };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function money(cents) {
    return typeof cents === "number" && isFinite(cents) ? "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }) : "?";
  }
  function day(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "?" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  function unavailable(text) {
    var body = q("[data-admin-body]");
    body.textContent = "";
    body.appendChild(el("p", "rv-page__empty", text));
  }

  function quoteCard(x) {
    var card = el("div", "rf-quote");
    var title = (x.name ? x.name + " · " : "") + x.customerId;
    card.appendChild(el("p", "rv-queue__count", title));
    if (x.plan) {
      card.appendChild(el("p", null, (PLAN[x.plan] || x.plan) + " " + (x.interval === "year" ? "yearly" : "monthly") + ", term " + day(x.termStart) + " to " + day(x.termEnd) +
        (x.cancelling ? " (renewal already turned off)" : "")));
    }
    if (x.interval === "year" && typeof x.paid === "number") {
      card.appendChild(el("p", null, "Paid for this term: " + money(x.paid) + (x.alreadyBack ? ", of which " + money(x.alreadyBack) + " already handed back" : "") +
        (x.invoices > 1 ? " (" + x.invoices + " payments)" : "") + "."));
      if (x.monthsUsed) card.appendChild(el("p", null, x.monthsUsed + " month" + (x.monthsUsed === 1 ? "" : "s") + " used at " + money(x.monthly) + " = " + money(x.monthsUsed * x.monthly) + "."));
    }
    if (x.eligible) {
      card.appendChild(el("p", "rf-quote__amount", "Refund due: " + money(x.refund)));
      card.appendChild(el("p", "rv-page__sub", "In Stripe: refund " + money(x.refund) + " on this term's payment, then cancel the subscription immediately. The member's reports end with the refund's month."));
    } else {
      var why = WHY[x.reason] || "No refund is due.";
      if (x.reason === "first_month" && x.refundableFrom) why += " A refund can be asked for from " + day(x.refundableFrom) + ".";
      card.appendChild(el("p", "rf-quote__none", why));
    }
    return card;
  }

  function show(quotes) {
    out.textContent = "";
    if (!quotes.length) { out.appendChild(el("p", "rv-page__empty", "No Stripe customer has that email.")); return; }
    if (quotes.length > 1) out.appendChild(el("p", "rv-page__sub", quotes.length + " Stripe customers have this email, newest first. Refund only the one with the plan being cancelled."));
    quotes.forEach(function (x) { out.appendChild(quoteCard(x)); });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = form.email.value.trim();
    out.textContent = "Working it out…";
    window.CA_AUTH.fetch("admin/refunds?email=" + encodeURIComponent(email)).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) { return { res: res, data: d }; });
    }).then(function (x) {
      if (!x.res.ok) { out.textContent = (x.data && x.data.message) || "That didn't work. Reload and try again."; return; }
      show(x.data.quotes || []);
    }).catch(function () { out.textContent = "That didn't work. Check your connection and try again."; });
  });

  window.CA_AUTH.fetch("admin/refunds").then(function (res) {
    if (res.status === 401) { location.href = window.CA_AUTH.urls.login + "?next=" + encodeURIComponent(location.pathname); return; }
    if (res.status === 400) {
      var loading = q("[data-admin-loading]");
      if (loading) loading.remove();
      q("[data-admin-ready]").hidden = false;
      return;
    }
    return res.json().catch(function () { return {}; }).then(function (d) {
      unavailable(d && d.error === "needs_2fa" ? (d.message || "Turn on two-step verification to use the admin pages.") : "This page isn't available.");
    });
  }).catch(function () { unavailable("This page couldn't be loaded. Please reload the page."); });
})();
