# AhoyBoard

Live at **[ahoyboard.netlify.app](https://ahoyboard.netlify.app)**.

![Dashboard, dark theme](preview-dark.png)

A bento dashboard for a 2007 iMac, in the TH Design System v1.2. It shows the greeting with the time and date, world clocks, BTC-USD, the S&P 500, a calendar with year progress, the weather with advice and a 21-hour chart, an inspiration image and two news feeds.

Anyone who opens it sees the public dashboard. Signing in with Google adds your own cards: **Reminders** from Google Tasks (in place of the second news feed), and **Inspiration** from a Google Drive folder called `Inspiration`.

## How it works

```
iMac browser ──(one JSON request every 5 min)──▶ Netlify function /api/dashboard
                                                   ├─ Open-Meteo (weather, no key)
                                                   ├─ Coinbase → CoinGecko (BTC)
                                                   ├─ Yahoo Finance → Stooq (S&P 500)
                                                   ├─ RSS feeds (news)
                                                   └─ signed in: Google Tasks, Google Drive
```

All the fetching happens on Netlify. The iMac loads three static files and one JSON file from the same site. It needs no API keys, no CORS and no third-party scripts.

- **Page:** plain ES5 JavaScript (no `fetch`, no arrow functions) and CSS without grid, flexbox or custom properties. Fonts are the system Helvetica Neue. It should run in Safari 5.1 and later.
- **Layout:** 12 columns with 16 px gutters, stretched to the full width of the screen. Text is sized for a 1680 × 1050 panel and grows or shrinks a little with the screen.
- **Location:** taken from the iMac's IP address by Netlify, so the browser never asks for permission.
- **Time:** taken from the server, so a wrong clock on the old Mac doesn't matter.
- **Updates:** the page checks for a new deploy every 5 minutes and reloads itself, so the iMac never needs a manual refresh.
- **Theme:** Auto switches to dark between sunset and sunrise. Click the switch in the top-right corner or press `T` to cycle Auto, Light and Dark.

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
| `?scale=1` | Fixed text size instead of following the screen |
| `?reset=1` | Forget the saved options |

## Swap news, markets or clocks

Edit `lib/config.mjs`, or set the Netlify environment variable `NEWS_FEEDS`, `MARKETS` or `CLOCKS` to JSON in the same shape. Example:

```
NEWS_FEEDS=[{"name":"BBC News","url":"https://feeds.bbci.co.uk/news/world/rss.xml"},{"name":"Hacker News","url":"https://hnrss.org/frontpage"}]
```

The page has two news cards and two market cards. Any RSS or Atom feed works.

## Inspiration

Signed out, the card shows 86 graphical images picked from the TH Inspiration board, all saved from X (`public/inspiration`). The image fills the whole card. A new one appears every 10 minutes, and every image shows once before any repeats. Click the card for the next one.

Signed in, it shows the images in your Google Drive folder called `Inspiration`. While that folder is empty or missing, it shows the public images instead. Drive makes the thumbnails, so HEIC and WebP files work in old browsers too.

## Google sign-in (optional)

Without these settings the dashboard simply has no sign-in.

1. Go to [console.cloud.google.com](https://console.cloud.google.com), create a project, and enable the **Google Tasks API** and the **Google Drive API**.
2. **OAuth consent screen:** choose External, fill in the app name and your email, and add the scopes `tasks.readonly` and `drive.readonly`.
3. **Credentials > Create credentials > OAuth client ID:** type Web application. Under Authorized redirect URIs add `https://ahoyboard.netlify.app/api/auth/callback`.
4. In Netlify, under **Site configuration > Environment variables**, set:
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from step 3
   - `SESSION_SECRET`: a long random string. It encrypts the stored Google tokens; changing it signs everyone out.
5. Redeploy.

**Who can sign in.** While the app is in Testing on the consent screen, only the Google accounts you add as test users can sign in (up to 100), and Google ends their sign-in after 7 days. Choosing **Publish app** removes the 7-day limit. People then see a "Google hasn't verified this app" warning they can click through, still up to 100 users. Removing the warning needs Google's verification, which for Drive access includes a paid security review.

**Old browsers and pairing.** Google may refuse to sign in from a very old browser. In that case sign in on your phone or laptop, choose **Pair a device** in the top-right corner, then open `/pair` on the iMac and type the 6-character code. The code works once, for 10 minutes, and the iMac stays signed in until you choose Sign out there or **Sign out all devices**.

Sessions and encrypted refresh tokens are kept in Netlify Blobs; the browser only holds a random session id.

## Google Analytics (optional)

The page loads the Google Tag Manager container `GTM-56W6NSKC` (in `lib/config.mjs`; override with the `GTM_ID` environment variable, or set it to `off`). Add the Google Analytics tag inside that container: in Tag Manager, **Tags → New → Google tag**, enter your GA4 Measurement ID (`G-…`), trigger **Initialization – All Pages**, then **Submit → Publish**.

Without Tag Manager, set `GA_MEASUREMENT_ID` in Netlify to the GA4 ID instead and redeploy.

- **Cookieless by default.** Analytics runs in Google's Consent Mode with storage denied: it counts visits without cookies, and Google estimates part of the numbers. To use cookies, set `GA_COOKIES=on`, but in the EU that normally needs a consent banner first.
- **No location or names.** Once the page has saved its `?options` on the machine, it removes them from the address bar, so a fixed location never reaches Google. Signed-in visits are marked only as `signed_in: yes`.
- **Loads last.** The analytics script loads after the dashboard has drawn, so it can't slow the page down or break it on old browsers.

## Other environment variables (optional)

- `DEFAULT_LAT`, `DEFAULT_LON`, `DEFAULT_PLACE`: a fixed home location for every device
- `UNITS=f`: Fahrenheit everywhere

## Old Macs and HTTPS

The 2007 iMac can run at most OS X 10.11 El Capitan. Safari on older macOS may not trust current HTTPS certificates. If the page shows a certificate warning or stays on "Loading", install Firefox ESR on the iMac. Firefox brings its own up-to-date certificate list (version 78 ESR is the last that supports 10.9 to 10.11).
