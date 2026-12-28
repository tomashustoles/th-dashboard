// Dashboard settings. Edit here, or override with Netlify environment variables
// (NEWS_FEEDS, MARKETS, CLOCKS take JSON in the same shape as below).

const fromEnv = (name, fallback) => {
  try { return process.env[name] ? JSON.parse(process.env[name]) : fallback; }
  catch { return fallback; }
};

export const CONFIG = {
  // Exactly two news cards are shown. Any RSS or Atom feed works.
  // The second one shares its place with Reminders, and skips headlines the first one has.
  news: fromEnv("NEWS_FEEDS", [
    { name: "The Guardian", url: "https://www.theguardian.com/international/rss" },
    { name: "The New York Times", url: "https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml" },
    // Other ready-made options:
    // { name: "BBC News", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    // { name: "Hacker News", url: "https://hnrss.org/frontpage" },
    // { name: "ČT24", url: "https://ct24.ceskatelevize.cz/rss/hlavni-zpravy" },
  ]),

  // Exactly two market cards are shown.
  // kind "coinbase": any Coinbase product, e.g. ETH-USD.
  // kind "yahoo": any Yahoo Finance symbol, e.g. ^GSPC, ^IXIC, AAPL, EURUSD=X.
  markets: fromEnv("MARKETS", [
    { label: "BTC-USD", kind: "coinbase", product: "BTC-USD", prefix: "$", decimals: 0 },
    { label: "S&P 500", kind: "yahoo", symbol: "^GSPC", stooq: "^spx", prefix: "", decimals: 2 },
  ]),

  // World clocks in the greeting card.
  clocks: fromEnv("CLOCKS", [
    { label: "NYC", tz: "America/New_York" },
    { label: "London", tz: "Europe/London" },
    { label: "Prague", tz: "Europe/Prague" },
    { label: "Dubai", tz: "Asia/Dubai" },
    { label: "Beijing", tz: "Asia/Shanghai" },
    { label: "Tokyo", tz: "Asia/Tokyo" },
  ]),

  newsItems: 6,  // sent per card; the page shows as many as fit

  // Google Analytics 4, loaded directly. Override with GA_MEASUREMENT_ID; "off" turns it off.
  ga: process.env.GA_MEASUREMENT_ID || "G-HZKTM07KCE",

  // Google Tag Manager container, off by default. Set GTM_ID (e.g. GTM-56W6NSKC) to load it,
  // but then don't also put a GA4 tag for the same ID in the container, or visits count twice.
  gtm: process.env.GTM_ID || "",
};
