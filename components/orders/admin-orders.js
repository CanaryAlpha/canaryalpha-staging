/*
 * Admin: bespoke-report orders ([data-order-admin], /admin/orders/;
 * added 2026-12-09).
 *
 * The page holds nothing itself. Every order comes from
 * GET /api/admin/orders/ and every action goes to
 * POST /api/admin/orders/action/; both check on the server that the caller
 * is an admin (Clerk publicMetadata.role "admin") and, when the server
 * requires it (ADMIN_REQUIRE_2FA), that two-step verification is on.
 * Anyone else sees "This page isn't available."
 *
 * A table of the requests that aren't cancelled, newest first. A request
 * still at "Order received" can be renamed (the token's name, after
 * confirming it with the member) or cancelled, which asks for a reason and
 * a confirmation in the page first. Once research starts the row is
 * locked; the server refuses changes too. Cancelled requests are listed
 * under "Cancelled requests", without their notes.
 */
(function () {
  var root = document.querySelector("[data-order-admin]");
  if (!root || !window.CA_AUTH) return;
  var q = function (s) { return root.querySelector(s); };
  var countEl = q("[data-admin-count]"), tableEl = q("[data-admin-table]"), tabsEl = q("[data-admin-tabs]"), logBody = q("[data-admin-log-body]");
  var STAGES = {
    received: "Order received", collection: "Data collection", forensics: "On-chain forensics",
    scoring: "Scoring", writing: "Report writing", review: "Quality review", delivered: "Delivered"
  };
  var FILTERS = [["received", "Not started"], ["research", "In research"], ["delivered", "Delivered"], ["all", "All"]];
  var REASONS = [["member_request", "Member asked to cancel"], ["duplicate", "Duplicate request"], ["mistake", "Made in error or a test"],
    ["out_of_scope", "Can't be researched (out of scope)"], ["account", "Refund, or account on hold"], ["other", "Other"]];
  var EMAIL = {
    sent: "sent", already_sent: "already sent", not_configured: "not set up (LOOPS_REPORT_CANCELLED_ID)",
    no_email: "no email address on file", failed: "failed (see the function log)"
  };
  var ALERT = { sent: "sent", already_sent: "already sent", not_configured: "not set up", failed: "failed (see the function log)" };
  var COLS = ["Order", "Requested", "Member", "Token", "Notes", "Stage", "Due", ""];
  var data = { items: [], cancelled: [] }, filter = "received", seq = 0;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(text, cls) { var b = el("button", "rv-btn" + (cls ? " " + cls : ""), text); b.type = "button"; return b; }
  function fmtDate(iso) {
    // A date alone ("2026-12-12", as the due date is) is a calendar day:
    // read it as local, or it shows the day before west of UTC.
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    var d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  function fmtTime(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function group(it) { return it.stage === "received" ? "received" : it.stage === "delivered" ? "delivered" : "research"; }
  function showOnly(node) {
    var body = q("[data-admin-body]");
    body.textContent = "";
    body.appendChild(node);
  }
  function unavailable(text) { showOnly(el("p", "rv-page__empty", text)); }
  function needs2fa(message) {
    var box = el("div", "rv-admin__2fa");
    box.appendChild(el("h2", "rv-admin__h2", "Turn on two-step verification"));
    box.appendChild(el("p", "", message || "Admin pages need two-step verification on your account."));
    var p = el("p", "");
    var a = el("a", "", "Settings → Security");
    a.href = window.CA_AUTH.urls.account + "#/security";
    p.appendChild(document.createTextNode("Turn it on in "));
    p.appendChild(a);
    p.appendChild(document.createTextNode(", then reload this page. Until it's on, every admin action is refused by the server."));
    box.appendChild(p);
    showOnly(box);
  }

  function renderCount() {
    var n = data.items.filter(function (i) { return i.stage === "received"; }).length;
    countEl.textContent = n === 0 ? "No requests are waiting to start." : n === 1 ? "1 request hasn't started yet." : n + " requests haven't started yet.";
  }
  function renderTabs() {
    tabsEl.textContent = "";
    FILTERS.forEach(function (f) {
      var n = f[0] === "all" ? data.items.length : data.items.filter(function (i) { return group(i) === f[0]; }).length;
      var b = el("button", "", f[1] + " (" + n + ")");
      b.type = "button";
      b.setAttribute("aria-pressed", f[0] === filter ? "true" : "false");
      b.addEventListener("click", function () { filter = f[0]; render(); });
      tabsEl.appendChild(b);
    });
  }
  function renderLog() {
    logBody.textContent = "";
    var d = data.cancelled || [];
    if (!d.length) { logBody.appendChild(el("p", "rv-page__empty", "No requests have been cancelled here.")); return; }
    var wrap = el("div", "rv-admin__table");
    var t = el("table");
    var head = el("tr");
    ["When", "Order", "Token", "Member", "Cancelled by", "Reason"].forEach(function (h) { head.appendChild(el("th", "", h)); });
    var thead = el("thead"); thead.appendChild(head); t.appendChild(thead);
    var tb = el("tbody");
    d.forEach(function (x) {
      var tr = el("tr");
      [fmtTime(x.at), x.order, x.token, (x.member && (x.member.name || x.member.email)) || "", x.by, x.reason]
        .forEach(function (c) { tr.appendChild(el("td", "", c)); });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    wrap.appendChild(t);
    logBody.appendChild(wrap);
    logBody.appendChild(el("p", "rv-form__hint", "Requests cancelled from this page. Their notes are not shown."));
  }

  // ---- One order: its row, and a second row for the panel and messages ----
  function rows(it) {
    var tr = el("tr");
    tr.setAttribute("data-invoice", it.invoiceId);
    tr.appendChild(el("td", "od-mono", it.order));
    tr.appendChild(el("td", "", fmtDate(it.orderedAt)));
    var who = el("td", "od-member");
    who.appendChild(el("span", "", it.member.name || "(no name)"));
    if (it.member.email) who.appendChild(el("span", "od-sub", it.member.email));
    tr.appendChild(who);
    var tok = el("td", "od-token");
    tok.appendChild(el("span", "", it.token || "(none)"));
    if (it.renamedFrom && it.renamedFrom !== it.token) tok.appendChild(el("span", "od-sub", "Member wrote: " + it.renamedFrom));
    tr.appendChild(tok);
    tr.appendChild(el("td", "od-notes", it.notes || "—"));
    tr.appendChild(el("td", "od-stage od-stage--" + group(it), STAGES[it.stage] || it.stage));
    tr.appendChild(el("td", "", fmtDate(it.estimatedDelivery)));
    var act = el("td", "od-actions");
    var panelRow = el("tr", "od-panel-row");
    var cell = el("td");
    cell.colSpan = COLS.length;
    var panel = el("div", "rv-admin__panel");
    var msg = el("p", "rv-queue__msg");
    msg.setAttribute("role", "alert");
    cell.appendChild(panel);
    cell.appendChild(msg);
    panelRow.appendChild(cell);
    if (it.changeable) {
      var ren = btn("Rename token", "rv-btn--quiet");
      ren.addEventListener("click", function () { renamePanel(it, panel, msg, tr, panelRow); });
      var can = btn("Cancel request", "rv-btn--danger");
      can.addEventListener("click", function () { cancelPanel(it, panel, msg, tr, panelRow); });
      act.appendChild(ren);
      act.appendChild(can);
    } else {
      act.appendChild(el("span", "od-sub", it.stage === "delivered" ? "Delivered" : "Locked: research started"));
    }
    tr.appendChild(act);
    return [tr, panelRow];
  }

  function renamePanel(it, panel, msg, tr, panelRow) {
    panel.textContent = ""; msg.textContent = "";
    var id = "od-token-" + (++seq);
    var lab = el("label", "rv-form__label", "Token name for " + it.order);
    lab.htmlFor = id;
    var input = el("input", "od-input");
    input.id = id; input.type = "text"; input.maxLength = 100; input.value = it.token || "";
    var hint = el("p", "rv-form__hint", "Use the name you confirmed with the member. Their dashboard shows the new name; the line on their $0 invoice keeps what they typed.");
    var row = el("div", "rv-actions");
    var save = btn("Save name"), no = btn("Cancel", "rv-btn--quiet");
    save.addEventListener("click", function () {
      var v = input.value.trim();
      if (v.length < 2) { msg.textContent = "Write the token's name (2 to 100 characters)."; input.focus(); return; }
      send({ invoiceId: it.invoiceId, action: "rename", token: v }, [tr, panelRow], msg, function (d) {
        data.items = data.items.map(function (i) { return i.invoiceId === it.invoiceId ? d.item : i; });
        render();
        var again = tableEl.querySelector('tr[data-invoice="' + it.invoiceId + '"]');
        var note = again && again.nextSibling && again.nextSibling.querySelector(".od-done");
        if (note) note.textContent = "Renamed to “" + d.item.token + "”.";
      });
    });
    no.addEventListener("click", function () { panel.textContent = ""; msg.textContent = ""; });
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") save.click(); });
    row.appendChild(save); row.appendChild(no);
    panel.appendChild(lab); panel.appendChild(input); panel.appendChild(hint); panel.appendChild(row);
    input.focus();
  }

  function cancelPanel(it, panel, msg, tr, panelRow) {
    panel.textContent = ""; msg.textContent = "";
    var box = el("div", "rv-admin__confirm");
    box.setAttribute("role", "group");
    var title = el("p", "rv-admin__confirm-title", "Cancel " + it.order + " (" + (it.token || "no token") + ") for " + (it.member.name || it.member.email || "this member") + "? This can't be undone.");
    title.id = "od-cancel-" + (++seq);
    box.setAttribute("aria-labelledby", title.id);
    box.appendChild(title);
    box.appendChild(el("p", "", "The request leaves the member's dashboard and, if it was filed this month, they get that report back. The member is emailed (without your reason) and you get an owner alert."));
    var fs = el("fieldset", "rv-admin__reasons");
    fs.appendChild(el("legend", "", "Reason"));
    var name = "od-reason-" + seq;
    var otherId = "od-other-" + seq;
    var other = el("input", "od-input");
    other.id = otherId; other.type = "text"; other.maxLength = 200; other.hidden = true;
    other.setAttribute("aria-label", "Other reason");
    other.placeholder = "Say why in a few words";
    REASONS.forEach(function (r) {
      var lab = el("label", "rv-choice");
      var input = el("input");
      input.type = "radio"; input.name = name; input.value = r[0];
      input.addEventListener("change", function () { other.hidden = r[0] !== "other"; if (!other.hidden) other.focus(); });
      lab.appendChild(input);
      lab.appendChild(el("span", "", r[1]));
      fs.appendChild(lab);
    });
    fs.appendChild(other);
    box.appendChild(fs);
    box.appendChild(el("p", "rv-form__hint", "Stripe keeps the request's $0 invoice, marked cancelled with who, when and why. The log on your account never holds the notes."));
    var row = el("div", "rv-actions");
    var yes = btn("Cancel request", "rv-btn--danger"), no = btn("Keep it", "rv-btn--quiet");
    yes.addEventListener("click", function () {
      var c = fs.querySelector("input[type=radio]:checked");
      if (!c) { msg.textContent = "Choose a reason first."; return; }
      if (c.value === "other" && other.value.trim().length < 3) { msg.textContent = "Say why in a few words."; other.focus(); return; }
      send({ invoiceId: it.invoiceId, action: "cancel", reason: c.value, detail: c.value === "other" ? other.value : undefined }, [tr, panelRow], msg, function (d) {
        data.items = data.items.filter(function (i) { return i.invoiceId !== it.invoiceId; });
        var label = c.value === "other" ? "Other: " + other.value.trim() : (REASONS.filter(function (r) { return r[0] === c.value; })[0] || [])[1];
        data.cancelled.unshift({ at: new Date().toISOString(), order: it.order, token: it.token, member: it.member, by: "You", reason: label });
        // The result, in the row's place, until the next filter or reload.
        tr.textContent = "";
        var td = el("td", "od-result");
        td.colSpan = COLS.length;
        td.setAttribute("role", "status");
        td.textContent = cancelledText(d);
        tr.appendChild(td);
        panelRow.remove();
        renderCount(); renderTabs(); renderLog();
      });
    });
    no.addEventListener("click", function () { panel.textContent = ""; msg.textContent = ""; });
    row.appendChild(yes); row.appendChild(no);
    box.appendChild(row);
    panel.appendChild(box);
    title.setAttribute("tabindex", "-1");
    title.focus();
  }
  function cancelledText(d) {
    var a = d.allowance;
    var reports = !a ? "The member's allowance couldn't be read (or they have no Enterprise plan now)."
      : a.thisMonth ? "It was filed this month: the member now has " + a.left + " of " + a.limit + " reports left."
      : "It was filed in an earlier month, so this month's reports are unchanged.";
    return d.order + " cancelled. " + reports + " Email to the member: " + (EMAIL[d.memberEmail] || d.memberEmail) +
      ". Owner alert: " + (ALERT[d.ownerAlert] || d.ownerAlert) + "." + (d.logged === false ? " It couldn't be added to your log (see the function log)." : "");
  }

  function render() {
    renderCount();
    renderTabs();
    renderLog();
    tableEl.textContent = "";
    var shown = data.items.filter(function (i) { return filter === "all" || group(i) === filter; });
    if (!shown.length) { tableEl.appendChild(el("p", "rv-page__empty", "Nothing here.")); return; }
    var t = el("table");
    var head = el("tr");
    COLS.forEach(function (h) { var th = el("th", "", h); th.scope = "col"; head.appendChild(th); });
    var thead = el("thead"); thead.appendChild(head); t.appendChild(thead);
    var tb = el("tbody");
    shown.forEach(function (it) {
      var r = rows(it);
      r[1].querySelector("td").appendChild(el("p", "od-done"));
      tb.appendChild(r[0]); tb.appendChild(r[1]);
    });
    t.appendChild(tb);
    tableEl.appendChild(t);
  }

  function setBusy(trs, b) {
    trs.forEach(function (tr) {
      Array.prototype.forEach.call(tr.querySelectorAll("button, input"), function (x) { x.disabled = b; });
    });
  }
  function send(body, trs, msg, done) {
    msg.textContent = "";
    setBusy(trs, true);
    window.CA_AUTH.fetch("admin/orders/action", { method: "POST", body: JSON.stringify(body) }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) { return { res: res, data: d }; });
    }).then(function (x) {
      if (x.res.status === 403 && x.data && x.data.error === "needs_2fa") { needs2fa(x.data.message); return; }
      if (!x.res.ok) {
        msg.textContent = (x.data && x.data.message) || "That didn't work. Reload and try again.";
        setBusy(trs, false);
        return;
      }
      done(x.data);
    }).catch(function () {
      msg.textContent = "That didn't work. Check your connection, reload and look before trying again.";
      setBusy(trs, false);
    });
  }

  function load() {
    return window.CA_AUTH.fetch("admin/orders").then(function (res) {
      if (res.status === 401) { location.href = window.CA_AUTH.urls.login + "?next=" + encodeURIComponent(location.pathname); return null; }
      if (res.status === 403) {
        return res.json().catch(function () { return {}; }).then(function (d) {
          if (d && d.error === "needs_2fa") needs2fa(d.message); else unavailable("This page isn't available.");
          return null;
        });
      }
      if (!res.ok) { unavailable("This page isn't available."); return null; }
      return res.json();
    }).then(function (d) {
      if (!d) return;
      data = { items: d.items || [], cancelled: d.cancelled || [] };
      var loading = q("[data-admin-loading]");
      if (loading) loading.remove();
      q("[data-admin-ready]").hidden = false;
      render();
    }).catch(function () { unavailable("The orders couldn't be loaded. Please reload the page."); });
  }
  load();
})();
