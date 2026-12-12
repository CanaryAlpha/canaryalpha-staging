/*
 * ?design=1 turns the design panels on for this tab (?design=0 off). Loads
 * design-panels.css and .js from beside this file. Was an inline script in
 * learn/, learn/glossary/ and signup/ until SEC-012 (2026-12-11).
 */
(function () {
  var here = document.currentScript && document.currentScript.src;
  var design = false;
  try {
    var m = /[?&]design=([01])(?:&|$)/.exec(location.search);
    if (m) sessionStorage.setItem("ca-design", m[1]);
    design = sessionStorage.getItem("ca-design") === "1";
  } catch (e) { design = /[?&]design=1(?:&|$)/.test(location.search); }
  // SEC-031: never on the public site (site.config.js productionMode).
  if (window.CA_SITE && window.CA_SITE.productionMode) design = false;
  if (!design || !here) return;
  var l = document.createElement("link"); l.rel = "stylesheet"; l.href = new URL("design-panels.css?v=6", here).href; document.head.appendChild(l);
  var s = document.createElement("script"); s.src = new URL("design-panels.js?v=11", here).href;
  (document.body || document.head).appendChild(s);
})();
