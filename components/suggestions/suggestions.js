/*
 * /suggestions/ ([data-suggestions]): members suggest improvements, vote
 * for them (once each, toggled) and see our replies.
 *
 * Everything comes from GET /api/suggestions/ and goes to POST
 * /api/suggestions/ and /api/suggestions/vote/, which check the login, the
 * lengths, the rate limits and the votes again on the server; this only
 * helps members get it right first time. Text goes in with textContent,
 * never as HTML. No email address or account ID is ever in the data.
 *
 * Sort: Most votes (ties newest first) or Newest. Filters: status and
 * category. A member's own suggestions that are waiting for approval show
 * to them only, marked "Waiting for approval", and can't be voted for yet.
 *
 * Needs components/auth.js (CA_AUTH.fetch) and auth-gate.js (CA_ACCESS).
 */
(function () {
  var root = document.querySelector("[data-suggestions]");
  if (!root || !window.CA_AUTH || !window.CA_ACCESS) return;
  var q = function (s) { return root.querySelector(s); };
  var TITLE_MIN = 5, TITLE_MAX = 80, DETAILS_MIN = 20, DETAILS_MAX = 1000;
  var NS = "http://www.w3.org/2000/svg";
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  var form = q("[data-sg-form]"), err = q("[data-sg-error]"), ok = q("[data-sg-ok]");
  var tIn = q("#sg-title"), dIn = q("#sg-details"), cIn = q("#sg-category");
  var tCount = q("[data-sg-title-count]"), dCount = q("[data-sg-details-count]");
  var sortSel = q("[data-sg-sort]"), statusSel = q("[data-sg-status]"), catSel = q("[data-sg-cat]");
  var listEl = q("[data-sg-list]"), countEl = q("[data-sg-count]");
  var items = [];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function arrow() {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    var p = document.createElementNS(NS, "path");
    p.setAttribute("d", "M12 5l7 8h-4.5v6h-5v-6H5z"); p.setAttribute("fill", "currentColor");
    s.appendChild(p);
    return s;
  }
  // Dates arrive as timestamps; show the reader's local day (the first ten
  // characters are the UTC day, which is tomorrow for a US evening).
  function localDay(iso) {
    var s = String(iso || "");
    if (s.length <= 10) return s;
    var d = new Date(s);
    if (isNaN(d)) return s.slice(0, 10);
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(localDay(iso));
    return m ? (+m[3]) + " " + MONTHS[+m[2] - 1] + " " + m[1] : "";
  }
  function message(res, data) {
    if (data && data.message) return data.message;
    if (res.status === 401) return "Your session has ended. Log in again to continue.";
    return "Something went wrong. Please try again.";
  }
  function getJson(res) { return res.json().catch(function () { return {}; }).then(function (d) { return { res: res, data: d }; }); }

  // ---- The form ----
  function counter(input, out, min, max) {
    function upd() {
      var n = input.value.trim().length;
      out.textContent = n + " / " + max;
      out.classList.toggle("is-bad", n > 0 && n < min);
    }
    input.addEventListener("input", upd);
    upd();
  }
  counter(tIn, tCount, TITLE_MIN, TITLE_MAX);
  counter(dIn, dCount, DETAILS_MIN, DETAILS_MAX);

  function setFormBusy(b) {
    form.setAttribute("aria-busy", b ? "true" : "false");
    Array.prototype.forEach.call(form.querySelectorAll("input, select, textarea, button"), function (x) { x.disabled = b; });
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    err.textContent = ""; ok.textContent = "";
    var title = tIn.value.trim(), details = dIn.value.trim(), category = cIn.value;
    if (title.length < TITLE_MIN) { err.textContent = "Write a title of at least " + TITLE_MIN + " characters."; tIn.focus(); return; }
    if (!category) { err.textContent = "Choose a category."; cIn.focus(); return; }
    if (details.length < DETAILS_MIN) { err.textContent = "Write at least " + DETAILS_MIN + " characters of details."; dIn.focus(); return; }
    setFormBusy(true);
    window.CA_AUTH.fetch("suggestions", { method: "POST", body: JSON.stringify({ title: title, details: details, category: category }) })
      .then(getJson).then(function (x) {
        setFormBusy(false);
        if (!x.res.ok) { err.textContent = message(x.res, x.data); return; }
        form.reset();
        tIn.dispatchEvent(new Event("input")); dIn.dispatchEvent(new Event("input"));
        ok.textContent = "Thanks. Your suggestion is waiting for approval; it appears for other members once we've checked it.";
        items.unshift(x.data.suggestion);
        render();
      }).catch(function () {
        setFormBusy(false);
        err.textContent = "Your suggestion couldn't be sent. Please try again.";
      });
  });

  // ---- The list ----
  function card(s) {
    var li = el("li");
    var c = el("article", "sg-card");
    c.setAttribute("aria-labelledby", "sg-t-" + s.id);
    var v = el("button", "sg-vote");
    v.type = "button";
    v.appendChild(arrow());
    var n = el("span", "sg-vote__n", String(s.votes));
    v.appendChild(n);
    v.setAttribute("aria-pressed", s.voted ? "true" : "false");
    v.setAttribute("aria-label", (s.voted ? "Remove your vote. " : "Upvote. ") + s.votes + (s.votes === 1 ? " vote" : " votes"));
    if (s.pending) { v.disabled = true; v.setAttribute("aria-label", "Votes open once it's approved"); v.title = "Votes open once it's approved"; }
    var body = el("div", "sg-card__body");
    var h = el("h2", "sg-card__title", s.title);
    h.id = "sg-t-" + s.id;
    body.appendChild(h);
    body.appendChild(el("p", "sg-card__details", s.details));
    var meta = el("p", "sg-card__meta");
    meta.appendChild(el("span", "rv-badge sg-status sg-status--" + (s.pending ? "pending" : s.status), s.statusLabel));
    meta.appendChild(el("span", "rv-badge", s.categoryLabel));
    meta.appendChild(el("span", "sg-card__name", s.mine ? s.name + " (you)" : s.name));
    var t = el("time", "", fmtDate(s.date));
    t.setAttribute("datetime", localDay(s.date));
    meta.appendChild(t);
    body.appendChild(meta);
    if (s.reply && s.reply.text) {
      var r = el("div", "rv-reply");
      var head = el("p", "rv-reply__head");
      head.appendChild(el("span", "rv-reply__from", "Response from Canary Alpha Research"));
      var rt = el("time", "", fmtDate(s.reply.date));
      rt.setAttribute("datetime", localDay(s.reply.date));
      head.appendChild(rt);
      r.appendChild(head);
      r.appendChild(el("p", "rv-reply__text", s.reply.text));
      body.appendChild(r);
    }
    var msg = el("p", "sg-msg");
    msg.setAttribute("role", "alert");
    body.appendChild(msg);
    v.addEventListener("click", function () { doVote(s, v, msg); });
    c.appendChild(v);
    c.appendChild(body);
    li.appendChild(c);
    return li;
  }

  function doVote(s, btn, msg) {
    msg.textContent = "";
    btn.disabled = true;
    window.CA_AUTH.fetch("suggestions/vote", { method: "POST", body: JSON.stringify({ id: s.id }) })
      .then(getJson).then(function (x) {
        btn.disabled = false;
        if (!x.res.ok) { msg.textContent = message(x.res, x.data); return; }
        s.votes = x.data.votes; s.voted = x.data.voted;
        btn.querySelector(".sg-vote__n").textContent = String(s.votes);
        btn.setAttribute("aria-pressed", s.voted ? "true" : "false");
        btn.setAttribute("aria-label", (s.voted ? "Remove your vote. " : "Upvote. ") + s.votes + (s.votes === 1 ? " vote" : " votes"));
      }).catch(function () {
        btn.disabled = false;
        msg.textContent = "Your vote couldn't be counted. Check your connection and try again.";
      });
  }

  function render() {
    var st = statusSel.value, cat = catSel.value, sort = sortSel.value;
    var shown = items.filter(function (s) {
      return (!st || (st === "pending" ? s.pending : !s.pending && s.status === st)) && (!cat || s.category === cat);
    });
    shown.sort(function (a, b) {
      if (sort === "votes" && b.votes !== a.votes) return b.votes - a.votes;
      return String(b.date).localeCompare(String(a.date));
    });
    listEl.textContent = "";
    countEl.textContent = shown.length === 1 ? "1 suggestion" : shown.length + " suggestions";
    if (!shown.length) {
      listEl.appendChild(el("li", "rv-page__empty", items.length ? "No suggestions match these filters." : "No suggestions yet. Be the first."));
      return;
    }
    shown.forEach(function (s) { listEl.appendChild(card(s)); });
  }
  [sortSel, statusSel, catSel].forEach(function (s) { s.addEventListener("change", render); });

  window.CA_ACCESS.ready.then(function () {
    return window.CA_AUTH.fetch("suggestions").then(getJson);
  }).then(function (x) {
    if (!x.res.ok) { listEl.textContent = ""; listEl.appendChild(el("li", "rv-page__empty", message(x.res, x.data))); return; }
    items = x.data.suggestions || [];
    render();
  }).catch(function () {
    listEl.textContent = "";
    listEl.appendChild(el("li", "rv-page__empty", "Suggestions couldn't be loaded. Please reload the page."));
  });
})();
