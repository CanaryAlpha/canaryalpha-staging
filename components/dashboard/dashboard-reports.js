/*
 * Enterprise dashboard: "Your bespoke reports". This month's allowance
 * (3 for each paid month, no carry-over) with the request form, then one
 * card per report order with a progress bar, a stage tracker and the stage
 * history. Stages come from report-stages.config.js. A request uses one of
 * the month's reports and its card appears at the top of the list.
 *
 * The allowance follows what the member has paid for (the server decides:
 * api/_lib/plans.js reportAllowance). Its "reason" says why fewer than the
 * full 3 are on offer, and each one gets a plain message here:
 *   payment_overdue   the last payment failed: update your card
 *   awaiting_payment  the new month's payment hasn't gone through yet
 *   part_paid         only part of this month is paid for so far
 * "carried" says how many of this month's reports count against a part
 * month the member gave back when they changed plan (reports filed under
 * Enterprise time that was handed back afterwards come out of the next
 * paid month); it gets a line of its own. A member whose plan never
 * changed never sees it. (Corrected 2026-12-05: the line said the reports
 * "were used just before your plan changed", which was not always so:
 * they may have been used weeks before.)
 *
 *   CA_DASH_REPORTS.mount(container, { contact: "../../contact/" })
 *
 * Reports change ONLY through CA_DASH_API.subscribeToReportProgress, so
 * connecting the live pipeline means changing that one function. Every
 * update edits the card in place: each card has a fixed height and the
 * bar moves by transform, so the page never shifts. Screen readers hear
 * stage changes (aria-live="polite"), not every small % step.
 */
