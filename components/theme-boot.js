/*
 * The saved colour theme, set before the page paints. Loaded in <head> as a
 * plain (blocking) script on every page. It used to be the same few lines
 * written inline in each page; SEC-012 (security review 2026-11-23,
 * 2026-12-11) moved every inline script into a file so the
 * Content-Security-Policy can refuse inline script outright.
 */
(function () {
  try {
    var r = document.documentElement;
    var t = localStorage.getItem("ca-demo-theme");
    // Night mode was removed: a saved "night" becomes "dark".
    if (t === "night") { t = "dark"; localStorage.setItem("ca-demo-theme", t); }
    if (t === "light" || t === "dark") r.setAttribute("data-theme", t);
  } catch (e) {}
})();
