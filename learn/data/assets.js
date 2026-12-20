/*
 * TODO: replace sample content.
 *
 * Asset pages' education content, keyed by asset id (the ids in
 * dashboard/dashboard-data.js).
 *
 *   teaser     the first line of the case for, shown in the locked preview
 *              to anyone below Pro
 *   takeaways  3 plain-English bullets for the Key takeaways box at the top
 *              of the asset page (everyone sees these). Bitcoin's and
 *              Ethereum's come from their reports (2026-12-20): facts that
 *              hold from month to month, never "this month" claims (the old
 *              lines about big investors and exchanges came from no source;
 *              chart review, 2026-12-20).
 *
 * The case for and against itself (bull, bear and risks, 2–3 bullets each)
 * is Pro content and is NOT in this public file (moved 2026-12-11, SEC-033,
 * security review 2026-11-23): it lives in api/_lib/learn-pro.js and
 * api/learn/pro.js sends it to Pro and Enterprise members only. Write a new
 * asset's case THERE, and its first line here as "teaser".
 *   video      the asset's explainer video id (learn/data/videos.js), if any
 *   reading    2–3 reading-list ids (learn/data/reading.js)
 *
 * Always balanced: as much space for the case against as for the case for.
 * Describe the evidence; never say an asset is a good investment or tell
 * anyone to buy or sell. Every asset after Ethereum is FICTIONAL sample data.
 */
window.CA_LEARN_ASSETS = {
  btc: {
    teaser: "The longest track record in crypto, with a network that has run since 2009.",
    takeaways: [
      "Bitcoin is the largest cryptocurrency, with a supply capped at 21 million coins.",
      "No company runs it, and its rules change only when the network's users adopt an upgrade.",
      "Its price swings widely: it has fallen by more than half from a peak more than once."
    ],
    video: "bitcoin-explained",
    reading: ["r2", "r3", "r9"]
  },
  eth: {
    teaser: "The largest platform for crypto apps, stablecoins and tokenized assets.",
    takeaways: [
      "Ethereum runs programs called smart contracts, which power many crypto apps and stablecoins.",
      "It has no maximum supply: new ETH pays the stakers who secure it, and part of every fee is burned.",
      "Its rules have been changed by upgrades many times, which lets it adapt but means they can change again."
    ],
    video: "ethereum-explained",
    reading: ["r4", "r5", "r3"]
  },

  /* ---- Fictional sample tokens (Pro dashboard) ------------------------- */
  kestrel: {
    teaser: "Steady developer activity in the sample data.",
    takeaways: [
      "Kestrel Chain is a fictional token with our highest sample score.",
      "Large holders moved coins off exchanges this month.",
      "Its score rose since the last report."
    ],
    reading: ["r1", "r10"]
  },
  norvane: {
    teaser: "Solid fundamentals in the sample report.",
    takeaways: [
      "Norvane is a fictional token in our Conditional Hold band.",
      "Large holders moved coins onto exchanges this month.",
      "Its score slipped slightly since the last report."
    ],
    reading: ["r8", "r10"]
  },
  halvard: {
    teaser: "Strong on-chain activity in the sample data.",
    takeaways: [
      "Halvard is a fictional token with a strong sample score.",
      "Large holders moved coins off exchanges this month.",
      "Its score rose since the last report."
    ],
    reading: ["r8", "r10"]
  },
  tessaro: {
    teaser: "Improving tokenomics in the latest sample report.",
    takeaways: [
      "Tessaro is a fictional token in our Conditional Hold band.",
      "Large holders moved coins off exchanges this month.",
      "Its score rose since the last report."
    ],
    reading: ["r1", "r10"]
  },
  vantis: {
    teaser: "An established product in the sample data.",
    takeaways: [
      "Vantis is a fictional token in our Conditional Hold band.",
      "Large holders moved coins onto exchanges this month.",
      "Its score fell since the last report."
    ],
    reading: ["r7", "r10"]
  },
  calder: {
    teaser: "Some recovery in the latest sample score.",
    takeaways: [
      "Calder is a fictional token on our Watch List.",
      "Large holders moved coins onto exchanges this month.",
      "Its score rose a little since the last report."
    ],
    reading: ["r7", "r10"]
  },
  meridel: {
    teaser: "Reasonable market structure in the sample data.",
    takeaways: [
      "Meridel is a fictional token in our Conditional Hold band.",
      "Large holders moved coins onto exchanges this month.",
      "Its score fell since the last report."
    ],
    reading: ["r8", "r10"]
  },
  quillon: {
    teaser: "Strong interest from traders in the sample data.",
    takeaways: [
      "Quillon is a fictional token on our Watch List.",
      "Trading is unusually busy for its size.",
      "Large holders moved coins onto exchanges this month."
    ],
    reading: ["r8", "r7"]
  },
  orrisa: {
    teaser: "Still listed on major exchanges in the sample data.",
    takeaways: [
      "Orrisa is a fictional token in our Avoid band.",
      "Its score fell sharply since the last report.",
      "Our sample screening raised several red flags."
    ],
    reading: ["r7", "r6"]
  },
  lumora: {
    teaser: "A small, loyal community in the sample data.",
    takeaways: [
      "Lumora is a fictional token with our lowest sample score.",
      "Its score fell since the last report.",
      "The team has been quiet for months in the sample data."
    ],
    reading: ["r7", "r6"]
  }
};
