/*
 * Interactive chart cards on the research report pages (owner, 2026-12-17:
 * "Turn the number tables in the website's Ethereum report into interactive
 * charts"). Loaded by report-display.js the first time a card comes into view
 * (its section opened, its chapter shown), so a page that is never scrolled
 * to a chart never loads this file or any series.
 *
 * Each card (api/_lib/report-display.js chartCard) asks
 * /api/research/charts/?slug=&id= for its data, behind the same sign-in as the
 * page, and draws it by its kind. The kinds are token-neutral: any report
 * can use them by sending data of the same shape (docs/report-charts.md).
 *   series   a daily figure as columns, one series or several stacked:
 *            timeframe, daily / weekly / monthly (an average per day or a
 *            total, as the data says, and labelled), the 7-day average, events,
 *            marked days and the same period a year earlier, each switchable
 *            only where it has something to show
 *   weekly   a weekly count as columns with named phases shaded behind them
 *   periods  given periods (months, say) as columns, part periods outlined
 *   bars     amounts on one scale, with levels that matter marked; a unit
 *            switch (ETH, % of supply, USD) where the data allows
 *   groups   a few measures, each on its own scale, against earlier windows
 *            (a fall is drawn to the left of zero, and then one unit is one scale)
 *   gauge    one share against the lines that score it
 *   stacks   how a whole splits, on a shared scale or each row as its whole
 * Report Format 2.0 (research Framework v6, work package 8c) adds eight:
 *   price_with_causes, cause_ranking, flags_scorecard, score_breakdown,
 *   price_level_ladder, what_holders_get, timeline and how_it_works
 *   (see "Report Format 2.0" below).
 * Every value is the data's own: this file sums, averages and formats, and
 * never fills a missing day. Columns start at zero; one axis only.
 *
 * Keyboard: a plot takes focus; Left / Right / Home / End move through the
 * values, each one read out (aria-live). Pointer: hover or tap. "View data"
 * swaps the chart for its table; Expand opens a larger view. Text from the
 * data is set with textContent, never as markup.
 */
