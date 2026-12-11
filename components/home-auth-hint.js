/*
 * Home page: mark the page signed-in early, from the tab's hint.
 * Moved out of index.html unchanged for SEC-012 (security review 2026-11-23,
 * 2026-12-11): the Content-Security-Policy refuses inline script, so every
 * page script is a file. It is loaded from the same place in the page.
 */
(function () {
  try { if (window.CA_AUTH && window.CA_AUTH.loggedInHint()) document.documentElement.setAttribute("data-auth-state", "in"); } catch (e) {}
})();
