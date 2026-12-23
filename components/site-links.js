/*
 * Site links: the menu bar (site-header.js) and the footer (site-footer.js)
 * both read these, so they stay in sync. Edit labels and links here only.
 *
 * Every href is relative to the site root. Each page's header and
 * footer give their way back to the root in data-root ("" on the home page,
 * "../" one folder down), and it is put in front of every href. So
 * "#pricing" becomes "#pricing" on the home page and "../#pricing" on
 * /learn/.
 *
 * Only link pages that exist. A footer column with no links is left out.
 * Load this before site-header.js on every page.
 */
window.CA_SITE_LINKS = {
  // Menu drop-down, top to bottom. loggedOut: only shown when logged out;
  // a logged-in user gets the My account group (below) in their place.
  // loggedIn: only shown when logged in. (Suggestions shows to everyone:
  // the page itself sends logged-out visitors to /login/.)
  // Home ("./", the root) comes first here.
  menu: [
    { label: "Home", href: "./" },
    { label: "Our process", href: "#our-process" },
    { label: "How it works", href: "#how-it-works" },
    { label: "Why us", href: "#why-us" },
    { label: "Pricing", href: "#pricing" },
    { label: "FAQ", href: "#faq" },
    { label: "Learn", href: "learn/" },
    { label: "How we rate", href: "how-we-rate/" },
    { label: "Sign up", href: "signup/", loggedOut: true },
    { label: "Log in", href: "login/", loggedOut: true },
    { label: "Contact Us", href: "contact/" },
    { label: "Reviews", href: "reviews/" },
    { label: "Suggestions", href: "suggestions/" },
    { label: "Glossary", href: "learn/glossary/" }
  ],

  // The menu's My account group when logged in (site-header.js). An entry
  // with a tier shows only to members on that tier or higher; one marked
  // admin only to admins.
  dashboards: [
    { label: "Dashboard", href: "dashboard/" },
    { label: "Reports", href: "reports/" },
    { label: "Suggestions", href: "suggestions/" },
    { label: "Bespoke reports", href: "dashboard/enterprise/", tier: "enterprise" },
    { label: "Settings", href: "account/" },
    // Admins only (publicMetadata.role "admin"). Hiding it is for display;
    // the admin pages and their API check the role on the server.
    { label: "Admin", href: "admin/reviews/", admin: true }
  ],

  footer: {
    tagline: "In-depth cryptocurrency fundamental analysis, explained simply.",
    columns: [
      {
        title: "Product",
        links: [
          { label: "Our process", href: "#our-process" },
          { label: "How it works", href: "#how-it-works" },
          { label: "Why us", href: "#why-us" },
          { label: "Pricing", href: "#pricing" }
        ]
      },
      {
        title: "Resources",
        links: [
          { label: "Learn", href: "learn/" },
          { label: "How we rate", href: "how-we-rate/" },
          { label: "FAQ", href: "#faq" },
          { label: "Glossary", href: "learn/glossary/" }
        ]
      },
      // Add About here once that page exists.
      {
        title: "Company",
        links: [
          { label: "Contact Us", href: "contact/" },
          { label: "Reviews", href: "reviews/" },
          { label: "Suggestions", href: "suggestions/" }
        ]
      },
      {
        title: "Legal",
        links: [
          { label: "Terms", href: "terms/" },
          { label: "Privacy", href: "privacy/" },
          { label: "Disclaimer", href: "disclaimer/" },
          { label: "Holdings", href: "holdings/" }
        ],
        note: "Research only. Not financial advice."
      }
    ],
    copyright: "© 2026 Canary Alpha Research LLC. All rights reserved."
  }
};
