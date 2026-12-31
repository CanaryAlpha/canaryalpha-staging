/*
 * The coin page (2026-12-30): the layout people know from CoinMarketCap
 * and CoinGecko, in the site's own style and with nothing for sale on it.
 *
 *   left   name, price, the day's range, our reports, key statistics,
 *          links, converter, highs and lows (stays in view while the rest
 *          scrolls)
 *   right  tabs, the chart, performance, key takeaways, markets,
 *          indicators, news, about, "Learn about"
 *
 * On a phone it is one column: name and price, tabs, chart, statistics,
 * then the rest.
 *
 * "Switch token" at the top lists every token on the member's plan, so
 * nobody has to go back to the dashboard for the next one (owner,
 * 2026-12-30).
 *
 * dashboard-detail.js fetches the data and hands it here, for every coin.
 * A part with no data (a coin with no market data, indicators, news or
 * education content) is left out with its tab.
 */
window.CA_COIN_PAGE = (function () {
  var UI = window.CA_DASH_UI, esc = UI.esc;
  var HTTPS = /^https:\/\/[^\/\\]/i;

  function units(v, ticker) { return v == null || !isFinite(v) ? UI.usd(null) : Math.round(v).toLocaleString("en-US") + " " + esc(ticker); }
  function has(v) { return v != null && isFinite(v) && v > 0; }

  /* ---- Left column ----------------------------------------------------------- */
  function identity(a, c) {
    return '<header class="coin-id">' +
      '<h1 class="coin-id__name">' + UI.logo(a, "sm") + "<span>" + esc(a.name) + '</span> <span class="coin-id__ticker">' + esc(a.ticker) + "</span>" +
        (has(a.rank) ? '<span class="coin-id__rank"><span class="dash-sr">Rank by market cap: </span>#' + Math.round(a.rank) + "</span>" : "") + "</h1>" +
      (c.mk ? '<p class="coin-id__price"><span>' + UI.price(a.price) + '</span> <span class="coin-id__day">' + UI.change(a.priceChange.h24) + ' <span class="coin-id__tf">24h</span></span></p>' +
        '<div class="coin-range" data-day hidden></div>' : "") +
      // Always there, as the same call adds the sources line at the page's foot.
      '<p class="dash-meta" data-sample-note' + (c.mk ? "" : " hidden") + '></p>' +
      (c.pro ? '<p class="coin-id__score"><span class="dash-label">Canary score' + UI.explain("canary-score") + '</span><span class="coin-id__total">' +
        window.CA_DASH_ASSETS.score(a) + "</span> " + window.CA_DASH_ASSETS.verdictTag(a) + UI.explain("verdict", "Verdict: " + (a.grade || a.verdict)) + "</p>" : "") +
      '<div class="coin-reports"><h2 class="coin-side__title">Our research</h2>' + c.parts.reportRow(a) + "</div></header>";
  }
  // The day's low and high with the price between them, from the chart's own
  // 24-hour points.
  function dayRange(box, points, price) {
    var v = points.map(function (p) { return p[1]; }), lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    if (!(hi > lo)) return;
    var at = Math.max(0, Math.min(100, (price - lo) / (hi - lo) * 100));
    box.innerHTML = '<div class="coin-range__bar" aria-hidden="true"><span style="width:' + at.toFixed(1) + '%"></span></div>' +
      '<p class="coin-range__ends"><span><span class="dash-sr">24-hour low </span>' + UI.price(lo) + '</span><span class="dash-muted">24h range</span><span><span class="dash-sr">24-hour high </span>' + UI.price(hi) + "</span></p>";
    box.hidden = false;
  }

  function stats(a) {
    function row(label, value, icon) { return "<div><dt>" + label + (icon ? UI.explain(icon) : "") + "</dt><dd>" + value + "</dd></div>"; }
    var share = has(a.maxSupply) && has(a.circulatingSupply) ? a.circulatingSupply / a.maxSupply * 100 : null;
    return '<section class="coin-side__part" aria-labelledby="stats-title"><h2 class="coin-side__title" id="stats-title">' + esc(a.name) + " statistics</h2>" +
      '<dl class="coin-stats">' +
        row("Market cap", UI.usd(a.marketCap) + " " + UI.change(a.marketCapChange.h24), "market-cap") +
        row("Volume (24h)", UI.usd(a.volume24h) + " " + UI.change(a.volumeChange.h24), "volume") +
        (has(a.volume24h) && has(a.marketCap) ? row("Volume / market cap", (a.volume24h / a.marketCap * 100).toFixed(2) + "%") : "") +
        (has(a.fdv) ? row("Fully diluted value", UI.usd(a.fdv)) : "") +
        (has(a.circulatingSupply) ? row("Circulating supply", units(a.circulatingSupply, a.ticker)) : "") +
        (has(a.totalSupply) ? row("Total supply", units(a.totalSupply, a.ticker)) : "") +
        row("Max supply", has(a.maxSupply) ? units(a.maxSupply, a.ticker) : "No maximum found") +
      "</dl>" +
      (share != null ? '<div class="coin-supply"><div class="coin-range__bar" aria-hidden="true"><span style="width:' + Math.min(100, share).toFixed(1) + '%"></span></div>' +
        '<p class="dash-note">' + share.toFixed(1) + "% of the maximum supply is in circulation.</p></div>" : "") + "</section>";
  }

  function chip(url, label) {
    return HTTPS.test(String(url)) ? '<a class="coin-chip" href="' + esc(url) + '" rel="noopener" target="_blank">' + esc(label) + '<span class="dash-sr"> (opens in a new tab)</span></a>' : "";
  }
  function host(url) { return String(url).replace(/^https:\/\/(www\.)?/i, "").replace(/[\/?#].*$/, ""); }
  function links(a) {
    function row(label, chips) { return chips ? "<div><dt>" + label + "</dt><dd>" + chips + "</dd></div>" : ""; }
    var body = row("Website", chip(a.website, a.website && host(a.website))) + row("Whitepaper", chip(a.whitepaper, "Read it")) +
      row("Explorers", (a.explorers || []).map(function (u) { return chip(u, host(u)); }).join("")) +
      row("Source code", chip(a.sourceCode, a.sourceCode && host(a.sourceCode))) + row("Community", chip(a.community, a.community && host(a.community)));
    return body ? '<section class="coin-side__part" aria-labelledby="links-title"><h2 class="coin-side__title" id="links-title">Links</h2><dl class="coin-links">' + body + "</dl></section>" : "";
  }

  function converter(a) {
    function field(key, label, value) {
      return '<label class="coin-conv__row"><span>' + label + '</span><input type="text" inputmode="decimal" autocomplete="off" data-conv="' + key + '" value="' + value + '"></label>';
    }
    return '<section class="coin-side__part" aria-labelledby="conv-title"><h2 class="coin-side__title" id="conv-title">' + esc(a.ticker) + " to USD converter</h2>" +
      '<div class="coin-conv">' + field("coin", esc(a.ticker), "1") + field("usd", "USD", money(a.price)) + "</div></section>";
  }
  function money(v) { return v.toLocaleString("en-US", v >= 1 || v === 0 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumSignificantDigits: 4 }); }
  // "1,250.5" -> 1250.5; anything that isn't a plain number -> null.
  function read(text) { var t = String(text).replace(/[,\s$]/g, ""); return /^(\d+\.?\d*|\.\d+)$/.test(t) && isFinite(+t) ? +t : null; }
  function wireConverter(root, price) {
    var coin = root.querySelector('[data-conv="coin"]'), usd = root.querySelector('[data-conv="usd"]');
    if (!coin) return;
    coin.addEventListener("input", function () { var v = read(coin.value); usd.value = v == null ? "" : money(v * price); });
    usd.addEventListener("input", function () { var v = read(usd.value); coin.value = v == null ? "" : (v / price).toLocaleString("en-US", { maximumFractionDigits: 8 }); });
  }

  function extremes(a) {
    function row(label, e, max) {
      if (!e) return "";
      var from = (a.price / e.price - 1) * 100;
      return '<div><dt>' + label + '<span class="dash-muted">' + UI.date(e.date) + "</span></dt><dd>" + UI.price(e.price) + UI.change(from, { decimals: from > max ? 0 : 2 }) + "</dd></div>";
    }
    if (!a.ath && !a.atl) return "";
    var src = [].concat((a.ath && a.ath.sources) || [], (a.atl && a.atl.sources) || []).filter(function (s, i, all) { return all.indexOf(s) === i; });
    return '<section class="coin-side__part" aria-labelledby="ath-title"><h2 class="coin-side__title" id="ath-title">All-time high and low' + UI.explain("ath-atl") + "</h2>" +
      '<dl class="coin-stats coin-stats--two">' + row("High", a.ath, 1e4) + row("Low", a.atl, 1e4) + '</dl><p class="dash-note">Change from then to now. Sources: ' + src.map(esc).join(", ") + ".</p></section>";
  }

  /* ---- Right column ------------------------------------------------------------ */
  // Price, market cap and volume over every timeframe we hold.
  function performance(a) {
    var tfs = UI.TIMEFRAMES;
    function cls(k) { return ["h24", "d7", "d30"].indexOf(k) === -1 ? ' class="learn-detail-only"' : ""; }
    function row(label, pct, usd, kind, icon) {
      return '<tr><th scope="row">' + label + UI.explain(icon) + "</th>" + tfs.map(function (t) {
        return "<td" + cls(t.key) + ">" + UI.changeUsd(usd[t.key], pct[t.key], kind, { stack: true }) + "</td>";
      }).join("") + "</tr>";
    }
    return '<div class="dash-table-wrap coin-perf" tabindex="0" role="region" aria-label="Performance table"><table class="dash-table"><thead><tr><th scope="col">Change</th>' +
      tfs.map(function (t) { return '<th scope="col"' + cls(t.key) + ">" + t.label + "</th>"; }).join("") + "</tr></thead><tbody>" +
      row("Price", a.priceChange, a.priceChangeUsd, "price", "price-change") + row("Market cap", a.marketCapChange, a.marketCapChangeUsd, "compact", "market-cap") +
      row("Volume", a.volumeChange, a.volumeChangeUsd, "compact", "volume") + "</tbody></table></div>";
  }
  function plainWords(a, p) {
    return UI.summary("price", { name: a.name, day: p.moved(a.priceChange.h24), week: p.moved(a.priceChange.d7) }) +
      UI.summary("marketCap", { name: a.name, cap: UI.usd(a.marketCap) }) + UI.summary("volume", { name: a.name, volume: UI.usd(a.volume24h) }, p.volCase(a)) +
      (a.ath ? UI.summary("athAtl", { name: a.name, fromAth: Math.abs((a.price / a.ath.price - 1) * 100).toFixed(0) + "%", athDate: p.monthYear(a.ath.date) }) : "");
  }
  function markets(a, list) {
    var shares = has(a.volume24h);   // no total to share out without market data
    return UI.summary("exchanges", { name: a.name }) +
      '<div class="dash-table-wrap"><table class="dash-table coin-markets"><thead><tr><th scope="col">#</th><th scope="col">Exchange</th><th scope="col">Pair</th>' +
      '<th scope="col" class="is-num">Volume (24h)</th>' + (shares ? '<th scope="col" class="is-num coin-markets__share">Share of volume</th>' : "") + '<th scope="col"><span class="dash-sr">Link</span></th></tr></thead><tbody>' +
      list.map(function (x) {
        var share = shares && has(x.volume24h) ? x.volume24h / a.volume24h * 100 : null;
        return "<tr><td>" + x.rank + '</td><th scope="row">' + esc(x.exchange) + "</th><td>" + esc(x.pair) + '</td><td class="is-num">' +
          (has(x.volume24h) ? "$" + Math.round(x.volume24h).toLocaleString("en-US") : UI.usd(null)) + "</td>" + (shares ? '<td class="is-num coin-markets__share">' + (share == null ? UI.usd(null) : share.toFixed(2) + "%") + "</td>" : "") + "<td>" +
          (HTTPS.test(String(x.url)) ? UI.cta(x.url, 'Visit<span class="dash-sr"> ' + esc(x.exchange) + " (opens in a new tab)</span>", "", ' rel="noopener nofollow" target="_blank"') : "") + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<p class="dash-note">Listed for convenience. Not an endorsement or financial advice. The busiest pair on each exchange, ranked by 24-hour trading volume ' +
      "on spot markets rated trustworthy by CoinGecko or CoinPaprika. These volumes can be up to six hours old.</p>";
  }
  function newsList(news) {
    return '<ul class="dash-news">' + news.filter(function (n) { return HTTPS.test(String(n.url)); }).slice(0, 5).map(function (n) {
      return '<li><a href="' + esc(n.url) + '" rel="noopener" target="_blank">' + esc(n.headline) + '</a><span class="dash-muted"><time datetime="' + esc(n.date) + '">' +
        UI.date(n.date) + "</time> · " + esc(n.source) + "</span></li>";
    }).join("") + "</ul>";
  }

  /* ---- The page ------------------------------------------------------------------ */
  // d: { asset, news, exchanges, indicators, pro (Pro data or null) };
  // o: render()'s options; parts: the pieces shared with dashboard-detail.js.
  function render(container, d, o, parts, L) {
    var a = d.asset, mk = !!a.market, c = { mk: mk, pro: o.pro, parts: parts }, tabs = [];
    // One tab for each section that has something in it.
    function part(id, tab, title, body) {
      if (!body) return "";
      tabs.push({ id: id, label: tab });
      return '<section class="dash-section coin-part" id="' + id + '" aria-labelledby="' + id + '-title"><h2 class="dash-section__title" id="' + id + '-title">' + title + "</h2>" + body + "</section>";
    }
    tabs.push({ id: "overview", label: "Overview" });
    var takeaways = L ? L.assetTakeaways(a) : "";
    var overview = '<section class="coin-overview" id="overview" aria-label="Overview">' + (mk ? '<div class="coin-chart" data-chart></div>' :
      '<p class="dash-sub">We don&rsquo;t have price data for ' + esc(a.name) + " at the moment.</p>") + "</section>";
    var rest = '<div class="coin-rest">' +
      (mk ? '<section class="dash-section coin-part" aria-labelledby="perf-title"><h2 class="dash-section__title" id="perf-title">Performance</h2>' + plainWords(a, parts) + performance(a) + takeaways + "</section>" : takeaways) +
      part("markets", "Markets", esc(a.name) + " markets", d.exchanges.length ? markets(a, d.exchanges) : "");
    var ind = parts.indicators(a, d.indicators);
    if (ind) { tabs.push({ id: "indicators", label: "Indicators" }); rest += '<div class="coin-part" id="indicators">' + ind + "</div>"; }
    rest += (d.pro ? parts.proSections(a, d.pro) : "") +
      part("news", "News", esc(a.name) + " news", d.news.length ? newsList(d.news) : "") +
      part("about", "About", "About " + esc(a.name), a.about ? '<p class="dash-about">' + esc(a.about) + "</p>" : "");
    var learn = L ? L.learnAbout(a) : "";
    if (learn) { tabs.push({ id: "learn", label: "Learn" }); rest += '<div class="coin-part" id="learn">' + learn + "</div>"; }
    rest += "</div>";

    container.innerHTML =
      '<div class="coin-top"><p class="dash-back"><a href="' + o.back + '">← ' + esc(o.backLabel) + "</a></p>" +
        (o.tokenHref ? '<nav class="coin-switch" aria-label="Tokens"><button type="button" class="coin-switch__btn" aria-expanded="false" aria-controls="coin-switch-list">Switch token' +
          '<svg viewBox="0 0 12 8" aria-hidden="true" focusable="false"><path d="m1.5 1.5 4.5 4.5 4.5-4.5"/></svg></button><ul id="coin-switch-list" hidden></ul></nav>' : "") +
        (L ? '<div class="coin-top__mode"><span class="dash-field__label">Explanations</span>' + L.modeToggle() + "</div>" : "") + "</div>" +
      '<div class="coin">' +
        '<div class="coin-side">' + identity(a, c) + '<div class="coin-facts">' + (mk ? stats(a) : "") + links(a) + (mk ? converter(a) + extremes(a) : "") + "</div></div>" +
        '<div class="coin-main"><nav class="coin-tabs" aria-label="On this page"><ul>' + tabs.map(function (t, i) {
          return '<li><a href="#' + t.id + '"' + (i ? "" : ' aria-current="true"') + ">" + t.label + "</a></li>";
        }).join("") + "</ul></nav>" + overview + rest + "</div></div>";

    var main = container.closest("main");
    if (main) main.classList.add("dash--coin");
    if (mk) {
      window.CA_COIN_CHART.mount(container.querySelector("[data-chart]"), a, {
        onDay: function (pts) { dayRange(container.querySelector("[data-day]"), pts, a.price); }
      });
      wireConverter(container, a.price);
    }
    if (o.tokenHref) wireSwitch(container.querySelector(".coin-switch"), a.id, o.tokenHref);
    watchTabs(container);
  }

  /* ---- Switch token ------------------------------------------------------------ */
  // The list: links, biggest market cap first, as the dashboard opens.
  // Tokens with no market data come last. The server sends only the tokens
  // the member's plan includes.
  function tokenLinks(assets, current, href) {
    return assets.slice().sort(function (x, y) { return (y.marketCap || 0) - (x.marketCap || 0); }).map(function (t) {
      return '<li><a href="' + esc(href(t)) + '"' + (t.id === current ? ' aria-current="page"' : "") + ">" + UI.logo(t, "sm") +
        '<span class="coin-switch__name">' + esc(t.name) + ' <span class="dash-muted">' + esc(t.ticker) + "</span></span>" +
        (t.market ? '<span class="coin-switch__day">' + UI.change(t.priceChange.h24) + '<span class="dash-sr"> in 24 hours</span></span>' : "") + "</a></li>";
    }).join("");
  }
  function wireSwitch(box, id, href) {
    var btn = box.querySelector("button"), list = box.querySelector("ul");
    window.CA_DASH_API.getAssets().then(function (assets) {
      if (assets.length < 2) return;
      list.innerHTML = tokenLinks(assets, id, href);
      box.classList.add("is-ready");
    }, function () {});   // no list, no button; the page itself is fine
    function outside(e) { if (!box.contains(e.target)) open(false); }
    function open(yes) {
      list.hidden = !yes;
      btn.setAttribute("aria-expanded", String(yes));
      document[yes ? "addEventListener" : "removeEventListener"]("pointerdown", outside);
    }
    btn.addEventListener("click", function () { open(list.hidden); });
    box.addEventListener("focusout", function (e) { if (e.relatedTarget && !box.contains(e.relatedTarget)) open(false); });
    box.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !list.hidden) { open(false); btn.focus(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (list.hidden) open(true);
      var as = [].slice.call(list.querySelectorAll("a")), at = as.indexOf(document.activeElement), step = e.key === "ArrowDown" ? 1 : -1;
      as[at < 0 ? (step > 0 ? 0 : as.length - 1) : (at + step + as.length) % as.length].focus();
    });
  }

  // The tab of the section being read is marked, and kept in view in the
  // tab row on a phone.
  function watchTabs(container) {
    var nav = container.querySelector(".coin-tabs ul"), as = [].slice.call(nav.querySelectorAll("a"));
    var targets = as.map(function (l) { return document.getElementById(l.getAttribute("href").slice(1)); }), current = 0, waiting = false;
    function mark() {
      waiting = false;
      var line = nav.getBoundingClientRect().bottom + 48, now = 0;
      targets.forEach(function (t, i) { if (t.getBoundingClientRect().top <= line) now = i; });
      // At the foot of the page the last section may be too short to reach the line.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4 && window.scrollY > 0) now = targets.length - 1;
      if (now === current) return;
      as[current].removeAttribute("aria-current");
      as[now].setAttribute("aria-current", "true");
      current = now;
      nav.scrollLeft = as[now].offsetLeft - (nav.clientWidth - as[now].offsetWidth) / 2;
    }
    window.addEventListener("scroll", function () { if (!waiting) { waiting = true; requestAnimationFrame(mark); } }, { passive: true });
  }

  return { render: render, read: read, tokenLinks: tokenLinks };
})();
