/*
 * Consent test page: show what a sign-up backend would receive.
 * Moved out of consent-test/index.html unchanged for SEC-012 (security review 2026-11-23,
 * 2026-12-11): the Content-Security-Policy refuses inline script, so every
 * page script is a file. It is loaded from the same place in the page.
 */
// Test only: show what a signup backend would receive.
document.querySelector("[data-consent-form]").addEventListener("submit", function (e) {
  e.preventDefault();
  var data = new FormData(e.target);
  e.target.querySelector(".consent-test__result").textContent =
    "Allowed. terms_agreed_at = " + data.get("terms_agreed_at");
});
