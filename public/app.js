/* Dashboard client. Plain ES5 on purpose: runs in Safari 5.1+ on an iMac from 2007.
   One XMLHttpRequest to /api/dashboard every 5 minutes, a clock tick every second.

   URL options (remembered on this machine):
     ?lat=50.08&lon=14.42&place=Prague   fixed location
     ?geo=browser                        ask the browser for location instead of IP
     ?theme=auto|light|dark              light or dark (the button cycles it too)
     ?style=block                        a theme from themes.js (or pick one behind the palette button)
     ?units=f                            Fahrenheit
     ?scale=1                            fixed text size (default follows the screen)
     ?reset=1                            forget all saved options */
(function () {
  'use strict';

  var W = 1680, H = 1050;
  var REFRESH = 5 * 60 * 1000;
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function nth(d) { return d + (d > 10 && d < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][d % 10] || 'th'); }   // 1st, 2nd, 3rd, 11th

  var data = null;
  var skew = 0;                                   // server clock minus this clock, in ms
  var offset = -new Date().getTimezoneOffset();   // location UTC offset in minutes
  var lastOk = 0;
  var lastMinute = -1, lastDay = -1;
  var deploy = null;                              // first deploy id seen; a new one means reload

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function store(k, v) {
    try {
      if (v === undefined) return window.localStorage.getItem('dash.' + k);
      if (v === null) window.localStorage.removeItem('dash.' + k); else window.localStorage.setItem('dash.' + k, v);
    } catch (e) {}
    return null;
  }
  function query() {
    var out = {}, s = window.location.search.replace(/^\?/, '').split('&');
    for (var i = 0; i < s.length; i++) {
      if (!s[i]) continue;
      var p = s[i].split('=');
      out[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' '));
    }
    return out;
  }
  var Format = window.AhoyFormat, Hover = window.AhoyHover;   // numbers and dates, and pointing at the graphs, from chart-hover.js
  var fmt = Format.num;
  // "Now" at the dashboard's location. Read it with getUTC* methods only.
  function now() { return new Date(new Date().getTime() + skew + offset * 60000); }
  function deg(t) { return (t < 0 ? '\u2212' + (-t) : '' + t) + '\u00b0'; }
  function hm(d) { return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
  function ago(min) {
    if (min == null) return '';
    if (min < 60) return min + ' min ago';
    if (min < 48 * 60) return Math.round(min / 60) + ' h ago';
    return Math.round(min / 1440) + ' days ago';
  }

  // ---------- options ----------
  var q = query();
  var OPTIONS = ['lat', 'lon', 'place', 'geo', 'theme', 'style', 'units', 'scale'];
  if (q.reset) { var ks = OPTIONS.concat('ranges', 'simple', 'simplePrices', 'simpleAccount', 'simpleHere'); for (var r = 0; r < ks.length; r++) store(ks[r], null); }
  var opts = {};
  (function () {
    var ks = OPTIONS;
    for (var i = 0; i < ks.length; i++) {
      if (q[ks[i]] !== undefined) store(ks[i], q[ks[i]]);
      opts[ks[i]] = store(ks[i]) || '';
    }
    // The options are saved on this machine now, so take them out of the address bar.
    // Analytics then never sees a location. Kept when the browser can't save them.
    var saved = true;
    for (i = 0; i < ks.length; i++) if (q[ks[i]] !== undefined && store(ks[i]) !== q[ks[i]]) saved = false;
    if (saved && window.location.search && window.history && window.history.replaceState) {
      window.history.replaceState(null, document.title, window.location.pathname);
    }
  })();
  var mode = opts.theme || 'auto';        // light or dark
  var Theme = window.AhoyTheme;           // the look, from theme.js and themes.js
  var Charts = window.AhoyCharts;         // the graphs, from charts.js

  // ---------- layout ----------
  // 12 columns with the theme's gutters and 32 px margins, stretched to the full screen width.
  // Text size follows the screen too (1.0 on a 1680 x 1050 panel), within limits.
  // Phones get the same cards in one column (.phone in style.css), 424 layout pixels wide.
  var M = 32, TOP = 64, PHONE = 700, PHONE_W = 424;
  var CARDS = ['greet', 'mk0', 'mk1', 'weather', 'cal', 'insp', 'news0', 'news1', 'tasks'];
  // Which tiles there are and in what order: layout.js has the rules, customize.js changes them.
  //   base   the default. The market cards mk0 and mk1 are in its order
  //   own    this person's layout, or null for the default
  //   draft  what is on screen while customizing, else null
  var Layout = window.AhoyLayout, base = Layout.BASE, own = null, draft = null, editor = null, STRIP = 24;
  var layoutKnown = false, layoutSaves = 0;       // signed in and the layout is here; how often it was saved from this page
  var CARD = { greet: ['greet'], weather: ['weather'], calendar: ['cal'], inspiration: ['insp'], news: ['news0'], reminders: ['news1', 'tasks'] };
  function tilesNow() { return draft || own || base; }
  function cardsOf(id) {
    var ids = CARD[id] || ['mk' + base.markets.indexOf(id)], out = [];
    for (var i = 0; i < ids.length; i++) out.push($(ids[i]));
    return out;
  }
  // Reminders and the second news card share one place.
  function ownTasks() { return !!(data && data.tasks && !data.tasks.news); }
  function showCards() {
    var l = tilesNow(), all = Layout.all(l), order = isPhone() && l.bottom.join() !== base.bottom.join();
    for (var i = 0; i < all.length; i++) {
      var els = cardsOf(all[i]), off = Layout.isHidden(l, all[i]), at = l.bottom.indexOf(all[i]), n = '';
      // Phones have their own order (style.css) until someone changes the bottom row.
      if (order && at >= 0) n = 5 + at;
      if (isPhone() && all[i] === base.markets[0] && l.markets[0] !== all[i]) n = 4;
      for (var k = 0; k < els.length; k++) {
        // Two cards in one place: the second one is for the person's own tasks.
        var none = off || (els.length > 1 && (k === 1) !== ownTasks()), st = els[k].style;
        st.display = none ? 'none' : 'block';
        st.webkitOrder = st.order = n;
      }
    }
  }
  // What the server says about the layout: { base, saved }, or null when signed out. since: layoutSaves
  // when it was asked, because an answer from before the last save is old news.
  function takeLayout(answer, signed, since) {
    if (since !== undefined && since !== layoutSaves) return false;
    if (signed && !answer) return false;            // couldn't be read: keep what is here
    var was = JSON.stringify([base, own]);
    layoutKnown = !!signed;
    base = answer ? answer.base : Layout.BASE; own = answer ? answer.saved : null;
    store('layout', signed ? JSON.stringify(answer) : 'out');
    return was !== JSON.stringify([base, own]);
  }
  // Before the first tile is shown. A browser that is signed out shows the default right away, as
  // does one that got no answer in 2 seconds and doesn't remember a layout either.
  function firstLayout() {
    var kept = store('layout'), released = false;
    if (kept === 'out') return;
    Theme.cls('holding', true);
    function end() {
      if (released) return;
      released = true; release = null;
      Theme.cls('holding', false);
      redraw();
    }
    release = end;
    setTimeout(function () {
      if (released) return;
      try { var l = JSON.parse(kept); if (l && l.saved && Layout.valid(l.saved, l.base)) { base = l.base; own = l.saved; } } catch (e) {}
      end();
    }, 2000);
    api('GET', 'api/layout', null, function (err, j) {
      if (err || released) return;
      takeLayout(j.layout, j.signedIn, 0);
      takeSimple(j.simple, j.signedIn, j.paired, 0);
      showSimple(simpleOn(), false);
      end();
    });
  }
  var release = null;

  // ---------- simple view ----------
  // Saved with the account, or in this browser when signed out. A paired device follows the account;
  // switching there counts only on that device, until the next switch on the account.
  //   simple    is it on screen now. theme.js has set the class already, so nothing flashes
  //   account   what the account says: { on, prices, at, paired }, or null when signed out
  //   wish      chosen here, not yet confirmed by the account
  // On this machine: simple and simplePrices when signed out, simpleAccount and simpleHere ("on,at") when signed in.
  var simple = /(^| )simple( |$)/.test(document.documentElement.className);
  var account = (function () {
    var a = (store('simpleAccount') || '').split(',');
    return a.length === 5 ? { on: a[1] === '1', prices: a[2] === '1', at: +a[3], paired: a[4] === '1' } : null;
  })();
  var wish = null, simpleSaves = 0, simpleSending = false, simpleScroll = 0;
  function bit(v) { return v ? '1' : '0'; }
  function simpleOn() {
    if (wish !== null) return wish;
    if (!account) return store('simple') === '1';
    var here = account.paired ? (store('simpleHere') || '').split(',') : [];
    return here.length === 2 && +here[1] === account.at ? here[0] === '1' : account.on;
  }
  function simplePrices() { return account ? account.prices : store('simplePrices') !== '0'; }
  function keepAccount() { store('simpleAccount', account ? [bit(simpleOn()), bit(account.on), bit(account.prices), account.at, bit(account.paired)].join() : null); }
  // since: simpleSaves when the server was asked. An answer from before the last switch is old news.
  function takeSimple(answer, signed, paired, since) {
    if (signed && !answer || since !== undefined && since !== simpleSaves) return;
    if (signed) account = { on: answer.on, prices: answer.prices, at: answer.at, paired: !!paired };
    else {
      if (wish !== null) store('simple', bit(wish));      // signed out in the meantime
      account = wish = null; store('simpleHere', null);
    }
    keepAccount();
  }
  function switchSimple() {
    var on = !simple;
    simpleSaves++;
    if (!account) store('simple', bit(on));
    else if (account.paired) store('simpleHere', bit(on) + ',' + account.at);
    else { wish = on; sendSimple(); }
    keepAccount();
    showSimple(on, true);
  }
  // One request at a time, so the last choice is the last one saved. If it fails, the choice stays
  // on screen and goes out again with the next update.
  function sendSimple() {
    if (wish === null || simpleSending) return;
    var on = wish;
    simpleSending = true;
    api('POST', 'api/settings', { simple: { on: on } }, function (err, j) {
      simpleSending = false;
      if (err) return;
      simpleSaves++;
      if (wish !== on) { sendSimple(); return; }
      wish = null;
      takeSimple(j.simple, true, false);
    });
  }
  function dialogOpen() { return !!editor || themesOpen() || settingsOpen() || $('pair').style.display !== 'none'; }
  function showSimple(on, soft) {
    var changed = on !== simple;
    if (changed) {
      simple = on;
      Hover.hide();
      if (on) simpleScroll = window.pageYOffset || 0;
      Theme.cls('fading', soft);
      Theme.cls('simple', on);
      window.scrollTo(0, on ? 0 : simpleScroll);
      setTimeout(function () { Theme.cls('fading', false); }, 400);
    }
    $('simpleBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
    drawSimple(changed ? soft ? 'enter' : 'none' : '');
    nameEdges();
  }
  // A choice made elsewhere waits until a dialog is closed.
  function syncSimple() { if (simpleOn() !== simple && !dialogOpen()) showSimple(simpleOn(), true); }
  // move: how, if not by itself (see simple.js). way: which theme is next to come, by arrow key, edge or swipe.
  var way = 0;
  function drawSimple(move) {
    if (!simple) return;
    var d = now(), w = data && data.weather, prices = [], i;
    for (i = 0; i < tiles.length && simplePrices(); i++) {
      var t = tiles[i], c = Format.change(t.price, t.dayStart);
      prices.push(t.error ? { label: t.label, price: 'Price unavailable' } :
        { label: t.label, price: t.prefix + fmt(t.price, t.decimals), change: c ? (c.up ? '+' : '\u2212') + fmt(Math.abs(c.pct), 2) + '%' : '' });
    }
    window.AhoySimple.draw($('simple'), {
      time: hm(d), look: Theme.now, theme: Theme.id, way: way, move: move, say: ['Today is ' + DAYS[d.getUTCDay()] + ',', MONTHS[d.getUTCMonth()] + ' ' + nth(d.getUTCDate()) + ', and it\u2019s'],
      weather: w ? { icon: Theme.big[w.now.icon] || icon(w.now.icon), temp: deg(w.now.temp), text: w.now.text } : data ? { icon: '', temp: '', text: 'Weather unavailable' } : null,
      note: isStale() ? statusText() : '', prices: prices
    });
  }
  // Not innerWidth: phones report the width of an overflowing page there, not of the screen.
  function screenWidth() { return document.documentElement.clientWidth || window.innerWidth; }
  function layout() {
    var stage = $('stage'), st = stage.style;
    var vw = screenWidth(), vh = document.documentElement.clientHeight || window.innerHeight;
    var zooms = 'zoom' in st && !/Firefox/.test(navigator.userAgent);
    var phone = vw < PHONE;
    Theme.cls('phone', phone);
    showCards();
    drawSimple();
    if (phone) {
      Theme.cls('scrolls', true);
      st.width = (zooms ? PHONE_W : vw) + 'px'; st.height = 'auto';
      if (zooms) st.zoom = vw / PHONE_W;
      for (var i = 0; i < CARDS.length; i++) {
        var cs = $(CARDS[i]).style;
        cs.left = cs.top = cs.width = cs.height = '';
      }
      if (editor) editor.sync();
      return;
    }
    var s = opts.scale ? parseFloat(opts.scale) : Math.min(vw / W, vh / H);
    if (!s || s <= 0) s = 1;
    s = Math.max(Math.min(0.7, vw / 1100), Math.min(1.6, s));
    var lw = Math.max(1100, vw / s), lh = vh / s;   // canvas in layout pixels
    if (lh < 860) lh = 1040;                         // too low for the cards, like a phone on its side: scroll instead
    st.width = lw + 'px'; st.height = lh + 'px';
    $('edges').style.fontSize = M * s + 'px';          // the margin around the cards is where its edges are
    Theme.cls('scrolls', lw * s > vw + 1 || lh * s > vh + 1);
    if (zooms) {
      st.zoom = s;
    } else {
      var t = 'scale(' + s + ')';
      st.webkitTransform = t; st.MozTransform = t; st.msTransform = t; st.transform = t;
    }

    var at = Layout.place(tilesNow(), { width: lw, height: lh, gap: Theme.now.gap, top: TOP, bottom: draft ? M + STRIP : M, side: M });
    for (var id in at) {
      var els = cardsOf(id);
      for (i = 0; i < els.length; i++) {
        var e = els[i].style;
        e.left = at[id].left + 'px'; e.width = at[id].width + 'px'; e.top = at[id].top + 'px'; e.height = at[id].height + 'px';
      }
    }
    walls(s);
    if (editor) editor.sync();
  }
  // The buildings below the cards. s: the scale of the page, kept for when only the colours change.
  var pageScale = 1;
  function walls(s) {
    if (isPhone()) return;
    var shown = [];
    for (var i = 0; i < CARDS.length; i++) if ($(CARDS[i]).offsetWidth) shown.push($(CARDS[i]));
    pageScale = s || pageScale;
    window.AhoyWalls($('stage'), shown, Theme.now, Math.min(2, pageScale * (window.devicePixelRatio || 1)));
  }
  // Inner width of a card, for the charts.
  function inner(id) { return Math.max(200, Math.floor($(id).clientWidth - 64)) || 464; }

  // ---------- light and dark, and the theme ----------
  // Two separate settings: mode (auto, light, dark) and theme. Changing one never touches the other.
  function isNight() {
    var t = new Date().getTime() + skew;
    var w = data && data.weather;
    if (w && w.today && w.today.sunrise) return t < w.today.sunrise || t > w.today.sunset;
    return Theme.night();
  }
  function applyTheme() {
    Theme.apply(Theme.id, mode === 'dark' || (mode === 'auto' && isNight()));
    $('themeLabel').innerHTML = mode.charAt(0).toUpperCase() + mode.slice(1);
    walls();
    refreshPreviews();
    drawSimple();
    nameEdges();
  }
  function cycleTheme() {
    mode = mode === 'auto' ? 'light' : mode === 'light' ? 'dark' : 'auto';
    store('theme', mode);
    applyTheme();
  }
  function pickTheme(id) {
    store('style', id);
    if (Theme.apply(id, Theme.dark)) redraw();
    markTheme();
    nameEdges();
  }
  // One theme on or back, and the other of light and dark. By arrow key, screen edge or swipe.
  var stepped = false;
  function themeAt(step) {
    var list = Theme.list, i = 0;
    while (list[i].id !== Theme.id) i++;
    return list[(i + step + list.length) % list.length];
  }
  function stepTheme(step) { stepped = true; way = step; pickTheme(themeAt(step).id); way = 0; }
  function flipMode() {
    mode = Theme.dark ? 'light' : 'dark';
    store('theme', mode);
    applyTheme();
  }
  // What a click on each edge does, for screen readers. The next themes get their fonts ahead of time, in
  // the full view only once someone goes through them.
  function nameEdges() {
    var other = 'Switch to ' + (Theme.dark ? 'light' : 'dark');
    $('edgeLeft').setAttribute('aria-label', 'Previous theme: ' + themeAt(-1).name);
    $('edgeRight').setAttribute('aria-label', 'Next theme: ' + themeAt(1).name);
    $('edgeUp').setAttribute('aria-label', other); $('edgeDown').setAttribute('aria-label', other);
    if (!simple && !stepped) return;
    Theme.warm(themeAt(-1).id); Theme.warm(themeAt(1).id);
  }
  // Type and spacing changed: place the cards again and redraw what is measured.
  function redraw() {
    layout();
    if (data) render(); else { lastMinute = lastDay = -1; tick(); }
  }

  // ---------- clock, greeting, calendar ----------
  function isoWeek(d) {
    var t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    var day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    var y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 864e5 + 1) / 7);
  }

  function tick() {
    var d = now();
    syncSimple();
    var minute = d.getUTCHours() * 60 + d.getUTCMinutes();
    if (minute !== lastMinute) {
      lastMinute = minute;
      renderGreeting(d);
      renderClocks();
      fitGreeting();
      renderYear(d);
      applyTheme();
      renderStatus();
      renderInspiration();
    }
    if (d.getUTCDate() !== lastDay) {
      // A new day has a new photo. Wait a moment, so the server's day has changed too.
      if (lastDay !== -1 && data) setTimeout(load, 5000);
      lastDay = d.getUTCDate();
      renderCalendar(d);
    }
  }

  function greetingWord(d) {
    var h = d.getUTCHours();
    return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night';
  }
  function renderGreeting(d) {
    $('greeting').innerHTML = greetingWord(d) + ', it\u2019s <span class="accent">' + hm(d) + '</span>. Today is ' +
      DAYS[d.getUTCDay()] + ', ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear() + '.';
    var place = data && data.place ? esc(data.place) + ' \u00b7 ' : '';
    $('dayLabel').innerHTML = place + 'Week ' + isoWeek(d);
  }
  // On narrow screens the greeting can take more lines: step it down until it clears the clocks.
  function fitGreeting() {
    var el = $('greeting'), card = $('greet'), size = Theme.now.displaySize, line = Theme.now.displayLine / size;
    el.style.fontSize = el.style.lineHeight = '';
    if (isPhone()) return;                               // the card grows with the text there
    var room = card.clientHeight - 24 - 40 - 12;         // bottom padding, clocks, air
    while (size > 32 && el.offsetTop + el.offsetHeight > room) {
      size -= 4;
      el.style.fontSize = size + 'px'; el.style.lineHeight = Math.round(size * line) + 'px';
    }
  }
  function isPhone() { return /(^| )phone( |$)/.test(document.documentElement.className); }
  function renderClocks() {
    if (!data || !data.clocks) return;
    var t = new Date().getTime() + skew, html = '';
    for (var i = 0; i < data.clocks.length; i++) {
      var c = data.clocks[i];
      html += '<div class="clock"><span class="label">' + esc(c.label) + '</span><span class="value">' + hm(new Date(t + c.offsetMin * 60000)) + '</span></div>';
    }
    $('clocks').innerHTML = html;
  }

  function renderCalendar(d) {
    var y = d.getUTCFullYear(), m = d.getUTCMonth(), today = d.getUTCDate();
    var first = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;   // Monday = 0
    var days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    var html = '<div class="hd"><span class="label">' + y + '</span><span class="caption hd-r">Week ' + isoWeek(d) + '</span></div>' +
      '<h2 class="heading">' + MONTHS[m] + '</h2><table class="cal"><tr>';
    var wd = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    for (var i = 0; i < 7; i++) html += '<th>' + wd[i] + '</th>';
    html += '</tr><tr>';
    for (i = 0; i < first; i++) html += '<td></td>';
    for (var day = 1; day <= days; day++) {
      var col = (first + day - 1) % 7;
      if (col === 0 && day !== 1) html += '</tr><tr>';
      var cls = day === today ? 'today' : day < today ? 'muted' : (col > 4 ? 'muted' : '');
      html += '<td><span class="' + cls + '">' + day + '</span></td>';
    }
    html += '</tr></table><div class="yp" id="yp" data-f="year"></div>';
    Hover.redraw($('cal'), function () { $('cal').innerHTML = html; renderYear(d); });
  }

  function renderYear(d) {
    var el = $('yp');
    if (!el) return;
    var y = d.getUTCFullYear();
    var start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
    var pct = (d.getTime() - start) / (end - start) * 100;
    var doy = Math.floor((d.getTime() - start) / 864e5) + 1, total = Math.round((end - start) / 864e5);
    el.innerHTML = '<div><span class="value">' + pct.toFixed(2) + '%</span> <span class="muted small">of ' + y + '</span>' +
      '<span class="caption" style="float:right;line-height:24px">Day ' + doy + ' of ' + total + '</span></div>' +
      Charts.year(Theme.now.chart, pct / 100, inner('cal'));
    var tip = Format.yearTip(doy, total, isoWeek(d), y), live = pointing();
    el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Year progress ' + pct.toFixed(2) + '%. ' + Format.tipText(tip));
    if (live) { el.setAttribute('data-hv', 'year'); el.setAttribute('tabindex', '0'); } else { el.removeAttribute('data-hv'); el.removeAttribute('tabindex'); }
    Hover.set('year', live ? { xs: [inner('cal') / 2], ys: null, w: inner('cal'), h: el.offsetHeight, whole: true, tip: function () { return tip; } } : null);
  }

  function isStale() { return lastOk ? new Date().getTime() - lastOk > 3 * REFRESH : data !== null; }
  function statusText() {
    if (!lastOk) return data === null ? 'Loading' : 'Offline';
    return (isStale() ? 'Offline \u00b7 last update ' : 'Updated ') + hm(new Date(lastOk + offset * 60000));
  }
  function renderStatus() { $('status').innerHTML = statusText(); }

  // ---------- icons (24 x 24, stroke) ----------
  var ICON = {
    clear: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
    'clear-night': '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
    partly: '<path d="M8 3v1.5M3.8 4.8l1 1M2 9h1.5M12.2 4.8l-1 1"/><path d="M5.3 11.2A3.5 3.5 0 1 1 11.6 8"/><path d="M8 20h9.5a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6-.9A3.9 3.9 0 0 0 8 20z"/>',
    'partly-night': '<path d="M11.5 7.5A4 4 0 0 1 6 3a4.5 4.5 0 1 0 5.5 4.5z"/><path d="M8 20h9.5a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6-.9A3.9 3.9 0 0 0 8 20z"/>',
    cloud: '<path d="M7 19h10.5a4 4 0 0 0 .5-8 6 6 0 0 0-11.5-1A4.5 4.5 0 0 0 7 19z"/>',
    fog: '<path d="M7 14h10.5a4 4 0 0 0 .5-8 6 6 0 0 0-11.5-1"/><path d="M3 17h18M5 20.5h14"/>',
    drizzle: '<path d="M7 15h10.5a4 4 0 0 0 .5-8 6 6 0 0 0-11.5-1A4.5 4.5 0 0 0 7 15z"/><path d="M8 18.5v1M12 18.5v1M16 18.5v1"/>',
    rain: '<path d="M7 15h10.5a4 4 0 0 0 .5-8 6 6 0 0 0-11.5-1A4.5 4.5 0 0 0 7 15z"/><path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3"/>',
    snow: '<path d="M7 15h10.5a4 4 0 0 0 .5-8 6 6 0 0 0-11.5-1A4.5 4.5 0 0 0 7 15z"/><path d="M8 18v.01M12 19v.01M16 18v.01M10 21v.01M14 21v.01"/>',
    storm: '<path d="M7 15h10.5a4 4 0 0 0 .5-8 6 6 0 0 0-11.5-1A4.5 4.5 0 0 0 7 15z"/><path d="M12.5 15l-2 3.5h3l-2 3.5"/>',
    umbrella: '<path d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9z"/><path d="M12 12v7a2 2 0 0 0 4 0"/><path d="M12 2v1"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
    shirt: '<path d="M8 3L3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>'
  };
  // The theme's own drawing if it has one. set: another theme's icons, for the previews.
  function icon(name, set) { return (set || Theme.icons)[name] || '<svg viewBox="0 0 24 24">' + (ICON[name] || ICON.cloud) + '</svg>'; }

  // ---------- weather ----------
  function renderWeather() { Hover.redraw($('weather'), drawWeather); }
  function drawWeather() {
    var w = data.weather, el = $('weather');
    var head = '<div class="hd"><span class="label">' + esc(data.place || 'Weather') + '</span>';
    if (!w) {
      el.innerHTML = head + '</div><div class="empty"><p class="heading">Weather unavailable</p><span class="caption">Trying again in 5 minutes.</span></div>';
      return;
    }
    var a = w.advice, nw = w.now, t = w.today;
    var html = head + '<span class="caption hd-r">High ' + deg(t.max) + ' \u00b7 Low ' + deg(t.min) + '</span></div>' +
      '<div class="wx-top"><div class="wx-temp"><span>' + deg(nw.temp) + '</span></div>' +
      '<div class="wx-icon">' + icon(nw.icon) + '</div>' +
      '<div class="wx-cond"><span class="heading">' + esc(nw.text) + '</span>' +
      '<span class="small muted">Feels like ' + deg(nw.feels) + (w.tomorrow ? ' \u00b7 Tomorrow ' + deg(w.tomorrow.max) + ' / ' + deg(w.tomorrow.min) + ', ' + esc(w.tomorrow.text.toLowerCase()) : '') + '</span></div></div>' +
      '<div class="adv row">' +
        '<div>' + icon(a.rain.icon) + '<b>' + esc(a.rain.text) + '</b><span class="caption">' + esc(a.rain.sub) + '</span></div>' +
        '<div>' + icon('shirt') + '<b>' + esc(a.wear.text) + '</b><span class="caption">' + esc(a.wear.sub) + '</span></div>' +
      '</div>' +
      '<div class="wx-chart"></div>' +
      '<div class="wx-stats">' +
        '<div><span class="label">Humidity</span><span class="value">' + nw.humidity + '%</span></div>' +
        '<div><span class="label">Wind</span><span class="value">' + nw.wind + ' ' + w.windUnit + '</span></div>' +
        '<div><span class="label">Sunrise</span><span class="value">' + t.sunriseLabel + '</span></div>' +
        '<div><span class="label">Sunset</span><span class="value">' + t.sunsetLabel + '</span></div>' +
      '</div>';
    el.innerHTML = html;
    // The graph takes the room down to the last row.
    var box = el.querySelector('.wx-chart'), room = el.querySelector('.wx-stats').offsetTop - box.offsetTop - 20;
    var style = Theme.now.chart, wide = inner('weather'), high = style === 'line' ? 132 : Math.max(132, Math.min(240, room)), hours = w.hourly;
    var about = 'Forecast for the next hours. ', i;
    for (i = 0; i < hours.length; i++) about += (i ? ', ' : '') + hours[i].label + ' ' + deg(hours[i].temp);
    box.innerHTML = graphHtml('weather', Charts.hourly(style, hours, wide, isPhone(), high), wide, high, about + '.', pointing());
    var at = hours.length && Charts.hourlyAt(style, hours, wide, high);
    Hover.set('weather', pointing() && at ? {
      xs: at.xs, ys: at.ys, w: wide, h: high, down: at.base, inside: style === 'blocks', gap: 26,
      tip: function (k) { return Format.weatherTip(hours[k], w.windUnit); }, key: function (k) { return hours[k].label; }
    } : null);
    fitWeather(el, Theme.now.tempSize);
  }

  // A tall icon stays above the description when that is long, and the temperature beside the icon.
  function fitWeather(el, size) {
    var pic = el.querySelector('.wx-icon'), cond = el.querySelector('.wx-cond'), text = cond.firstChild.firstChild, r = document.createRange();
    pic.style.width = pic.style.height = '';
    r.selectNodeContents(cond.firstChild);
    var end = text ? r.getBoundingClientRect().right : 0;
    if (end > pic.getBoundingClientRect().left - 8 && pic.offsetHeight > cond.offsetTop) pic.style.width = pic.style.height = cond.offsetTop - 4 + 'px';
    shrink(el.querySelector('.wx-temp'), pic, size);
  }

  // ---------- graphs you can point at ----------
  // Paired devices only show things: no switch, no tooltip.
  function pointing() { return !(data && data.auth && data.auth.paired); }
  // live: a stop for Tab, moved through with the arrow keys. Else just an image with a description.
  function graphHtml(id, svg, w, h, about, live) {
    return '<div class="graph"' + (live ? ' data-hv="' + id + '" data-f="' + id + '" tabindex="0" role="slider" aria-orientation="horizontal"' : ' role="img"') +
      ' aria-label="' + esc(about) + '" style="width:' + w + 'px;height:' + h + 'px">' + svg + '</div>';
  }

  // ---------- markets ----------
  // Each tile has two ranges, 24h and 12m. The dashboard request brings the chosen one, loadRange the other.
  // tile: what /api/dashboard sent for it, and
  //   views    { '12m': {...}, '24h': {...} }, as far as they are here
  //   range    the one on screen
  //   want     the one asked for that is still loading
  //   problem  { text, range }: a message, with Retry when there is a range to try again
  var tiles = [], SLOW = 400, GIVE_UP = 15000;
  var unsaved = {};        // key -> range: chosen here, not yet confirmed by the account
  function otherRange(r) { return r === '12m' ? '24h' : '12m'; }
  function signedIn() { return !!(data && data.auth && data.auth.name); }

  // In this browser: "BTC-USD:24h,^GSPC:12m"
  function savedRanges() {
    var out = {}, list = (store('ranges') || '').split(',');
    for (var i = 0; i < list.length; i++) { var at = list[i].lastIndexOf(':'); if (at > 0) out[list[i].slice(0, at)] = list[i].slice(at + 1); }
    return out;
  }
  function saveRange(key, range) {
    if (signedIn()) {
      var patch = { ranges: {} };
      patch.ranges[key] = unsaved[key] = range;
      api('POST', 'api/settings', patch, function (err) {
        if (unsaved[key] !== range) return;             // changed again since
        if (!err) { delete unsaved[key]; return; }
        for (var i = 0; i < tiles.length; i++) if (tiles[i].key === key) { tiles[i].problem = { text: 'Couldn\u2019t save' }; drawMarket(i); }
      });
      return;
    }
    var all = savedRanges(), list = [];
    all[key] = range;
    for (var k in all) list.push(k + ':' + all[k]);
    store('ranges', list.join(','));
  }

  function takeMarket(i, m) {
    var old = tiles[i], t = {}, k;
    if (m.error) { tiles[i] = { label: m.label, error: true, views: {} }; return; }
    for (k in m) if (k !== 'view' && k !== 'range') t[k] = m[k];
    var same = old && old.key === m.key && old.session === m.session;   // a new session: yesterday's lines are no use
    t.views = {};
    if (same) for (k in old.views) t.views[k] = old.views[k];
    if (Format.usable(m.view)) t.views[m.range] = m.view;
    t.want = same ? old.want : null;
    t.loading = old && old.key === m.key ? old.loading : {};
    var choice = unsaved[m.key] || (signedIn() ? '' : savedRanges()[m.key]) || m.range;
    if (choice !== '24h' && choice !== '12m') choice = m.range;
    t.range = t.views[choice] ? choice : t.views[otherRange(choice)] ? otherRange(choice) : null;
    if (t.range !== choice) t.problem = { text: 'Couldn\u2019t load', range: choice };
    else if (same && old.problem && old.problem.range && !t.views[old.problem.range]) t.problem = old.problem;
    tiles[i] = t;
  }
  function loadRange(i, range) {
    var key = tiles[i].key, loading = tiles[i].loading, done = false;
    if (loading[range]) return;
    loading[range] = true;
    function end(err, m) {
      if (done) return;
      done = true; clearTimeout(timer);
      loading[range] = false;
      var t = tiles[i];
      if (t.key !== key) return;
      var good = !err && Format.usable(m.view) && m.session === t.session;
      if (good) t.views[range] = m.view;
      if (t.want === range) {
        t.want = null;
        if (good) showRange(i, range); else { t.problem = { text: 'Couldn\u2019t load', range: range }; drawMarket(i); }
      } else if (good && !t.range) { t.range = range; drawMarket(i); }   // nothing on screen yet: better this than nothing
    }
    var timer = setTimeout(function () { end('slow'); }, GIVE_UP);
    api('GET', 'api/market?key=' + encodeURIComponent(key) + '&range=' + range, null, end);
  }
  function showRange(i, range) {
    var t = tiles[i];
    t.range = range; t.want = null; t.problem = null;
    drawMarket(i, true);
    saveRange(t.key, range);
  }
  function chooseRange(i, range) {
    var t = tiles[i];
    if (range === t.range) { if (t.want || t.problem) { t.want = t.problem = null; drawMarket(i); } return; }
    if (t.views[range]) return showRange(i, range);
    t.want = range; t.problem = null;
    drawMarket(i);
    setTimeout(function () { if (tiles[i].want === range) drawMarket(i); }, SLOW);
    t.wantedAt = new Date().getTime();
    loadRange(i, range);
  }

  // o: { width, style, live }. Without o.live there is no switch and nothing to point at.
  function marketHtml(t, id, o) {
    var head = '<div class="hd"><span class="label">' + esc(t.label) + '</span>', d = t.decimals, range = t.range, v = range && Format.latest(t, range);
    if (t.error) return head + '</div><div class="err"><p class="title">Price unavailable</p><span class="caption">Trying again in 5 minutes.</span></div>';
    if (o.live) {
      head += '<span class="ranges" role="group" aria-label="' + esc(t.label) + ' range">';
      for (var i = 0, all = ['24h', '12m']; i < 2; i++) {
        head += '<button type="button" class="caption' + (all[i] === range ? ' on' : '') + '" data-range="' + all[i] + '" data-f="range-' + all[i] + '" aria-pressed="' + (all[i] === range) + '"' +
          (t.want === all[i] ? ' aria-busy="true"' : '') + ' title="' + (all[i] === '12m' ? 'Last 12 months' : t.allDay ? 'Last 24 hours' : 'Latest trading day') + '">' + Format.rangeName(t, all[i]) + '</button>';
      }
      head += '</span>';
    }
    var html = head + '<span class="caption hd-r">' + esc(t.source) + (t.open ? '' : ' \u00b7 Market closed') + '</span></div>' +
      '<div class="price"><span>' + esc(t.prefix) + fmt(t.price, d) + '</span></div>';
    if (v) {
      html += '<div class="chg small"><i class="dot ' + (t.price >= v.start ? 'go' : 'down') + '"></i>' + esc(Format.period(t, range)) + ' ' + esc(Format.changeText(t.price, v.start, t.prefix, d)) + '</div>' +
        '<div class="hl caption"><div>High ' + esc(t.prefix) + fmt(v.high, d) + '</div><div>Low ' + esc(t.prefix) + fmt(v.low, d) + '</div></div>' +
        '<div class="spark">' + graphHtml(id, Charts.spark(o.style, v.p, v.start, o.width), o.width, 64, Format.marketSummary(t, range), o.live) + '</div>';
    }
    if (!o.live) return html;
    if (t.problem) {
      html += '<div class="mk-note caption' + (v ? '' : ' alone') + '" role="alert">' + t.problem.text + (t.problem.range ? ' <button type="button" class="caption" data-range="' + t.problem.range + '" data-retry="1" data-f="retry">Retry</button>' : '') + '</div>';
    } else if (t.want && new Date().getTime() - t.wantedAt >= SLOW) html += '<div class="mk-note caption" role="status">Loading</div>';
    return html;
  }
  function drawMarket(i, swap) {
    var t = tiles[i], el = $('mk' + i), id = 'mk' + i, w = inner(id), live = pointing();
    if (!t) return;
    Hover.redraw(el, function () {
      el.innerHTML = marketHtml(t, id, { width: w, style: Theme.now.chart, live: live });
      if (t.error) { Hover.set(id, null); return; }
      if (swap) { Hover.hide(); el.querySelector('.graph').className += ' swap'; }
      fitHead(el, t);
      var hl = el.querySelector('.hl');
      if (hl) shrink(el.querySelector('.price'), hl, Theme.now.priceSize);
      if (!live || !t.range) { Hover.set(id, null); return; }
      var v = Format.latest(t, t.range), at = Charts.sparkAt(Theme.now.chart, v.p, v.start, w), range = t.range;
      Hover.set(id, {
        xs: at.xs, ys: at.ys, w: w, h: 64,
        tip: function (k) { return Format.marketTip(t, range, k, { tz: data.tz, offset: offset }); },
        key: function (k) { return range + v.t[k]; }
      });
    });
  }
  // Name, switch and source share one line. On narrow cards the source gets shorter, not the switch.
  function fitHead(el, t) {
    var r = el.querySelector('.hd-r'), left = r.previousSibling, shorter = t.open ? [] : [t.source + ' \u00b7 Closed', 'Closed'];
    while (shorter.length && (r.offsetTop > left.offsetTop + 4 || r.offsetLeft < left.offsetLeft + left.offsetWidth + 8)) r.innerHTML = esc(shorter.shift());
  }
  function clickMarket(i) {
    return function (e) {
      e = e || window.event;
      var b = e.target || e.srcElement, range = b.getAttribute && b.getAttribute('data-range');
      if (!range) return;
      // Retry goes away with the message: keep the focus on the switch.
      if (b.getAttribute('data-retry')) { var s = $('mk' + i).querySelector('[data-f="range-' + range + '"]'); if (s) s.focus(); }
      chooseRange(i, range);
    };
  }
  // The chosen range is on screen: get the other one, so switching needs no waiting.
  function loadOthers() {
    if (!pointing()) return;
    for (var i = 0; i < tiles.length; i++) if (!tiles[i].error && !(tiles[i].problem && !tiles[i].range && tiles[i].loading[otherRange(tiles[i].problem.range)])) loadRange(i, otherRange(tiles[i].range || (tiles[i].problem && tiles[i].problem.range) || '12m'));
  }
  // A big number next to something on its right: make it smaller until both fit.
  function shrink(el, right, size) {
    el.style.fontSize = '';
    var a = el.firstChild, room = right.offsetLeft - el.offsetLeft - 8;
    if (a.offsetWidth > room) el.style.fontSize = Math.floor(size * room / a.offsetWidth) + 'px';
  }

  // ---------- lists ----------
  // Drop whole rows that would be cut off at the bottom of the card.
  function fitList(list) {
    if (!list) return;
    var max = list.clientHeight;
    for (var i = list.children.length - 1; i > 0; i--) {
      var c = list.children[i];
      if (c.offsetTop + c.offsetHeight > max) list.removeChild(c); else break;
    }
  }

  function renderNews(el, n, link) {
    if (!n) return;
    var html = '<div class="hd"><span class="label">' + esc(n.name) + '</span></div><div class="list' + (link ? ' with-link' : '') + '">';
    if (!n.items.length) html += '<div class="empty"><p class="heading">No headlines</p></div>';
    for (var i = 0; i < n.items.length; i++) {
      var it = n.items[i];
      html += '<div class="item"><b>' + esc(it.title) + '</b><span class="caption">' + ago(it.ageMin) + '</span></div>';
    }
    el.innerHTML = html + '</div>' + (link ? '<div class="connect">' + connectHtml(link) + '</div>' : '');
    fitList(el.querySelector('.list'));
    bindConnect(el, link);
  }

  // ---------- "Connect" links next to a fallback ----------
  var SERVICE = { drive: 'Google Drive', tasks: 'Google Tasks' };
  function connectHtml(link) {
    var name = SERVICE[link.service];
    return '<a class="caption" href="api/auth/connect?service=' + link.service + '">' + (link.again ? 'Reconnect ' : 'Connect ') + name + '</a>' +
      '<button type="button" class="dismiss" title="Hide this link" aria-label="Hide the ' + name + ' link"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  }
  function bindConnect(el, link) {
    var b = link && el.querySelector('.dismiss');
    if (!b) return;
    b.onclick = function (e) {
      stop(e || window.event);
      if (link.service === 'drive') data.inspiration.link = null; else data.tasks.link = null;
      render();
      var patch = { dismiss: {} };
      patch.dismiss[link.service] = true;
      api('POST', 'api/settings', patch, function () {});
      return false;
    };
  }

  // ---------- inspiration ----------
  // The server decides what is shown (data.inspiration): { tile, backup, link }. A tile is
  // { source, label, fit, rotate, prefix, items }. Daily tiles have one item. My folder has all
  // its images and moves on every 10 minutes: the order is a fixed shuffle, so every image
  // shows once before any repeats.
  var INSP_EVERY = 10 * 60 * 1000;
  var inspStep = 0, inspShown = '', inspWant = '', inspBad = {};
  function safeUrl(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  function creditLink(text, url) {
    return safeUrl(url) ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(text) + '</a>' : esc(text);
  }
  // The first tile with an image that loads in this browser, and the image whose turn it is.
  function inspNow() {
    var d = data && data.inspiration;
    if (!d) return null;
    var tiles = [d.tile].concat(d.backup || []);
    for (var t = 0; t < tiles.length; t++) {
      var tile = tiles[t], n = tile.items.length;
      if (!n) return { tile: tile, item: null };
      var slot = tile.rotate ? Math.floor((new Date().getTime() + skew) / INSP_EVERY) + inspStep : 0;
      // After a broken image, try the next ones, but not forever.
      for (var k = 0; k < Math.min(n, 4); k++) {
        var i = (((slot + k) % n + n) % n * 7919) % n;   // 7919 is prime, so this visits every image
        var src = (tile.prefix || '') + tile.items[i].src;
        if (!inspBad[src]) return { tile: tile, item: tile.items[i], src: src };
      }
    }
    return null;
  }
  // The old image stays until the new one has loaded, so nothing flashes.
  function renderInspiration() {
    var now = inspNow();
    if (!now) return;
    if (!now.item) { inspWant = ''; showInspiration(now); return; }
    if (now.src === inspShown) { inspWant = ''; showInspiration(now); return; }
    if (now.src === inspWant) return;
    inspWant = now.src;
    var img = new Image();
    img.onload = function () { if (inspWant === now.src) { inspWant = ''; showInspiration(now); } };
    img.onerror = function () { inspBad[now.src] = 1; if (inspWant === now.src) { inspWant = ''; renderInspiration(); } };
    img.src = now.src;
    now.img = img;
  }
  function showInspiration(now) {
    var tile = now.tile, it = now.item, box = $('inspImg'), foot = '', link = data.inspiration && data.inspiration.link;
    var turns = !!(it && tile.rotate && tile.items.length > 1);
    $('inspLabel').innerHTML = esc(tile.label);
    $('inspLabel').style.display = 'block';
    if (link) foot += '<div class="insp-pill connect">' + connectHtml(link) + '</div>';
    if (it) {
      var lines = it.title ? '<b>' + esc(it.title) + '</b>' : '';
      if (tile.source === 'photos') lines += '<span class="caption">Photo by ' + creditLink(it.by, it.byUrl) + (it.via ? ' on ' + creditLink(it.via, it.viaUrl) : '') + '</span>';
      else if (it.by || safeUrl(it.byUrl)) lines += '<span class="caption">' + creditLink(it.by || 'Source', it.byUrl) + '</span>';
      if (lines) foot += '<div class="insp-pill insp-cap">' + lines + '</div>';
    }
    // The same content again: leave it alone, so the focus stays where it is.
    var key = (now.src || '') + foot;
    if ($('inspFoot').getAttribute('data-key') !== key) {
      $('inspFoot').setAttribute('data-key', key);
      $('inspFoot').innerHTML = foot;
      bindConnect($('inspFoot'), link);
    }
    $('insp').className = 'card' + (it ? ' ' + tile.fit : '') + (turns ? ' turns' : '');
    $('insp').title = turns ? 'Click for the next one' : '';
    box.innerHTML = it ? '' : '<div class="empty"><p class="heading">No images in this folder</p></div>';
    if (it) {
      box.setAttribute('role', turns ? 'button' : 'img');
      box.setAttribute('aria-label', (it.alt || it.title || 'Image') + (turns ? '. Show the next one' : ''));
    } else { box.removeAttribute('role'); box.removeAttribute('aria-label'); }
    if (turns) box.setAttribute('tabindex', '0'); else box.removeAttribute('tabindex');
    if (!it) box.style.backgroundImage = 'none';
    else if (inspShown !== now.src) box.style.backgroundImage = 'url("' + now.src.replace(/["\\\n]/g, encodeURIComponent) + '")';
    inspShown = it ? now.src : '';
    // A long caption must not cover an image that is shown whole.
    box.style.bottom = it && tile.fit === 'contain' && foot ? $('inspFoot').offsetHeight + 28 + 'px' : '';
  }
  function nextInspiration(e) {
    e = e || window.event;
    // Links and buttons in the tile do their own thing.
    for (var el = e.target || e.srcElement; el && el !== $('insp'); el = el.parentNode) if (/^(a|button)$/i.test(el.nodeName)) return;
    if (/ turns/.test($('insp').className)) { inspStep++; renderInspiration(); }
  }

  // ---------- reminders (signed in) ----------
  // Without access to Google Tasks the second news card keeps this place.
  function renderTasks() {
    var t = data.tasks;
    showCards();
    if (!ownTasks()) { renderNews($('news1'), data.news[1], t && t.link); return; }
    var html = '<div class="hd"><span class="label">Reminders</span>' +
      (t.items.length ? '<span class="caption hd-r">' + t.items.length + ' open</span>' : '') + '</div><div class="list">';
    if (!t.items.length) html += '<div class="empty"><p class="heading">No reminders</p></div>';
    for (var i = 0; i < t.items.length; i++) {
      var it = t.items[i];
      var meta = it.label ? (it.overdue ? '<i class="dot down"></i>' : '') + esc(it.label) : '';
      if (it.list && t.multiList) meta += (meta ? ' \u00b7 ' : '') + esc(it.list);
      html += '<div class="item task"><span class="ring muted"></span><b>' + esc(it.title) + '</b>' + (meta ? '<span class="caption">' + meta + '</span>' : '') + '</div>';
    }
    $('tasks').innerHTML = html + '</div>';
    fitList($('tasks').lastChild);
  }

  // ---------- account ----------
  var signinNote = { failed: 'Sign-in failed', cancelled: 'Sign-in cancelled', off: 'Sign-in is not set up' }[q.signin] || '';
  function renderAccount() {
    var a = data && data.auth, el = $('account');
    if (!a) { el.innerHTML = signinNote; return; }
    if (a.name) {
      // The status refreshes every 5 minutes: don't take the focus away from the links.
      var custom = !a.paired && layoutKnown && !!window.AhoyCustomize, key = a.name + (custom ? '+' : '');
      if (!a.paired) loadCustomize();
      if (el.getAttribute('data-name') === key) return;
      el.setAttribute('data-name', key);
      el.innerHTML = '<b>' + esc(a.name) + '</b> \u00b7 ' + (a.paired ? '' : '<a id="settingsLink" href="#">Settings</a> \u00b7 ') +
        (custom ? '<a id="customizeLink" href="#">Customize</a> \u00b7 ' : '') + '<a id="pairLink" href="#">Pair a device</a> \u00b7 <a href="api/auth/logout">Sign out</a>';
      $('pairLink').onclick = function () { openPair(); return false; };
      if (!a.paired) $('settingsLink').onclick = function () { openSettings(); return false; };
      if (custom) $('customizeLink').onclick = function () { openCustomize(); return false; };
    } else {
      if (el.getAttribute('data-name') === '') return;
      el.setAttribute('data-name', '');
      el.innerHTML = (signinNote ? signinNote + ' \u00b7 ' : '') + '<a id="settingsLink" href="#">Settings</a>' + (a.enabled ? ' \u00b7 <a id="signInLink" href="api/auth/login">Sign in with Google</a>' : '');
      $('settingsLink').onclick = function () { openSettings(); return false; };
      if (!a.enabled) return;
      // Back from Google this browser has to ask for the layout again.
      $('signInLink').onclick = function () { store('layout', null); };
    }
  }

  // ---------- customize ----------
  // customize.js is only loaded for people who can use it, never on paired devices.
  var customizing = false, reloadLater = false;
  function loadCustomize() {
    if (customizing) return;
    customizing = true;
    addScript('customize.js').onload = function () { renderAccount(); };
  }
  function tileName(id) {
    var m = base.markets.indexOf(id);
    if (m >= 0) return data.markets[m] ? data.markets[m].label : id;
    return { weather: 'Weather', calendar: 'Calendar', inspiration: 'Inspiration', news: data.news[0].name, reminders: ownTasks() ? 'Reminders' : data.news[1].name }[id];
  }
  function openCustomize() {
    if (editor || simple) return;
    Hover.hide();
    draft = tilesNow();
    editor = window.AhoyCustomize({
      layout: tilesNow, base: function () { return base; }, name: tileName, phone: isPhone,
      card: function (id) { var els = cardsOf(id); return els[1] && ownTasks() ? els[1] : els[0]; },
      change: function (l) { draft = l; redraw(); },
      save: function (l, done) {
        if (Layout.same(l, own || base)) return done(null);
        api('POST', 'api/settings', { layout: l }, function (err, j) {
          if (!err) { layoutSaves++; takeLayout(j.layout, true); }
          done(err);
        });
      },
      close: function () {
        draft = editor = null;
        redraw();
        if (reloadLater) { window.location.reload(); return; }
        if ($('customizeLink')) $('customizeLink').focus();
      }
    });
    redraw();
    editor.focus();
  }
  // A reload would throw away unsaved changes.
  function reload() { if (editor) reloadLater = true; else window.location.reload(); }
  function openPair() {
    $('pairHost').innerHTML = esc(window.location.host);
    $('pairCode').innerHTML = '\u2026';
    $('pair').style.display = 'block';
    var x = new XMLHttpRequest();
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      var j = null;
      try { j = JSON.parse(x.responseText); } catch (e) {}
      $('pairCode').innerHTML = j && j.code ? esc(j.code.slice(0, 3) + ' ' + j.code.slice(3)) : 'Try again';
    };
    x.open('POST', 'api/pair', true);
    x.send(null);
  }

  // ---------- themes dialog ----------
  // Every card shows a small dashboard made of the real cards, with that theme's variables set on it.
  // A preview is built when it scrolls into view, so fonts load only for previews you can see.
  var PV_W = 960, PV_H = 624, returnFocus = null, previews = [];
  var SAMPLE = { label: 'BTC-USD', prefix: '$', decimals: 0, price: 97412, source: 'Coinbase', open: true, allDay: true, range: '24h', views: { '24h': { start: 96320, high: 97834, low: 95523,
    p: [96320, 96180, 95900, 96050, 96420, 96300, 96750, 96640, 97050, 96900, 97200, 97010, 97380, 97250, 97600, 97412], t: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] } } };
  var SAMPLE_HOURS = [['Now', 9, 0], ['14:00', 12, 0], ['17:00', 11, 20], ['20:00', 7, 60], ['23:00', 5, 80], ['02:00', 4, 40]];
  function previewHtml(id) {
    var t = Theme.tokens(id, Theme.dark), g = t.gap, icons = Theme.iconsOf(id), w1 = 488, w2 = PV_W - 56 - w1 - g, h = PV_H - 80, h1 = h - 268 - g, h2 = 268;
    var d = now(), w = data && data.weather, m = tiles[0], hours = [];
    for (var i = 0; i < 6; i++) hours.push(w && w.hourly[i] || { label: SAMPLE_HOURS[i][0], temp: SAMPLE_HOURS[i][1], rain: SAMPLE_HOURS[i][2] });
    function card(cls, x, y, wd, h, html) { return '<div class="card ' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:' + wd + 'px;height:' + h + 'px">' + html + '</div>'; }
    return '<span class="brand">Ahoy<span>Board</span></span>' +
      card('hero', 28, 52, w1, h1, '<div class="hd"><span class="label">' + esc(data && data.place || 'Prague') + ' \u00b7 Week ' + isoWeek(d) + '</span></div>' +
        '<div class="display">' + greetingWord(d) + ',<br>it\u2019s <span class="accent">' + hm(d) + '</span>.</div>') +
      card('market one', 28, 52 + h1 + g, w1, h2, marketHtml(m && m.range ? m : SAMPLE, 'preview', { width: w1 - 64, style: t.chart })) +
      card('sky', 28 + w1 + g, 52, w2, h, '<div class="hd"><span class="label">Weather</span></div><div class="wx-top"><div class="wx-temp"><span>' + deg(w ? w.now.temp : 9) + '</span></div>' +
        '<div class="wx-icon">' + icon(w ? w.now.icon : 'partly', icons) + '</div><div class="wx-cond"><span class="heading">' + esc(w ? w.now.text : 'Partly cloudy') + '</span></div></div>' +
        '<div class="wx-chart">' + Charts.hourly(t.chart, hours, w2 - 64, false, 240) + '</div>');
  }
  function buildThemes() {
    var html = '';
    for (var i = 0; i < Theme.list.length; i++) {
      html += '<button type="button" class="thcard" data-id="' + Theme.list[i].id + '"><span class="pv-frame"><span class="pv" aria-hidden="true"></span></span>' +
        '<span class="th-name"><span class="th-on"><svg viewBox="0 0 24 24"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>Active</span>' + esc(Theme.list[i].name) + '</span></button>';
    }
    $('themesBody').innerHTML = html;
    previews = [];
    var cards = $('themesBody').children;
    for (i = 0; i < cards.length; i++) {
      previews.push({ card: cards[i], id: Theme.list[i].id, el: cards[i].firstChild.firstChild, stage: null, dark: null });
      cards[i].onclick = function () { pickTheme(this.getAttribute('data-id')); };
    }
  }
  function sizePreviews() {
    for (var i = 0; i < previews.length; i++) {
      var p = previews[i], s = p.el.clientWidth / PV_W;
      p.el.style.height = Math.round(PV_H * s) + 'px';
      if (p.stage) { var t = 'scale(' + s + ')', st = p.stage.style; st.webkitTransform = t; st.MozTransform = t; st.msTransform = t; st.transform = t; }
    }
    // The dialog is as tall as its content, unless it fills the screen (phones).
    var d = $('themesDialog'), last = $('themesBody').lastChild;
    d.style.top = d.style.bottom = '';
    if (d.offsetLeft > 0) {
      var spare = Math.floor(($('themesBody').clientHeight - last.offsetTop - last.offsetHeight - 24) / 2);
      if (spare > 0) d.style.top = d.style.bottom = d.offsetTop + spare + 'px';
    }
    showPreviews();
  }
  function showPreviews() {
    var box = $('themesBody').getBoundingClientRect();
    for (var i = 0; i < previews.length; i++) {
      var p = previews[i], r = p.el.getBoundingClientRect();
      if (r.bottom < box.top || r.top > box.bottom) continue;
      if (p.dark !== Theme.dark) { p.dark = Theme.dark; Theme.scope(p.el, p.id, Theme.dark); }
      if (!p.stage) {
        p.el.innerHTML = '<span class="pv-stage">' + previewHtml(p.id) + '</span>';
        p.stage = p.el.firstChild;
        var t = 'scale(' + p.el.clientWidth / PV_W + ')', st = p.stage.style;
        st.webkitTransform = t; st.MozTransform = t; st.msTransform = t; st.transform = t;
        fitPreview(p);
      }
      window.AhoyWalls(p.stage, p.stage.querySelectorAll('.card'), Theme.tokens(p.id, p.dark), p.el.clientWidth / PV_W * (window.devicePixelRatio || 1));
    }
  }
  function fitPreview(p) {
    var t = Theme.tokens(p.id, Theme.dark), el = p.stage;
    shrink(el.querySelector('.price'), el.querySelector('.hl'), t.priceSize);
    fitWeather(el, t.tempSize);
  }
  function themesOpen() { return $('themes').style.display !== 'none'; }
  function refreshPreviews() { if (themesOpen()) showPreviews(); }
  function markTheme() {
    for (var i = 0; i < previews.length; i++) {
      var on = previews[i].id === Theme.id;
      previews[i].card.className = 'thcard' + (on ? ' on' : '');
      previews[i].card.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  function openThemes() {
    returnFocus = $('stylesBtn');
    $('themes').style.display = 'block';
    $('stage').setAttribute('aria-hidden', 'true');
    Theme.cls('modal-open', true);
    buildThemes(); markTheme(); sizePreviews();
    for (var i = 0; i < previews.length; i++) if (previews[i].id === Theme.id) previews[i].card.focus();
  }
  function closeThemes() {
    if (!themesOpen()) return;
    $('themes').style.display = 'none';
    $('themesBody').innerHTML = ''; previews = [];
    $('stage').removeAttribute('aria-hidden');
    Theme.cls('modal-open', false);
    if (returnFocus) returnFocus.focus();
  }
  // Esc closes, Tab stays inside, arrows, Home and End move between the themes.
  function themesKey(e, key) {
    var stops = [$('themesClose')], i, at = -1;
    for (i = 0; i < previews.length; i++) stops.push(previews[i].card);
    for (i = 0; i < stops.length; i++) if (stops[i] === document.activeElement) at = i;
    var to = -1, last = stops.length - 1, cols = 1;
    while (cols < previews.length && previews[cols].card.offsetTop === previews[0].card.offsetTop) cols++;
    if (key === 27) { closeThemes(); return stop(e); }
    if (key === 9) {
      if (e.shiftKey && at <= 0) to = last;
      else if (!e.shiftKey && (at === last || at < 0)) to = 0;
    } else if (key === 36) to = 1;
    else if (key === 35) to = last;
    else if (key === 37) to = Math.max(1, at - 1);
    else if (key === 39) to = Math.min(last, at + 1);
    else if (key === 38) to = at > cols ? at - cols : 0;
    else if (key === 40) to = at < 1 ? 1 : Math.min(last, at + cols);
    if (to < 0) return;
    stops[to].focus();
    return stop(e);
  }
  // ---------- settings dialog ----------
  // Every choice is saved at once. The dialog shows it right away and goes back if saving fails.
  var set = null, setBusy = 0, setPick = false, setFolders = null, setSearch = '';
  function api(method, path, body, done) {
    var x = new XMLHttpRequest();
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      var j = null;
      try { j = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && j) done(null, j); else done((j && j.error) || 'No connection', j);
    };
    x.open(method, path + (method === 'GET' ? (path.indexOf('?') < 0 ? '?' : '&') + '_=' + new Date().getTime() : ''), true);
    if (body) x.setRequestHeader('Content-Type', 'application/json');
    x.send(body ? JSON.stringify(body) : null);
  }
  function settingsOpen() { return $('settings').style.display !== 'none'; }
  function openSettings(pick) {
    set = null; setPick = pick === true; setFolders = null; setSearch = '';
    $('settings').style.display = 'block';
    $('stage').setAttribute('aria-hidden', 'true');
    Theme.cls('modal-open', true);
    setNote('');
    $('settingsBody').innerHTML = '<p class="small set-pad">Loading</p>';
    $('settingsClose').focus();
    if (!signedIn()) { set = { local: true, simple: { prices: simplePrices() } }; drawSettings(); return; }
    api('GET', 'api/settings', null, function (err, j) {
      if (!settingsOpen()) return;
      if (err) { $('settingsBody').innerHTML = ''; setNote('Settings could not be loaded. Close this and try again.'); return; }
      set = j;
      drawSettings();
      if (setPick) loadFolders();
    });
  }
  function closeSettings() {
    if (!settingsOpen()) return;
    $('settings').style.display = 'none';
    $('settingsBody').innerHTML = '';
    $('stage').removeAttribute('aria-hidden');
    Theme.cls('modal-open', false);
    if ($('settingsLink')) $('settingsLink').focus();
  }
  function setNote(text) { $('settingsNote').innerHTML = esc(text); $('settingsNote').style.display = text ? 'block' : 'none'; if (set) sizeSettings(); }
  var STATUS = { ok: 'Connected', expired: 'Access has expired', off: 'Not connected', none: 'Not connected' };
  function button(id, text, main) { return '<button type="button" class="cbtn' + (main ? ' cbtn-primary' : '') + '" id="' + id + '">' + text + '</button>'; }
  function connectButton(service) {
    var again = set[service] === 'expired' || set[service] === 'off';
    return '<a class="cbtn cbtn-primary" id="set-' + service + '-connect" href="api/auth/connect?service=' + service + '">' + (again ? 'Reconnect' : 'Connect') + '</a>';
  }
  function sourceCard(id, name, text, image, fit) {
    var on = set.source === id;
    return '<div class="srccol"><button type="button" class="srccard' + (on ? ' on' : '') + '" id="src-' + id + '" data-src="' + id + '" aria-pressed="' + on + '">' +
      '<span class="pv-frame"><span class="srcpic ' + fit + '"' + (image ? ' style="background-image:url(&quot;' + esc(image) + '&quot;)"' : '') + '></span></span>' +
      '<span class="th-name"><span class="th-on"><svg viewBox="0 0 24 24"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>Active</span>' + name + '</span>' +
      '<span class="srctext small">' + text + '</span></button></div>';
  }
  // The part of Settings that everybody has.
  function simpleSettings(first) {
    var names = [], on = set.simple.prices;
    for (var i = 0; i < tiles.length; i++) names.push(esc(tiles[i].label));
    return '<h3 class="heading set-pad' + (first ? '' : ' set-next') + '">Simple view</h3><div class="set-pad set-switch">' +
      '<button type="button" class="switch" role="switch" id="set-prices" aria-checked="' + on + '" aria-labelledby="set-prices-name"><i></i></button><span class="small" id="set-prices-name">Show prices</span></div>' +
      '<p class="small set-pad set-text">' + (names.join(' and ') || 'Two prices') + ', small, in the bottom corners.</p>';
  }
  function savePrices() {
    var on = !set.simple.prices;
    if (!set.local) { save({ simple: { prices: on } }); return; }
    set.simple.prices = on;
    store('simplePrices', on ? null : '0');
    drawSettings(); drawSimple();
  }
  function drawSettings() {
    var html = set.local ? '' : accountSettings();
    var focus = document.activeElement && document.activeElement.id;
    $('settingsBody').innerHTML = html + simpleSettings(!html);
    $('set-prices').onclick = savePrices;
    if (html) bindSettings();
    sizeSettings();
    if (focus && $(focus) && document.activeElement !== $(focus)) $(focus).focus();
  }
  function accountSettings() {
    var p = set.previews, i, html = '<h3 class="heading set-pad">Inspiration tile</h3><div class="srcrow">';
    html += sourceCard('photos', 'Photos', 'A beautiful new photo every day.', p.photos, 'cover') +
      sourceCard('design', 'Design', 'Curated graphic design, products and interiors.', p.design, 'cover') +
      sourceCard('mine', 'My folder', 'Images from your own Google Drive folder.', p.mine, 'contain') + '</div>';
    if (set.source === 'photos' && !setPick) {
      html += '<div class="set-pad set-row" role="group" aria-label="Photo topic">';
      for (i = 0; i < set.topics.length; i++) {
        var t = set.topics[i], on = t.id === set.topic;
        html += '<button type="button" class="cbtn' + (on ? ' cbtn-primary' : '') + '" id="topic-' + t.id + '" data-topic="' + t.id + '" aria-pressed="' + on + '">' + esc(t.label) + '</button>';
      }
      html += '</div>';
    }
    if (set.source === 'mine' || setPick || set.drive === 'ok') {
      html += '<div class="set-pad set-row"><p class="small"><b>Google Drive</b> \u00b7 ' + STATUS[set.drive] + (set.folder ? ' \u00b7 Folder: ' + esc(set.folder) : '') + '</p>';
      if (set.folderEmpty) html += '<p class="small">There are no images directly in this folder. Choose the folder that holds them.</p>';
      if (set.drive === 'ok') html += button('set-folder', set.folder ? 'Change folder' : 'Choose folder', !set.folder) + button('set-drive-off', 'Disconnect');
      else html += connectButton('drive');
      html += '</div>';
    }
    if (setPick && set.drive === 'ok') {
      html += '<div class="set-pad" id="folders"><label class="small" for="folderSearch">Choose the folder with your images</label>' +
        '<input id="folderSearch" type="text" autocomplete="off" spellcheck="false" placeholder="Search folders" value="' + esc(setSearch) + '">' +
        '<div class="folderlist" id="folderList"></div></div>';
    }
    html += '<h3 class="heading set-pad set-next">Reminders</h3><div class="set-pad set-row"><p class="small"><b>Google Tasks</b> \u00b7 ' + STATUS[set.tasks] + '</p>' +
      (set.tasks === 'ok' ? button('set-tasks-off', 'Disconnect') : connectButton('tasks')) + '</div>';
    return html;
  }
  function bindSettings() {
    var all = $('settingsBody').getElementsByTagName('button');
    for (var i = 0; i < all.length; i++) {
      if (all[i].getAttribute('data-src')) all[i].onclick = function () { chooseSource(this.getAttribute('data-src')); };
      if (all[i].getAttribute('data-topic')) all[i].onclick = function () { save({ topic: this.getAttribute('data-topic') }); };
    }
    if ($('set-folder')) $('set-folder').onclick = function () { setPick = true; drawSettings(); loadFolders(); };
    if ($('set-drive-off')) $('set-drive-off').onclick = function () { cutOff('drive'); };
    if ($('set-tasks-off')) $('set-tasks-off').onclick = function () { cutOff('tasks'); };
    if ($('folderSearch')) {
      drawFolders();
      var timer;
      $('folderSearch').onkeyup = function () {
        var v = this.value;
        if (v === setSearch) return;
        setSearch = v;
        clearTimeout(timer);
        timer = setTimeout(loadFolders, 300);
      };
    }
  }
  // As tall as its content, unless it fills the screen (phones).
  function sizeSettings() {
    var d = $('settingsDialog'), body = $('settingsBody');
    d.style.top = d.style.bottom = '';
    if (!(d.offsetLeft > 0) || !body.lastChild) return;
    var spare = Math.floor((body.parentNode.clientHeight - body.lastChild.offsetTop - body.lastChild.offsetHeight - 24) / 2);
    if (spare > 0) d.style.top = d.style.bottom = d.offsetTop + spare + 'px';
  }
  function chooseSource(source) {
    if (source === 'mine') {
      // Nothing changes until there is a folder to show.
      if (set.drive !== 'ok') { window.location.href = 'api/auth/connect?service=drive'; return; }
      if (!set.folder) { setPick = true; drawSettings(); loadFolders(); return; }
    }
    setPick = false;
    save({ source: source });
  }
  function save(patch) {
    var before = set, k, turn = ++setBusy, next = {};
    for (k in set) next[k] = set[k];
    if (patch.source) next.source = patch.source;
    if (patch.topic) next.topic = patch.topic;
    if (patch.simple) next.simple = patch.simple;
    set = next;
    setNote('');
    drawSettings();
    send('api/settings', patch, before, turn, 'Your choice could not be saved, so nothing changed. Try again.');
  }
  function cutOff(service) {
    setNote('');
    if (service === 'drive') setPick = false;
    send('api/disconnect', { service: service }, set, ++setBusy, SERVICE[service] + ' could not be disconnected. Try again.');
  }
  // Requests go out one after the other, so the last choice is also the last one saved.
  var setQueue = [], setSending = false;
  function send(path, body, before, turn, problem) {
    setQueue.push([path, body, before, turn, problem]);
    if (!setSending) sendNext();
  }
  function sendNext() {
    var q = setQueue.shift();
    if (!q) { setSending = false; return; }
    setSending = true;
    api('POST', q[0], q[1], function (err, j) {
      if (err) {
        // Later choices were made on top of this one: drop those too, and show what is really saved.
        setQueue = []; setBusy++;
        set = q[2];
        setNote(q[4]);
        if (settingsOpen()) drawSettings();
      } else {
        if (!j.source) { for (var k in q[2]) if (j[k] === undefined) j[k] = q[2][k]; }     // only what was saved came back
        simpleSaves++;                       // answers from before this are old
        if (q[3] === setBusy) { set = j; if (settingsOpen()) drawSettings(); }
        else for (var i = 0; i < setQueue.length; i++) setQueue[i][2] = j;
        load();
      }
      sendNext();
    });
  }
  var folderTurn = 0;
  function loadFolders() {
    var turn = ++folderTurn;
    api('GET', 'api/drive-folders' + (setSearch ? '?q=' + encodeURIComponent(setSearch) : ''), null, function (err, j) {
      if (turn !== folderTurn || !settingsOpen() || !set) return;
      if (err && j && j.access) { set.drive = 'expired'; drawSettings(); return; }
      setFolders = err ? 'failed' : j.folders;
      drawFolders();
    });
  }
  function drawFolders() {
    var box = $('folderList'), html = '';
    if (!box) return;
    if (!setFolders) html = '<p class="small">Loading</p>';
    else if (setFolders === 'failed') html = '<p class="small">Your folders could not be loaded. Search again to retry.</p>';
    else if (!setFolders.length) html = '<p class="small">No folders found</p>';
    else for (var i = 0; i < setFolders.length; i++) html += '<button type="button" class="folder small" data-id="' + esc(setFolders[i].id) + '">' + esc(setFolders[i].name) + '</button>';
    box.innerHTML = html;
    sizeSettings();
    var all = box.getElementsByTagName('button');
    for (i = 0; i < all.length; i++) all[i].onclick = function () {
      setPick = false;
      save({ folder: this.getAttribute('data-id'), source: 'mine' });
      if ($('src-mine')) $('src-mine').focus();
    };
  }
  // Esc closes, Tab stays inside.
  function settingsKey(e, key) {
    if (key === 27) { closeSettings(); return stop(e); }
    if (key !== 9) return;
    var stops = $('settingsDialog').querySelectorAll('button, a[href], input'), last = stops.length - 1, at = -1;
    for (var i = 0; i <= last; i++) if (stops[i] === document.activeElement) at = i;
    if (e.shiftKey ? at <= 0 : at === last || at < 0) { stops[e.shiftKey ? last : 0].focus(); return stop(e); }
  }
  // Back from Google after "Connect".
  function connectResult() {
    var service = q.connect, result = q.result;
    if (!SERVICE[service]) return;
    var ok = result === 'ok';
    var d = data && data.auth;
    if (!d || !d.name || d.paired) return;
    q.connect = '';
    // Everything is set: the tile already shows it.
    if (ok && (service === 'tasks' || data.inspiration && data.inspiration.tile.source === 'mine')) return;
    openSettings(ok);
    if (!ok) setNote(result === 'wrong' ? 'That was another Google account. Choose ' + (d.email || 'the one you signed in with') + '.' :
      result === 'failed' ? SERVICE[service] + ' could not be connected. Try again.' : SERVICE[service] + ' was not connected. Nothing changed.');
  }

  function stop(e) { if (e.preventDefault) e.preventDefault(); e.returnValue = false; return false; }

  function render() {
    renderWeather();
    drawMarket(0);
    drawMarket(1);
    renderNews($('news0'), data.news[0]);
    renderTasks();
    renderAccount();
    renderInspiration();
    lastMinute = -1;
    tick();
    connectResult();
  }

  // Google Tag Manager (d.gtm) and/or Google Analytics 4 (d.ga), once per page load,
  // after the dashboard has drawn. Cookieless unless the site turns cookies on
  // (GA_COOKIES=on). The address bar no longer has ?options by now, so no location
  // reaches Google, and signed-in visits are marked only as signed_in: yes.
  var gaStarted = false;
  function addScript(src) {
    var s = document.createElement('script');
    s.async = true;
    s.src = src;
    document.getElementsByTagName('head')[0].appendChild(s);
    return s;
  }
  function askConsent() {
    var box = $('consent');
    function answer(yes) {
      store('consent', yes ? 'yes' : 'no');
      if (yes && window.gtag) window.gtag('consent', 'update', { analytics_storage: 'granted' });
      box.style.display = 'none';
      return false;
    }
    $('consentYes').onclick = function () { return answer(true); };
    $('consentNo').onclick = function () { return answer(false); };
    box.style.display = 'block';
  }
  function analytics(d) {
    if (gaStarted || !(d.gtm || d.ga)) return;
    gaStarted = true;
    var dl = window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dl.push(arguments); };
    // Cookies only once this browser said yes (asked once), or when the site sets GA_COOKIES=on.
    var choice = store('consent');
    var storage = d.gaCookies || choice === 'yes' ? 'granted' : 'denied';
    window.gtag('consent', 'default', { analytics_storage: storage, ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    if (!d.gaCookies && !choice) askConsent();
    window.gtag('js', new Date());
    var loc = window.location;
    var pageLocation = loc.protocol + '//' + loc.host + loc.pathname;
    var signedIn = d.auth && d.auth.name ? 'yes' : 'no';
    dl.push({ page_location: pageLocation, signed_in: signedIn });
    if (d.ga) {
      window.gtag('config', d.ga, { page_location: pageLocation, page_title: document.title, signed_in: signedIn });
      addScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(d.ga));
    }
    if (d.gtm) {
      dl.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
      addScript('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(d.gtm));
    }
  }

  function url() {
    var p = [];
    if (opts.lat && opts.lon) { p.push('lat=' + encodeURIComponent(opts.lat), 'lon=' + encodeURIComponent(opts.lon)); }
    if (opts.place) p.push('place=' + encodeURIComponent(opts.place));
    if (opts.units) p.push('units=' + encodeURIComponent(opts.units));
    if (store('ranges')) p.push('ranges=' + encodeURIComponent(store('ranges')));
    p.push('_=' + new Date().getTime());
    return (window.DASHBOARD_API || 'api/dashboard') + '?' + p.join('&');
  }

  function load() {
    var x = new XMLHttpRequest(), done = false, since = layoutSaves, simpleSince = simpleSaves;
    var timer = setTimeout(function () { if (!done) { done = true; x.abort(); failed(); } }, 30000);
    x.onreadystatechange = function () {
      if (x.readyState !== 4 || done) return;
      done = true; clearTimeout(timer);
      if (x.status !== 200) return failed();
      var d;
      try { d = JSON.parse(x.responseText); } catch (e) { return failed(); }
      // A new version was deployed: reload to pick up the new page.
      if (d.deploy) {
        if (deploy === null) deploy = d.deploy;
        else if (d.deploy !== deploy) { reload(); if (!editor) return; }
      }
      data = d;
      for (var i = 0; i < d.markets.length; i++) takeMarket(i, d.markets[i]);
      inspBad = {};                 // an image that didn't load gets another chance
      skew = d.now - new Date().getTime();
      if (Math.abs(skew) < 3000) skew = 0;
      if (typeof d.offsetMin === 'number') offset = d.offsetMin;
      lastOk = new Date().getTime();
      // For theme.js: light or dark from the first paint of the next visit.
      if (d.weather && d.weather.today && d.weather.today.sunrise) store('sun', d.weather.today.sunrise + ',' + d.weather.today.sunset);
      var signed = !!(d.auth && d.auth.name), moved = takeLayout(d.layout, signed, since);
      takeSimple(d.simple, signed, d.auth && d.auth.paired, simpleSince);
      sendSimple();
      if (release) release(); else if (moved && !draft) layout();
      try { render(); } catch (e) { if (window.console) console.log(e); }
      loadOthers();
      try { analytics(d); } catch (e) {}
    };
    x.open('GET', url(), true);
    x.send(null);
  }
  function failed() { if (data === null) data = false; renderStatus(); drawSimple(); }

  // Optional browser location (?geo=browser). The default is the IP location Netlify sees.
  function browserLocation() {
    if (opts.geo !== 'browser' || !navigator.geolocation || (opts.lat && q.lat)) return;
    navigator.geolocation.getCurrentPosition(function (p) {
      var lat = p.coords.latitude.toFixed(2), lon = p.coords.longitude.toFixed(2);
      if (lat === opts.lat && lon === opts.lon) return;
      opts.lat = lat; opts.lon = lon; store('lat', lat); store('lon', lon);
      if (!q.place) { opts.place = ''; store('place', null); }
      load();
    }, function () {}, { timeout: 15000, maximumAge: 6 * 3600 * 1000 });
  }

  // Hide the cursor when the mouse rests, and in Simple view the buttons too.
  var idleTimer, mouseAt = '';
  function idle() { return /(^| )idle( |$)/.test(document.documentElement.className); }
  function wake() {
    Theme.cls('idle', false);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { Theme.cls('idle', true); }, simple ? 3000 : 4000);
  }
  // Browsers also say "the mouse moved" when the page changed under it, or has just opened there.
  function mouseMoved(e) {
    e = e || window.event;
    var at = e.clientX + ',' + e.clientY;
    if (at === mouseAt) return;
    var first = !mouseAt;
    mouseAt = at;
    if (!first) wake();
  }
  // The first tap in Simple view only brings the buttons back, also where a button is.
  var onlyWoke = false;
  function touched() { Theme.cls('touch', true); onlyWoke = simple && idle(); wake(); }
  function unlessWoke(fn) {
    return function () {
      if (onlyWoke) { onlyWoke = false; return; }
      fn();
      wake();
    };
  }

  // A page that scrolls keeps up and down for that. Only from its top or its end, when there is nothing
  // further that way and it has come to rest, do they change light and dark. way: -1 up, 1 down.
  var scrolledAt = 0;
  function still() { return new Date().getTime() - scrolledAt > 400; }
  function atEnd(way) {
    if (simple || !/(^| )scrolls( |$)/.test(document.documentElement.className)) return true;
    var y = window.pageYOffset || 0, room = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    return way < 0 ? y <= 1 : y >= room - 1;
  }
  // Where arrow keys and swipes to the side have work of their own: graphs, and anything to type in.
  function ownKeys(el) {
    for (; el && el.getAttribute; el = el.parentNode) if (el.getAttribute('data-hv') || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return true;
    return false;
  }

  // Swipes do what the arrow keys do, once per touch. The page follows the finger: to the left for the next
  // theme. The browser must not scroll, bounce or reload with the same finger. Two fingers still zoom,
  // and one still moves a zoomed page. In the full view the first bit of the way decides whether it is a
  // swipe or scrolling, and it takes a little more.
  var swipe = null;
  function swipeStart(e) {
    var t = e.touches, view = window.visualViewport;
    swipe = t.length === 1 && !dialogOpen() && !(view && view.scale > 1.01) ? { x: t[0].clientX, y: t[0].clientY, still: still(), on: simple, own: ownKeys(e.target) } : null;
  }
  function swipeMove(e) {
    if (!swipe) return;
    var x = e.touches[0].clientX - swipe.x, y = e.touches[0].clientY - swipe.y, wide = Math.abs(x), high = Math.abs(y), far = Math.max(wide, high);
    if (!swipe.on) {
      if (far < 6) return;
      if (e.cancelable === false || (wide < high * 1.3 ? !(swipe.still && atEnd(y > 0 ? -1 : 1)) : swipe.own)) { swipe = null; return; }
      swipe.on = true;
    }
    if (e.cancelable !== false) e.preventDefault();
    // Not when it is unclear which way it goes.
    if (swipe.done || far < (simple ? 40 : 64) || Math.min(wide, high) > far * 0.6) return;
    swipe.done = true;
    if (far === wide) stepTheme(x < 0 ? 1 : -1); else if (atEnd(y > 0 ? -1 : 1)) flipMode();
    wake();
  }
  function swipeEnd() { swipe = null; }

  // ---------- start ----------
  $('themeBtn').onclick = unlessWoke(cycleTheme);
  $('simpleBtn').onclick = unlessWoke(switchSimple);
  $('edgeLeft').onclick = function () { stepTheme(-1); };
  $('edgeRight').onclick = function () { stepTheme(1); };
  $('edgeUp').onclick = $('edgeDown').onclick = flipMode;
  $('mk0').onclick = clickMarket(0);
  $('mk1').onclick = clickMarket(1);
  $('insp').onclick = nextInspiration;
  $('inspImg').onkeydown = function (e) {
    e = e || window.event;
    var key = e.keyCode || e.which;
    if (key === 13 || key === 32) { nextInspiration(e); return stop(e); }
  };
  $('settingsClose').onclick = closeSettings;
  $('settings').onclick = function (e) { e = e || window.event; if ((e.target || e.srcElement) === $('settings')) closeSettings(); };
  $('pairClose').onclick = function () { $('pair').style.display = 'none'; return false; };
  $('stylesBtn').onclick = unlessWoke(openThemes);
  $('themesClose').onclick = closeThemes;
  $('themes').onclick = function (e) { e = e || window.event; if ((e.target || e.srcElement) === $('themes')) closeThemes(); };
  $('themesBody').onscroll = showPreviews;
  document.onkeydown = function (e) {
    e = e || window.event;
    var key = e.keyCode || e.which;
    onlyWoke = false;
    if (simple) wake();
    if (settingsOpen()) return settingsKey(e, key);
    if (key === 84 && !e.ctrlKey && !e.metaKey && !e.altKey) cycleTheme();  // T
    else if (themesOpen()) return themesKey(e, key);
    else if (editor) return editor.key(e, key);
    else if (simple && key === 27) { switchSimple(); return stop(e); }
    else if (key >= 37 && key <= 40 && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !dialogOpen() && (simple || !ownKeys(e.target || e.srcElement))) {
      var across = key === 37 || key === 39;
      if (!across && !(atEnd(key - 39) && still())) return;   // the page scrolls
      if (e.repeat) return stop(e);                       // holding the key would flicker
      if (across) stepTheme(key - 38); else flipMode();
      return stop(e);
    }
  };
  document.onmousemove = mouseMoved;
  if (document.addEventListener) {
    document.addEventListener('touchstart', touched, false);
    document.addEventListener('touchstart', swipeStart, false);
    document.addEventListener('touchmove', swipeMove, { passive: false });   // old browsers read "true", which is fine too
    document.addEventListener('touchend', swipeEnd, false);
    document.addEventListener('touchcancel', swipeEnd, false);
    window.addEventListener('scroll', function () { scrolledAt = new Date().getTime(); }, false);
  }
  var resizeTimer, lastWidth = screenWidth();
  window.onresize = function () {
    // Phones resize while scrolling, when the address bar hides. Only the width matters there.
    drawSimple();
    if (screenWidth() === lastWidth && lastWidth < PHONE) return;
    lastWidth = screenWidth();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { redraw(); if (themesOpen()) sizePreviews(); if (settingsOpen()) sizeSettings(); }, 150);
  };
  // Text is measured to fit its card, so measure again when a theme's fonts arrive.
  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener('loadingdone', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(function () { redraw(); for (var i = 0; i < previews.length; i++) if (previews[i].stage) fitPreview(previews[i]); }, 50); });
  }
  Hover.start();
  showSimple(simple, false);
  firstLayout();
  layout();
  applyTheme();
  tick();
  load();
  browserLocation();
  if (simple) Theme.cls('idle', true); else wake();
  setInterval(tick, 1000);
  setInterval(load, REFRESH);
  // Reload the whole page every 6 hours: picks up new deploys and keeps an old browser fresh.
  setTimeout(reload, 6 * 3600 * 1000);
})();
