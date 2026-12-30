/*
 * The coin page's price chart (coin-page.js), 2026-12-30:
 *
 *   CA_COIN_CHART.mount(box, asset, { onDay: function (points) {} })
 *
 * Price or market cap over 24H, 7D, 1M, 3M, YTD, 1Y and, for Bitcoin, Max,
 * on a linear or log scale, with 24-hour volume in its own strip below (its
 * own scale, never a second axis on the price). Points come from
 * CA_DASH_API.getChart(); the newest point is the page's own headline price,
 * so the line ends at the number printed next to it. onDay gets the 24H
 * points, for the day's range bar.
 *
 * Inline SVG drawn at the box's real width, no library. Pointing, touching
 * or the arrow keys move a crosshair. Heights are fixed, so changing a
 * control never moves the page.
 */
window.CA_COIN_CHART = (function () {
  var UI = window.CA_DASH_UI, api = window.CA_DASH_API;
  var HOUR = 36e5, DAY = 24 * HOUR;
  // change: the site's own % change for that range (asset.priceChange and
  // marketCapChange), so the chart never disagrees with the Performance
  // table; without one it is worked out from the line's two ends.
  var RANGES = [
    { key: "24h", label: "24H", name: "past 24 hours", change: "h24", span: 1 }, { key: "7d", label: "7D", name: "past 7 days", change: "d7", span: 7 },
    { key: "1m", label: "1M", name: "past 30 days", change: "d30", span: 30 }, { key: "3m", label: "3M", name: "past 90 days", change: "d90", span: 90 },
    { key: "ytd", label: "YTD", name: "this year so far", span: 1 }, { key: "1y", label: "1Y", name: "past year", change: "y1", span: 365 },
    { key: "max", label: "Max" }
  ];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function two(n) { return String(n).padStart(2, "0"); }
  function clock(t) { var d = new Date(t); return two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()); }
  function day(t) { var d = new Date(t); return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()]; }
  function fullDate(t, withTime) { return day(t) + " " + new Date(t).getUTCFullYear() + (withTime ? ", " + clock(t) + " UTC" : ""); }

  /* ---- Scales ------------------------------------------------------------- */
  function niceStep(span, count) {
    var raw = span / count, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  }
  function linearTicks(lo, hi, count) {
    var step = niceStep(hi - lo, count), out = [];
    for (var v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(v);
    return { step: step, values: out };
  }
  // Log scale: 1, 10, 100 when it spans two decades or more (with 2s and 5s
  // when that leaves room), else the linear ticks at their log positions.
  function logTicks(lo, hi, count) {
    var decades = Math.log10(hi / lo);
    if (decades < 1.3) return linearTicks(lo, hi, count);
    var out = [], parts = decades < 3 ? [1, 2, 5] : [1];
    for (var e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
      parts.forEach(function (p) { var v = p * Math.pow(10, e); if (v >= lo && v <= hi) out.push(v); });
    }
    return { step: 0, values: out };
  }
  function decimalsFor(step) { return step > 0 && step < 1 ? Math.min(8, Math.ceil(-Math.log10(step) - 1e-9) + (/25/.test(step.toPrecision(2)) ? 1 : 0)) : 0; }
  function tickLabel(v, step, metric) {
    if (metric === "cap") {
      var u = v >= 1e12 ? [1e12, "T"] : v >= 1e9 ? [1e9, "B"] : [1e6, "M"], s = step / u[0];
      return "$" + (v / u[0]).toFixed(s >= 1 || !s ? 0 : s >= 0.1 ? 1 : 2) + u[1];
    }
    var d = step ? decimalsFor(step) : v < 1 ? 2 : 0;
    if (d === 1) d = 2;   // cents: $7.70, not $7.7
    return "$" + v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  // The change over the range: the published figure where there is one, else
  // (a coin younger than the range, or no figure) first point to last.
  function moveOver(known, first, last) { return typeof known === "number" && isFinite(known) ? known : (last / first - 1) * 100; }
  // Time ticks on round clock hours, days, months or years (UTC).
  function timeTicks(t0, t1, width) {
    var want = Math.max(3, Math.floor(width / 110)), span = t1 - t0, out = [], t, i;
    if (span <= 100 * DAY) {
      var steps = [HOUR, 2 * HOUR, 3 * HOUR, 4 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 3 * DAY, 5 * DAY, 7 * DAY, 10 * DAY, 14 * DAY, 21 * DAY, 30 * DAY];
      for (i = 0; i < steps.length - 1 && span / steps[i] > want; i++);
      for (t = Math.ceil(t0 / steps[i]) * steps[i]; t <= t1; t += steps[i]) out.push({ t: t, label: steps[i] < DAY && t % DAY ? clock(t) : day(t) });
      return out;
    }
    var months = span / (30.44 * DAY), ms = [1, 2, 3, 6, 12, 24, 36, 48];
    for (i = 0; i < ms.length - 1 && months / ms[i] > want; i++);
    var d = new Date(t0), m = d.getUTCFullYear() * 12 + d.getUTCMonth() + 1;
    for (m = Math.ceil(m / ms[i]) * ms[i]; (t = Date.UTC(Math.floor(m / 12), m % 12, 1)) <= t1; m += ms[i]) {
      out.push({ t: t, label: ms[i] >= 12 ? String(Math.floor(m / 12)) : MONTHS[m % 12] + (m % 12 === 0 || !out.length ? " " + Math.floor(m / 12) : "") });
    }
    return out;
  }

  /* ---- The chart ------------------------------------------------------------ */
  function seg(label, buttons, attr) {
    return '<div class="dash-seg coin-seg" role="group" aria-label="' + label + '">' + buttons.map(function (b) {
      return '<button type="button" class="dash-seg__btn" ' + attr + '="' + b.key + '" aria-pressed="false">' + b.label + "</button>";
    }).join("") + "</div>";
  }

  function since(t) { return "since " + MONTHS[new Date(t).getUTCMonth()] + " " + new Date(t).getUTCFullYear(); }
  function mount(box, asset, opts) {
    var o = opts || {}, state = { range: "24h", metric: "price", log: false }, data = null, view = null, asked = 0, at = -1;
    var ranges = RANGES.filter(function (r) { return r.key !== "max" || asset.id === "btc"; });
    box.innerHTML =
      '<div class="coin-chart__bar">' +
        seg("Chart shows", [{ key: "price", label: "Price" }, { key: "cap", label: "Market cap" }], "data-metric") +
        '<div class="coin-chart__right">' + seg("Time range", ranges, "data-range") +
          '<button type="button" class="coin-chart__log" data-log aria-pressed="false">Log<span class="dash-sr"> scale</span></button></div></div>' +
      '<p class="coin-chart__read" data-read aria-live="polite"></p>' +
      '<div class="coin-chart__plot" data-plot tabindex="0" role="group" aria-label="' + UI.esc(asset.name) + ' chart. Use the left and right arrow keys to read it point by point.">' +
        '<div class="coin-chart__svg" data-svg></div><div class="coin-chart__tip" data-tip hidden></div>' +
        '<p class="coin-chart__msg" data-msg role="status">Loading the chart…</p></div>' +
      '<p class="dash-note coin-chart__source" data-source>&nbsp;</p>' +
      '<p class="dash-sr" data-live aria-live="polite"></p>';
    function q(s) { return box.querySelector(s); }
    var plot = q("[data-plot]"), tip = q("[data-tip]"), msg = q("[data-msg]");

    function press() {
      Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) {
        var r = b.getAttribute("data-range"), m = b.getAttribute("data-metric");
        b.setAttribute("aria-pressed", String(r ? r === state.range : m ? m === state.metric : state.log));
        // Our longest history is prices only, so it has no market cap.
        if (r === "max") b.disabled = state.metric === "cap";
        if (m === "cap") b.disabled = state.range === "max" || (!!data && !data.cap);
      });
    }
    function load() {
      var mine = ++asked, range = state.range;
      press();
      plot.classList.add("is-loading");
      if (!data) { msg.textContent = "Loading the chart…"; msg.hidden = false; }
      api.getChart(asset.id, range).then(function (c) {
        if (!c || !c.points || c.points.length < 2) throw new Error("no chart");
        var pts = c.points.slice(), last = pts[pts.length - 1], now = Date.parse(asset.updated);
        if (asset.price) pts.push([Math.max(last[0] + 1, now || 0), asset.price, last[2] == null ? null : asset.marketCap, last[3]]);
        if (range === "24h" && o.onDay) o.onDay(pts);
        if (mine !== asked) return;
        // A stand-in source may have prices only: show those.
        data = { points: pts, low: c.low, high: c.high, sources: c.sources || [], cap: pts.filter(function (p) { return p[2] != null; }).length > 2 };
        if (!data.cap) state.metric = "price";
        press();
        plot.classList.remove("is-loading");
        msg.hidden = true;
        draw();
      }).catch(function () {
        if (mine !== asked) return;
        data = view = null;
        plot.classList.remove("is-loading");
        q("[data-svg]").innerHTML = "";
        q("[data-read]").textContent = "";
        q("[data-source]").innerHTML = "&nbsp;";
        hide();
        msg.innerHTML = 'We couldn&rsquo;t load the chart just now. <button type="button" class="coin-chart__again">Try again</button>';
        msg.hidden = false;
        msg.querySelector("button").addEventListener("click", load);
      });
    }

    function draw() {
      if (!data) return;
      hide();
      var W = Math.round(plot.clientWidth), small = W < 560, H = small ? 260 : 380, volH = 56, gap = 26, foot = 24, col = state.metric === "cap" ? 2 : 1;
      if (!W) return;
      var pts = data.points.filter(function (p) { return p[col] != null; });
      if (pts.length < 2) return;
      var vals = pts.map(function (p) { return p[col]; }), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
      var hasVol = pts.some(function (p) { return p[3] != null; });
      if (!hasVol) H += gap + volH;   // no volume strip: the price takes its room
      // Points a day apart: a low or high within the day isn't in them.
      var daily = (pts[pts.length - 1][0] - pts[0][0]) / (pts.length - 1) > 20 * HOUR;
      // The range's true low and high, which thinned points can miss.
      var least = col === 1 && isFinite(data.low) ? Math.min(lo, data.low) : lo, most = col === 1 && isFinite(data.high) ? Math.max(hi, data.high) : hi;
      var pad = (hi - lo || hi * 0.01) * 0.06, y0 = state.log ? lo / Math.pow(hi / lo || 1.01, 0.06) : Math.max(0, lo - pad), y1 = state.log ? hi * Math.pow(hi / lo || 1.01, 0.06) : hi + pad;
      var ticks = (state.log ? logTicks : linearTicks)(y0, y1, small ? 5 : 8);
      var labels = ticks.values.map(function (v) { return tickLabel(v, ticks.step, state.metric); });
      var lastV = vals[vals.length - 1], tag = state.metric === "cap" ? UI.usd(lastV) : UI.price(lastV);
      var vmax = Math.max.apply(null, pts.map(function (p) { return p[3] || 0; })), volLabel = hasVol ? UI.usdShort(vmax) : "";
      var padR = Math.max(tag.length, volLabel.length, Math.max.apply(null, labels.map(function (l) { return l.length; }))) * 7 + 16;
      var PW = W - padR, t0 = pts[0][0], t1 = pts[pts.length - 1][0], top = 8;
      var total = H + (hasVol ? gap + volH : 0) + foot;
      var f = state.log ? Math.log : function (v) { return v; };
      function x(t) { return (t - t0) / (t1 - t0) * PW; }
      function y(v) { return top + (1 - (f(v) - f(y0)) / (f(y1) - f(y0))) * (H - top); }
      var meta = RANGES.filter(function (r) { return r.key === state.range; })[0];
      // A coin younger than the range (Monad's and MegaETH's year): the line
      // starts at its first price, and says so.
      var young = meta.span && t1 - t0 < (state.range === "ytd" ? t1 - Date.UTC(new Date(t1).getUTCFullYear(), 0, 1) : meta.span * DAY) * 0.96;
      var changes = (state.metric === "cap" ? asset.marketCapChange : asset.priceChange) || {};
      var move = moveOver(young ? null : changes[meta.change], vals[0], lastV), dir = UI.direction(move), rangeName = young || !meta.name ? since(t0) : meta.name;
      var line = pts.map(function (p, i) { return (i ? "L" : "M") + x(p[0]).toFixed(1) + " " + y(p[col]).toFixed(1); }).join("");
      var svg = ticks.values.map(function (v, i) {
        var yy = y(v).toFixed(1);
        // A tick label the price tag would sit on is left out.
        return '<line class="coin-chart__grid" x1="0" x2="' + PW + '" y1="' + yy + '" y2="' + yy + '"/>' +
          (Math.abs(y(v) - y(lastV)) < 17 ? "" : '<text class="coin-chart__tick" x="' + (PW + 8) + '" y="' + (+yy + 4) + '">' + labels[i] + "</text>");
      }).join("");
      svg += '<path class="coin-chart__area" d="' + line + "L" + PW + " " + H + "L0 " + H + 'Z"/>' +
        '<line class="coin-chart__open" x1="0" x2="' + PW + '" y1="' + y(vals[0]).toFixed(1) + '" y2="' + y(vals[0]).toFixed(1) + '"/>' +
        '<path class="coin-chart__line" d="' + line + '"/>' +
        '<rect class="coin-chart__tag" x="' + (PW + 2) + '" y="' + (y(lastV) - 11).toFixed(1) + '" width="' + (padR - 2) + '" height="22" rx="3"/>' +
        '<text class="coin-chart__tagtext" x="' + (PW + 8) + '" y="' + (y(lastV) + 4).toFixed(1) + '">' + tag + "</text>";
      if (hasVol) {
        var base = H + gap + volH, n = Math.min(pts.length, Math.floor(PW / 5)), bw = PW / n;
        for (var i = 0; i < n; i++) {
          var p = pts[Math.round(i * (pts.length - 1) / (n - 1))], h = (p[3] || 0) / vmax * volH;
          svg += '<rect class="coin-chart__vol" x="' + (i * bw).toFixed(1) + '" y="' + (base - h).toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + h.toFixed(1) + '"/>';
        }
        svg += '<text class="coin-chart__tick" x="0" y="' + (H + gap - 7) + '">24-hour volume</text>' +
          '<text class="coin-chart__tick" x="' + (PW + 8) + '" y="' + (H + gap + 9) + '">' + volLabel + "</text>";
      }
      svg += timeTicks(t0 + (t1 - t0) * 18 / PW, t1, PW).map(function (k) {
        var xx = x(k.t);
        return xx > PW - 14 ? "" : '<text class="coin-chart__tick" x="' + xx.toFixed(1) + '" y="' + (total - 6) + '" text-anchor="middle">' + k.label + "</text>";
      }).join("");
      svg += '<g data-cross class="coin-chart__cross" visibility="hidden"><line y1="' + top + '" y2="' + (total - foot) + '"/><circle r="4.5"/></g>';
      var name = state.metric === "cap" ? "market cap" : "price", fmt = state.metric === "cap" ? UI.usd : UI.price;
      q("[data-svg]").innerHTML = '<svg class="coin-chart__draw coin-chart__draw--' + dir + '" width="' + W + '" height="' + total + '" viewBox="0 0 ' + W + " " + total +
        '" role="img" aria-label="' + UI.esc(asset.name + " " + name + ", " + rangeName + ": " + UI.pct(move) + ", from a low of " + fmt(least) + " to a high of " + fmt(most) + ", now " + fmt(lastV)) + '.">' + svg + "</svg>";
      q("[data-read]").innerHTML = UI.change(move, { decimals: Math.abs(move) >= 1000 ? 0 : 2 }) + ' <span class="dash-muted">' + rangeName + '</span><span class="coin-chart__lohi"><span class="dash-muted">' + (daily ? "Lowest daily" : "Low") + "</span> " + fmt(least) +
        ' <span class="dash-muted">' + (daily ? "Highest daily" : "High") + "</span> " + fmt(most) + "</span>";
      q("[data-source]").innerHTML = "Chart: " + data.sources.map(UI.esc).join(" and ") + ". Times in UTC." + (state.range === "max" ? " Prices only, from " + fullDate(t0) + "." : "");
      view = { pts: pts, x: x, y: y, col: col, PW: PW, W: W };
    }

    /* ---- Crosshair ----------------------------------------------------------- */
    function show(i, say) {
      if (!view) return;
      at = Math.max(0, Math.min(view.pts.length - 1, i));
      var p = view.pts[at], cx = view.x(p[0]), cy = view.y(p[view.col]), g = q("[data-cross]");
      g.setAttribute("visibility", "visible");
      g.firstChild.setAttribute("x1", cx); g.firstChild.setAttribute("x2", cx);
      g.lastChild.setAttribute("cx", cx); g.lastChild.setAttribute("cy", cy);
      var when = fullDate(p[0], view.pts[view.pts.length - 1][0] - view.pts[0][0] < 100 * DAY);
      function row(k, v) { return "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"; }
      tip.innerHTML = '<p class="coin-chart__when">' + when + '</p><dl>' + row("Price", UI.price(p[1])) +
        (p[2] != null ? row("Market cap", UI.usd(p[2])) : "") + (p[3] != null ? row("24h volume", UI.usd(p[3])) : "") + "</dl>";
      tip.hidden = false;
      var tw = tip.offsetWidth, left = cx + 14 + tw > view.PW ? cx - tw - 14 : cx + 14;
      tip.style.transform = "translate(" + Math.max(0, left).toFixed(0) + "px," + Math.max(0, cy - 90).toFixed(0) + "px)";
      if (say) q("[data-live]").textContent = when + ": " + (view.col === 2 ? UI.usd(p[2]) : UI.price(p[1]));
    }
    function hide() {
      at = -1;
      tip.hidden = true;
      var g = q("[data-cross]");
      if (g) g.setAttribute("visibility", "hidden");
    }
    function near(e) {
      if (!view) return;
      var px = e.clientX - plot.getBoundingClientRect().left, a = 0, b = view.pts.length - 1;
      while (b - a > 1) { var m = (a + b) >> 1; if (view.x(view.pts[m][0]) < px) a = m; else b = m; }
      show(px - view.x(view.pts[a][0]) < view.x(view.pts[b][0]) - px ? a : b);
    }
    plot.addEventListener("pointermove", near);
    plot.addEventListener("pointerdown", near);
    plot.addEventListener("pointerleave", hide);
    plot.addEventListener("blur", hide);
    plot.addEventListener("keydown", function (e) {
      if (!view || e.target !== plot) return;
      var n = view.pts.length, from = at < 0 ? n - 1 : at, step = Math.max(1, Math.round(n / 60));
      var to = { ArrowLeft: from - step, ArrowRight: from + step, Home: 0, End: n - 1 }[e.key];
      if (e.key === "Escape") return hide();
      if (to == null) return;
      e.preventDefault();
      show(to, true);
    });
    box.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || b.disabled) return;
      if (b.hasAttribute("data-range")) { state.range = b.getAttribute("data-range"); load(); }
      else if (b.hasAttribute("data-metric")) { state.metric = b.getAttribute("data-metric"); press(); draw(); }
      else if (b.hasAttribute("data-log")) { state.log = !state.log; press(); draw(); }
    });
    if (window.ResizeObserver) {
      var w = 0;
      new ResizeObserver(function () { if (plot.clientWidth !== w) { w = plot.clientWidth; draw(); } }).observe(plot);
    }
    load();
  }

  return { mount: mount, ticks: { linear: linearTicks, log: logTicks, time: timeTicks, label: tickLabel }, moveOver: moveOver };
})();
