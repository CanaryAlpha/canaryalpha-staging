/*
 * Admin: manage member suggestions ([data-suggestion-admin],
 * /admin/suggestions/).
 *
 * The page holds nothing itself. Every suggestion comes from
 * GET /api/admin/suggestions/ and every action goes to
 * POST /api/admin/suggestions/action/; both check on the server that the
 * caller is an admin (Clerk publicMetadata.role "admin"). Anyone else sees
 * "This page isn't available."
 *
 * Per suggestion: Approve (waiting, hidden), Hide (waiting, published),
 * status (Under review, Planned, In progress, Done, Not planned), Merge
 * into another published suggestion (its votes move there), a public reply
 * (add, edit, remove) and Delete. Merge and Delete ask for confirmation in
 * the page first. Email isn't set up, so marking Done sends no email.
 */
(function () {
  var root = document.querySelector("[data-suggestion-admin]");
  if (!root || !window.CA_AUTH) return;
  var q = function (s) { return root.querySelector(s); };
  var countEl = q("[data-admin-count]"), listEl = q("[data-admin-list]"), tabsEl = q("[data-admin-tabs]"), catSel = q("[data-admin-cat]");
  var FILTERS = [["pending", "Waiting"], ["published", "Published"], ["hidden", "Hidden"], ["merged", "Merged"], ["all", "All"]];
  var STATE_LABEL = { pending: "Waiting", published: "Published", hidden: "Hidden", merged: "Merged" };
  var STATUSES = [["under_review", "Under review"], ["planned", "Planned"], ["in_progress", "In progress"], ["done", "Done"], ["not_planned", "Not planned"]];
  var MAX_REPLY = 1000;
  var data = { items: [] }, filter = "pending", seq = 0;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(text, cls) { var b = el("button", "rv-btn" + (cls ? " " + cls : ""), text); b.type = "button"; return b; }
  function fmtDate(iso) {
    // A date alone ("2026-11-19", as replies store it) is a calendar day:
    // read it as local, since new Date() would take it as UTC midnight and
    // show the day before anywhere west of UTC.
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    var d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  function showOnly(text) { var body = q("[data-admin-body]"); body.textContent = ""; body.appendChild(el("p", "rv-page__empty", text)); }

  function renderCount() {
    var n = data.items.filter(function (i) { return i.state === "pending"; }).length;
    countEl.textContent = n === 0 ? "No suggestions are waiting." : n === 1 ? "1 suggestion is waiting for you." : n + " suggestions are waiting for you.";
  }
  function renderTabs() {
    tabsEl.textContent = "";
    FILTERS.forEach(function (f) {
      var n = f[0] === "all" ? data.items.length : data.items.filter(function (i) { return i.state === f[0]; }).length;
      var b = el("button", "", f[1] + " (" + n + ")");
      b.type = "button";
      b.setAttribute("aria-pressed", f[0] === filter ? "true" : "false");
      b.addEventListener("click", function () { filter = f[0]; render(); });
      tabsEl.appendChild(b);
    });
  }

  function item(it) {
    var li = el("li", "rv-queue__item");
    var c = el("div", "rv-card");
    var meta = el("p", "rv-card__meta");
    meta.appendChild(el("span", "sg-admin__state sg-admin__state--" + it.state, STATE_LABEL[it.state] || it.state));
    if (it.state !== "merged") meta.appendChild(el("span", "rv-badge sg-status sg-status--" + it.status, it.statusLabel));
    meta.appendChild(el("span", "rv-badge", it.categoryLabel));
    meta.appendChild(el("span", "", it.votes + (it.votes === 1 ? " vote" : " votes")));
    meta.appendChild(el("span", "rv-card__name", it.name));
    meta.appendChild(el("span", "", fmtDate(it.createdAt)));
    meta.appendChild(el("span", "", "Account " + it.userId));
    c.appendChild(meta);
    c.appendChild(el("h2", "sg-card__title", it.title));
    c.appendChild(el("p", "sg-card__details", it.details));
    if (it.mergedInto) c.appendChild(el("p", "rv-form__hint", "Merged into “" + it.mergedInto.title + "”. Its votes count there."));
    if (it.reply) {
      var r = el("div", "rv-reply");
      var head = el("p", "rv-reply__head");
      head.appendChild(el("span", "rv-reply__from", "Response from Canary Alpha Research"));
      head.appendChild(el("span", "", fmtDate(it.reply.date)));
      r.appendChild(head);
      r.appendChild(el("p", "rv-reply__text", it.reply.text));
      c.appendChild(r);
    }
    var msg = el("p", "rv-queue__msg");
    msg.setAttribute("role", "alert");
    var acts = el("div", "rv-actions");
    var panel = el("div", "rv-admin__panel");

    if (it.state === "pending" || it.state === "hidden") {
      var ap = btn("Approve");
      ap.addEventListener("click", function () { send(it, { action: "approve" }, li, msg); });
      acts.appendChild(ap);
    }
    if (it.state === "pending" || it.state === "published") {
      var hi = btn("Hide", "rv-btn--quiet");
      hi.addEventListener("click", function () { send(it, { action: "hide" }, li, msg); });
      acts.appendChild(hi);
    }
    if (it.state !== "merged") {
      var mg = btn("Merge duplicate", "rv-btn--quiet");
      mg.addEventListener("click", function () { mergePanel(it, panel, li, msg); });
      acts.appendChild(mg);
      var rb = btn(it.reply ? "Edit reply" : "Reply", "rv-btn--quiet");
      rb.addEventListener("click", function () { replyEditor(it, panel, li, msg); });
      acts.appendChild(rb);
      if (it.reply) {
        var un = btn("Remove reply", "rv-btn--quiet");
        un.addEventListener("click", function () { send(it, { action: "unreply" }, li, msg); });
        acts.appendChild(un);
      }
    }
    var del = btn("Delete", "rv-btn--danger");
    del.addEventListener("click", function () { deletePanel(it, panel, li, msg); });
    acts.appendChild(del);
    c.appendChild(acts);

    if (it.state !== "merged") {
      var row = el("div", "sg-admin__inline");
      var id = "sg-st-" + (++seq);
      var lab = el("label", "rv-form__label", "Status");
      lab.htmlFor = id;
      lab.style.margin = "0";
      var sel = el("select");
      sel.id = id;
      STATUSES.forEach(function (s) { var o = el("option", "", s[1]); o.value = s[0]; if (s[0] === it.status) o.selected = true; sel.appendChild(o); });
      var save = btn("Set status", "rv-btn--quiet");
      save.addEventListener("click", function () { send(it, { action: "status", status: sel.value }, li, msg); });
      row.appendChild(lab); row.appendChild(sel); row.appendChild(save);
      c.appendChild(row);
    }
    c.appendChild(panel);
    c.appendChild(msg);
    li.appendChild(c);
    return li;
  }

  function replyEditor(it, panel, li, msg) {
    panel.textContent = "";
    var id = "sg-reply-" + (++seq);
    var lab = el("label", "rv-form__label", "Response from Canary Alpha Research");
    lab.htmlFor = id;
    var ta = el("textarea", "rv-admin__textarea");
    ta.id = id; ta.maxLength = MAX_REPLY; ta.rows = 4;
    ta.value = it.reply ? it.reply.text : "";
    var hint = el("p", "rv-form__hint", "Shown to members under the suggestion, with today's date. Links and HTML are removed. ");
    var cnt = el("span", "rv-form__count", ta.value.length + " / " + MAX_REPLY);
    hint.appendChild(cnt);
    ta.addEventListener("input", function () { cnt.textContent = ta.value.length + " / " + MAX_REPLY; });
    var row = el("div", "rv-actions");
    var save = btn(it.reply ? "Save reply" : "Post reply");
    var cancel = btn("Cancel", "rv-btn--quiet");
    save.addEventListener("click", function () {
      if (ta.value.trim().length < 2) { msg.textContent = "Write a reply first."; ta.focus(); return; }
      send(it, { action: "reply", text: ta.value }, li, msg);
    });
    cancel.addEventListener("click", function () { panel.textContent = ""; msg.textContent = ""; });
    row.appendChild(save); row.appendChild(cancel);
    panel.appendChild(lab); panel.appendChild(ta); panel.appendChild(hint); panel.appendChild(row);
    ta.focus();
  }

  function mergePanel(it, panel, li, msg) {
    panel.textContent = "";
    var targets = data.items.filter(function (x) { return x.state === "published" && x.id !== it.id; });
    var box = el("div", "rv-admin__confirm");
    var title = el("p", "rv-admin__confirm-title", "Merge this suggestion into another?");
    title.setAttribute("tabindex", "-1");
    box.appendChild(title);
    if (!targets.length) {
      box.appendChild(el("p", "", "There's no other published suggestion to merge it into."));
      var close = btn("Close", "rv-btn--quiet");
      close.addEventListener("click", function () { panel.textContent = ""; });
      box.appendChild(close);
      panel.appendChild(box);
      return;
    }
    var id = "sg-into-" + (++seq);
    var lab = el("label", "rv-form__label", "It duplicates");
    lab.htmlFor = id;
    var sel = el("select");
    sel.id = id;
    targets.forEach(function (t) { var o = el("option", "", t.title + " (" + t.votes + (t.votes === 1 ? " vote)" : " votes)")); o.value = t.id; sel.appendChild(o); });
    var wrap = el("div", "sg-admin__inline");
    wrap.appendChild(sel);
    box.appendChild(lab);
    box.appendChild(wrap);
    box.appendChild(el("p", "rv-form__hint", "It leaves the members' list, and its votes count on the one you choose (each member once)."));
    var row = el("div", "rv-actions");
    var yes = btn("Merge");
    var no = btn("Cancel", "rv-btn--quiet");
    yes.addEventListener("click", function () { send(it, { action: "merge", into: sel.value }, li, msg); });
    no.addEventListener("click", function () { panel.textContent = ""; msg.textContent = ""; });
    row.appendChild(yes); row.appendChild(no);
    box.appendChild(row);
    panel.appendChild(box);
    title.focus();
  }

  function deletePanel(it, panel, li, msg) {
    panel.textContent = "";
    var box = el("div", "rv-admin__confirm");
    box.setAttribute("role", "group");
    var title = el("p", "rv-admin__confirm-title", "Delete this suggestion permanently? Its votes and any reply go with it. This can't be undone.");
    title.id = "sg-del-" + (++seq);
    title.setAttribute("tabindex", "-1");
    box.setAttribute("aria-labelledby", title.id);
    box.appendChild(title);
    box.appendChild(el("p", "rv-form__hint", "To keep it stored but off the list, use Hide instead."));
    var row = el("div", "rv-actions");
    var yes = btn("Delete permanently", "rv-btn--danger");
    var no = btn("Cancel", "rv-btn--quiet");
    yes.addEventListener("click", function () { send(it, { action: "delete", confirm: true }, li, msg); });
    no.addEventListener("click", function () { panel.textContent = ""; msg.textContent = ""; });
    row.appendChild(yes); row.appendChild(no);
    box.appendChild(row);
    panel.appendChild(box);
    title.focus();
  }

  function render() {
    renderCount();
    renderTabs();
    listEl.textContent = "";
    var cat = catSel.value;
    var shown = data.items.filter(function (i) { return (filter === "all" || i.state === filter) && (!cat || i.category === cat); });
    if (!shown.length) { listEl.appendChild(el("li", "rv-page__empty", "Nothing here.")); return; }
    shown.forEach(function (it) { listEl.appendChild(item(it)); });
  }
  catSel.addEventListener("change", render);

  function setBusy(li, b) { Array.prototype.forEach.call(li.querySelectorAll("button, textarea, input, select"), function (x) { x.disabled = b; }); }
  function send(it, extra, li, msg) {
    msg.textContent = "";
    setBusy(li, true);
    var body = { userId: it.userId, id: it.id };
    for (var k in extra) body[k] = extra[k];
    window.CA_AUTH.fetch("admin/suggestions/action", { method: "POST", body: JSON.stringify(body) }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) { return { res: res, data: d }; });
    }).then(function (x) {
      if (!x.res.ok) {
        msg.textContent = (x.data && x.data.message) || "That didn't work. Reload and try again.";
        setBusy(li, false);
        return;
      }
      // Merges and deletions change other suggestions' counts: reload all.
      if (x.data.deleted || extra.action === "merge") { load(); return; }
      data.items = data.items.map(function (i) { return i.id === it.id ? x.data.item : i; });
      render();
    }).catch(function () {
      msg.textContent = "That didn't work. Check your connection and try again.";
      setBusy(li, false);
    });
  }

  function load() {
    return window.CA_AUTH.fetch("admin/suggestions").then(function (res) {
      if (res.status === 401) { location.href = window.CA_AUTH.urls.login + "?next=" + encodeURIComponent(location.pathname); return null; }
      if (!res.ok) { showOnly(res.status === 403 ? "Turn on two-step verification for your account to use the admin pages." : "This page isn't available."); return null; }
      return res.json();
    }).then(function (d) {
      if (!d) return;
      data = { items: d.items || [] };
      var loading = q("[data-admin-loading]");
      if (loading) loading.remove();
      q("[data-admin-ready]").hidden = false;
      render();
    }).catch(function () { showOnly("The suggestions couldn't be loaded. Please reload the page."); });
  }
  load();
})();
