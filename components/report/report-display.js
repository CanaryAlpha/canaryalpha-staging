/*
 * The research report's chapter tabs (layout B, 2026-12-15), over the page
 * api/_lib/report-display.js writes. The server writes every chapter, so
 * the report reads top to bottom without this file. This file adds:
 * - chapter tabs: one chapter shown at a time, the others hidden="until-found"
 *   so the browser's Find still reaches them (and switches to the tab);
 * - links to any chapter, section or row (#ch-risks, #risk-assessment,
 *   #red-flag-1): the chapter opens, the section opens, the page lands on it;
 * - Expand all / Collapse all, and a Top button;
 * - glossary pop-ups: the first use of a glossary term in each section,
 *   from /glossary/glossary.json;
 * - printing: every chapter shown and every section open.
 * Text from the glossary is set with textContent, never as markup.
 */
(() => {
  const main = document.querySelector("main.rd");
  if (!main) return;
  const qs = (s, el = document) => el.querySelector(s);
  const qsa = (s, el = document) => [...el.querySelectorAll(s)];
  const chapters = qsa("[data-ch]", main);
  const tabs = qs("[data-tabs]", main);
  const tools = qs("[data-tools]", main);
  const sticky = qs("[data-sticky]", main);
  const bar = qs("[data-secbar]", main);
  if (!chapters.length) return;
  if (tabs) tabs.hidden = false;
  if (tools) tools.hidden = false;
  if (bar) bar.hidden = false;

  /* ---- The pinned block's height (Report Format 1.0, rule A5) ------------
     Every link target lands below the site menu and this block: the CSS
     reads its height from --rd-sticky-h. */
  const headH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--site-header-h")) || 64;
  function measure() {
    if (sticky) document.documentElement.style.setProperty("--rd-sticky-h", sticky.offsetHeight + "px");
  }
  measure();
  window.addEventListener("resize", measure);
  if (window.ResizeObserver && sticky) new ResizeObserver(measure).observe(sticky);

  function showChapter(cid) {
    chapters.forEach((el) => {
      if (el.dataset.ch === cid) el.removeAttribute("hidden");
      else el.setAttribute("hidden", "until-found");
    });
    qsa("[data-tab]", main).forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === cid)));
    // On a phone the tab bar scrolls sideways: keep the chosen tab in view.
    const sel = tabs && qs('[aria-selected="true"]', tabs);
    if (sel && tabs.scrollWidth > tabs.clientWidth) {
      const l = sel.getBoundingClientRect().left - tabs.getBoundingClientRect().left + tabs.scrollLeft, r = l + sel.offsetWidth;
      if (l < tabs.scrollLeft) tabs.scrollLeft = l - 24;
      else if (r > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = r - tabs.clientWidth + 24;
    }
    tabsMore();
  }
  // A fade on the right of the tab bar while more chapters sit off screen.
  function tabsMore() {
    if (tabs) tabs.classList.toggle("rd-tabs--more", tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 4);
  }
  if (tabs) {
    tabs.addEventListener("scroll", tabsMore, { passive: true });
    window.addEventListener("resize", tabsMore);
  }

  function go(hash, smooth) {
    const target = decodeURIComponent(String(hash || "").replace(/^#/, ""));
    if (!target) return;
    const el = document.getElementById(target);
    if (!el || !main.contains(el)) return;
    const ch = el.closest("[data-ch]");
    if (ch) showChapter(ch.dataset.ch);
    for (let p = el; p && p !== main; p = p.parentElement) if (p.tagName === "DETAILS") p.open = true;
    // "instant", not "auto": the site sets scroll-behavior: smooth on html.
    el.scrollIntoView({ behavior: smooth ? "smooth" : "instant", block: "start" });
    keepOn(el, smooth);
    jumpedTo = el.closest("details[data-sec]");
    main.dispatchEvent(new Event("rd-jump"));
    if (el.tagName === "TR" || el.tagName === "LI") {
      el.classList.remove("rd-flash");
      void el.offsetWidth;
      el.classList.add("rd-flash");
    }
  }

  // A jump can be undone by what happens just after it: the browser's own
  // scroll to the #fragment, a chart drawing above the target. For a moment
  // after each jump, put the target's heading back under the pinned block
  // (Report Format 1.0, rule A5) - unless the reader has scrolled meanwhile.
  let moved = false;
  // The section last jumped to: the section bar names it until the reader
  // scrolls, even when the page cannot scroll it up to the bar (a short
  // chapter, the end of the report).
  let jumpedTo = null;
  ["wheel", "touchstart", "keydown", "pointerdown"].forEach((ev) =>
    window.addEventListener(ev, () => { moved = true; }, { passive: true, capture: true }));
  function keepOn(el, smooth) {
    moved = false;
    let n = 0;
    const check = () => {
      if (moved || n++ > 6 || !el.isConnected) return;
      const want = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      if (Math.abs(el.getBoundingClientRect().top - want) > 2) el.scrollIntoView({ behavior: "instant", block: "start" });
      setTimeout(check, 120);
    };
    setTimeout(check, smooth ? 700 : 120);
  }

  main.addEventListener("click", (e) => {
    const t = e.target.closest("button, a");
    if (!t || !main.contains(t)) return;
    if (t.matches("[data-expand]")) {
      qsa("details[data-sec]", main).forEach((d) => { if (!d.closest("[hidden]")) d.open = true; });
    } else if (t.matches("[data-collapse]")) {
      qsa("details[data-sec]", main).forEach((d) => { d.open = false; });
    } else if (t.matches("[data-tab]")) {
      showChapter(t.dataset.tab);
      history.replaceState(null, "", "#ch-" + t.dataset.tab);
      // Picked from further down the page: start the new chapter at its top,
      // just under the site header and the tab bar (both stay on screen).
      const ch = chapters.find((el) => el.dataset.ch === t.dataset.tab);
      if (ch) {
        const head = headH() + (sticky ? sticky.offsetHeight : 0) + 8;
        const top = ch.getBoundingClientRect().top + window.scrollY - head;
        if (window.scrollY > top) window.scrollTo({ top, behavior: "instant" });
      }
    } else if (t.tagName === "A" && (t.getAttribute("href") || "").startsWith("#")) {
      e.preventDefault();
      history.pushState(null, "", t.getAttribute("href"));
      go(t.getAttribute("href"), true);
    }
  });
  chapters.forEach((el) => el.addEventListener("beforematch", () => showChapter(el.dataset.ch)));
  window.addEventListener("hashchange", () => go(location.hash, false));

  /* ---- The section bar (Report Format 1.0, rule A5) ----------------------
     "ETH | 19 On-Chain Activity And Network Usage": the section whose heading
     has passed under the pinned block, in the chapter being shown. Before the
     first section it names the report. The bar is a link to that section's
     heading. It is not a live region: screen readers move by the headings. */
  if (bar) {
    const text = qs("[data-secbar-text]", bar), link = qs("[data-secbar-link]", bar);
    let shown = null, queued = false;
    // A heading counts once it is within NEAR px of the pinned block: a jump
    // leaves it just below the block (scroll-margin), and it is the section
    // being read.
    const NEAR = 32;
    function current() {
      const line = headH() + (sticky ? sticky.offsetHeight : 0) + NEAR;
      let cur = null;
      for (const ch of chapters) {
        if (ch.hasAttribute("hidden")) continue;
        for (const sec of qsa("details[data-sec]", ch)) {
          if (sec.getBoundingClientRect().top <= line) cur = sec; else break;
        }
      }
      return cur;
    }
    function update() {
      queued = false;
      const sec = jumpedTo && !moved && jumpedTo.isConnected && !jumpedTo.closest("[hidden]") ? jumpedTo : current();
      if (sec === shown) return;
      shown = sec;
      if (!sec) { text.textContent = text.dataset.default || ""; link.setAttribute("href", "#top"); return; }
      const n = (qs(".rd-num", sec) || {}).textContent || "", t = (qs(".rd-title", sec) || {}).firstChild;
      text.textContent = (n ? n + " " : "") + (t ? t.textContent : "");
      link.setAttribute("href", "#" + sec.id);
    }
    const ask = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    main.addEventListener("toggle", ask, true);
    main.addEventListener("rd-jump", ask);
    main.addEventListener("click", () => setTimeout(ask, 0));
    link.addEventListener("click", (e) => {
      if (link.getAttribute("href") === "#top") { e.preventDefault(); window.scrollTo({ top: 0, behavior: "instant" }); }
    });
    update();
  }

  /* ---- Top -------------------------------------------------------------- */
  const top = document.createElement("button");
  top.type = "button";
  top.className = "rd-top";
  top.hidden = true;
  top.setAttribute("aria-label", "Back to top");
  top.textContent = "↑ Top";
  document.body.appendChild(top);
  top.addEventListener("click", () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
  });
  window.addEventListener("scroll", () => { top.hidden = window.scrollY < window.innerHeight * 1.2; }, { passive: true });

  /* ---- Print: the whole report ------------------------------------------ */
  function printAll() {
    chapters.forEach((el) => el.removeAttribute("hidden"));
    qsa("details[data-sec]", main).forEach((d) => { d.open = true; });
  }
  window.addEventListener("beforeprint", printAll);
  window.addEventListener("afterprint", () => {
    const cur = qs("[data-tab][aria-selected='true']", main);
    showChapter(cur ? cur.dataset.tab : chapters[0].dataset.ch);
  });

  /* ---- Glossary pop-ups --------------------------------------------------- */
  const pop = document.createElement("div");
  pop.className = "rd-pop";
  pop.setAttribute("role", "tooltip");
  pop.hidden = true;
  document.body.appendChild(pop);
  let terms = new Map();
  function showPop(btn) {
    const g = terms.get(btn.dataset.term);
    if (!g) return;
    pop.replaceChildren();
    const b = document.createElement("b"); b.textContent = g.term;
    const s = document.createElement("span"); s.textContent = g.definition;
    const a = document.createElement("a"); a.href = "/glossary/#" + encodeURIComponent(g.slug); a.textContent = "In the glossary";
    pop.append(b, s, a);
    pop.hidden = false;
    const r = btn.getBoundingClientRect();
    const w = Math.min(340, window.innerWidth - 24);
    pop.style.width = w + "px";
    pop.style.left = Math.max(12, Math.min(r.left + window.scrollX, window.scrollX + window.innerWidth - w - 12)) + "px";
    pop.style.top = (r.bottom + window.scrollY + 6) + "px";
  }
  const hidePop = () => { pop.hidden = true; };
  document.addEventListener("mouseover", (e) => { const b = e.target.closest(".rd-term"); if (b) showPop(b); });
  document.addEventListener("mouseout", (e) => { const b = e.target.closest(".rd-term"); if (b && !pop.contains(e.relatedTarget)) hidePop(); });
  document.addEventListener("focusin", (e) => { const b = e.target.closest(".rd-term"); if (b) showPop(b); });
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".rd-term");
    if (b) { showPop(b); return; }
    if (!pop.contains(e.target)) hidePop();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hidePop(); });

  function markTerms(list) {
    const keys = new Map();
    list.forEach((g) => {
      if (!g || typeof g.term !== "string" || typeof g.definition !== "string" || typeof g.slug !== "string") return;
      terms.set(g.slug, g);
      const names = [g.term.replace(/\s*\(.*\)\s*$/, ""), ...(Array.isArray(g.aliases) ? g.aliases : [])];
      names.filter((k) => typeof k === "string" && k.length >= 4).forEach((k) => keys.set(k.toLowerCase(), g.slug));
    });
    if (!keys.size) return;
    const rx = new RegExp("\\b(?:" + [...keys.keys()].sort((a, b) => b.length - a.length)
      .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b", "gi");
    qsa("details[data-sec]", main).forEach((sec) => {
      const used = new Set();
      qsa(".rd-body p, .rd-body li", sec).forEach((el) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
          acceptNode: (n) => n.parentElement.closest("a, sup, button") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
        });
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach((node) => {
          const text = node.nodeValue;
          rx.lastIndex = 0;
          let m, last = 0, frag = null;
          while ((m = rx.exec(text))) {
            const slug = keys.get(m[0].toLowerCase());
            if (!slug || used.has(slug)) continue;
            used.add(slug);
            frag = frag || document.createDocumentFragment();
            frag.append(text.slice(last, m.index));
            const b = document.createElement("button");
            b.type = "button";
            b.className = "rd-term";
            b.dataset.term = slug;
            b.textContent = m[0];
            frag.append(b);
            last = m.index + m[0].length;
          }
          if (frag) { frag.append(text.slice(last)); node.replaceWith(frag); }
        });
      });
    });
  }
  fetch("/glossary/glossary.json", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((g) => { if (g && Array.isArray(g.terms)) markTerms(g.terms); })
    .catch(() => {});

  /* ---- Wallet maps (the whale report's money map) ------------------------- */
  const ADDR = /^(bc1[a-z0-9]{25,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34}|0x[0-9a-fA-F]{40})$/;
  // MegaETH's addresses open on Blockscout (Etherscan's MegaETH explorer closes on 2026-12-31), Monad's on MonadScan,
  // Hyperliquid's on its own explorer (HYPE lives on its HyperCore ledger, which Etherscan does not show).
  const explorerOf = (chain) => (a) => (!a.startsWith("0x") ? "https://mempool.space/address/"
    : chain === "megaeth" ? "https://megaeth.blockscout.com/address/"
    : chain === "monad" ? "https://monadscan.com/address/"
    : chain === "hyperliquid" ? "https://app.hyperliquid.xyz/explorer/address/" : "https://etherscan.io/address/") + a;
  qsa("[data-net]", main).forEach((fig) => {
    const explorer = explorerOf(fig.dataset.netChain);
    const panel = qs("[data-net-panel]", fig);
    const nodes = qsa(".rd-net__n", fig), lines = qsa(".rd-net__e", fig);
    function pick(g) {
      nodes.forEach((n) => n.classList.remove("is-on", "is-near"));
      lines.forEach((l) => l.classList.remove("is-near"));
      if (!g) { fig.classList.remove("is-focus"); return; }
      const i = g.dataset.i;
      g.classList.add("is-on", "is-near");
      lines.forEach((l) => {
        if (l.dataset.s === i || l.dataset.t === i) {
          l.classList.add("is-near");
          const other = l.dataset.s === i ? l.dataset.t : l.dataset.s;
          const o = qs('.rd-net__n[data-i="' + other + '"]', fig);
          if (o) o.classList.add("is-near");
        }
      });
      fig.classList.add("is-focus");
      panel.replaceChildren();
      const p1 = document.createElement("p");
      const k = document.createElement("span"); k.className = "rd-net__kind";
      k.textContent = (g.dataset.label ? g.dataset.label + ": " : "") + g.dataset.kind;
      p1.append(k);
      const p2 = document.createElement("p");
      if (ADDR.test(g.dataset.addr || "")) {
        const a = document.createElement("a");
        a.href = explorer(g.dataset.addr);
        a.rel = "noopener noreferrer"; a.target = "_blank";
        a.textContent = g.dataset.addr;
        p2.append(a);
      }
      const p3 = document.createElement("p"); p3.textContent = g.dataset.facts || "";
      panel.append(p1, p2, p3);
    }
    fig.addEventListener("click", (e) => {
      const g = e.target.closest(".rd-net__n");
      if (g) pick(g.classList.contains("is-on") ? null : g);
      const key = e.target.closest("[data-net-cat]");
      if (key) {
        const on = key.getAttribute("aria-pressed") !== "true";
        key.setAttribute("aria-pressed", String(on));
        const cat = key.dataset.netCat;
        nodes.forEach((n) => { if (n.dataset.cat === cat) n.classList.toggle("is-hidden", !on); });
        const hidden = new Set(nodes.filter((n) => n.classList.contains("is-hidden")).map((n) => n.dataset.i));
        lines.forEach((l) => l.classList.toggle("is-hidden", hidden.has(l.dataset.s) || hidden.has(l.dataset.t)));
        pick(null);
      }
    });
    fig.addEventListener("keydown", (e) => {
      const g = e.target.closest(".rd-net__n");
      if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(g); }
      if (e.key === "Escape") pick(null);
    });
  });

  /* ---- Chart cards ---------------------------------------------------------- */
  // A card's chart and data load when the card first comes into view (its
  // chapter shown, its section open): report-charts.js then asks the API for
  // that one chart. A page never scrolled to a chart loads neither.
  const content = qs(".rd-content[data-charts-src]", main);
  const cards = content ? qsa("[data-cc]", content) : [];
  if (cards.length && "IntersectionObserver" in window && window.fetch) {
    let lib = null;
    const load = () => lib || (lib = new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = content.dataset.chartsSrc;
      s.onload = () => (window.CAReportCharts ? ok(window.CAReportCharts) : no(new Error("charts")));
      s.onerror = no;
      document.head.append(s);
    }));
    const io = new IntersectionObserver((seen) => seen.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      load().then((c) => c.mount(e.target, content.dataset.slug, content.dataset.chartsApi)).catch(() => {});
    }), { rootMargin: "200px 0px" });
    cards.forEach((c) => io.observe(c));
  }

  /* ---- Start -------------------------------------------------------------- */
  const start = location.hash && document.getElementById(location.hash.slice(1));
  showChapter(start && start.closest("[data-ch]") ? start.closest("[data-ch]").dataset.ch : chapters[0].dataset.ch);
  if (new URLSearchParams(location.search).has("print")) printAll();
  if (location.hash) {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const jump = () => go(location.hash, false);
    jump();
    if (document.readyState === "complete") setTimeout(jump, 0);
    else window.addEventListener("load", () => setTimeout(jump, 0), { once: true });
  }
})();
