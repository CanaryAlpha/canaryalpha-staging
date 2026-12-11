/*
 * The font comparison page.
 * Moved out of font-compare/index.html unchanged for SEC-012 (security review 2026-11-23,
 * 2026-12-11): the Content-Security-Policy refuses inline script, so every
 * page script is a file. It is loaded from the same place in the page.
 */
(function () {
  var F = window.CAFonts;
  var grid = document.getElementById("fc-grid");
  var count = document.getElementById("fc-count");
  var favsOnly = document.getElementById("fc-favs");
  var sameOnly = document.getElementById("fc-same");
  var hSel = document.getElementById("fc-heading");
  var bSel = document.getElementById("fc-body");
  var nmOk = false;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function usable(f) { return !(f.licensed && !nmOk); }

  function favKeys() {
    var keys = {};
    F.getFavorites().forEach(function (f) { keys[f.heading + "|" + f.body] = true; });
    return keys;
  }

  function card(h, b) {
    var li = document.createElement("li");
    li.className = "fc-card";
    li.dataset.heading = h.id;
    li.dataset.body = b.id;
    li.style.setProperty("--font-heading", h.headingFamily || h.family);
    li.style.setProperty("--font-body", b.family);
    var name = h.name + " / " + b.name;
    li.innerHTML =
      '<p class="fc-card__meta"><span>Heading <b>' + esc(h.name) + "</b></span><span>Body <b>" + esc(b.name) + "</b></span>" +
      '<span data-tab>Tabular numbers …</span>' +
      '<button type="button" class="fc-card__fav" aria-pressed="false" aria-label="Favorite ' + esc(name) + '">☆</button></p>' +
      "<h2>Crypto research built to institutional standards.</h2>" +
      "<p>We trace whale wallets, treasury movements, and token flows to see what insiders are doing, not just what they're saying.</p>" +
      '<p class="fc-card__price">$30<span>/month</span></p>' +
      "<table><thead><tr><th scope=\"col\">Asset</th><th scope=\"col\">Price</th><th scope=\"col\">24h</th></tr></thead><tbody>" +
      "<tr><td>BTC</td><td>$67,432.18</td><td>+2.41%</td></tr>" +
      "<tr><td>ETH</td><td>$3,518.06</td><td>-0.87%</td></tr>" +
      "<tr><td>SOL</td><td>$148.90</td><td>+11.04%</td></tr></tbody></table>" +
      '<span class="button button--ghost">Sign up <svg class="button__icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg></span>' +
      '<button type="button" class="fc-card__open" aria-label="Use ' + esc(name) + ' and open the homepage"></button>';
    li.querySelector(".fc-card__open").addEventListener("click", function () {
      F.setState({ heading: h.id, body: b.id, weight: null, tracking: null, link: h.id === b.id });
      try { sessionStorage.setItem("ca-font-panel", "1"); } catch (e) {}
      location.href = "../?fonts=1";
    });
    li.querySelector(".fc-card__fav").addEventListener("click", function (e) {
      e.stopPropagation();
      var favs = F.getFavorites();
      var any = favs.some(function (f) { return f.heading === h.id && f.body === b.id; });
      if (any) favs = favs.filter(function (f) { return !(f.heading === h.id && f.body === b.id); });
      else favs.push({ heading: h.id, body: b.id, weight: null, tracking: null });
      F.setFavorites(favs);
      render();
    });
    return li;
  }

  // Fonts load only for cards on (or near) the screen.
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      var li = e.target;
      F.load(li.dataset.heading);
      F.tabular(li.dataset.body).then(function (ok) {
        li.querySelector("[data-tab]").textContent = ok === null ? "Not loaded" : "Tabular numbers " + (ok ? "✓" : "✗");
      });
    });
  }, { rootMargin: "300px 0px" });

  var cards = [];
  function build() {
    grid.innerHTML = "";
    cards = [];
    F.FONTS.filter(usable).forEach(function (h) {
      F.FONTS.filter(usable).forEach(function (b) {
        if (b.headingOnly) return;
        var c = card(h, b);
        cards.push(c);
        grid.appendChild(c);
        io.observe(c);
      });
    });
    render();
  }
  function render() {
    var keys = favKeys(), shown = 0;
    cards.forEach(function (c) {
      var k = c.dataset.heading + "|" + c.dataset.body;
      var fav = !!keys[k];
      var star = c.querySelector(".fc-card__fav");
      star.textContent = fav ? "★" : "☆";
      star.setAttribute("aria-pressed", String(fav));
      var show = (!favsOnly.checked || fav) &&
        (!hSel.value || hSel.value === c.dataset.heading) &&
        (!bSel.value || bSel.value === c.dataset.body) &&
        (!sameOnly.checked || c.dataset.heading === c.dataset.body);
      c.hidden = !show;
      if (show) shown++;
    });
    count.textContent = shown + (shown === 1 ? " pair" : " pairs");
    var empty = document.getElementById("fc-empty");
    if (!shown && !empty) {
      empty = document.createElement("p");
      empty.id = "fc-empty";
      empty.className = "fc__empty";
      empty.textContent = favsOnly.checked ? "No favorites match. Use ☆ on a card or in the font panel." : "No pairs match.";
      grid.after(empty);
    } else if (shown && empty) empty.remove();
  }
  function fillFilters() {
    [hSel, bSel].forEach(function (s, i) {
      var keep = s.value;
      s.length = 1;
      F.FONTS.forEach(function (f) {
        if (!usable(f) || (i === 1 && f.headingOnly)) return;
        s.add(new Option(f.name, f.id));
      });
      s.value = keep;
    });
  }
  [favsOnly, sameOnly, hSel, bSel].forEach(function (c) { c.addEventListener("change", render); });
  window.addEventListener("storage", render);

  fillFilters();
  build();
  fetch("../fonts/neue-montreal/NeueMontreal-Regular.woff2", { method: "HEAD", cache: "no-store" })
    .then(function (r) { return r.ok; }, function () { return false; })
    .then(function (ok) {
      if (!ok) return;
      nmOk = true;
      fillFilters();
      build();
    });
})();