(() => {
  if (window.CAReportCharts) return;
  const API = "/api/research/charts/";
  const SVGNS = "http://www.w3.org/2000/svg";
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  /* ---- numbers and dates ------------------------------------------------ */
  // A figure as given: whole numbers bare, others to two places at most.
  const full = (x, dp) => {
    if (dp == null) dp = Number.isInteger(x) ? 0 : Math.abs(x) < 1 ? 6 : 2;
    return Number(x).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: dp });
  };
  function short(x) {
    const a = Math.abs(x);
    const f = (v, s) => (Math.round(v * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) + s;
    if (a > 0 && a < 1) return String(+x.toPrecision(3));
    return a >= 1e9 ? f(x / 1e9, "B") : a >= 1e6 ? f(x / 1e6, "M") : a >= 1e3 ? f(x / 1e3, "K") : f(x, "");
  }
  // A value with its unit: "usd" is dollars, "%" a share, anything else a word.
  // Averages over days are shown to the whole unit above 1,000.
  const fmtUnit = (x, unit) => unit === "usd" ? "$" + (Math.abs(x) < 1e5 ? full(Math.round(x * 100) / 100, 2) : full(Math.round(x))) : unit === "%" ? full(x, 2) + "%" : full(Math.abs(x) >= 1000 ? Math.round(x) : x) + (unit ? " " + unit : "");
  const axisU = (x, unit) => unit === "usd" ? "$" + short(x) : unit === "%" ? +x.toFixed(2) + "%" : short(x);
  const pct = (a, b) => (b ? ((a / b - 1) * 100) : NaN);
  const signed = (p) => (p > 0 ? "+" : p < 0 ? "−" : "") + Math.abs(p).toFixed(2) + "%";
  const D = (iso) => new Date(iso + "T00:00:00Z");
  const iso = (d) => d.toISOString().slice(0, 10);
  const add = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dayName = (s) => { const d = D(s); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
  const dayShort = (s) => { const d = D(s); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  const monName = (s) => { const d = D(s); return `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  const yearBack = (s) => { const d = D(s); d.setUTCFullYear(d.getUTCFullYear() - 1); return iso(d); };
  const mondayOf = (s) => { const d = D(s), w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w); return iso(d); };
  const span = (a, b) => Math.round((D(b) - D(a)) / 864e5) + 1;
  function niceMax(v) {
    if (!(v > 0)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((s) => s >= v);
  }

  /* ---- small DOM helpers ---------------------------------------------- */
  function el(tag, attrs = {}, kids = []) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "text") e.textContent = v; else if (k === "cls") e.className = v; else e.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(kids)) if (c) e.append(c);
    return e;
  }
  function svg(tag, attrs = {}) {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
    return e;
  }
  const ICONS = {
    table: "M2 3h12v10H2zM2 6.3h12M2 9.6h12M6 3v10",
    expand: "M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9",
    close: "M3.5 3.5l9 9M12.5 3.5l-9 9"
  };
  function iconButton(kind, label) {
    const b = el("button", { type: "button", cls: "rd-cc__icon", "aria-label": label, title: label });
    // Report Format 1.0, rule A3: the same box, grid and stroke as the About
    // icon api/_lib/report-display.js draws (18px, 16-unit grid, 1.6).
    const s = svg("svg", { viewBox: "0 0 16 16", width: 18, height: 18, "aria-hidden": "true", focusable: "false" });
    s.append(svg("path", { d: ICONS[kind], fill: "none", stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", "stroke-linejoin": "round" }));
    b.append(s);
    return b;
  }
  // Report Format 1.0, rule A2: axis labels never touch. When large text
  // or a narrow card would make neighbours meet, every other label is hidden;
  // if they still meet, only the two ends stay. The table view has them all.
  function thinAxis(ax) {
    requestAnimationFrame(() => {
      const all = [...ax.children];
      all.forEach((x) => { x.style.visibility = ""; });
      const clash = (list) => list.some((x, i) => i > 0 && list[i - 1].getBoundingClientRect().right + 4 > x.getBoundingClientRect().left);
      if (!clash(all)) return;
      const keep = all.filter((_, i) => i % 2 === 0);
      all.forEach((x, i) => { if (i % 2) x.style.visibility = "hidden"; });
      if (clash(keep)) keep.forEach((x, i) => { if (i > 0 && i < keep.length - 1) x.style.visibility = "hidden"; });
    });
  }
  // A labelled set of choices (timeframe, granularity, unit): one pressed.
  function choices(label, opts, value, onPick) {
    const g = el("div", { cls: "rd-cc__seg", role: "group", "aria-label": label });
    for (const [v, text] of opts) {
      const b = el("button", { type: "button", "aria-pressed": String(v === value), text });
      b.addEventListener("click", () => {
        g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        onPick(v);
      });
      g.append(b);
    }
    return g;
  }
  function toggle(text, on, onFlip) {
    const b = el("button", { type: "button", cls: "rd-cc__tog", "aria-pressed": String(on) }, [el("span", { cls: "rd-cc__dot", "aria-hidden": "true" }), el("span", { text })]);
    b.addEventListener("click", () => { const now = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(now)); onFlip(now); });
    return b;
  }
  // A legend for two or more series: a colour swatch and the name, so colour
  // is never the only way to tell them apart.
  function legend(items) {
    return el("ul", { cls: "rd-cc__legend", "aria-label": "Legend" }, items.map(([k, text]) =>
      el("li", {}, [el("span", { cls: "rd-cc__sw rd-cc__c" + k, "aria-hidden": "true" }), el("span", { text })])));
  }

  /* ---- the column plot shared by "series", "weekly" and "periods" ------- */
  // periods: [{label, start, end, value, parts?, partial?, note?, xl?, step?}]
  function columns(host, o) {
    const { periods, avg, compare, bands, events, marks, unit, measure, perLabel, partsLabels } = o;
    // Given figures (exact: true) show as given; averages are rounded.
    const fmtU = o.exact ? (x, u) => full(x) + (u ? " " + u : "") : fmtUnit;
    host.textContent = "";
    const big = host.classList.contains("rd-cc__plot--big");
    const W = Math.max(280, host.clientWidth || 600), H = big ? Math.max(320, Math.round(window.innerHeight * 0.55)) : (W < 520 ? 210 : 250);
    const padL = unit === "usd" ? 52 : 46, padR = 8, padT = bands && bands.length ? 26 : 12, padB = 26;
    const iw = W - padL - padR, ih = H - padT - padB;
    const vals = periods.map((p) => p.value).filter((v) => v != null);
    const extra = [].concat(avg ? avg.filter((v) => v != null) : [], compare ? compare.filter((v) => v != null) : []);
    const top = niceMax(Math.max(0, ...vals, ...extra));
    const n = periods.length, bw = iw / Math.max(1, n);
    const X = (i) => padL + i * bw, Y = (v) => padT + ih - (v / top) * ih;
    const s = svg("svg", { class: "rd-cc__svg", viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true", focusable: "false" });
    const idxRange = (from, to) => {
      const i0 = periods.findIndex((p) => p.end >= from);
      let i1 = -1;
      for (let i = n - 1; i >= 0; i--) if (periods[i].start <= to) { i1 = i; break; }
      return i0 < 0 || i1 < i0 ? null : [i0, i1];
    };
    // phase bands, behind everything, labelled along the top
    (bands || []).forEach((b, k) => {
      const r = idxRange(b.from, b.to);
      if (!r) return;
      const x0 = X(r[0]), x1 = X(r[1] + 1);
      s.append(svg("rect", { class: "rd-cc__band" + (k % 2 ? " rd-cc__band--alt" : ""), x: x0, y: padT, width: Math.max(1, x1 - x0), height: ih }));
      const t = svg("text", { class: "rd-cc__bandlabel", x: x0 + 4, y: padT - 8 });
      t.textContent = x1 - x0 > b.name.length * 6.5 + 8 ? b.name : x1 - x0 > 30 ? b.name.slice(0, Math.floor((x1 - x0 - 10) / 6.5)) + "…" : "";
      s.append(t);
    });
    // marked days: a light band with its name
    (marks || []).forEach((m, k) => {
      const r = idxRange(m.from, m.to);
      if (!r) return;
      s.append(svg("rect", { class: "rd-cc__mark", x: X(r[0]), y: padT, width: Math.max(2, X(r[1] + 1) - X(r[0])), height: ih }));
      const t = svg("text", { class: "rd-cc__marklabel", x: Math.min(X(r[1] + 1) + 3, W - 60), y: padT + 11 + k * 13 });
      t.textContent = m.short || m.label;
      s.append(t);
    });
    for (let k = 0; k <= 4; k++) {
      const v = top * k / 4, y = Y(v);
      s.append(svg("line", { class: "rd-cc__grid", x1: padL, x2: W - padR, y1: y, y2: y }));
      const t = svg("text", { class: "rd-cc__ylab", x: padL - 6, y: y + 4 });
      t.textContent = axisU(v, unit);
      s.append(t);
    }
    const stacked = periods.some((p) => p.parts);
    const nParts = stacked ? Math.max(...periods.map((p) => (p.parts || []).length)) : 1;
    const dense = bw < 2.5;
    if (dense) {
      // Too many to draw apart: each layer as an area from zero, top first.
      for (let k = nParts - 1; k >= 0; k--) {
        let d = "", open = false;
        periods.forEach((p, i) => {
          const v = stacked ? (p.parts && p.parts.slice(0, k + 1).every((x) => x != null) ? p.parts.slice(0, k + 1).reduce((a, b) => a + b, 0) : null) : p.value;
          const x = X(i) + bw / 2;
          if (v == null) { if (open) { d += `L${X(i - 1) + bw / 2} ${Y(0)}Z`; open = false; } return; }
          d += open ? `L${x} ${Y(v)}` : `M${x} ${Y(0)}L${x} ${Y(v)}`;
          open = true;
          if (i === n - 1) d += `L${x} ${Y(0)}Z`;
        });
        s.append(svg("path", { class: "rd-cc__area rd-cc__c" + (k + 1), d }));
      }
    } else {
      const cw = Math.max(1, bw * (bw > 8 ? 0.72 : 0.8)), r = Math.min(3, cw / 2);
      const rounded = (x, y0, y1) => y0 - y1 > r
        ? `M${x} ${y0}V${y1 + r}Q${x} ${y1} ${x + r} ${y1}H${x + cw - r}Q${x + cw} ${y1} ${x + cw} ${y1 + r}V${y0}Z`
        : `M${x} ${y0}V${y1}H${x + cw}V${y0}Z`;
      periods.forEach((p, i) => {
        if (p.value == null) return;
        const x = X(i) + (bw - cw) / 2;
        if (!stacked) {
          s.append(svg("path", { class: "rd-cc__col rd-cc__c1" + (p.partial ? " rd-cc__col--partial" : ""), d: rounded(x, Y(0), Y(p.value)) }));
          return;
        }
        let base = 0;
        p.parts.forEach((v, k) => {
          const y0 = Y(base), y1 = Y(base + v);
          base += v;
          const last = k === p.parts.length - 1;
          // a 1px surface gap between stacked segments
          const gapped = k > 0 && y0 - y1 > 2 ? y0 - 1 : y0;
          s.append(svg("path", { class: "rd-cc__col rd-cc__c" + (k + 1) + (p.partial ? " rd-cc__col--partial" : ""),
            d: last ? rounded(x, gapped, y1) : `M${x} ${gapped}V${y1}H${x + cw}V${gapped}Z` }));
        });
      });
    }
    const line = (vs, cls) => {
      let d = "", pen = false;
      vs.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${(X(i) + bw / 2).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; });
      if (d) s.append(svg("path", { class: cls, d }));
    };
    if (compare) line(compare, "rd-cc__cmp");
    if (avg) line(avg, "rd-cc__avg");
    let lastLabel = -1e9, lastEnd = -1e9;
    (events || []).forEach((e) => {
      const i = periods.findIndex((p) => p.start <= e.date && p.end >= e.date);
      if (i < 0) return;
      const x = X(i) + bw / 2;
      s.append(svg("line", { class: "rd-cc__ev", x1: x, x2: x, y1: padT, y2: padT + ih }));
      if (x - lastLabel > 70 && x < W - 40) {
        const t = svg("text", { class: "rd-cc__evlabel", x: x + 3, y: padT + ih - 6 });
        t.textContent = e.label;
        s.append(t);
        // A name that would run past the edge goes left of its line; one that
        // would meet the name before it, or the scale, is left out (the
        // tooltip has it).
        // (the drawing isn't on the page yet, so its width is estimated)
        const w = e.label.length * 5.8;
        const left = x + 3 + w > W - 2;
        if (left) t.setAttribute("x", x - 3 - w);
        if ((left ? x - 3 - w : x + 3) < Math.max(lastEnd + 6, padL + 2)) { t.remove(); return; }
        lastLabel = x; lastEnd = left ? x : x + 3 + w;
      }
    });
    const days = span(periods[0].start, periods[n - 1].end);
    // Room for the longest name a period gives itself ("To September 24, '26").
    const room = Math.max(90, ...periods.map((p) => (p.xl ? p.xl.length * 5.8 + 10 : 0)));
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / room))));
    for (let i = 0; i < n; i += every) {
      const t = svg("text", { class: "rd-cc__xlab", x: X(i) + bw / 2, y: H - 8 });
      t.textContent = periods[i].xl || (days > 400 ? monName(periods[i].start) : dayShort(periods[i].start));
      s.append(t);
    }
    s.append(svg("line", { class: "rd-cc__base", x1: padL, x2: W - padR, y1: Y(0), y2: Y(0) }));
    const cursor = svg("rect", { class: "rd-cc__cursor", x: 0, y: padT, width: Math.max(1, bw), height: ih, visibility: "hidden" });
    s.append(cursor);
    host.append(s);

    // reading values: pointer, tap and keyboard share one cursor
    const tip = el("div", { cls: "rd-cc__tip", hidden: true });
    const live = el("p", { cls: "rd-cc__live", "aria-live": "polite" });
    host.append(tip, live);
    host.tabIndex = 0;
    host.setAttribute("role", "application");
    host.setAttribute("aria-roledescription", "chart");
    host.setAttribute("aria-label", `${measure}, ${perLabel}. ${n} values from ${periods[0].label} to ${periods[n - 1].label}. Use the left and right arrow keys to read each value.`);
    let at = -1;
    function show(i, announce) {
      if (i < 0 || i >= n) return;
      at = i;
      const p = periods[i];
      cursor.setAttribute("x", X(i));
      cursor.setAttribute("visibility", "visible");
      const rows = [["", p.label]];
      if (stacked && p.parts) {
        p.parts.forEach((v, k) => rows.push([partsLabels[k], v == null ? "No data" : fmtU(v, unit) + (p.value ? " (" + full(v / p.value * 100, 1) + "%)" : ""), k + 1]));
        rows.push(["Total", p.value == null ? "No data" : fmtU(p.value, unit)]);
      } else {
        rows.push([measure, p.value == null ? "No data" : fmtU(p.value, unit)]);
      }
      const prev = i > 0 ? periods[i - 1].value : null;
      // No change figure where either period is only part covered.
      if (p.value != null && prev != null && !p.partial && !periods[i - 1].partial) rows.push(["Change", signed(pct(p.value, prev)) + " on the previous " + (p.step || "period")]);
      if (avg && avg[i] != null) rows.push(["7-day average", fmtU(avg[i], unit)]);
      if (compare && compare[i] != null) rows.push(["A year earlier", fmtU(compare[i], unit) + (p.value != null ? " (" + signed(pct(p.value, compare[i])) + ")" : "")]);
      if (p.note) rows.push(["", p.note]);
      (marks || []).forEach((m) => { if (p.start <= m.to && p.end >= m.from) rows.push(["", m.label + ", " + dayShort(m.from) + " to " + dayName(m.to)]); });
      (events || []).forEach((e) => { if (p.start <= e.date && p.end >= e.date) rows.push(["Event", e.label + ", " + dayName(e.date)]); });
      (bands || []).forEach((b) => { if (p.start <= b.to && p.end >= b.from) { rows.push(["Phase", b.name]); if (b.driver) rows.push(["", b.driver]); } });
      tip.textContent = "";
      rows.forEach(([k, v, c], j) => tip.append(el("p", { cls: j === 0 ? "rd-cc__tiphead" : k ? "" : "rd-cc__tipnote" },
        k ? [el("span", {}, [c ? el("i", { cls: "rd-cc__sw rd-cc__c" + c, "aria-hidden": "true" }) : null, document.createTextNode(k)]), el("strong", { text: v })] : [document.createTextNode(v)])));
      tip.hidden = false;
      const x = X(i) + bw / 2, tw = tip.offsetWidth || 220;
      tip.style.left = Math.max(0, Math.min(W - tw, x - tw / 2)) + "px";
      if (announce) live.textContent = rows.map(([k, v]) => (k ? k + ": " : "") + v).join(". ");
    }
    function hide() { tip.hidden = true; cursor.setAttribute("visibility", "hidden"); }
    const idx = (ev) => { const r = s.getBoundingClientRect(); return Math.floor(((ev.clientX - r.left) * (W / r.width) - padL) / bw); };
    host.onpointermove = (ev) => show(idx(ev), false);
    host.onpointerdown = (ev) => show(idx(ev), false);
    host.onpointerleave = (ev) => { if (ev.pointerType === "mouse") hide(); };
    host.onkeydown = (ev) => {
      const k = ev.key;
      if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(k)) return;
      ev.preventDefault();
      if (k === "Escape") return hide();
      show(k === "Home" ? 0 : k === "End" ? n - 1 : Math.max(0, Math.min(n - 1, (at < 0 ? n : at) + (k === "ArrowLeft" ? -1 : 1))), true);
    };
    host.onblur = hide;
  }

  // A table of what the chart shows, for "View data".
  function dataTable(caption, cols, rows) {
    const t = el("table", { cls: "rd-table rd-cc__table" });
    t.append(el("caption", { cls: "rd-cc__tcap", text: caption }));
    t.append(el("thead", {}, el("tr", {}, cols.map((c) => el("th", { scope: "col", text: c })))));
    const tb = el("tbody");
    rows.forEach((r) => tb.append(el("tr", {}, r.map((c, i) => el("td", { cls: i ? "rd-fig" : "", text: c })))));
    t.append(tb);
    return el("div", { cls: "rd-scroll" }, t);
  }
  function setTable(host, ...args) { host.textContent = ""; host.append(dataTable(...args)); }

  /* ---- kind "series": a daily figure ------------------------------------- */
  const RANGES = [["30", "30D"], ["90", "90D"], ["365", "1Y"], ["all", "All"]];
  const GRANS = { day: { label: "Daily", ranges: ["30", "90", "365", "all"] }, week: { label: "Weekly", ranges: ["90", "365", "all"] }, month: { label: "Monthly", ranges: ["365", "all"] } };
  const RANGE_WORDS = { "30": "last 30 days", "90": "last 90 days", "91": "last 13 weeks", "365": "last year", all: "all data" };

  function seriesChart(card, d) {
    const layers = d.series || [{ key: "v", label: d.measure, values: d.values }];
    const stacked = layers.length > 1;
    const nDays = layers[0].values.length;
    const maps = layers.map((l) => new Map(l.values.map((v, i) => [add(d.start, i), v])));
    const avgBy = d.avg7 ? new Map(d.avg7.values.map((v, i) => [add(d.avg7.start, i), v])) : null;
    const first = d.start, latest = add(d.start, nDays - 1);
    const sum = d.agg === "sum";
    // Only the ranges the data covers.
    const has = (r) => r === "all" || Number(r) <= nDays;
    const dflt = d.default || {};
    const st = { range: dflt.range || "365", gran: dflt.gran || "week", avg: true, events: true, marks: (d.marks || []).map(() => true), cmp: false };

    function periodsFor(gran, from, to) {
      const out = [];
      if (gran === "day") {
        for (let s = from; s <= to; s = add(s, 1)) out.push({ start: s, end: s, label: dayName(s), step: "day", dates: [s] });
      } else {
        let s = gran === "week" ? mondayOf(from) : from.slice(0, 8) + "01";
        while (s <= to) {
          const e = gran === "week" ? add(s, 6) : (() => { const x = D(s); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return iso(x); })();
          const dates = [];
          for (let q = s < from ? from : s; q <= e && q <= to; q = add(q, 1)) dates.push(q);
          out.push({ start: s, end: e, label: gran === "week" ? "Week of " + dayName(s) : monName(s), step: gran, dates });
          s = add(e, 1);
        }
      }
      return out;
    }
    // A period's value: every day present, or nothing (gaps stay gaps).
    // One exception, a daily average with days missing (a coin that some days
    // does not trade: DIP, 2026-12-30): see gapMean below.
    function value(dates, map) {
      const xs = dates.map((q) => map.get(q));
      if (!xs.length || xs.some((v) => v == null)) return null;
      const t = xs.reduce((a, b) => a + b, 0);
      return sum ? t : t / xs.length;
    }
    // The average of the days that have a figure, and how many they are.
    function gapMean(dates, map) {
      const xs = dates.map((q) => map.get(q)).filter((v) => v != null);
      return { n: xs.length, v: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null };
    }
    function total(dates) {
      const parts = maps.map((m) => value(dates, m));
      return parts.some((v) => v == null) ? null : parts.reduce((a, b) => a + b, 0);
    }
    function draw() {
      const from = st.range === "all" ? first : add(latest, -Number(st.range) + 1);
      const ps = periodsFor(st.gran, from < first ? first : from, latest);
      ps.forEach((p) => {
        const want = p.step === "week" ? 7 : p.step === "month" ? span(p.start, p.end) : 1;
        if (stacked) { p.parts = maps.map((m) => value(p.dates, m)); p.value = p.parts.some((v) => v == null) ? null : p.parts.reduce((a, b) => a + b, 0); }
        else p.value = value(p.dates, maps[0]);
        if (!sum && !stacked && p.step !== "day" && p.value == null) {
          const g = gapMean(p.dates, maps[0]);
          if (g.n) { p.value = g.v; p.gaps = `${g.n} of ${p.dates.length} days`; p.note = `Average of the ${g.n} day${g.n === 1 ? "" : "s"} with a figure, of ${p.dates.length}`; }
        }
        if (p.dates.length < want) { p.partial = true; p.note = `${p.dates.length} of ${want} days in this view` + (sum ? ", so the total is part of the period" : p.gaps ? `, ${p.gaps.split(" ")[0]} with a figure` : ""); }
      });
      const avg = st.gran === "day" && st.avg && avgBy ? ps.map((p) => avgBy.get(p.start) ?? null) : null;
      const back = (q, p) => p.step === "week" ? add(q, -364) : yearBack(q);
      const cmp = st.cmp ? ps.map((p) => total(p.dates.map((q) => back(q, p)))) : null;
      const per = st.gran === "day" ? (d.per_day || (sum ? "total a day" : "daily count")) : sum ? `total per ${st.gran}` : `daily average per ${st.gran}`;
      sub.textContent = `${d.measure}, ${per}, ${RANGE_WORDS[st.range]} (${dayName(ps[0].start)} to ${dayName(latest)})` + (st.cmp ? `. Dashed: the same ${st.gran === "week" ? "weeks" : "dates"} a year earlier` : "");
      const marks = (d.marks || []).filter((m, k) => st.marks[k]);
      const label = st.gran === "day" ? d.measure : sum ? `${d.measure}, ${st.gran} total` : "Average a day";
      columns(plot, { periods: ps, avg, compare: cmp, events: st.events ? d.events : null, marks, unit: d.unit, measure: label, perLabel: per, partsLabels: layers.map((l) => l.label) });
      setTable(tableHost, `${d.measure}, ${per}, ${RANGE_WORDS[st.range]}`,
        ["Period"].concat(stacked ? layers.map((l) => l.label).concat(["Total"]) : [label], avg ? ["7-day average"] : [], cmp ? ["A year earlier"] : []),
        ps.map((p, i) => [p.label + (p.partial ? " (part)" : "") + (p.gaps ? ` (${p.gaps})` : "")]
          .concat(stacked ? p.parts.map((v) => v == null ? "No data" : fmtUnit(v, d.unit)) : [], [p.value == null ? "No data" : fmtUnit(p.value, d.unit)],
            avg ? [avg[i] == null ? "" : fmtUnit(avg[i], d.unit)] : [], cmp ? [cmp[i] == null ? "No data" : fmtUnit(cmp[i], d.unit)] : [])));
      // A toggle with nothing to show in this range is hidden, not left idle.
      const inRange = (a, b) => a <= latest && b >= ps[0].start;
      if (avgTog) avgTog.hidden = st.gran !== "day";
      if (evTog) evTog.hidden = !d.events.some((e) => inRange(e.date, e.date));
      markTogs.forEach((t, k) => { t.hidden = !inRange(d.marks[k].from, d.marks[k].to); });
      cmpTog.hidden = !ps.some((p) => total(p.dates.map((q) => back(q, p))) != null);
      if (cmpTog.hidden && st.cmp) { st.cmp = false; cmpTog.setAttribute("aria-pressed", "false"); draw(); }
    }

    const { controls, plot, sub, tableHost } = chrome(card);
    if (stacked) controls.before(legend(layers.map((l, k) => [k + 1, l.label])));
    const rangeSeg = el("div");
    function rangeButtons() {
      rangeSeg.textContent = "";
      const allowed = GRANS[st.gran].ranges.filter(has);
      if (!allowed.includes(st.range)) st.range = allowed.includes("365") ? "365" : allowed[allowed.length - 1];
      rangeSeg.append(choices("Timeframe", RANGES.filter(([v]) => allowed.includes(v)), st.range, (v) => { st.range = v; draw(); }));
    }
    const avgTog = avgBy ? toggle("7-day average", st.avg, (on) => { st.avg = on; draw(); }) : null;
    const evTog = d.events && d.events.length ? toggle("Events", st.events, (on) => { st.events = on; draw(); }) : null;
    const markTogs = (d.marks || []).map((m, k) => toggle(m.short || m.label, true, (on) => { st.marks[k] = on; draw(); }));
    const cmpTog = toggle("A year earlier", st.cmp, (on) => { st.cmp = on; draw(); });
    controls.append(
      rangeSeg,
      choices("Granularity", Object.entries(GRANS).filter(([k, g]) => g.ranges.some(has)).map(([k, g]) => [k, g.label]), st.gran, (v) => { st.gran = v; rangeButtons(); draw(); }),
      el("div", { cls: "rd-cc__togs", role: "group", "aria-label": "Show on the chart" }, [avgTog, evTog, ...markTogs, cmpTog])
    );
    rangeButtons();
    return draw;
  }

  /* ---- kind "weekly": weekly counts with phases -------------------------- */
  function weeklyChart(card, d) {
    const weeks = d.values.map((v, i) => { const s = add(d.start, i * 7); return { start: s, end: add(s, 6), v }; });
    const byStart = new Map(weeks.map((w) => [w.start, w.v]));
    const latest = weeks[weeks.length - 1];
    const st = { range: "365", phases: true, cmp: false };
    const bands = (d.phases || []).filter((p) => p.from && p.to).map((p) => ({ name: p.name, from: p.from, to: p.to, driver: p.driver }));
    function draw() {
      const n = st.range === "all" ? weeks.length : Math.round(Number(st.range) / 7);
      const ps = weeks.slice(-n).map((w) => ({ start: w.start, end: w.end, label: "Week of " + dayName(w.start), step: "week", value: w.v }));
      const cmp = st.cmp ? ps.map((p) => byStart.get(add(p.start, -364)) ?? null) : null;
      sub.textContent = `Unique addresses each week (Monday to Sunday, UTC), ${RANGE_WORDS[st.range]}, to the week of ${dayName(latest.start)}` + (st.cmp ? ". Dashed: the same week a year earlier" : "");
      columns(plot, { periods: ps, compare: cmp, bands: st.phases ? bands : null, unit: d.unit, measure: d.measure, perLabel: "weekly" });
      setTable(tableHost, `${d.measure}, ${RANGE_WORDS[st.range]}`, ["Week of", d.measure].concat(cmp ? ["A year earlier"] : []),
        ps.map((p, i) => [dayName(p.start), full(p.value)].concat(cmp ? [cmp[i] == null ? "No data" : full(cmp[i])] : [])));
    }
    const { controls, plot, sub, tableHost } = chrome(card);
    controls.append(
      choices("Timeframe", [["91", "90D"], ["365", "1Y"], ["all", "All"]], st.range, (v) => { st.range = v; draw(); }),
      el("div", { cls: "rd-cc__togs", role: "group", "aria-label": "Show on the chart" }, [
        bands.length ? toggle("Phases", st.phases, (on) => { st.phases = on; draw(); }) : null,
        toggle("A year earlier", st.cmp, (on) => { st.cmp = on; draw(); })
      ])
    );
    return draw;
  }

  /* ---- kind "periods": given periods as columns --------------------------- */
  function periodsChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    return () => {
      const ps = d.periods.map((p) => ({ start: p.from || "", end: p.to || "", label: p.label + (p.partial ? ` (${p.partial})` : ""), xl: p.xl || p.label.replace(/ 20(\d\d)$/, " ’$1"),
        step: "month", value: p.value, partial: !!p.partial, note: p.note }));
      const per = d.per || "by month";
      sub.textContent = `${d.measure} ${per}` + (d.periods[0].from ? `, ${dayName(d.periods[0].from)} to ${dayName(d.periods[d.periods.length - 1].to)}` : "");
      columns(plot, { periods: ps, unit: d.unit, measure: d.measure, perLabel: per, exact: true });
      setTable(tableHost, `${d.measure} ${per}`, [d.col || "Month", d.measure, "Note"],
        d.periods.map((p) => [p.label + (p.partial ? ` (${p.partial})` : ""), full(p.value) + " " + d.unit, p.note || ""]));
    };
  }

  /* ---- kind "bars": amounts on one scale, levels marked ------------------ */
  function barsChart(card, d) {
    const UNITS = {
      eth: { label: "ETH", f: (b) => b.eth, fmt: (x) => full(x) + " ETH", axis: (x) => short(x) },
      pct: { label: d.pct_label || "% of supply", f: (b) => b.pct_given != null ? b.pct_given : b.eth / d.supply * 100, fmt: (x) => full(x, x < 10 ? 4 : 2) + "% of supply", axis: (x) => +x.toFixed(2) + "%" },
      usd: { label: "USD", f: (b) => b.eth * d.price_usd, fmt: (x) => "$" + full(Math.round(x)), axis: (x) => "$" + short(x) }
    };
    const units = (d.units && d.units.length ? d.units : ["eth"]).filter((k) => UNITS[k]);
    const st = { unit: units[0] };
    const lineVal = (l, u) => u.f({ eth: l.eth });
    function draw() {
      const u = UNITS[st.unit];
      const max = niceMax(Math.max(...d.bars.map((b) => u.f(b)), ...d.lines.map((l) => lineVal(l, u))) * 1.05);
      const at = (v) => (v / max * 100).toFixed(2) + "%";
      plot.textContent = "";
      const box = el("div", { cls: "rd-cc__q" + (d.lines.length ? "" : " rd-cc__q--nolines") });
      const lines = el("div", { cls: "rd-cc__qlines", "aria-hidden": "true" });
      d.lines.forEach((l) => lines.append(el("span", { cls: "rd-cc__qline", style: "left:" + at(lineVal(l, u)), title: l.label },
        el("span", { cls: "rd-cc__qlinelab rd-cc__qlinelab--tag", text: u.axis(lineVal(l, u)) }))));
      box.append(lines);
      d.bars.forEach((b) => {
        const v = u.f(b);
        const desc = `${b.label}: ${u.fmt(v)}` + (st.unit !== "eth" && b.eth != null && !b.pct_given ? ` (${full(b.eth)} ETH)` : "") + (b.wait ? `; wait shown ${b.wait}` : "") + (b.note ? `; ${b.note}` : "");
        box.append(el("div", { cls: "rd-cc__qrow", tabindex: "0", role: "img", "aria-label": desc, title: desc }, [
          el("span", { cls: "rd-cc__qlab", text: b.label }),
          el("span", { cls: "rd-cc__qtrack" }, el("span", { cls: "rd-cc__qbar rd-cc__c1", style: "width:" + at(v) })),
          el("span", { cls: "rd-cc__qval", text: u.fmt(v) })
        ]));
      });
      const ax = el("div", { cls: "rd-cc__qaxis", "aria-hidden": "true" });
      for (let k = 0; k <= 4; k++) ax.append(el("span", { style: "left:" + (k * 25) + "%", text: u.axis(max * k / 4) }));
      box.append(ax);
      thinAxis(ax);
      plot.append(box);
      if (d.lines.length) plot.append(el("p", { cls: "rd-cc__lnote", text: "Dashed lines: " + d.lines.map((l) => `${u.axis(lineVal(l, u))}, ${l.label.replace(/^Above [\d,]+ ETH, /, "")}`).join("; ") }));
      sub.textContent = `${d.what}${d.when ? ", " + d.when : ""}, in ${u.label}` + (st.unit === "usd" ? ` (${d.price_note})` : st.unit === "pct" && !d.bars[0].pct_given ? ` (of ${full(d.supply, 2)} ETH)` : "")
        + (st.unit !== units[0] && d.computed ? ". " + d.computed : "");
      const cols = ["", ...units.map((k) => UNITS[k].label)].concat(d.bars.some((b) => b.wait) ? ["Wait shown"] : [], d.bars.some((b) => b.note) ? ["Note"] : []);
      const row = (b) => [b.label, ...units.map((k) => UNITS[k].fmt(UNITS[k].f(b)))].concat(d.bars.some((x) => x.wait) ? [b.wait || ""] : [], d.bars.some((x) => x.note) ? [b.note || ""] : []);
      setTable(tableHost, d.what, cols, d.bars.map(row).concat(d.lines.map((l) => row({ label: l.label, eth: l.eth }))));
    }
    const { controls, plot, sub, tableHost } = chrome(card);
    if (units.length > 1) controls.append(choices("Show amounts in", units.map((k) => [k, UNITS[k].label]), st.unit, (v) => { st.unit = v; draw(); }));
    return draw;
  }

  /* ---- kind "groups": measures against earlier windows ------------------- */
  function groupsChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    // "changes" compares three dated windows: now, 30 days before, a year
    // earlier. Data that sets it on anything else is drawn as plain bars
    // (HYPE, 2026-12-29: two bars a group, and the whole chart failed to load).
    const windows = d.changes && d.groups.every((g) => g.bars.length === 3 && g.bars.every((b) => b.when));
    // A value as text: dollars short on the bar ($30.82B), in full in the
    // label and the table.
    const onBar = (v, unit) => unit === "usd" ? "$" + short(v) : unit === "%" ? full(v, 2) + "%" : full(v);
    return () => {
      plot.textContent = "";
      const box = el("div", { cls: "rd-cc__groups" });
      // A fall is a bar to the left of zero. Groups in one unit then share one
      // scale, so a fall of 45% is never drawn shorter than one of 43%.
      const falls = d.groups.some((g) => g.bars.some((b) => b.value < 0));
      const oneScale = falls && d.groups.every((g) => g.unit === d.groups[0].unit);
      const scaleOf = (g) => {
        const vals = (oneScale ? d.groups : [g]).flatMap((x) => x.bars.map((b) => b.value));
        const top = Math.max(...vals), low = Math.min(...vals);
        return { max: g.max || d.max || (top > 0 || !falls ? niceMax(top * 1.02) : 0), min: low < 0 ? -niceMax(-low * 1.02) : 0 };
      };
      d.groups.forEach((g, gi) => {
        // a group may fix its own scale (a share of a whole runs to 100), and a
        // line may belong to one group only (its `group` index)
        const { max, min } = scaleOf(g);
        const at = (v) => (Math.max(min, Math.min(v, max)) - min) / (max - min) * 100;
        const zero = at(0);
        const glines = (d.lines || []).filter((l) => l.group == null || l.group === gi);
        const cur = g.bars[0].value;
        const marked = g.bars.some((b) => b.highlight);
        // long names go above their bars on a phone
        const long = g.bars.some((b) => String(b.label).length > 14);
        const sec = el("div", { cls: "rd-cc__group" + (long ? " rd-cc__group--long" : "") }, el("p", { cls: "rd-cc__glab", text: g.label }));
        g.bars.forEach((b, k) => {
          const ch = windows && k ? ` (now ${signed(pct(cur, b.value))})` : "";
          const desc = `${g.label}, ${b.label}${b.when ? " (" + b.when + ")" : ""}: ${fmtUnit(b.value, g.unit)}${ch}`;
          const on = marked ? b.highlight : k === 0;
          const down = b.value < 0;
          const place = min < 0 ? "left:" + Math.min(zero, at(b.value)).toFixed(2) + "%;" : "";
          const track = el("span", { cls: "rd-cc__qtrack" }, el("span", { cls: "rd-cc__qbar " + (down ? "rd-cc__qbar--down " : "") + (on ? "rd-cc__c1" : "rd-cc__qbar--then"), style: place + "width:" + Math.abs(at(b.value) - zero).toFixed(2) + "%" }));
          if (min < 0) track.append(el("span", { cls: "rd-cc__qzero", style: "left:" + zero.toFixed(2) + "%", "aria-hidden": "true" }));
          glines.forEach((l) => track.append(el("span", { cls: "rd-cc__tline", style: "left:" + at(l.at).toFixed(2) + "%", "aria-hidden": "true" })));
          sec.append(el("div", { cls: "rd-cc__qrow", tabindex: "0", role: "img", "aria-label": desc, title: desc }, [
            el("span", { cls: "rd-cc__qlab", text: b.label }), track,
            el("span", { cls: "rd-cc__qval", text: onBar(b.value, g.unit) })
          ]));
        });
        const note = windows ? `Last 30 days: ${signed(pct(cur, g.bars[1].value))} on the 30 days before, ${signed(pct(cur, g.bars[2].value))} on a year earlier` : g.note;
        if (note) sec.append(el("p", { cls: "rd-cc__gnote", text: note }));
        box.append(sec);
      });
      plot.append(box);
      if (d.lines && d.lines.length) plot.append(el("p", { cls: "rd-cc__lnote", text: "Dashed lines: " + d.lines.map((l) => l.label).join("; ") + "." }));
      if (windows) {
        sub.textContent = `30-day daily means. Last 30 days: ${d.groups[0].bars[0].when}; 30 days before: ${d.groups[0].bars[1].when}; a year earlier: ${d.groups[0].bars[2].when}. Each measure has its own scale, from zero.`;
        setTable(tableHost, "30-day daily means", ["Measure", ...d.groups[0].bars.map((b) => `${b.label} (${b.when})`), "Change on 30 days before", "Change on a year earlier"],
          d.groups.map((g) => [g.label, ...g.bars.map((b) => full(b.value)), signed(pct(g.bars[0].value, g.bars[1].value)), signed(pct(g.bars[0].value, g.bars[2].value))]));
      } else {
        if (d.sub) sub.textContent = d.sub;
        setTable(tableHost, card.querySelector(".rd-cc__title").textContent, ["", "", "Value"],
          d.groups.flatMap((g) => g.bars.map((b) => [g.label, b.label, fmtUnit(b.value, g.unit)])));
      }
    };
  }

  /* ---- kind "gauge": one share against the lines that score it ----------- */
  function gaugeChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    return () => {
      plot.textContent = "";
      const at = (v) => (Math.min(v, d.max) / d.max * 100).toFixed(2) + "%";
      const lo = d.lines.find((l) => l.tone === "danger"), hi = d.lines.find((l) => l.tone === "success");
      const box = el("div", { cls: "rd-cc__q rd-cc__gauge" });
      const zones = el("div", { cls: "rd-cc__zones", "aria-hidden": "true" });
      if (lo) zones.append(el("span", { cls: "rd-cc__zone rd-cc__zone--danger", style: `left:0;width:${at(lo.at)}` }));
      if (hi) zones.append(el("span", { cls: "rd-cc__zone rd-cc__zone--success", style: `left:${at(hi.at)};right:0` }));
      box.append(zones);
      const lines = el("div", { cls: "rd-cc__qlines", "aria-hidden": "true" });
      d.lines.forEach((l) => lines.append(el("span", { cls: "rd-cc__qline rd-cc__qline--" + l.tone, style: "left:" + at(l.at), title: l.label },
        el("span", { cls: "rd-cc__qlinelab rd-cc__qlinelab--tag", text: full(l.at, 2) + "%" }))));
      box.append(lines);
      d.values.forEach((v, k) => {
        const zone = lo && v.value < lo.at ? "below the red line" : hi && v.value >= hi.at ? "at or above the green line" : "between the red and green lines";
        const desc = `${v.label}: ${full(v.value, 2)}%, ${zone}`;
        box.append(el("div", { cls: "rd-cc__qrow", tabindex: "0", role: "img", "aria-label": desc, title: desc }, [
          el("span", { cls: "rd-cc__qlab", text: v.label }),
          el("span", { cls: "rd-cc__qtrack" }, el("span", { cls: "rd-cc__qbar " + (k ? "rd-cc__qbar--then" : "rd-cc__c1"), style: "width:" + at(v.value) })),
          el("span", { cls: "rd-cc__qval", text: full(v.value, 2) + "%" })
        ]));
      });
      const ax = el("div", { cls: "rd-cc__qaxis", "aria-hidden": "true" });
      for (let k = 0; k <= 4; k++) ax.append(el("span", { style: "left:" + (k * 25) + "%", text: +(d.max * k / 4).toFixed(2) + "%" }));
      box.append(ax);
      thinAxis(ax);
      plot.append(box);
      plot.append(el("p", { cls: "rd-cc__lnote", text: "Lines: " + d.lines.map((l) => l.label).join("; ") + ". Shaded: the red and green zones." }));
      sub.textContent = "30-day L1 fees as a share of new ETH issued in the same 30 days, against the revisit scorecard's lines";
      setTable(tableHost, "Fees as a share of issuance", ["", "Share"], d.values.map((v) => [v.label, full(v.value, 2) + "%"]).concat(d.lines.map((l) => [l.label, full(l.at, 2) + "%"])));
    };
  }

  /* ---- kind "stacks": how a whole splits ---------------------------------- */
  function stacksChart(card, d) {
    const keys = [];
    d.rows.forEach((r) => r.parts.forEach((p) => { if (!keys.includes(p.key)) keys.push(p.key); }));
    const shared = d.scale === "shared";
    // Shared scale: a part keeps its colour in every row (one legend). Row
    // scale: each row is its own whole, so each row has its own key.
    const slot = (key, r) => shared ? (keys.indexOf(key) % 4) + 1 : r.parts.findIndex((p) => p.key === key) % 4 + 1;
    const rowTotal = (r) => r.total != null ? r.total : r.parts.reduce((a, b) => a + b.value, 0);
    // Shared scale: the units the data names ("eth", "link", "usd", "pct"), the
    // first one shown. "pct" is a share of `total`, or, with no total, the
    // figures are percentages already (ZRO's allocation, 2026-12-22).
    const unitOf = (k) => k === "pct" ? { label: "% of " + (d.total_label || "the total"), fmt: (x) => full(d.total ? x / d.total * 100 : x, 2) + "%" }
      : k === "usd" ? { label: "US dollars", fmt: (x) => fmtUnit(x, "usd") }
      : k ? { label: k.toUpperCase(), fmt: (x) => full(x) + " " + k.toUpperCase() } : { label: "Amount", fmt: (x) => full(x) };
    const units = d.units && d.units.length ? d.units : [""];
    const UNITS = Object.fromEntries(units.map((k) => [k, unitOf(k)]));
    const amount = units.find((k) => k !== "pct");
    const st = { unit: units[0] };
    const { controls, plot, sub, tableHost } = chrome(card);
    const names = new Map();
    d.rows.forEach((r) => r.parts.forEach((p) => names.set(p.key, p.label)));
    // The third part is hatched as well (report-charts.css): some tokens' first
    // and third colours are close to each other.
    if (shared) { const key = legend(keys.map((k) => [slot(k), names.get(k)])); key.classList.add("rd-cc__legend--parts"); controls.before(key); }
    if (units.length > 1) controls.append(choices("Show amounts in", units.map((k) => [k, UNITS[k].label]), st.unit, (v) => { st.unit = v; draw(); }));
    const detail = el("p", { cls: "rd-cc__detail", "aria-live": "polite" });
    const fmtRow = (x, r) => full(x, d.dp) + (r.unit === "%" ? "%" : " " + r.unit);
    function fmtPart(p, r) {
      if (!shared) return r.unit === "%" ? full(p.value, d.dp) + "%" : `${full(p.value, d.dp)} ${r.unit} (${full(p.value / rowTotal(r) * 100, 1)}%)`;
      return UNITS[st.unit].fmt(p.value);
    }
    function draw() {
      plot.textContent = "";
      const max = shared ? Math.max(...d.rows.map(rowTotal)) : null;
      const box = el("div", { cls: "rd-cc__stacks" });
      d.rows.forEach((r) => {
        const tot = rowTotal(r);
        const scale = shared ? max : r.parts.reduce((a, b) => a + b.value, 0);
        const bar = el("div", { cls: "rd-cc__stack" });
        r.parts.forEach((p) => {
          const text = `${r.label}: ${p.label}, ${fmtPart(p, r)}`;
          const seg = el("span", { cls: "rd-cc__seg2 rd-cc__c" + slot(p.key, r), style: "width:" + (p.value / scale * 100).toFixed(3) + "%", tabindex: "0", role: "img", "aria-label": text, title: text });
          const say = () => { detail.textContent = text; };
          seg.addEventListener("pointerenter", say); seg.addEventListener("focus", say); seg.addEventListener("click", say);
          bar.append(seg);
        });
        box.append(el("div", { cls: "rd-cc__srow" }, [
          el("p", { cls: "rd-cc__slab" }, [el("strong", { text: r.label }), document.createTextNode(" " + (shared ? UNITS[st.unit].fmt(tot) : fmtRow(tot, r)))]),
          bar,
          el("ul", { cls: "rd-cc__sparts" }, r.parts.map((p) => el("li", {}, [el("span", { cls: "rd-cc__sw rd-cc__c" + slot(p.key, r), "aria-hidden": "true" }), document.createTextNode(`${p.label}: ${fmtPart(p, r)}`)])))
        ]));
      });
      box.append(detail);
      plot.append(box);
      sub.textContent = shared ? `On one scale, in ${UNITS[st.unit].label}` : "Each bar is its own whole";
      const given = shared && amount == null;                      // the figures are the percentages
      const share = shared && !d.total ? null : (p, tot) => full(p.value / (shared ? d.total : tot) * 100, 2) + "%";
      const cols = [];                                              // [heading, cell(part, row, row total)]
      if (!given) cols.push([shared ? UNITS[amount].label : "Amount", (p, r) => shared ? (amount === "usd" ? UNITS.usd.fmt(p.value) : full(p.value)) : fmtRow(p.value, r)]);
      if (given && !d.total) cols.push([UNITS.pct.label, (p) => UNITS.pct.fmt(p.value)]);
      if (share && (shared || d.rows.some((r) => r.unit !== "%"))) cols.push([shared ? "% of " + (d.total_label || "total") : "% of the bar", (p, r, tot) => share(p, tot)]);
      setTable(tableHost, "The split", ["", "Part", ...cols.map((c) => c[0])],
        d.rows.flatMap((r) => { const tot = rowTotal(r); return r.parts.map((p) => [r.label, p.label, ...cols.map((c) => c[1](p, r, tot))]); }));
    }
    return draw;
  }

  /* ---- kind "index": several measures on one index, 100 on a base day --- */
  // One axis only: each line is its own value as a share of its value on the
  // base day, so measures in different units can be read together. The raw
  // value of every line is in the tooltip and the table.
  function indexChart(card, d) {
    const n = d.lines[0].values.length, first = d.start, latest = add(first, n - 1);
    const has = (r) => r === "all" || Number(r) <= n;
    const st = { range: (d.default && d.default.range) || "all", marks: true };
    const { controls, plot, sub, tableHost } = chrome(card);
    controls.before(legend(d.lines.map((l, k) => [k + 1, l.label])));
    const rangeSeg = el("div");
    controls.append(rangeSeg);
    const markTog = (d.marks || []).length ? toggle(d.marks[0].short || d.marks[0].label, true, (on) => { st.marks = on; draw(); }) : null;
    if (markTog) controls.append(el("div", { cls: "rd-cc__togs", role: "group", "aria-label": "Show on the chart" }, [markTog]));
    rangeSeg.append(choices("Timeframe", RANGES.filter(([v]) => has(v)), st.range, (v) => { st.range = v; draw(); }));
    function draw() {
      const i0 = st.range === "all" ? 0 : Math.max(0, n - Number(st.range));
      const dates = Array.from({ length: n - i0 }, (_, k) => add(first, i0 + k));
      const vals = d.lines.map((l) => l.values.slice(i0));
      const all = vals.flat().filter((v) => v != null).concat([100]);
      let lo = Math.min(...all), hi = Math.max(...all);
      const pad = (hi - lo) * 0.08 || 5;
      lo = Math.floor((lo - pad) / 10) * 10; hi = Math.ceil((hi + pad) / 10) * 10;
      plot.textContent = "";
      const big = plot.classList.contains("rd-cc__plot--big");
      const W = Math.max(280, plot.clientWidth || 600), H = big ? Math.max(320, Math.round(window.innerHeight * 0.55)) : (W < 520 ? 220 : 260);
      const padL = 40, padR = 64, padT = 12, padB = 26, iw = W - padL - padR, ih = H - padT - padB, m = dates.length;
      const X = (i) => padL + (m > 1 ? i / (m - 1) : 0.5) * iw, Y = (v) => padT + ih - (v - lo) / (hi - lo) * ih;
      const s = svg("svg", { class: "rd-cc__svg", viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true", focusable: "false" });
      if (st.marks) (d.marks || []).forEach((mk) => {
        const a = dates.findIndex((x) => x >= mk.from), b = dates.length - 1 - [...dates].reverse().findIndex((x) => x <= mk.to);
        if (a < 0 || b < a || b >= m) return;
        s.append(svg("rect", { class: "rd-cc__mark", x: X(a) - 2, y: padT, width: Math.max(3, X(b) - X(a) + 4), height: ih }));
      });
      const step = (hi - lo) / 4;
      for (let k = 0; k <= 4; k++) {
        const v = lo + step * k, y = Y(v);
        s.append(svg("line", { class: "rd-cc__grid", x1: padL, x2: padL + iw, y1: y, y2: y }));
        const t = svg("text", { class: "rd-cc__ylab", x: padL - 6, y: y + 4 }); t.textContent = Math.round(v); s.append(t);
      }
      s.append(svg("line", { class: "rd-cc__base", x1: padL, x2: padL + iw, y1: Y(100), y2: Y(100), "stroke-dasharray": "4 3" }));
      const t100 = svg("text", { class: "rd-cc__evlabel", x: padL + 4, y: Y(100) - 4 }); t100.textContent = d.base_label || "100 = base"; s.append(t100);
      const DASH = ["", "", "6 3"], labs = [];
      vals.forEach((vs, k) => {
        let path = "", pen = false;
        vs.forEach((v, i) => { if (v == null) { pen = false; return; } path += `${pen ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; });
        s.append(svg("path", { class: "rd-cc__iline rd-cc__c" + (k + 1), d: path, "stroke-dasharray": DASH[k % 3] || null }));
        // each line is named at the right edge with its last value; a line that
        // stops early (a figure not yet reported) gives the value where it stops
        let li = vs.length - 1;
        while (li >= 0 && vs[li] == null) li--;
        if (li >= 0) labs.push({ k, y: Y(vs[li]) + 4, text: `${d.lines[k].short || d.lines[k].label} ${Math.round(vs[li])}` });
      });
      labs.sort((a, b) => a.y - b.y);
      labs.forEach((l, j) => { if (j && l.y < labs[j - 1].y + 13) l.y = labs[j - 1].y + 13; });
      labs.forEach((l) => { const t = svg("text", { class: "rd-cc__ilab rd-cc__c" + (l.k + 1), x: padL + iw + 4, y: l.y }); t.textContent = l.text; s.append(t); });
      const every = Math.max(1, Math.ceil(m / Math.max(2, Math.floor(iw / 90))));
      for (let i = 0; i < m; i += every) { const t = svg("text", { class: "rd-cc__xlab", x: X(i), y: H - 8 }); t.textContent = m > 400 ? monName(dates[i]) : dayShort(dates[i]); s.append(t); }
      const cursor = svg("line", { class: "rd-cc__ev", x1: 0, x2: 0, y1: padT, y2: padT + ih, visibility: "hidden" });
      s.append(cursor);
      plot.append(s);
      const tip = el("div", { cls: "rd-cc__tip", hidden: true }), live = el("p", { cls: "rd-cc__live", "aria-live": "polite" });
      plot.append(tip, live);
      plot.tabIndex = 0; plot.setAttribute("role", "application"); plot.setAttribute("aria-roledescription", "chart");
      plot.setAttribute("aria-label", `${d.lines.map((l) => l.label).join(", ")}, indexed to 100 on ${dayName(first)}. Use the left and right arrow keys to read each day.`);
      let at = -1;
      const show = (i, say) => {
        if (i < 0 || i >= m) return; at = i;
        cursor.setAttribute("x1", X(i)); cursor.setAttribute("x2", X(i)); cursor.setAttribute("visibility", "visible");
        tip.textContent = "";
        tip.append(el("p", { cls: "rd-cc__tiphead", text: dayName(dates[i]) }));
        const lines = d.lines.map((l, k) => {
          const v = vals[k][i], r = l.raw[i0 + i];
          const txt = v == null ? "No data" : `${full(v, 1)} (${fmtUnit(r, l.raw_unit)})`;
          tip.append(el("p", {}, [el("span", {}, [el("i", { cls: "rd-cc__sw rd-cc__c" + (k + 1), "aria-hidden": "true" }), document.createTextNode(l.label)]), el("strong", { text: txt })]));
          return `${l.label} ${txt}`;
        });
        tip.hidden = false;
        const tw = tip.offsetWidth || 220; tip.style.left = Math.max(0, Math.min(W - tw, X(i) - tw / 2)) + "px";
        if (say) live.textContent = dayName(dates[i]) + ". " + lines.join(". ");
      };
      const hide = () => { tip.hidden = true; cursor.setAttribute("visibility", "hidden"); };
      const idx = (ev) => { const r = s.getBoundingClientRect(); return Math.round(((ev.clientX - r.left) * (W / r.width) - padL) / (iw / Math.max(1, m - 1))); };
      plot.onpointermove = (ev) => show(idx(ev), false);
      plot.onpointerdown = (ev) => show(idx(ev), false);
      plot.onpointerleave = (ev) => { if (ev.pointerType === "mouse") hide(); };
      plot.onkeydown = (ev) => {
        const k = ev.key; if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(k)) return;
        ev.preventDefault(); if (k === "Escape") return hide();
        show(k === "Home" ? 0 : k === "End" ? m - 1 : Math.max(0, Math.min(m - 1, (at < 0 ? m : at) + (k === "ArrowLeft" ? -1 : 1))), true);
      };
      plot.onblur = hide;
      sub.textContent = `Each line as a share of its own value on ${dayName(first)} (100), ${RANGE_WORDS[st.range]}` + (d.missing && d.missing.length ? `. Not shown, no data: ${d.missing.join(", ").toLowerCase()}` : "");
      setTable(tableHost, "Indexed to 100 on " + dayName(first), ["Day", ...d.lines.flatMap((l) => [l.label + " (index)", l.label])],
        dates.map((x, i) => [dayName(x), ...d.lines.flatMap((l, k) => [vals[k][i] == null ? "" : full(vals[k][i], 1), l.raw[i0 + i] == null ? "" : fmtUnit(l.raw[i0 + i], l.raw_unit)])]));
    }
    return draw;
  }

  /* ==== Report Format 2.0 (research Framework v6, work package 8c) =========
   * Eight shapes for the v6 brief, summary and full report (the research
   * repository's chart_kinds.json, version 2). Colour follows the data's own
   * "meaning": green for good, red for bad, the chart's colour for neutral
   * (CHARTS-PLAN.md rule 7); a cause's direction (up green, down red) and a
   * flag's side likewise, as the research drafts draw them. Colour is never
   * the only carrier: every coloured part says the same in words. Nothing is
   * drawn as a zone, a band between two prices or an arrow to a target
   * (rule 10). Every chart has its table under View data.
   * ====================================================================== */
  const TONE = { good: "rd-cc__good", bad: "rd-cc__bad", neutral: "rd-cc__c1" };
  const tone = (m) => TONE[m] || TONE.neutral;
  const DIR = { up: ["good", "pushed the price up"], down: ["bad", "pushed the price down"] };
  const dirTone = (dir) => tone((DIR[dir] || [])[0]);
  const dirWords = (dir) => (DIR[dir] || [, "moved the price"])[1];
  const STRENGTH = { main: ["Main cause", 1], contributing: ["Contributing cause", 2 / 3], minor: ["Minor cause", 1 / 3] };
  const strengthWords = (s) => (STRENGTH[s] || [s || ""])[0];
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
  // A price in dollars keeps its cents ($18.50); anything else as fmtUnit.
  const money = (x, unit) => unit === "usd" && Math.abs(x) < 1e5
    ? "$" + Number(x).toLocaleString("en-US", { minimumFractionDigits: Math.abs(x) < 1 ? 4 : 2, maximumFractionDigits: Math.abs(x) < 1 ? 6 : 2 }) : fmtUnit(x, unit);
  // Round axis steps (1, 2, 2.5 or 5 times a power of ten).
  const niceStep = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= v); };

  /* The causes numbered 1, 2, 3 in date order, so the markers read left to
   * right (owner, 2026-12-26). The data numbers them by weight, main cause
   * first; that order settles two causes on one day and the undated ones,
   * which follow the dated. The strength stays in words beside each cause. */
  function causesByDate(list, first, last) {
    const ranked = [...list].sort((a, b) => a.no - b.no), on = (c) => !!c.date && c.date >= first && c.date <= last;
    const dated = ranked.filter(on).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const all = [...dated, ...ranked.filter((c) => !on(c))].map((c, i) => ({ ...c, no: i + 1 }));
    return { dated: all.slice(0, dated.length), undated: all.slice(dated.length) };
  }

  /* Causes a day or two apart would print their markers on top of each other
   * (LINK, 17 and 18 December 2026). A marker that would touch an earlier one
   * moves straight up or down, whichever is the shorter way; its day stays the
   * same, and a small dot is left on the price line. pins: [{x, y}], in date
   * order; top and bottom are the plot's edges; adds cy, where it is drawn. */
  const PIN_R = 9, PIN_GAP = 2 * PIN_R + 3;
  function placePins(pins, top, bottom) {
    const set = [];
    const free = (x, cy) => set.every((q) => Math.hypot(q.x - x, q.cy - cy) >= PIN_GAP - 0.01);
    pins.forEach((p) => {
      let cy = p.y;
      for (let k = 1; !free(p.x, cy) && k <= 400; k++) {
        const up = p.y - k, down = p.y + k;
        if (up - PIN_R >= top - 12 && free(p.x, up)) cy = up;
        else if (down + PIN_R <= bottom && free(p.x, down)) cy = down;
      }
      set.push({ ...p, cy });
    });
    return set;
  }

  /* ---- kind "price_with_causes": price, a numbered marker per dated cause */
  function priceWithCausesChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    const n = d.values.length, dates = Array.from({ length: n }, (_, i) => add(d.start, i));
    const { dated, undated } = causesByDate(d.causes, d.start, dates[n - 1]), causes = [...dated, ...undated];
    const near = (i) => { for (let k = 0; k < n; k++) for (const j of [i - k, i + k]) if (j >= 0 && j < n && d.values[j] != null) return j; return -1; };
    return () => {
      plot.textContent = "";
      const vs = d.values.filter((v) => v != null);
      let lo = Math.min(...vs), hi = Math.max(...vs);
      const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
      const step = niceStep((hi - lo + 2 * pad) / 4);
      lo = Math.max(0, Math.floor((lo - pad) / step) * step); hi = Math.ceil((hi + pad) / step) * step;
      const ticks = Math.round((hi - lo) / step);
      const big = plot.classList.contains("rd-cc__plot--big");
      const W = Math.max(280, plot.clientWidth || 600), H = big ? Math.max(320, Math.round(window.innerHeight * 0.5)) : (W < 520 ? 220 : 260);
      const padL = 52, padR = 16, padT = 22, padB = 26, iw = W - padL - padR, ih = H - padT - padB;
      const X = (i) => padL + (n > 1 ? i / (n - 1) : 0.5) * iw, Y = (v) => padT + ih - (v - lo) / (hi - lo) * ih;
      const s = svg("svg", { class: "rd-cc__svg", viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true", focusable: "false" });
      for (let k = 0; k <= ticks; k++) {
        const v = lo + step * k, y = Y(v);
        s.append(svg("line", { class: "rd-cc__grid", x1: padL, x2: padL + iw, y1: y, y2: y }));
        const t = svg("text", { class: "rd-cc__ylab", x: padL - 6, y: y + 4 }); t.textContent = axisU(v, d.unit); s.append(t);
      }
      let path = "", pen = false;
      d.values.forEach((v, i) => { if (v == null) { pen = false; return; } path += `${pen ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; });
      s.append(svg("path", { class: "rd-cc__iline rd-cc__c1", d: path }));
      const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 90))));
      for (let i = 0; i < n; i += every) { const t = svg("text", { class: "rd-cc__xlab", x: X(i), y: H - 8 }); t.textContent = dayShort(dates[i]); s.append(t); }
      const pins = placePins(dated.map((c) => ({ c, i: near(span(d.start, c.date) - 1) })).filter((p) => p.i >= 0)
        .map((p) => ({ ...p, x: X(p.i), y: Y(d.values[p.i]) })), padT, padT + ih);
      const pinG = (p) => svg("g", { class: "rd-cc__pin " + dirTone(p.c.direction) });
      // Every stem first, so none is drawn across another cause's number.
      pins.forEach((p) => {
        const g = pinG(p);
        g.append(svg("line", { class: "rd-cc__pinstem", x1: p.x, x2: p.x, y1: Math.min(p.y, p.cy), y2: padT + ih }));
        if (p.cy !== p.y) g.append(svg("circle", { class: "rd-cc__pinat", cx: p.x, cy: p.y, r: 3 }));
        s.append(g);
      });
      pins.forEach((p) => {
        const g = pinG(p);
        g.append(svg("circle", { cx: p.x, cy: p.cy, r: PIN_R }));
        const t = svg("text", { class: "rd-cc__pinno", x: p.x, y: p.cy + 4 }); t.textContent = p.c.no; g.append(t);
        s.append(g);
      });
      const cursor = svg("line", { class: "rd-cc__ev", x1: 0, x2: 0, y1: padT, y2: padT + ih, visibility: "hidden" });
      s.append(cursor);
      plot.append(s);
      const tip = el("div", { cls: "rd-cc__tip", hidden: true }), live = el("p", { cls: "rd-cc__live", "aria-live": "polite" });
      plot.append(tip, live);
      plot.tabIndex = 0; plot.setAttribute("role", "application"); plot.setAttribute("aria-roledescription", "chart");
      plot.setAttribute("aria-label", `${d.measure || "Price"}, ${dayName(d.start)} to ${dayName(dates[n - 1])}, with ${dated.length} numbered cause${dated.length === 1 ? "" : "s"}. Use the left and right arrow keys to read each day.`);
      let at = -1;
      const show = (i, say) => {
        if (i < 0 || i >= n) return; at = i;
        cursor.setAttribute("x1", X(i)); cursor.setAttribute("x2", X(i)); cursor.setAttribute("visibility", "visible");
        const v = d.values[i], here = dated.filter((c) => c.date === dates[i]);
        tip.textContent = "";
        tip.append(el("p", { cls: "rd-cc__tiphead", text: dayName(dates[i]) }), el("p", {}, [el("span", { text: d.measure || "Price" }), el("strong", { text: v == null ? "No data" : money(v, d.unit) })]));
        here.forEach((c) => tip.append(el("span", { cls: "rd-cc__tipnote", text: `${c.no}. ${c.label}` })));
        tip.hidden = false;
        const tw = tip.offsetWidth || 220; tip.style.left = Math.max(0, Math.min(W - tw, X(i) - tw / 2)) + "px";
        if (say) live.textContent = `${dayName(dates[i])}. ${v == null ? "No data" : money(v, d.unit)}` + here.map((c) => `. Cause ${c.no}: ${c.label}`).join("");
      };
      const hide = () => { tip.hidden = true; cursor.setAttribute("visibility", "hidden"); };
      const idx = (ev) => { const r = s.getBoundingClientRect(); return Math.round(((ev.clientX - r.left) * (W / r.width) - padL) / (iw / Math.max(1, n - 1))); };
      plot.onpointermove = (ev) => show(idx(ev), false);
      plot.onpointerdown = (ev) => show(idx(ev), false);
      plot.onpointerleave = (ev) => { if (ev.pointerType === "mouse") hide(); };
      plot.onkeydown = (ev) => {
        const k = ev.key; if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(k)) return;
        ev.preventDefault(); if (k === "Escape") return hide();
        show(k === "Home" ? 0 : k === "End" ? n - 1 : Math.max(0, Math.min(n - 1, (at < 0 ? n : at) + (k === "ArrowLeft" ? -1 : 1))), true);
      };
      plot.onblur = hide;
      const item = (c) => el("li", { cls: "rd-cc__cause" }, [
        el("span", { cls: "rd-cc__causeno " + dirTone(c.direction), text: String(c.no) }),
        el("span", {}, [el("strong", { text: c.label }), document.createTextNode(` ${strengthWords(c.strength).toLowerCase()}, ${dirWords(c.direction)}` + (c.date ? `, ${dayName(c.date)}` : c.timeframe ? `, ${c.timeframe}` : ""))])]);
      plot.append(el("ol", { cls: "rd-cc__causes", "aria-label": "Causes" }, dated.map(item)));
      if (undated.length) plot.append(el("p", { cls: "rd-cc__lnote", text: "Not tied to one day:" }), el("ol", { cls: "rd-cc__causes" }, undated.map(item)));
      sub.textContent = `${d.measure || "Price"}, ${dayName(d.start)} to ${dayName(dates[n - 1])}. Numbers mark the causes below, in date order; green pushed the price up, red pushed it down.`;
      tableHost.textContent = "";
      tableHost.append(dataTable("The causes", ["No.", "Cause", "Strength", "Direction", "When"],
        causes.map((c) => [String(c.no), c.label, strengthWords(c.strength), cap(dirWords(c.direction)), c.date ? dayName(c.date) : c.timeframe || "Not tied to one day"])));
      tableHost.append(dataTable(d.measure || "Price", ["Day", d.measure || "Price"], dates.map((x, i) => [dayName(x), d.values[i] == null ? "" : money(d.values[i], d.unit)])));
    };
  }

  /* ---- kind "cause_ranking": the causes as bars, the main one longest ---- */
  function causeRankingChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    return () => {
      plot.textContent = "";
      const box = el("div", { cls: "rd-cc__q rd-cc__q--nolines rd-cc__rank" });
      d.causes.forEach((c) => {
        const desc = `${c.rank}. ${c.label}: ${strengthWords(c.strength).toLowerCase()}, ${dirWords(c.direction)}` + (c.timeframe ? `, ${c.timeframe}` : "");
        box.append(el("div", { cls: "rd-cc__qrow", tabindex: "0", role: "img", "aria-label": desc, title: desc }, [
          el("span", { cls: "rd-cc__qlab", text: `${c.rank}. ${c.label}` }),
          el("span", { cls: "rd-cc__qtrack" }, el("span", { cls: "rd-cc__qbar " + dirTone(c.direction), style: "width:" + ((STRENGTH[c.strength] || [, 1 / 3])[1] * 100).toFixed(1) + "%" })),
          el("span", { cls: "rd-cc__qval", text: `${strengthWords(c.strength)}, ${c.direction === "up" ? "up" : c.direction === "down" ? "down" : ""}` })
        ]));
      });
      plot.append(box);
      sub.textContent = "What moved the price, main cause first. Bar length is the cause's weight, not a measured amount; green pushed the price up, red pushed it down.";
      setTable(tableHost, "What moved the price", ["Rank", "Cause", "Strength", "Direction", "Timeframe"],
        d.causes.map((c) => [String(c.rank), c.label, strengthWords(c.strength), cap(dirWords(c.direction)), c.timeframe || ""]));
    };
  }

  /* ---- kind "flags_scorecard": green and red flags side by side ---------- */
  function flagsScorecardChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    const SIDES = [["going_right", "What's going right", "good"], ["could_go_wrong", "What could go wrong", "bad"]];
    return () => {
      plot.textContent = "";
      plot.append(el("div", { cls: "rd-cc__flags" }, SIDES.map(([k, title, m]) => el("section", { cls: "rd-cc__flagside rd-cc__flagside--" + m }, [
        el("h4", { cls: "rd-cc__flaghead " + tone(m), text: title }),
        (d[k] || []).length ? el("ul", { cls: "rd-cc__flaglist" }, d[k].map((f) => el("li", {}, [
          el("strong", { text: f.label }), f.strength ? el("span", { cls: "rd-cc__flagtag", text: cap(f.strength) }) : null,
          f.evidence ? el("p", { text: f.evidence }) : null]))) : el("p", { cls: "rd-cc__lnote", text: "None found." })]))));
      sub.textContent = "Green flags and red flags, strongest first";
      setTable(tableHost, "Flags", ["Side", "Flag", "Strength", "Evidence"],
        SIDES.flatMap(([k, title]) => (d[k] || []).map((f) => [title, f.label, cap(f.strength || ""), f.evidence || ""])));
    };
  }

  /* ---- kind "score_breakdown": the eight scores and the overall one ------ */
  function scoreBreakdownChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    const of = (v) => `${full(v, 2)} of ${full(d.max)}`;
    return () => {
      plot.textContent = "";
      const at = (v) => (Math.max(0, Math.min(v, d.max)) / d.max * 100).toFixed(2) + "%";
      const box = el("div", { cls: "rd-cc__q rd-cc__q--nolines rd-cc__scores" });
      d.scores.forEach((s) => {
        const desc = `${s.label}: ${of(s.value)}` + (s.weight != null ? `, weight ${full(s.weight, 2)}%` : "") + (s.line ? `. ${s.line}` : "");
        box.append(el("div", { cls: "rd-cc__qrow", tabindex: "0", role: "img", "aria-label": desc, title: desc }, [
          el("span", { cls: "rd-cc__qlab" }, [document.createTextNode(s.label), s.weight != null ? el("span", { cls: "rd-cc__qw", text: ` ${full(s.weight, 2)}%` }) : null]),
          el("span", { cls: "rd-cc__qtrack" }, el("span", { cls: "rd-cc__qbar " + tone(s.meaning), style: "width:" + at(s.value) })),
          el("span", { cls: "rd-cc__qval", text: of(s.value) })
        ]));
      });
      const bands = (d.bands || []).filter((b) => b.from > 0 && b.from < d.max).sort((a, b) => a.from - b.from);
      const track = el("span", { cls: "rd-cc__qtrack" }, el("span", { cls: "rd-cc__qbar rd-cc__c1", style: "width:" + at(d.score) }));
      bands.forEach((b) => track.append(el("span", { cls: "rd-cc__tline", style: "left:" + at(b.from), "aria-hidden": "true" })));
      // Framework 7.0 grades the score; a chart from before it carries a decision.
      const verdict = d.grade ? `grade ${d.grade}` + (d.grade_label ? ` (${d.grade_label})` : "") : d.decision;
      const desc = `Overall: ${of(d.score)}, ${verdict}` + (d.risk_tier ? `, risk ${d.risk_tier}` : "");
      box.append(el("div", { cls: "rd-cc__qrow rd-cc__overall", tabindex: "0", role: "img", "aria-label": desc, title: desc }, [
        el("span", { cls: "rd-cc__qlab", text: "Overall" }), track, el("span", { cls: "rd-cc__qval", text: of(d.score) })]));
      plot.append(box);
      plot.append(el("p", { cls: "rd-cc__lnote", text: `Overall ${of(d.score)}: ${verdict}` + (d.risk_tier ? `, risk tier ${d.risk_tier}` : "") +
        (bands.length ? `. Dashed lines on the overall bar: ${bands.map((b) => `${b.label} from ${full(b.from, 2)}`).join("; ")}.` : ".") }));
      sub.textContent = `Each category scored from 0 to ${full(d.max)}, with its weight in the overall score`;
      setTable(tableHost, "Scores", ["Category", "Weight", "Score"],
        d.scores.map((s) => [s.label, s.weight != null ? full(s.weight, 2) + "%" : "", of(s.value)]).concat([["Overall", "", `${of(d.score)}, ${verdict}`]]));
    };
  }

  /* ---- kind "price_level_ladder": the levels around today's price ------- */
  function priceLevelLadderChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    const KIND = { support: "Support", resistance: "Resistance", reference: "Reference" };
    const away = (p) => { const x = pct(p, d.now); return !isFinite(x) || Math.abs(x) < 0.005 ? "at today's price" : `${Math.abs(x).toFixed(2)}% ${x > 0 ? "above" : "below"} today`; };
    return () => {
      plot.textContent = "";
      const rows = d.levels.map((l) => ({ ...l, today: false })).concat([{ price: d.now, today: true }]).sort((a, b) => b.price - a.price || (a.today ? 1 : -1));
      plot.append(el("ol", { cls: "rd-cc__ladder", "aria-label": "Price levels, highest first" }, rows.map((r) => r.today
        ? el("li", { cls: "rd-cc__rung rd-cc__rung--now" }, [el("span", { cls: "rd-cc__rungdot rd-cc__c1", "aria-hidden": "true" }),
            el("span", { cls: "rd-cc__rungp", text: money(r.price, d.unit) }), el("span", {}, el("strong", { text: "Today" + (d.now_date ? `, ${dayName(d.now_date)}` : "") }))])
        : el("li", { cls: "rd-cc__rung" }, [el("span", { cls: "rd-cc__rungdot", "aria-hidden": "true" }),
            el("span", { cls: "rd-cc__rungp", text: money(r.price, d.unit) }),
            el("span", {}, [el("strong", { text: r.label }), el("span", { cls: "rd-cc__flagtag", text: `${KIND[r.kind] || cap(r.kind || "")}, ${away(r.price)}` }),
              r.tells ? el("p", { text: r.tells }) : null])]))));
      sub.textContent = "The prices we're watching, highest first, with what reaching each would tell us. These are levels to watch, not advice to buy or sell.";
      setTable(tableHost, "Price levels", ["Price", "Level", "Kind", "From today", "What it would tell us"],
        rows.map((r) => r.today ? [money(r.price, d.unit), "Today", "", "", ""] : [money(r.price, d.unit), r.label, KIND[r.kind] || cap(r.kind || ""), away(r.price), r.tells || ""]));
    };
  }

  /* ---- kind "what_holders_get": one tile per way a holder could gain ----- */
  function whatHoldersGetChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    return () => {
      plot.textContent = "";
      // A benefit that applies is good news (green); "the price only" is not a
      // benefit, so it stays neutral whichever way it is answered.
      const good = (t) => t.applies && t.key !== "price_only";
      plot.append(el("ul", { cls: "rd-cc__tiles" }, d.tiles.map((t) => el("li", { cls: "rd-cc__tile" + (good(t) ? " rd-cc__tile--yes" : "") }, [
        el("span", { cls: "rd-cc__tilelab", text: t.label }),
        el("strong", { cls: "rd-cc__tileans" + (good(t) ? " rd-cc__good" : ""), text: t.applies ? "Yes" : "No" }),
        t.note ? el("span", { cls: "rd-cc__tilenote", text: t.note }) : null]))));
      sub.textContent = "Each way a holder could gain, and whether this token gives it";
      setTable(tableHost, "What holders get", ["", "Holders get it", "Note"], d.tiles.map((t) => [t.label, t.applies ? "Yes" : "No", t.note || ""]));
    };
  }

  /* ---- kind "timeline": the month's dated items in two lanes ------------- */
  function timelineChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    const LANES = [["project", "From the project"], ["news", "In the news"]];
    const MARK = { good: ["+", "good for the project"], bad: ["−", "bad for the project"] };
    const when = (it) => (it.date ? dayShort(it.date) : "Undated");
    const order = (a, b) => (a.date || "9999") < (b.date || "9999") ? -1 : (a.date || "9999") > (b.date || "9999") ? 1 : 0;
    return () => {
      plot.textContent = "";
      plot.append(el("div", { cls: "rd-cc__lanes" }, LANES.map(([k, title]) => {
        const items = d.items.filter((it) => it.lane === k).sort(order);
        return el("section", { cls: "rd-cc__lane" }, [el("h4", { cls: "rd-cc__lanehead", text: title }),
          items.length ? el("ol", { cls: "rd-cc__tl" }, items.map((it) => el("li", {}, [
            el("span", { cls: "rd-cc__tlwhen", text: when(it) }),
            el("span", {}, [MARK[it.meaning] ? el("span", { cls: "rd-cc__tlmark " + tone(it.meaning), title: MARK[it.meaning][1] }, [
              el("span", { "aria-hidden": "true", text: MARK[it.meaning][0] }), el("span", { cls: "rd-cc__live", text: MARK[it.meaning][1] + ": " })]) : null,
              document.createTextNode(it.label)])]))) : el("p", { cls: "rd-cc__lnote", text: "Nothing this month." })]);
      })));
      if (d.items.some((it) => MARK[it.meaning])) plot.append(el("p", { cls: "rd-cc__lnote", text: "+ good for the project; − bad for the project." }));
      sub.textContent = (d.from && d.to ? `${dayName(d.from)} to ${dayName(d.to)}` : "This month") + ", from the project and in the news";
      setTable(tableHost, "What happened", ["Date", "From", "What happened", "For the project"],
        [...d.items].sort(order).map((it) => [it.date ? dayName(it.date) : "Undated", it.lane === "news" ? "In the news" : "From the project", it.label, MARK[it.meaning] ? cap(MARK[it.meaning][1].replace(" for the project", "")) : ""]));
    };
  }

  /* ---- kind "how_it_works": boxes and the arrows between them ------------ */
  function howItWorksChart(card, d) {
    const { plot, sub, tableHost } = chrome(card);
    const name = Object.fromEntries(d.boxes.map((b) => [b.id, b.label]));
    return () => {
      plot.textContent = "";
      const next = (i) => d.arrows.filter((a) => a.from === d.boxes[i].id && d.boxes[i + 1] && a.to === d.boxes[i + 1].id);
      const flow = el("ol", { cls: "rd-cc__flow" });
      d.boxes.forEach((b, i) => {
        flow.append(el("li", { cls: "rd-cc__box" }, el("span", { text: b.label })));
        if (i < d.boxes.length - 1) {
          const a = next(i);
          flow.append(el("li", { cls: "rd-cc__arrow", "aria-hidden": a.length ? null : "true" }, [
            el("span", { cls: "rd-cc__arrowhead", "aria-hidden": "true", text: "→" }),
            a.length ? el("span", { cls: "rd-cc__arrowlab", text: a.map((x) => x.label).filter(Boolean).join("; ") || `${b.label} to ${d.boxes[i + 1].label}` }) : null]));
        }
      });
      plot.append(flow);
      const others = d.arrows.filter((a) => !d.boxes.some((b, i) => a.from === b.id && d.boxes[i + 1] && a.to === d.boxes[i + 1].id));
      if (others.length) plot.append(el("p", { cls: "rd-cc__lnote", text: "Also: " + others.map((a) => `${name[a.from]} to ${name[a.to]}` + (a.label ? `, ${a.label}` : "")).join("; ") + "." }));
      sub.textContent = "How it works, in the report's own words";
      setTable(tableHost, "How it works", ["From", "To", "What passes"], d.arrows.map((a) => [name[a.from] || "", name[a.to] || "", a.label || ""]));
    };
  }

  /* ---- the card's chrome: tools, view data, expand ----------------------- */
  function chrome(card) {
    const q = (s) => card.querySelector(s);
    const controls = q("[data-cc-controls]"), plot = q("[data-cc-plot]"), tools = q("[data-cc-tools]"), data = q("[data-cc-data]");
    let sub = q("[data-cc-sub]");
    if (!sub) { sub = el("p", { cls: "rd-cc__sub", "data-cc-sub": "" }); q(".rd-cc__head").after(sub); }
    plot.textContent = "";
    const tableHost = el("div", { cls: "rd-cc__series" });
    data.prepend(tableHost);
    data.hidden = true;
    controls.hidden = false;
    tools.hidden = false;
    const viewBtn = iconButton("table", "View data");
    viewBtn.setAttribute("aria-pressed", "false");
    viewBtn.addEventListener("click", () => {
      const on = viewBtn.getAttribute("aria-pressed") !== "true";
      viewBtn.setAttribute("aria-pressed", String(on));
      viewBtn.setAttribute("aria-label", on ? "View chart" : "View data");
      viewBtn.title = on ? "View chart" : "View data";
      data.hidden = !on;
      plot.hidden = on;
    });
    const bigBtn = iconButton("expand", "Expand");
    bigBtn.addEventListener("click", () => expand(card));
    tools.append(viewBtn, bigBtn);
    return { controls, plot, sub, tableHost };
  }

  // Expand: the card's own contents move into a dialog and back, so its
  // controls and state carry over.
  let dialog = null;
  function expand(card) {
    if (!dialog) {
      dialog = el("dialog", { cls: "rd-cc-dialog", "aria-label": "Chart" });
      const close = iconButton("close", "Close");
      close.classList.add("rd-cc-dialog__close");
      close.addEventListener("click", () => dialog.close());
      dialog.append(close);
      document.body.append(dialog);
      dialog.addEventListener("close", () => {
        const c = dialog.__card;
        if (!c) return;
        const inner = dialog.querySelector("[data-cc-in]");
        c.append(inner);
        inner.querySelector("[data-cc-plot]").classList.remove("rd-cc__plot--big");
        dialog.__card = null;
        if (c.__draw) c.__draw();
        const b = c.querySelector('[aria-label="Expand"]');
        if (b) b.focus();
      });
    }
    const inner = card.querySelector("[data-cc-in]");
    dialog.__card = card;
    dialog.setAttribute("aria-label", card.querySelector(".rd-cc__title").textContent);
    dialog.append(inner);
    inner.querySelector("[data-cc-plot]").classList.add("rd-cc__plot--big");
    dialog.showModal();
    if (card.__draw) card.__draw();
  }

  /* ---- loading ------------------------------------------------------------ */
  const KINDS = { series: seriesChart, weekly: weeklyChart, periods: periodsChart, bars: barsChart, groups: groupsChart, gauge: gaugeChart, stacks: stacksChart, index: indexChart,
    price_with_causes: priceWithCausesChart, cause_ranking: causeRankingChart, flags_scorecard: flagsScorecardChart, score_breakdown: scoreBreakdownChart,
    price_level_ladder: priceLevelLadderChart, what_holders_get: whatHoldersGetChart, timeline: timelineChart, how_it_works: howItWorksChart };
  // Units as a reader writes them, wherever a kind keeps its `unit`: the
  // research side's "pct" is "%", and the coin's own ticker is in capitals.
  function plainUnits(x, slug) {
    if (Array.isArray(x)) x.forEach((v) => plainUnits(v, slug));
    else if (x && typeof x === "object") {
      if (x.unit === "pct") x.unit = "%";
      else if (typeof x.unit === "string" && x.unit === slug) x.unit = slug.toUpperCase();
      Object.values(x).forEach((v) => plainUnits(v, slug));
    }
    return x;
  }
  async function mount(card, slug, api) {
    if (card.__cc) return;
    card.__cc = true;
    const plot = card.querySelector("[data-cc-plot]");
    plot.setAttribute("aria-busy", "true");
    try {
      const url = (api || API + "?slug={slug}&id={id}").replace("{slug}", encodeURIComponent(slug)).replace("{id}", encodeURIComponent(card.dataset.cc));
      const r = await fetch(url, { credentials: "same-origin", headers: { accept: "application/json" } });
      if (!r.ok) throw new Error(String(r.status));
      const d = plainUnits(await r.json(), slug);
      const make = KINDS[d.kind];
      if (!make) throw new Error("kind");
      const draw = make(card, d);
      card.__draw = draw;
      draw();
      let w = 0;
      new ResizeObserver(() => { const now = card.querySelector("[data-cc-plot]").clientWidth; if (now && Math.abs(now - w) > 4) { w = now; draw(); } }).observe(card);
    } catch (e) {
      plot.textContent = "";
      plot.append(el("p", { cls: "rd-cc__wait", text: "This chart could not be loaded just now. Its figures are below." }));
    } finally {
      plot.removeAttribute("aria-busy");
    }
  }
  window.CAReportCharts = { mount };
})();
