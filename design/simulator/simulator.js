/*
 * The design simulator page.
 * Moved out of design/simulator/index.html unchanged for SEC-012 (security review 2026-11-23,
 * 2026-12-11): the Content-Security-Policy refuses inline script, so every
 * page script is a file. It is loaded from the same place in the page.
 */
(function () {
  "use strict";
  var design = false;
  try {
    var m = /[?&]design=([01])(?:&|$)/.exec(location.search);
    if (m) sessionStorage.setItem("ca-design", m[1]);
    design = sessionStorage.getItem("ca-design") === "1";
  } catch (e) { design = /[?&]design=1(?:&|$)/.test(location.search); }
  if (!design) { document.getElementById("sim-locked").hidden = false; return; }
  document.getElementById("sim").hidden = false;

  var ROOT = new URL("../../", location.href).href;
  var DEVICES = [
    { key: "phone", name: "Phone", w: 390, h: 844 },
    { key: "tablet", name: "Tablet", w: 820, h: 1180 },
    { key: "desktop", name: "Desktop", w: 1440, h: 900 }
  ];
  var state = { page: "", view: "all", theme: null, rotated: { phone: false, tablet: false } };
  try { Object.assign(state, JSON.parse(sessionStorage.getItem("ca-sim")) || {}); } catch (e) {}
  function keep() { try { sessionStorage.setItem("ca-sim", JSON.stringify(state)); } catch (e) {} }
  function siteTheme() {
    var t = document.documentElement.getAttribute("data-theme");
    return t === "light" || t === "dark" ? t : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }
  if (!state.theme) state.theme = siteTheme();

  var stage = document.getElementById("sim-stage"), frames = {};
  DEVICES.forEach(function (d) {
    var fig = document.createElement("figure");
    fig.className = "sim__frame";
    fig.innerHTML = '<figcaption></figcaption><div class="sim__viewport"><iframe loading="eager"></iframe></div>';
    stage.appendChild(fig);
    var iframe = fig.querySelector("iframe");
    iframe.title = d.name + " preview";
    iframe.addEventListener("load", function () { theme(iframe); });
    frames[d.key] = { d: d, fig: fig, cap: fig.querySelector("figcaption"), vp: fig.querySelector(".sim__viewport"), iframe: iframe };
  });

  function size(f) {
    var r = state.rotated[f.d.key];
    return r ? { w: f.d.h, h: f.d.w } : { w: f.d.w, h: f.d.h };
  }
  function url() {
    var p = state.page, hash = "", i = p.indexOf("#");
    if (i >= 0) { hash = p.slice(i); p = p.slice(0, i); }
    // A fresh address on every load, so frames never show a page the
    // browser kept from an earlier build (staging pages are cached ~10 min).
    return ROOT + p + "?design=1&sim=1&t=" + Date.now() + hash;
  }
  function theme(iframe) {
    try { iframe.contentDocument.documentElement.setAttribute("data-theme", state.theme); } catch (e) {}
  }
  function load() { Object.keys(frames).forEach(function (k) { frames[k].iframe.src = url(); }); }
  // Fit the visible frames to the stage, side by side, never above 100%.
  function layout() {
    var shown = DEVICES.filter(function (d) { return state.view === "all" || state.view === d.key; }).map(function (d) { return frames[d.key]; });
    Object.keys(frames).forEach(function (k) { frames[k].fig.hidden = shown.indexOf(frames[k]) < 0; });
    var cs = getComputedStyle(stage), gap = parseFloat(cs.columnGap) || 20;
    var availW = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - gap * (shown.length - 1) - 4;
    var availH = Math.max(240, stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 32);
    var sumW = 0, maxH = 0;
    shown.forEach(function (f) { var s = size(f); sumW += s.w; maxH = Math.max(maxH, s.h); });
    var scale = Math.min(1, availW / sumW, availH / maxH);
    shown.forEach(function (f) {
      var s = size(f);
      f.vp.style.width = Math.round(s.w * scale) + "px";
      f.vp.style.height = Math.round(s.h * scale) + "px";
      f.iframe.style.width = s.w + "px";
      f.iframe.style.height = s.h + "px";
      f.iframe.style.transform = "scale(" + scale + ")";
      f.cap.innerHTML = f.d.name + " <span>" + s.w + "×" + s.h + (state.rotated[f.d.key] ? ", landscape" : "") + " · " + Math.round(scale * 100) + "%</span>";
    });
  }
  function controls() {
    document.getElementById("sim-page").value = state.page;
    document.getElementById("sim-view").value = state.view;
    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-btn]"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-theme-btn") === state.theme)); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-rotate]"), function (b) { b.setAttribute("aria-pressed", String(!!state.rotated[b.getAttribute("data-rotate")])); });
  }
  function setTheme(t) {
    state.theme = t; keep(); controls();
    // This page follows too, so the panel shows and checks that mode.
    document.documentElement.setAttribute("data-theme", t);
    Object.keys(frames).forEach(function (k) { theme(frames[k].iframe); });
  }

  document.getElementById("sim-page").addEventListener("change", function (e) { state.page = e.target.value; keep(); load(); });
  document.getElementById("sim-view").addEventListener("change", function (e) { state.view = e.target.value; keep(); layout(); });
  document.getElementById("sim-reload").addEventListener("click", load);
  Array.prototype.forEach.call(document.querySelectorAll("[data-theme-btn]"), function (b) {
    b.addEventListener("click", function () { setTheme(b.getAttribute("data-theme-btn")); });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-rotate]"), function (b) {
    b.addEventListener("click", function () {
      var k = b.getAttribute("data-rotate");
      state.rotated[k] = !state.rotated[k]; keep(); controls(); layout(); mark();
    });
  });
  // The panel's tab: outline that device's frame. A frame turned sideways
  // can change device (an 844px-wide phone is a tablet), so it goes by
  // the frame's width, as the frame itself does.
  var editing = null;
  function deviceOf(f) { var w = size(f).w; return w >= 1200 ? "desktop" : w >= 768 ? "tablet" : "phone"; }
  function mark() { Object.keys(frames).forEach(function (k) { frames[k].fig.classList.toggle("is-editing", !!editing && deviceOf(frames[k]) === editing); }); }
  document.addEventListener("design:device", function (e) { editing = e.detail; mark(); });
  // The panel's "Show light/dark mode" button.
  document.addEventListener("design:theme", function (e) { setTheme(e.detail); });
  window.addEventListener("resize", layout);

  controls();
  setTheme(state.theme);
  layout();
  load();

  // The panel: every section, editing the saved settings the frames use.
  function add(src) { var s = document.createElement("script"); s.src = src; s.async = false; document.body.appendChild(s); }
  var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "../../components/design-panels.css?v=6"; document.head.appendChild(l);
  add("../../components/dot-globe.config.js?v=10");
  add("../../components/design-panels.js?v=11");
})();
