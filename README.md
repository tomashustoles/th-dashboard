# th-dashboard

![Dashboard, dark theme](preview-dark.png)

A bento dashboard for a 2007 iMac, in the TH Design System v1.2. It shows the greeting with the time and date, world clocks, BTC-USD, the S&P 500, a calendar with year progress, the weather with advice and a 21-hour chart, Google Tasks reminders, and two news feeds.

## How it works

```
iMac browser ──(one JSON request every 5 min)──▶ Netlify function /api/dashboard
                                                   ├─ Open-Meteo (weather, no key)
                                                   ├─ Coinbase → CoinGecko (BTC)
                                                   ├─ Yahoo Finance → Stooq (S&P 500)
                                                   ├─ RSS feeds (news)
                                                   └─ Google Apps Script (Google Tasks)
```

All the fetching happens on Netlify. The iMac loads three static files and one JSON file from the same site. It needs no API keys, no CORS and no third-party scripts.

- **Page:** plain ES5 JavaScript (no `fetch`, no arrow functions) and CSS without grid, flexbox or custom properties. Fonts are the system Helvetica Neue. It should run in Safari 5.1 and later.
- **Canvas:** a fixed 1680 × 1050 layout (the 20" iMac panel, 12 columns of 120 px) scaled to fit any screen.
- **Location:** taken from the iMac's IP address by Netlify, so the browser never asks for permission.
- **Time:** taken from the server, so a wrong clock on the old Mac doesn't matter.
- **Theme:** Auto switches to dark between sunset and sunrise. Click the button in the greeting card or press `T` to cycle Auto, Light and Dark.

## Deploy on Netlify

1. In Netlify, choose **Add new site > Import an existing project** and pick this repository.
2. Leave the build command empty. `netlify.toml` already sets the publish folder (`public`) and the functions folder.
3. Open the site on the iMac, switch the browser to full screen, and leave it running.

To try it locally, run `npx netlify-cli dev`.

## Page options

Add these to the URL once. The iMac remembers them.

| Option | Effect |
|---|---|
| `?lat=52.52&lon=13.40&place=Berlin` | Fixed location instead of the IP location |
| `?geo=browser` | Ask the browser for its location |
| `?theme=dark` | Start in `auto`, `light` or `dark` |
| `?units=f` | Fahrenheit and mph |
| `?scale=1` | Turn off fit-to-screen |
| `?reset=1` | Forget the saved options |

## Swap news, markets or clocks

Edit `lib/config.mjs`, or set the Netlify environment variable `NEWS_FEEDS`, `MARKETS` or `CLOCKS` to JSON in the same shape. Example:

```
NEWS_FEEDS=[{"name":"BBC News","url":"https://feeds.bbci.co.uk/news/world/rss.xml"},{"name":"Hacker News","url":"https://hnrss.org/frontpage"}]
```

The page has two news cards and two market cards. Any RSS or Atom feed works.

## Reminders (Google Tasks)

Google Reminders moved into Google Tasks in 2023. `google-tasks/Code.gs` is a short Google Apps Script that runs under your own Google account and returns your open tasks. Setup steps are at the top of that file. When it's deployed, set these in Netlify:

- `TASKS_URL`: the web app URL that ends in `/exec`
- `TASKS_KEY`: the secret key from the script

Until they are set, the Reminders card shows how to connect.

## Other environment variables (optional)

- `DEFAULT_LAT`, `DEFAULT_LON`, `DEFAULT_PLACE`: a fixed home location for every device
- `UNITS=f`: Fahrenheit everywhere

## Old Macs and HTTPS

The 2007 iMac can run at most OS X 10.11 El Capitan. Safari on older macOS may not trust current HTTPS certificates. If the page shows a certificate warning or stays on "Loading", install Firefox ESR on the iMac. Firefox brings its own up-to-date certificate list (version 78 ESR is the last that supports 10.9 to 10.11).
