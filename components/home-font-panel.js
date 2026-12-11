/*
 * Home page: the developer font panel (?fontpanel; never on the public site).
 * Moved out of index.html unchanged for SEC-012 (security review 2026-11-23,
 * 2026-12-11): the Content-Security-Policy refuses inline script, so every
 * page script is a file. It is loaded from the same place in the page.
 */
/* DEV FONT PANEL: JS */
(function () {
  if (!/[?&]fontpanel(?:[=&]|$)/.test(location.search)) return;
  if (window.CA_SITE && window.CA_SITE.productionMode) return; // not on the public site
  var title = document.querySelector(".hero__title");
  var text = document.querySelector(".hero__text");
  if (!title || !text) return;

  var KEY = "ca-dev-font-panel";
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function clear() { try { localStorage.removeItem(KEY); } catch (e) {} }
  var state = load(); // only the values I've changed: titleSize, textSize, textMax, textLh, collapsed

  function rootPx() { return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; }
  function rem(px) { return +(px / rootPx()).toFixed(4); }
  function r1(v) { return +(+v).toFixed(1); }

  // Apply overrides as inline styles (preview only). The max-width keeps
  // the page's phone cap so the text never runs off a narrow screen.
  function apply() {
    title.style.fontSize = state.titleSize ? state.titleSize + "px" : "";
    text.style.fontSize = state.textSize ? state.textSize + "px" : "";
    text.style.maxWidth = state.textMax ? "min(" + state.textMax + "px, calc(100% - 2 * var(--pad)))" : "";
    text.style.lineHeight = state.textLh ? String(state.textLh) : "";
  }

  function measure(el) {
    var cs = getComputedStyle(el);
    var size = parseFloat(cs.fontSize);
    var lh = parseFloat(cs.lineHeight);
    if (isNaN(lh)) lh = size * 1.2;
    var box = el.getBoundingClientRect();
    return { size: size, lh: lh, lines: Math.round(box.height / lh), width: box.width,
             maxWidth: parseFloat(cs.maxWidth) };
  }

  // ---- Build the panel ---------------------------------------------------
  var panel = document.createElement("section");
  panel.className = "dev-font-panel";
  panel.setAttribute("aria-label", "Dev font panel (Section 1)");
  panel.innerHTML =
    '<div class="dev-font-panel__bar"><strong>Fonts · Section 1 (dev)</strong>' +
    '<button type="button" data-act="toggle" aria-expanded="true" aria-label="Collapse panel">–</button></div>' +
    '<div class="dev-font-panel__body">' +
      '<fieldset><legend>Heading</legend>' +
        row("titleSize", "Size px", 24, 160, 1) +
        '<p class="dev-font-panel__read" data-read="title"></p></fieldset>' +
      '<fieldset><legend>Subtitle</legend>' +
        row("textSize", "Size px", 12, 40, 1) +
        row("textMax", "Max-width px", 300, 1000, 4) +
        row("textLh", "Line-height", 1, 2, 0.05) +
        '<p class="dev-font-panel__read" data-read="text"></p></fieldset>' +
      '<p class="dev-font-panel__read" data-read="vp"></p>' +
      '<div class="dev-font-panel__actions"><button type="button" data-act="reset">Reset</button>' +
      '<button type="button" data-act="copy">Copy CSS</button>' +
      '<span class="dev-font-panel__status" aria-live="polite"></span></div>' +
    '</div>';
  document.body.appendChild(panel);

  function row(key, label, min, max, step) {
    var id = "dev-font-" + key;
    return '<div class="dev-font-panel__row"><label for="' + id + '">' + label + '</label>' +
      '<input type="range" id="' + id + '" data-key="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '">' +
      '<input type="number" data-key="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" aria-label="' + label + '"></div>';
  }

  var inputs = Array.prototype.slice.call(panel.querySelectorAll("input[data-key]"));
  var status = panel.querySelector(".dev-font-panel__status");
  var toggle = panel.querySelector('[data-act="toggle"]');

  // Current value of each control: my override, else what the page renders.
  function current() {
    var t = measure(title), p = measure(text);
    return {
      titleSize: state.titleSize || Math.round(t.size),
      textSize: state.textSize || Math.round(p.size),
      // max-width is a min() expression, so read the rendered width
      // when it isn't a plain length.
      textMax: state.textMax || Math.round(isNaN(p.maxWidth) ? p.width : p.maxWidth),
      textLh: state.textLh || +(p.lh / p.size).toFixed(2)
    };
  }

  function render() {
    var t = measure(title), p = measure(text), v = current();
    inputs.forEach(function (i) { if (document.activeElement !== i) i.value = v[i.dataset.key]; });
    panel.querySelector('[data-read="title"]').textContent =
      r1(t.size) + "px (" + rem(t.size) + "rem), " + t.lines + " lines";
    panel.querySelector('[data-read="text"]').textContent =
      r1(p.size) + "px (" + rem(p.size) + "rem), " + p.lines + " lines\n" +
      "width " + r1(p.width) + "px (" + rem(p.width) + "rem)";
    panel.querySelector('[data-read="vp"]').textContent = "Viewport: " + innerWidth + " × " + innerHeight;
  }

  inputs.forEach(function (i) {
    i.addEventListener("input", function () {
      var n = parseFloat(i.value);
      if (isNaN(n)) return;
      n = Math.min(parseFloat(i.max), Math.max(parseFloat(i.min), n));
      state[i.dataset.key] = n;
      inputs.forEach(function (o) { if (o !== i && o.dataset.key === i.dataset.key) o.value = n; });
      apply(); save(); render();
    });
  });

  panel.querySelector('[data-act="reset"]').addEventListener("click", function () {
    var collapsed = state.collapsed;
    state = collapsed ? { collapsed: true } : {};
    if (collapsed) save(); else clear();
    apply(); render();
    status.textContent = "Reset to styles.css";
  });

  panel.querySelector('[data-act="copy"]').addEventListener("click", function () {
    var v = current();
    var css =
      "/* Section 1 values from the dev font panel at " + innerWidth + "x" + innerHeight + ". */\n" +
      ".hero__title {\n" +
      "  font-size: " + rem(v.titleSize) + "rem; /* " + v.titleSize + "px */\n" +
      "}\n" +
      ".hero__text {\n" +
      "  font-size: " + rem(v.textSize) + "rem; /* " + v.textSize + "px */\n" +
      "  max-width: min(" + rem(v.textMax) + "rem, calc(100% - 2 * var(--pad))); /* " + v.textMax + "px */\n" +
      "  line-height: " + v.textLh + ";\n" +
      "}\n";
    function done(ok) { status.textContent = ok ? "Copied" : "Copy failed"; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(css).then(function () { done(true); }, function () { done(fallback(css)); });
    } else {
      done(fallback(css));
    }
  });
  function fallback(str) {
    var ta = document.createElement("textarea");
    ta.value = str; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    return ok;
  }

  function setCollapsed(c) {
    panel.classList.toggle("is-collapsed", c);
    toggle.textContent = c ? "+" : "–";
    toggle.setAttribute("aria-expanded", String(!c));
    toggle.setAttribute("aria-label", c ? "Expand panel" : "Collapse panel");
  }
  toggle.addEventListener("click", function () {
    state.collapsed = !panel.classList.contains("is-collapsed");
    if (!state.collapsed) delete state.collapsed;
    setCollapsed(!!state.collapsed); save();
  });

  setCollapsed(!!state.collapsed);
  apply();
  render();
  addEventListener("resize", render);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
})();
