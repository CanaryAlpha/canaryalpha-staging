/*
 * The redirect pages' script (tools/make-redirects.py writes the pages):
 *   <script src="…/components/redirect.js" data-to="../login/" data-hash=""></script>
 * Goes to data-to, keeping ?query, and #hash unless data-hash names one.
 * A file rather than an inline script since SEC-012 (2026-12-11): the
 * Content-Security-Policy refuses inline script. The page's meta refresh
 * still works with scripts off.
 */
(function () {
  var s = document.currentScript;
  if (!s || !s.getAttribute("data-to")) return;
  location.replace(s.getAttribute("data-to") + location.search + (s.getAttribute("data-hash") || location.hash));
})();