window.CA_DASH_REPORTS = (function () {
  var UI = window.CA_DASH_UI;
  var esc = UI.esc;
  var CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m3.5 8.5 3 3 6-7"/></svg>';

  // "24 Oct, 14:05 UTC", for the tracker and history.
  function when(iso) {
    var d = new Date(iso);
    return UI.date(iso).replace(/ \d{4}$/, "") + ", " + String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0") + " UTC";
  }
  // "1 Jan 2027 (UTC)": the allowance's dates (reset, next payment, plan
  // end) are UTC calendar dates, so a member west of UTC can be a day off
  // without the label (item 473, 2026-12-12). A date that can't be read
  // stays a dash.
  function utcDay(iso) {
    var s = UI.date(iso);
    return s === "\u2014" ? s : s + " (UTC)";
  }
  function ago(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return s + "s ago";
    var m = Math.round(s / 60);
    return m < 60 ? m + " min ago" : Math.round(m / 60) + " h ago";
  }

  function mount(container, opts) {
    var api = window.CA_DASH_API;
    var o = opts || {};
    return Promise.all([api.getReportStages(), api.getReports(), api.getAllowance()]).then(function (res) {
      var stages = res[0], reports = res[1];
      var lastUpdate = 0;

      container.innerHTML =
        '<div class="rep-top">' +
          '<h2 class="dash-section__title" id="reports-title">Your bespoke reports</h2>' +
          '<p class="rep-live" aria-hidden="true"><span class="rep-live__dot"></span>Live<span class="rep-live__ago"></span></p>' +
        "</div>" +
        '<div class="rep-access"></div>' +
        '<p class="rep-empty dash-muted"' + (reports.length ? " hidden" : "") + ">No bespoke reports yet.</p>" +
        '<div class="rep-list"></div>' +
        '<p class="dash-sr" aria-live="polite" data-rep-announce></p>';

      var list = container.querySelector(".rep-list");
      var announce = container.querySelector("[data-rep-announce]");
      var agoEl = container.querySelector(".rep-live__ago");
      var panel = container.querySelector(".rep-access");

      /* ---- This month's allowance and the request form ---- */
      var draft = { reportFor: "", notes: "" };
      function showAllowance(a, focusForm) {
        if (!a) {
          panel.innerHTML = '<p class="rep-access__main"><span class="dash-label">Bespoke reports</span>' +
            '<span class="rep-access__until">Part of Enterprise</span></p>' +
            '<p class="rep-access__note">Enterprise includes 3 bespoke reports every billing month.</p>' +
            UI.cta(o.account || "../../account/", "See your plan", "rep-access__cta");
          return;
        }
        var resets = utcDay(a.resetsAt);
        var when = a.renews ? "Resets " + resets : "Your Enterprise plan ends " + utcDay(a.periodEnd);
        var full = a.fullLimit || a.limit;
        // No reports until a payment goes through: say which, and stop.
        if (a.reason === "payment_overdue") {
          panel.innerHTML = '<p class="rep-access__main"><span class="dash-label">Bespoke reports this month</span>' +
            '<span class="rep-access__until">Reports are on hold</span></p>' +
            '<p class="rep-access__note">Your last payment didn&rsquo;t go through. Update your card to request reports.</p>' +
            UI.cta(o.account || "../../account/", "Update your card", "rep-access__cta");
          return;
        }
        if (a.reason === "awaiting_payment") {
          panel.innerHTML = '<p class="rep-access__main"><span class="dash-label">Bespoke reports this month</span>' +
            '<span class="rep-access__until">Waiting for your payment</span></p>' +
            '<p class="rep-access__note">This month&rsquo;s reports unlock when your payment for the new month goes through, usually within an hour of your renewal.</p>';
          return;
        }
        // Part of this month is paid for (an upgrade part-way through a
        // billing period). On a plan that is ending there is no next
        // payment to point at, and the plan ending is not the reason.
        var partPaid = a.reason === "part_paid"
          ? a.limit + " of " + full + (a.limit === 1 ? " reports is" : " reports are") + " available " +
            (a.renews ? "until your next payment on " + utcDay(a.periodEnd) + "." : "for the part of this month you have paid for. Your Enterprise plan ends on " + utcDay(a.periodEnd) + ".")
          : "";
        // Reports that paid off what was filed under a part month the
        // member gave back in a plan change.
        var carried = a.carried > 0
          ? a.carried + " of this month&rsquo;s reports " + (a.carried === 1 ? "counts" : "count") + " against the part month you gave back when you changed plan."
          : "";
        panel.innerHTML =
          '<p class="rep-access__main"><span class="dash-label">Bespoke reports this month</span>' +
            '<span class="rep-access__until">' + (partPaid && a.limit < 1 ? "No reports available yet" : a.left + " of " + a.limit + " reports left this month") + "</span>" +
            '<span class="rep-access__days">' + when + "</span></p>" +
          (a.left > 0
            ? '<form class="rep-request" novalidate>' +
                (partPaid ? '<p class="rep-access__note">' + partPaid + "</p>" : "") +
                (carried ? '<p class="rep-access__note">' + carried + "</p>" : "") +
                '<div class="field"><label class="field__label" for="rep-for">Token or project</label>' +
                  '<input class="field__input" id="rep-for" name="reportFor" maxlength="100" autocomplete="off" required aria-describedby="rep-for-error">' +
                  '<p class="field__error" id="rep-for-error" aria-live="polite"></p></div>' +
                '<div class="field"><label class="field__label" for="rep-notes">Notes (optional)</label>' +
                  '<textarea class="field__input rep-request__notes" id="rep-notes" name="notes" maxlength="500" rows="3" placeholder="What should the report focus on?"></textarea></div>' +
                '<div class="form__actions"><button type="submit" class="form__submit" data-busy="Sending&hellip;">Request report</button>' +
                  '<p class="form__status" role="status" aria-live="polite"></p></div>' +
                '<p class="rep-access__note">Each request uses one of this month&rsquo;s reports. Unused reports don&rsquo;t carry over.</p>' +
              "</form>"
            : partPaid
              ? '<p class="rep-access__note">' + partPaid + (a.limit > 0 ? " You&rsquo;ve used " + (a.limit === 1 ? "it" : "them") + "." : "") + (carried ? " " + carried : "") + "</p>"
              : '<p class="rep-access__note">You&rsquo;ve used all ' + a.limit + " of this month&rsquo;s reports. " + (carried ? carried + " " : "") +
                (a.renews ? "Your allowance resets on " + resets + "." : "Your Enterprise plan ends on " + utcDay(a.periodEnd) + ", so there are no more reports this period.") + "</p>");
        var form = panel.querySelector(".rep-request");
        if (!form) return;
        form.elements.reportFor.value = draft.reportFor;
        form.elements.notes.value = draft.notes;
        form.addEventListener("input", function () { draft.reportFor = form.elements.reportFor.value; draft.notes = form.elements.notes.value; });
        if (focusForm) form.elements.reportFor.focus();
        form.addEventListener("submit", function (e) {
          e.preventDefault();
          var btn = form.querySelector("[type=submit]"), status = form.querySelector(".form__status"), err = form.querySelector("#rep-for-error");
          var forWhat = form.elements.reportFor.value.trim();
          err.textContent = ""; status.textContent = ""; status.classList.remove("is-error");
          if (forWhat.length < 2) {
            err.textContent = "Name the token or project the report is for.";
            form.elements.reportFor.setAttribute("aria-invalid", "true");
            form.elements.reportFor.closest(".field").classList.add("is-invalid");
            form.elements.reportFor.focus();
            return;
          }
          form.elements.reportFor.removeAttribute("aria-invalid");
          form.elements.reportFor.closest(".field").classList.remove("is-invalid");
          var label = btn.textContent;
          btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.textContent = "Sending…";
          api.requestReport(forWhat, form.elements.notes.value.trim()).then(function (res) {
            draft = { reportFor: "", notes: "" };
            container.querySelector(".rep-empty").hidden = true;
            addReport(res.order, true);
            // The server sends no allowance when it could not read it
            // after accepting the request: ask again rather than show the
            // "not an Enterprise member" panel.
            if (res.allowance) showAllowance(res.allowance);
            else api.getAllowance().then(function (a) { if (a) showAllowance(a); }, function () {});
            announce.textContent = "Report requested: " + res.order.token.name + ", order " + res.order.id + ". " +
              (res.allowance ? res.allowance.left + " of " + res.allowance.limit + " reports left this month." : "");
          }, function (e2) {
            btn.disabled = false; btn.removeAttribute("aria-busy"); btn.textContent = label;
            status.classList.add("is-error");
            status.textContent = e2.message;
            // The month's reports ran out meanwhile (another tab), or a
            // payment failed: the server's message above says which.
            if (e2.code === "allowance_used" || e2.code === "payment_overdue") api.getAllowance().then(function () {}, function () {});
          });
        });
      }
      showAllowance(res[2]);

      function addReport(r, first) {
        var card = build(r);
        if (first) list.insertBefore(card.el, list.firstChild); else list.appendChild(card.el);
        var prev = null;
        api.subscribeToReportProgress(r.id, function (next) {
          if (next.updatedAt) lastUpdate = Math.max(lastUpdate, Date.parse(next.updatedAt));
          card.update(next, prev);
          if (prev && prev.stage !== next.stage) {
            announce.textContent = next.status === "delivered"
              ? next.token.name + " report delivered. It has been emailed to you as a PDF."
              : next.token.name + " report: " + label(prev.stage) + " complete. Now " + label(next.stage) + ".";
          }
          prev = next;
        });
        if (first) card.update(r, null);
      }
      reports.forEach(function (r) { addReport(r, false); });

      // "Updated 4s ago": the time of the newest update, ticking each second.
      function showAgo() {
        agoEl.textContent = lastUpdate ? " · Updated " + ago(Date.now() - lastUpdate) : "";
      }
      setInterval(function () { if (!document.hidden) showAgo(); }, 1000);
      showAgo();

      function label(key) {
        for (var i = 0; i < stages.length; i++) if (stages[i].key === key) return stages[i].label;
        return key;
      }

      /* ---- One report card ---- */
      function build(r) {
        var el = UI.el("article", "rep");
        var titleId = "rep-" + r.id;
        el.setAttribute("aria-labelledby", titleId);
        el.innerHTML =
          '<header class="rep__head">' +
            '<div class="rep__who"><h3 class="rep__name" id="' + titleId + '">' + esc(r.token.name) +
              ' <span class="dash-muted">' + esc(r.token.ticker) + "</span></h3>" +
              '<p class="rep__meta">Report ' + esc(r.id) + " · Ordered " + UI.date(r.orderedAt) + "</p></div>" +
            '<span class="rep__status"></span>' +
          "</header>" +
          '<div class="rep__progress">' +
            '<p class="rep__nums"><span class="rep__summary"></span><span class="rep__pct"></span></p>' +
            '<div class="rep__track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="' + esc(r.token.name) + ' report progress">' +
              '<div class="rep__fill"></div></div>' +
            '<p class="rep__eta"></p>' +
          "</div>" +
          '<ol class="rep__stages">' + stages.map(function (s, i) {
            return '<li class="rep__stage" data-i="' + i + '"><span class="rep__mark" aria-hidden="true">' + CHECK + "</span>" +
              '<span class="rep__stage-text"><span class="rep__name"><span class="rep__label">' + esc(s.label) + "</span>" + UI.explain("stage-" + s.key, s.label) +
              '</span><span class="rep__when"></span></span></li>';
          }).join("") + "</ol>" +
          '<div class="rep__foot">' +
            '<div class="rep__actions"></div>' +
            '<button type="button" class="rep__toggle" aria-expanded="false" aria-controls="' + titleId + '-history">Stage history</button>' +
          "</div>" +
          '<div class="rep__history" id="' + titleId + '-history" hidden></div>';

        var q = function (sel) { return el.querySelector(sel); };
        var fill = q(".rep__fill"), track = q(".rep__track"), items = el.querySelectorAll(".rep__stage");
        var toggle = q(".rep__toggle"), history = q(".rep__history"), actions = q(".rep__actions");
        var actionsState = "";

        toggle.addEventListener("click", function () {
          var open = toggle.getAttribute("aria-expanded") !== "true";
          toggle.setAttribute("aria-expanded", String(open));
          history.hidden = !open;
        });

        function setActions(rep, justDelivered) {
          var state = rep.status === "delivered" ? "done" : "wait";
          if (state === actionsState) return;
          actionsState = state;
          if (state === "wait") {
            actions.innerHTML = '<p class="rep__wait">When the report is delivered, it is emailed to you as a PDF.</p>';
            return;
          }
          // Delivered reports are emailed as PDFs; nothing is downloaded or
          // linked here (the operator's decision, 2026-12-07).
          actions.innerHTML =
            '<p class="rep__wait">Delivered to your email as a PDF.</p>' +
            (justDelivered ? '<span class="rep__flash" aria-hidden="true">Report delivered</span>' : "");
        }

        function update(rep, prev) {
          var delivered = rep.status === "delivered";
          el.classList.toggle("is-delivered", delivered);
          q(".rep__status").textContent = delivered ? "Delivered" : "In progress";
          q(".rep__summary").textContent = rep.completedStages + " of " + rep.totalStages + " stages complete";
          q(".rep__pct").textContent = Math.floor(rep.percent) + "%";
          fill.style.transform = "scaleX(" + (rep.percent / 100).toFixed(4) + ")";
          if (!prev) requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("is-live"); }); });
          track.setAttribute("aria-valuenow", String(Math.floor(rep.percent)));
          var last = rep.history[rep.history.length - 1];
          q(".rep__eta").textContent = delivered
            ? "Delivered " + UI.date(last.completedAt)
            : "Estimated delivery: " + UI.date(rep.estimatedDelivery);

          var done = {};
          rep.history.forEach(function (h) { if (h.completedAt) done[h.stage] = h.completedAt; });
          Array.prototype.forEach.call(items, function (li, i) {
            var key = stages[i].key, w = li.querySelector(".rep__when");
            var state = done[key] ? "done" : i === rep.stageIndex && !delivered ? "current" : "todo";
            li.className = "rep__stage is-" + state;
            if (state === "current") li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
            w.textContent = state === "done" ? when(done[key]) : state === "current" ? "In progress" : "";
          });

          history.innerHTML = '<table class="dash-table dash-table--simple rep__table"><caption class="dash-sr">' + esc(rep.token.name) +
            ' report stage history (UTC)</caption><thead><tr><th scope="col">Stage</th><th scope="col">Started</th><th scope="col">Completed</th></tr></thead><tbody>' +
            // Every stage has a row from the start, so the open history
            // keeps its height as stages finish.
            stages.map(function (s) {
              var h = rep.history.filter(function (x) { return x.stage === s.key; })[0];
              var none = '<span class="dash-muted">–</span>';
              return '<tr><th scope="row">' + esc(s.label) + "</th><td>" + (h ? UI.dateTime(h.startedAt) : none) + "</td><td>" +
                (h && h.completedAt ? UI.dateTime(h.completedAt) : h ? '<span class="dash-muted">In progress</span>' : none) + "</td></tr>";
            }).join("") + "</tbody></table>";

          setActions(rep, delivered && prev && prev.status !== "delivered");
        }

        return { el: el, update: update };
      }
    });
  }

  return { mount: mount };
})();
