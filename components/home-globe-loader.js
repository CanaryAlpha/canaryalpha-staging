/*
 * Home page: load the globe (and, with ?design=1, the design panels) after the page.
 * Moved out of index.html unchanged for SEC-012 (security review 2026-11-23,
 * 2026-12-11): the Content-Security-Policy refuses inline script, so every
 * page script is a file. It is loaded from the same place in the page.
 */
(function () {
  function add(src) { var s = document.createElement("script"); s.src = src; s.async = false; document.body.appendChild(s); }
  function css(href) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l); }
  var design = false;
  try {
    var m = /[?&]design=([01])(?:&|$)/.exec(location.search);
    if (m) sessionStorage.setItem("ca-design", m[1]);
    design = sessionStorage.getItem("ca-design") === "1";
  } catch (e) { design = /[?&]design=1(?:&|$)/.test(location.search); }
  // SEC-031: never on the public site (site.config.js productionMode).
  if (window.CA_SITE && window.CA_SITE.productionMode) design = false;
  function go() {
    add("components/dot-globe.config.js?v=10");
    add("components/dot-globe.js?v=9");
    if (design) { css("components/design-panels.css?v=6"); add("components/design-panels.js?v=11"); }
  }
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go);
})();
