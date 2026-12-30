# AhoyBoard

Live at **[ahoyboard.com](https://ahoyboard.com)**. The Netlify address [ahoyboard.netlify.app](https://ahoyboard.netlify.app) works too.

![Dashboard, dark theme](preview-dark.png)

A bento dashboard for a 2007 iMac, in the TH Design System v1.2. It shows the greeting with the time and date, world clocks, BTC-USD, the S&P 500, a calendar with year progress, the weather with advice and a 21-hour chart, an inspiration image and two news feeds.

Anyone who opens it sees the public dashboard. Signing in with Google lets you choose what **Inspiration** shows and connect **Reminders** from Google Tasks, which takes the place of the second news feed.

## How it works

```
iMac browser ──(one JSON request every 5 min)──▶ Netlify function /api/dashboard
                                                   ├─ Open-Meteo (weather, no key)
                                                   ├─ Coinbase (BTC; latest price from CoinGecko if it fails)
                                                   ├─ Yahoo Finance (S&P 500; latest price from Stooq if it fails)
                                                   ├─ RSS feeds (news)
                                                   ├─ Unsplash (one photo per topic per day)
                                                   └─ signed in: Google Tasks, Google Drive
```

All the fetching happens on Netlify. The iMac loads three static files and one JSON file from the same site. It needs no API keys, no CORS and no third-party scripts. The daily photo comes straight from Unsplash, as its rules require.

- **Page:** plain ES5 JavaScript (no `fetch`, no arrow functions) and CSS without grid. Colours, fonts and shapes are CSS variables; for browsers that don't know those, `theme.js` fills them in. The Default theme uses the system Helvetica Neue. It should run in Safari 5.1 and later.
- **Layout:** 12 columns with 16 px gutters, stretched to the full width of the screen. Text is sized for a 1680 × 1050 panel and grows or shrinks a little with the screen.
- **Phones:** below 700 px the same cards stack in one column.
- **Location:** taken from the iMac's IP address by Netlify, so the browser never asks for permission.
- **Time:** taken from the server, so a wrong clock on the old Mac doesn't matter.
- **Updates:** the page checks for a new deploy every 5 minutes and reloads itself, so the iMac never needs a manual refresh.
- **Light and dark:** Auto switches to dark between sunset and sunrise. Click the switch in the top-right corner or press `T` to cycle Auto, Light and Dark.
- **Themes:** the button with three shapes next to it opens the twelve themes: Default, Brut (solid shapes), Brut Pop (the same, one bright colour per card), Echo (contour lines), Skyline (blue, the cards are the roofs of skyscrapers), Vermilion (red, guides and leader lines), Carbon (the same in black and white), Bauhaus (bold geometric type, primary colours, flat shapes), Japan (Mincho type, the weather written on a red sun), NYC Metro (black subway signs in Helvetica, route lines), Terminal (green monospace, pixels) and Braun (off-white, one orange accent, dial scales), each with a light and a dark version and its own weather icons and graphs. Theme and mode are separate settings.

## Deploy on Netlify

1. In Netlify, choose **Add new site > Import an existing project** and pick this repository.
2. Leave the build command empty. `netlify.toml` already sets the publish folder (`public`) and the functions folder.
3. Open the site on the iMac, switch the browser to full screen, and leave it running.

To try it locally, run `npx netlify-cli dev`.

## Domain (ahoyboard.com)

1. In Netlify: **Domain management → Add a domain**, enter `ahoyboard.com`. Netlify offers to add `www.ahoyboard.com` too; accept, and keep `ahoyboard.com` as the primary domain.
2. Point the domain at Netlify, one of two ways:
   - **Netlify DNS (simplest):** in Netlify, choose to use Netlify DNS, then at your registrar replace the nameservers with the four Netlify shows.
   - **Keep your registrar's DNS:** add an `A` record for `@` → `75.2.60.5`, and a `CNAME` record for `www` → `ahoyboard.netlify.app`. Delete any other `A`/`AAAA` records for `@` and `www`, such as a registrar's parking page.
3. Wait for DNS (minutes to a few hours). Netlify then sets up HTTPS on its own (**Domain management → HTTPS**).

Nothing in the code needs the domain: sign-in, pairing and the pages all use whatever address they're opened on. Sign-in is per address, though, so sign in again on ahoyboard.com.

## Page options

Add these to the URL once. The iMac remembers them.

| Option | Effect |
|---|---|
| `?lat=52.52&lon=13.40&place=Berlin` | Fixed location instead of the IP location |
| `?geo=browser` | Ask the browser for its location |
| `?theme=dark` | Start in `auto`, `light` or `dark` |
| `?style=echo` | Start with a theme (its `id` in `public/themes.js`) |
| `?units=f` | Fahrenheit and mph |
| `?scale=1` | Fixed text size instead of following the screen |
| `?reset=1` | Forget the saved options |

## Themes

All themes live in `public/themes.js`. To add one, add an entry to `AHOY_THEMES`: a name, the light and dark colours, whatever differs from the default type and shape, a graph style and, if you like, its own weather icons. The comment at the top of the file lists every field. The picker, its live previews, the fonts and the tests pick it up from there; nothing else needs to change.

- `public/theme.js` turns the active theme into CSS variables in the page head, before anything is drawn, so the saved theme never flashes in late.
- `public/charts.js` draws the graphs in three styles: `line`, `blocks` and `contour`.
- `public/walls.js` draws the buildings below the cards in Skyline, whose cards are the roofs. Any theme gets them by setting `wallTop`, `wallSide` and `wallFront`.
- `public/style.css` has no colours of its own and no rules for a particular theme.
- Fonts are in `public/fonts` with their licences (`LICENSES.txt`). They load only for the active theme and the previews on screen.

`npm run lint` checks the code. `npm test` checks that every theme is complete, that its text meets WCAG AA contrast in both modes, and that the page still runs in old browsers.

## Customize

Signed-in people choose **Customize** in the top bar to hide, replace and swap tiles. Drag a tile by its handle, or use the arrow keys on the handle and the menu next to it. On phones it is a list. Nothing is saved before **Done**.

| Tiles | Swap | Hide |
|---|---|---|
| Greeting | no | no |
| Weather | no | yes |
| The two markets | with each other | yes |
| Calendar, Inspiration, the first news card, Reminders | with each other | yes |

- The tiles that are left share their row evenly, and the rows that are left share the height. Phones keep their own order until someone changes the bottom row.
- The layout is saved with the account as tile ids, order and visibility: `{ v, markets, bottom, hidden }`. Paired devices show it after their next update, within 5 minutes, and can't change it. `lib/layout.mjs` checks it on every read and write; anything invalid or unknown gives the default.
- **To add a tile** to the bottom row, add its id in `lib/layout.mjs`, `public/layout.js` and `CARD` and `tileName` in `public/app.js`. It starts out under Hidden tiles for everyone who has a saved layout.
- The page asks `/api/layout` before it shows its tiles, so nothing moves while loading. Browsers that are signed out show the default right away.

## Simple view

The button right of the themes button shows the first two cards, simplified and filling the screen: the greeting card is down to the day and the time, the weather card to its picture, the temperature and a few words. The two prices with their change today (BTC-USD: the last 24 hours) are small in the corners. The three buttons fade out after 3 seconds and come back when the mouse moves or the screen is tapped. Click the button again or press `Esc` for the full view.

- **Arrow keys:** left and right change the theme, up and down switch between light and dark. Clicking or tapping that edge of the screen does the same, and so do swipes on a phone or tablet: left for the next theme, right for the one before, up or down for light and dark. The mode button also has Auto.
- **The full view** has the same keys, swipes and edges (there: the margin around the cards). Where the page scrolls, up and down scroll it, and switch between light and dark only when it already rests at its top or end; the edges are off there. On a graph, left and right move along the graph.
- **Settings → Simple view → Show prices** hides the prices. Signed-out visitors have Settings too, with only this switch.
- Both choices are saved with the account (`simple: { on, prices, at }`, see `lib/simple.mjs`), or in the browser when signed out. The layout from Customize is separate and never changes.
- Paired devices follow the account, within 5 minutes. Switching on a paired device changes only that device, until someone next switches on the account.
- **The posters** are in `public/posters.js`: ten ways to draw the time, all as SVG. A theme names its own with `poster` in its look (`public/themes.js`), for example `lines` for Echo or `dial` for Braun. It uses the colours of the greeting card; `heroArt1` to `heroArt3` are for other inks. The day is in the one colour that stands out (`heroDay`), or on a route bullet (`simpleMarks`); the colon is as the digits. `simpleFont` changes the words, and `big` gives a theme its own weather drawings for this view.
- **The grid** is in `layout()` in `public/simple.js`: the temperature is as high as the two lines of the date, and the time and the weather words stand on one line. It measures letters and drawings by their ink, not by their boxes.
- **Movement** is in `public/simple.js`. Only the figures that change move, another theme or light and dark blend in, and nothing runs in between. A poster is made of pieces (one per digit), so one digit can move alone. With "reduce motion" on, everything changes at once. Browsers without CSS variables blend no themes, but the figures still move.
- The dashboard stays loaded, hidden, below it. `public/simple.js` puts everything on the screen and sizes it, side by side or, on upright screens, below each other. After 15 minutes without an update it says so above the BTC-USD price.

## Graphs

Point at a graph, tap it or drag sideways across it, or Tab to it and use the arrow keys: a tooltip shows the values of the nearest point. Esc or a tap outside closes it. `public/chart-hover.js` does this for every graph, `public/charts.js` says where the points are.

Each market tile has two ranges, chosen next to its name:

| Range | Points | Starts at (dotted line) |
|---|---|---|
| `24H` (BTC) | every 15 minutes | the price 24 hours ago |
| `1D` (S&P 500) | every 5 minutes of the latest session | the close before it |
| `12M` (default) | one close a day, and the latest price | the close on the same date last year, or the last trading day before it |

- High and Low are the real ones of the range, from every day or interval. Missing prices are left out, never filled in.
- The daily history is asked for once a day and kept in Netlify Blobs (`markets`). The latest price is at most a minute old when the page asks, every 5 minutes.
- If a source fails, the last good line stays for up to an hour with the backup's latest price. After that the tile shows the price and "Couldn't load".
- The choice is saved with the account, or in the browser when signed out. Paired devices show the account's choice, without a switch or tooltips.

## Swap news, markets or clocks

Edit `lib/config.mjs`, or set the Netlify environment variable `NEWS_FEEDS`, `MARKETS` or `CLOCKS` to JSON in the same shape. Example:

```
NEWS_FEEDS=[{"name":"BBC News","url":"https://feeds.bbci.co.uk/news/world/rss.xml"},{"name":"Hacker News","url":"https://hnrss.org/frontpage"}]
```

The page has two news cards and two market cards. Any RSS or Atom feed works.

The second card shares its place with Reminders. It skips headlines the first card already shows, and keeps its last headlines when a feed doesn't answer.

## Inspiration

Signed-in people choose the source under **Settings** in the top bar. Everyone else sees Photos.

| Source | What it shows | Changes |
|---|---|---|
| Photos | A photo from Unsplash: Mix, Nature, Architecture, Travel, Minimal, or Black & white | Daily |
| Design | The site owner's collection, the same for everyone: the images in `public/inspiration` | Every 10 minutes, or click for the next one |
| My folder | The images in one of your own Google Drive folders | Every 10 minutes, or click for the next one |

When a source fails, the next one steps in: My folder → Design → Photos → the last photo → the photos in `public/fallback`. The saved choice never changes. After a temporary Google error the last content stays for up to an hour. A small Connect link shows only when access is missing, never on paired devices. The sources are in `lib/inspiration`; `index.mjs` explains how to add one.

### Photos (Unsplash)

Create an app at [unsplash.com/developers](https://unsplash.com/developers) and set `UNSPLASH_ACCESS_KEY` in Netlify. The free demo limit (50 requests an hour) is plenty: the site asks for each topic once a day, however many people visit.

### Design

It works without any setup: the images are in `public/inspiration` and listed in `lib/inspiration/originals.mjs`. To manage the collection in Google Drive instead, follow the steps below. As soon as that folder has images, they replace the ones above and change once a day, with no repeats until all were shown.

The site reads the folder with a service account, so nobody's sign-in is involved, and visitors only get resized copies.

1. In the [Google Cloud console](https://console.cloud.google.com/iam-admin/serviceaccounts), create a service account (no roles needed). Under **Keys**, add a JSON key.
2. Put the images in one Google Drive folder and share it, as **Viewer**, with the service account's email address.
3. In Netlify, set `GOOGLE_SERVICE_ACCOUNT` to the contents of the JSON file (or the same in base64), and `DESIGN_FOLDER_ID` to the last part of the folder's address. Redeploy.

New and removed images are picked up every 15 minutes. For a credit, write `Title | Author | https://source` in the file's Description in Drive; each part is optional. While the folder is empty, the images in `public/inspiration` are shown.

## Google sign-in (optional)

Without these settings the dashboard simply has no sign-in.

1. Go to [console.cloud.google.com](https://console.cloud.google.com), create a project, and enable the **Google Tasks API** and the **Google Drive API**.
2. **OAuth consent screen:** choose External, fill in the app name and your email, and add the scopes `tasks.readonly` and `drive.readonly`.
3. **Credentials > Create credentials > OAuth client ID:** type Web application. Under Authorized redirect URIs add `https://ahoyboard.com/api/auth/callback`, and `https://ahoyboard.netlify.app/api/auth/callback` for the Netlify address. On the **Branding** page, add `ahoyboard.com` under Authorized domains.
4. In Netlify, under **Site configuration > Environment variables**, set:
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from step 3
   - `SESSION_SECRET`: a long random string. It encrypts the stored Google tokens and private content; changing it disconnects Drive and Tasks for everyone.
5. Redeploy.

**Permissions.** Signing in asks for name and email only. Drive and Tasks are each asked for when someone connects them, and each has its own token. Disconnect deletes that token and the stored content.

**Who can sign in.** While the app is in Testing on the consent screen, only the Google accounts you add as test users can sign in (up to 100), and Google ends their Drive and Tasks access after 7 days, so they have to reconnect. Choosing **Publish app** removes the 7-day limit. People then see a "Google hasn't verified this app" warning they can click through, still up to 100 users. Removing the warning needs Google's verification, which for Drive access includes a paid security review.

**Old browsers and pairing.** Google may refuse to sign in from a very old browser. In that case sign in on your phone or laptop, choose **Pair a device** in the top-right corner, then open `/pair` on the iMac and type the 6-character code. The code works once, for 10 minutes, and the iMac stays signed in until you choose Sign out there or **Sign out all devices**. A paired device shows your content but can't change your settings. Devices paired before December 2026 have to be paired again for that.

Sessions and encrypted refresh tokens are kept in Netlify Blobs; the browser only holds a random session id.

## Google Analytics

The page loads Google Analytics 4 with the Measurement ID `G-HZKTM07KCE` (in `lib/config.mjs`; override with the `GA_MEASUREMENT_ID` environment variable, or set it to `off`).

- **Asks first.** Each browser is asked once, with "Allow" or "No thanks", before Analytics may use cookies. Until then, and after "No thanks", visits are sent without cookies; for a site this small Google shows little or nothing for those. Set `GA_COOKIES=on` to skip the question and always use cookies.
- **No location or names.** Once the page has saved its `?options` on the machine, it removes them from the address bar, so a fixed location never reaches Google. Signed-in visits are marked only as `signed_in: yes`.
- **Loads last.** The analytics script loads after the dashboard has drawn, so it can't slow the page down or break it on old browsers.
- **Tag Manager.** Off by default. Set `GTM_ID` to load a container too, but don't add a GA4 tag for the same ID inside it, or every visit counts twice.

## Other environment variables (optional)

- `DEFAULT_LAT`, `DEFAULT_LON`, `DEFAULT_PLACE`: a fixed home location for every device
- `UNITS=f`: Fahrenheit everywhere

## Old Macs and HTTPS

The 2007 iMac can run at most OS X 10.11 El Capitan. Safari on older macOS may not trust current HTTPS certificates. If the page shows a certificate warning or stays on "Loading", install Firefox ESR on the iMac. Firefox brings its own up-to-date certificate list (version 78 ESR is the last that supports 10.9 to 10.11).

Netlify gives ahoyboard.com a Let's Encrypt certificate, which older Safari is the most likely to distrust. If the iMac fails on ahoyboard.com, try ahoyboard.netlify.app, which keeps working alongside it, or install Firefox ESR.
