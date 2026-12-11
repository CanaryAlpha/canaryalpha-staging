/*
 * Home page: "Go to dashboard" opens the dashboard for the member's plan.
 * Moved out of index.html unchanged for SEC-012 (security review 2026-11-23,
 * 2026-12-11): the Content-Security-Policy refuses inline script, so every
 * page script is a file. It is loaded from the same place in the page.
 */
// Logged in: "Go to dashboard" opens the dashboard for the member's
// plan. The plan comes from this tab's copy, then from the server
// (CA_AUTH.ready); a session the server no longer accepts shows
// Sign up and Log in again.
(function () {
  var auth = window.CA_AUTH, root = document.documentElement;
  var link = document.querySelector("[data-hero-dashboard]");
  if (!auth || !link) return;
  var HOME = { free: "dashboard/", pro: "dashboard/pro/", enterprise: "dashboard/enterprise/" };
  function apply(user) { link.href = (user && HOME[user.tier]) || "dashboard/"; }
  apply(auth.getCurrentUser());
  auth.ready.then(function (user) {
    if (user) { root.setAttribute("data-auth-state", "in"); apply(user); }
    else root.removeAttribute("data-auth-state");
  }, function () {});
})();
