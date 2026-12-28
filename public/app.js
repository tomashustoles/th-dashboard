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
  function fmt(n, d) {
    if (n == null || isNaN(n)) return '–';
    var neg = n < 0, s = Math.abs(n).toFixed(d), parts = s.split('.');
    var whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '−' : '') + whole + (parts[1] ? '.' + parts[1] : '');
  }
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
  if (q.reset) { var ks = OPTIONS; for (var r = 0; r < ks.length; r++) store(ks[r], null); }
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

  // ---------- layout ----------
  // 12 columns with gutters and 32 px margins, stretched to the full screen width.
  // Text size follows the screen too (1.0 on a 1680 x 1050 panel), within limits.
  // Phones get the same cards in one column (.phone in style.css), 424 layout pixels wide.
  var M = 32, G = 16, TOP = 64, PHONE = 700, PHONE_W = 424;
  var CARDS = ['greet', 'mk0', 'mk1', 'weather', 'cal', 'insp', 'news0', 'news1', 'tasks'];
  // Not innerWidth: phones report the width of an overflowing page there, not of the screen.
  function screenWidth() { return document.documentElement.clientWidth || window.innerWidth; }
  function layout() {
    var stage = $('stage'), st = stage.style;
    var vw = screenWidth(), vh = document.documentElement.clientHeight || window.innerHeight;
    var zooms = 'zoom' in st && !/Firefox/.test(navigator.userAgent);
    var phone = vw < PHONE;
    Theme.cls('phone', phone);
    if (phone) {
      Theme.cls('scrolls', true);
      st.width = (zooms ? PHONE_W : vw) + 'px'; st.height = 'auto';
      if (zooms) st.zoom = vw / PHONE_W;
      for (var i = 0; i < CARDS.length; i++) {
        var cs = $(CARDS[i]).style;
        cs.left = cs.top = cs.width = cs.height = '';
      }
      return;
    }
    var s = opts.scale ? parseFloat(opts.scale) : Math.min(vw / W, vh / H);
    if (!s || s <= 0) s = 1;
    s = Math.max(Math.min(0.7, vw / 1100), Math.min(1.6, s));
    var lw = Math.max(1100, vw / s), lh = vh / s;   // canvas in layout pixels
    if (lh < 860) lh = 1040;                         // too low for the cards, like a phone on its side: scroll instead
    st.width = lw + 'px'; st.height = lh + 'px';
    Theme.cls('scrolls', lw * s > vw + 1 || lh * s > vh + 1);
    if (zooms) {
      st.zoom = s;
    } else {
      var t = 'scale(' + s + ')';
      st.webkitTransform = t; st.MozTransform = t; st.msTransform = t; st.transform = t;
    }

    var gx = Theme.now.gap;                   // themes without boxes need more room between columns
    var col = (lw - 2 * M - 11 * gx) / 12;
    function x(c) { return M + c * (col + gx); }
    function span(n) { return n * col + (n - 1) * gx; }
    var avail = lh - TOP - M - 2 * G;
    var r3 = Math.round(avail * 0.39);
    var r1 = Math.round((avail - r3) * 4 / 7), r2 = avail - r3 - r1;
    var y2 = TOP + r1 + G, y3 = y2 + r2 + G;
    function place(id, c, n, top, h) {
      var e = $(id).style;
      e.left = Math.round(x(c)) + 'px'; e.width = Math.round(span(n)) + 'px';
      e.top = top + 'px'; e.height = h + 'px';
    }
    place('greet', 0, 8, TOP, r1);
    place('mk0', 0, 4, y2, r2);
    place('mk1', 4, 4, y2, r2);
    place('weather', 8, 4, TOP, r1 + G + r2);
    place('cal', 0, 3, y3, r3);
    place('insp', 3, 3, y3, r3);
    place('news0', 6, 3, y3, r3);
    place('news1', 9, 3, y3, r3);
    place('tasks', 9, 3, y3, r3);
  }
  // Inner width of a card, for the charts.
  // Dots and labels reach a little past it: into the padding, or 5 px in from the edge without padding.
  function inner(id) { return Math.max(200, Math.floor($(id).clientWidth - 2 * Theme.now.padX) - (Theme.now.padX < 5 ? 5 : 0)) || 464; }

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
    refreshPreviews();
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
    if (d.getUTCDate() !== lastDay) { lastDay = d.getUTCDate(); renderCalendar(d); }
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
    if (isPhone()) return fitMotif(card, Theme.now);     // the card grows with the text there
    var room = card.clientHeight - 24 - 40 - 12;         // bottom padding, clocks, air
    while (size > 32 && el.offsetTop + el.offsetHeight > room) {
      size -= 4;
      el.style.fontSize = size + 'px'; el.style.lineHeight = Math.round(size * line) + 'px';
    }
    fitMotif(card, Theme.now);
  }
  function isPhone() { return /(^| )phone( |$)/.test(document.documentElement.className); }
  // The shape in the corner gives way to the greeting and the clocks: smaller when they need the room, gone when they need it all.
  function fitMotif(card, tokens) {
    var full = tokens.motifSize.split(' '), w = parseFloat(full[0]), h = parseFloat(full[1]), k = 1;
    card.style.backgroundSize = '';
    if (!w || !document.createRange) return;
    var range = document.createRange(), box = card.getBoundingClientRect(), z = box.width / card.offsetWidth || 1;
    range.selectNodeContents(card.querySelector('.display'));
    var i, rects = [].slice.call(range.getClientRects()), clocks = card.querySelectorAll('.clock');
    for (i = 0; i < clocks.length; i++) rects.push(clocks[i].getBoundingClientRect());
    // For each piece of text: what is left beside it, or below it, whichever is more.
    for (i = 0; i < rects.length; i++) {
      k = Math.min(k, Math.max(((box.right - rects[i].right) / z - 12) / w, ((box.bottom - rects[i].bottom) / z - 4) / h));
    }
    if (k < 1) card.style.backgroundSize = k < 0.35 ? '0 0' : Math.round(w * k) + 'px ' + Math.round(h * k) + 'px';
  }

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
    html += '</tr></table><div class="yp" id="yp"></div>';
    $('cal').innerHTML = html;
    renderYear(d);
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
      '<div class="bar"><i style="width:' + pct.toFixed(2) + '%"></i></div>';
  }

  function renderStatus() {
    var el = $('status');
    if (!lastOk) { el.innerHTML = data === null ? 'Loading' : 'Offline'; return; }
    var t = new Date(lastOk + offset * 60000);
    var stale = new Date().getTime() - lastOk > 3 * REFRESH;
    el.innerHTML = (stale ? 'Offline \u00b7 last update ' : 'Updated ') + hm(t);
  }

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
  function icon(name) { return '<svg viewBox="0 0 24 24">' + (ICON[name] || ICON.cloud) + '</svg>'; }

  // ---------- weather ----------
  function hourlyChart(pts, w) {
    var h = 132, n = pts.length;
    if (!n) return '';
    var lo = 1e9, hi = -1e9, i;
    for (i = 0; i < n; i++) { lo = Math.min(lo, pts[i].temp); hi = Math.max(hi, pts[i].temp); }
    if (hi - lo < 4) { hi += 2; lo -= 2; }
    var x0 = 16, dx = (w - 32) / Math.max(1, n - 1), yTop = 26, yBot = 70;
    function X(k) { return x0 + k * dx; }
    function Y(t) { return yBot - (t - lo) / (hi - lo) * (yBot - yTop); }
    var path = '', svg = '';
    for (i = 0; i < n; i++) path += (i ? ' L' : 'M') + X(i).toFixed(1) + ' ' + Y(pts[i].temp).toFixed(1);
    svg += '<path class="ln" d="' + path + '" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    for (i = 0; i < n; i++) {
      var x = X(i).toFixed(1), y = Y(pts[i].temp);
      svg += '<circle class="' + (i ? 'dotbg' : 'dotfg') + '" cx="' + x + '" cy="' + y.toFixed(1) + '" r="4.5" stroke-width="2"/>';
      svg += '<text class="tx t" x="' + x + '" y="' + (y - 12).toFixed(1) + '" text-anchor="middle">' + deg(pts[i].temp) + '</text>';
      svg += '<text class="tx2" x="' + x + '" y="100" text-anchor="middle">' + esc(pts[i].label) + '</text>';
      if (pts[i].rain >= 10 && dx < 50 && isPhone()) {  // no room for the drops
        svg += '<text class="tx2" x="' + x + '" y="126" text-anchor="middle">' + pts[i].rain + '%</text>';
      } else if (pts[i].rain >= 10) {
        var sx = X(i) - (pts[i].rain >= 100 ? 23 : 19);
        svg += '<path class="tx2" transform="translate(' + sx.toFixed(1) + ',116)" d="M4 0C4 0 0 4.5 0 7a4 4 0 0 0 8 0C8 4.5 4 0 4 0z"/>';
        svg += '<text class="tx2" x="' + (sx + 11).toFixed(1) + '" y="126">' + pts[i].rain + '%</text>';
      }
    }
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + svg + '</svg>';
  }

  function renderWeather() {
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
      '<div class="wx-chart">' + hourlyChart(w.hourly, inner('weather')) + '</div>' +
      '<div class="wx-stats">' +
        '<div><span class="label">Humidity</span><span class="value">' + nw.humidity + '%</span></div>' +
        '<div><span class="label">Wind</span><span class="value">' + nw.wind + ' ' + w.windUnit + '</span></div>' +
        '<div><span class="label">Sunrise</span><span class="value">' + t.sunriseLabel + '</span></div>' +
        '<div><span class="label">Sunset</span><span class="value">' + t.sunsetLabel + '</span></div>' +
      '</div>';
    el.innerHTML = html;
    shrink(el.querySelector('.wx-temp'), el.querySelector('.wx-icon'), Theme.now.tempSize);
  }

  // ---------- markets ----------
  function spark(pts, prev, w) {
    var h = 64, n = pts.length;
    if (n < 2) return '';
    var lo = prev, hi = prev, i;
    for (i = 0; i < n; i++) { lo = Math.min(lo, pts[i]); hi = Math.max(hi, pts[i]); }
    if (hi === lo) { hi += 1; lo -= 1; }
    function X(k) { return k / (n - 1) * w; }
    function Y(v) { return 2 + (hi - v) / (hi - lo) * (h - 4); }
    var d = '';
    for (i = 0; i < n; i++) d += (i ? ' L' : 'M') + X(i).toFixed(1) + ' ' + Y(pts[i]).toFixed(1);
    var yp = Y(prev).toFixed(1);
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<path class="ln2" d="M0 ' + yp + ' H' + w + '" stroke-width="1" stroke-dasharray="2 4" fill="none"/>' +
      '<path class="ln" d="' + d + '" stroke-width="1.6" fill="none" stroke-linejoin="round"/>' +
      '<circle class="dotfg" cx="' + X(n - 1).toFixed(1) + '" cy="' + Y(pts[n - 1]).toFixed(1) + '" r="3.5"/></svg>';
  }

  function marketHtml(m, width) {
    var head = '<div class="hd"><span class="label">' + esc(m.label) + '</span>';
    if (m.error) return head + '</div><div class="err"><p class="title">Price unavailable</p><span class="caption">Trying again in 5 minutes.</span></div>';
    var up = m.change >= 0, d = m.decimals;
    return head + '<span class="caption hd-r">' + esc(m.source) + (m.open ? '' : ' \u00b7 Market closed') + '</span></div>' +
      '<div class="price"><span>' + esc(m.prefix) + fmt(m.price, d) + '</span></div>' +
      '<div class="chg small"><i class="dot ' + (up ? 'go' : 'down') + '"></i>' + esc(m.period) + ' ' +
        (up ? '+' : '\u2212') + esc(m.prefix) + fmt(Math.abs(m.change), d) + ' (' + (up ? '+' : '\u2212') + Math.abs(m.changePct).toFixed(2) + '%)</div>' +
      '<div class="hl caption"><div>High ' + esc(m.prefix) + fmt(m.high, d) + '</div><div>Low ' + esc(m.prefix) + fmt(m.low, d) + '</div></div>' +
      '<div class="spark">' + spark(m.points, m.prev, width) + '</div>';
  }
  function renderMarket(el, m) {
    if (!m) return;
    el.innerHTML = marketHtml(m, inner(el.id));
    if (!m.error) shrink(el.querySelector('.price'), el.querySelector('.hl'), Theme.now.priceSize);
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

  function renderNews(el, n) {
    if (!n) return;
    var html = '<div class="hd"><span class="label">' + esc(n.name) + '</span></div><div class="list">';
    if (!n.items.length) {
      html += '<div class="empty"><p class="heading">No headlines</p><span class="caption">' + (n.error ? 'The feed did not answer. Trying again in 5 minutes.' : 'The feed is empty.') + '</span></div>';
    }
    for (var i = 0; i < n.items.length; i++) {
      var it = n.items[i];
      html += '<div class="item"><b>' + esc(it.title) + '</b><span class="caption">' + ago(it.ageMin) + '</span></div>';
    }
    el.innerHTML = html + '</div>';
    fitList(el.lastChild);
  }

  // ---------- inspiration ----------
  // Images from the TH Inspiration artifact, one every 10 minutes.
  // The order is a fixed shuffle, so every image shows once before any repeats.
  var insp = null, inspStep = 0, inspShown = '';
  var INSP_EVERY = 10 * 60 * 1000;
  function loadInspiration() {
    var x = new XMLHttpRequest();
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      if (x.status !== 200) { setTimeout(loadInspiration, REFRESH); return; }
      try { insp = JSON.parse(x.responseText); } catch (e) { return; }
      renderInspiration();
    };
    x.open('GET', 'inspiration/index.json', true);
    x.send(null);
  }
  // The list in use: the person's Drive folder when signed in and it has images, else the public set.
  // Items are [id, name, tags, source, colour]; Drive items are [id, name].
  function inspList() {
    var mine = data && data.inspiration;
    if (mine && mine.items && mine.items.length) return { items: mine.items, drive: true };
    return { items: insp || [], drive: false, mine: mine };
  }
  function renderInspiration(force) {
    var L = inspList(), list = L.items, n = list.length;
    // An empty or missing Drive folder falls through to the public images below.
    if (L.mine && L.mine.error) {
      // Signed in, but Drive failed: say why.
      if (inspShown === -2 && !force) return;
      inspShown = -2;
      $('inspImg').style.backgroundImage = 'none';
      $('inspImg').style.backgroundColor = 'transparent';
      var why = (L.mine.reason ? esc(L.mine.reason) : 'Google Drive did not answer.') + ' Trying again in 10 minutes.';
      $('inspImg').innerHTML = '<div class="empty"><p class="heading">Drive unavailable</p><span class="caption">' + why + '</span></div>';
      $('inspCap').innerHTML = '';
      $('inspCount').innerHTML = '';
      return;
    }
    if (!n) return;
    var slot = Math.floor((new Date().getTime() + skew) / INSP_EVERY) + inspStep;
    var pos = ((slot % n) + n) % n;
    var i = (pos * 7919) % n;    // 7919 is prime and shares no factor with n, so this visits every image
    var key = (L.drive ? 'd' : 'p') + i;
    if (key === inspShown && !force) return;
    inspShown = key;
    var it = list[i], img = $('inspImg');
    img.innerHTML = '';
    img.style.backgroundColor = L.drive ? 'transparent' : it[4];
    img.style.backgroundImage = 'url(' + (L.drive ? 'api/insp-image?id=' + encodeURIComponent(it[0]) : 'inspiration/' + it[0] + '.jpg') + ')';
    var sub = L.drive ? 'From your Google Drive' : esc(it[2]) + (it[3] ? ' \u00b7 ' + esc(it[3]) : '');
    $('inspCap').innerHTML = '<b>' + esc(it[1]) + '</b><span class="caption">' + sub + '</span>';
    $('inspCount').innerHTML = fmt(pos + 1, 0) + ' of ' + fmt(n, 0);
  }

  // ---------- reminders (signed in) ----------
  function renderTasks() {
    var t = data.tasks, signedIn = !!t;
    $('tasks').style.display = signedIn ? 'block' : 'none';
    $('news1').style.display = signedIn ? 'none' : 'block';
    if (!signedIn) return;
    var html = '<div class="hd"><span class="label">Reminders</span>' +
      (t.items.length ? '<span class="caption hd-r">' + t.items.length + ' open</span>' : '') + '</div><div class="list">';
    if (t.error) html += '<div class="empty"><p class="heading">Reminders unavailable</p><span class="caption">' +
      (t.reason ? esc(t.reason) : 'Google did not answer.') + ' Trying again in 5 minutes.</span></div>';
    else if (!t.items.length) html += '<div class="empty"><p class="heading">All done</p><span class="caption">Nothing open in Google Tasks.</span></div>';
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
    if (!a || !a.enabled) { el.innerHTML = signinNote; return; }
    if (a.name) {
      el.innerHTML = '<b>' + esc(a.name) + '</b> \u00b7 <a id="pairLink">Pair a device</a> \u00b7 <a href="api/auth/logout">Sign out</a>';
      $('pairLink').onclick = openPair;
    } else {
      el.innerHTML = (signinNote ? signinNote + ' \u00b7 ' : '') + '<a href="api/auth/login">Sign in with Google</a>';
    }
  }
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
  var PV_W = 860, PV_H = 562, returnFocus = null, previews = [];
  var SAMPLE = { label: 'BTC-USD', prefix: '$', decimals: 0, price: 97412, prev: 96320, change: 1092, changePct: 1.13, high: 97834, low: 95523, source: 'Coinbase', period: '24h', open: true,
    points: [96320, 96180, 95900, 96050, 96420, 96300, 96750, 96640, 97050, 96900, 97200, 97010, 97380, 97250, 97600, 97412] };
  function previewHtml(gap) {
    var w2 = (804 - gap) / 2, d = now(), w = data && data.weather, m = data && data.markets && data.markets[0];
    function card(cls, x, y, wd, h, html) { return '<div class="card ' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:' + wd + 'px;height:' + h + 'px">' + html + '</div>'; }
    return '<span class="brand">Ahoy<span>Board</span></span>' +
      card('hero', 28, 52, 804, 240, '<div class="hd"><span class="label">' + esc(data && data.place || 'Prague') + ' \u00b7 Week ' + isoWeek(d) + '</span></div>' +
        '<div class="display">' + greetingWord(d) + ', it\u2019s <span class="accent">' + hm(d) + '</span>.<br>Today is ' + DAYS[d.getUTCDay()] + '.</div>') +
      card('market', 28, 308, w2, 226, marketHtml(m && !m.error ? m : SAMPLE, w2 - 72)) +
      card('pv-wx', 28 + w2 + gap, 308, w2, 226, '<div class="hd"><span class="label">Weather</span></div><div class="wx-top"><div class="wx-temp"><span>' + deg(w ? w.now.temp : 12) + '</span></div>' +
        '<div class="wx-icon">' + icon(w ? w.now.icon : 'partly') + '</div><div class="wx-cond"><span class="heading">' + esc(w ? w.now.text : 'Partly cloudy') + '</span></div></div>');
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
    showPreviews();
  }
  function showPreviews() {
    var box = $('themesBody').getBoundingClientRect();
    for (var i = 0; i < previews.length; i++) {
      var p = previews[i], r = p.el.getBoundingClientRect();
      if (r.bottom < box.top || r.top > box.bottom) continue;
      if (p.dark !== Theme.dark) { p.dark = Theme.dark; Theme.scope(p.el, p.id, Theme.dark); }
      if (!p.stage) {
        p.el.innerHTML = '<span class="pv-stage">' + previewHtml(Theme.tokens(p.id, Theme.dark).gap) + '</span>';
        p.stage = p.el.firstChild;
        var t = 'scale(' + p.el.clientWidth / PV_W + ')', st = p.stage.style;
        st.webkitTransform = t; st.MozTransform = t; st.msTransform = t; st.transform = t;
        fitPreview(p);
      }
    }
  }
  function fitPreview(p) {
    var t = Theme.tokens(p.id, Theme.dark), el = p.stage;
    fitMotif(el.querySelector('.hero'), t);
    shrink(el.querySelector('.price'), el.querySelector('.hl'), t.priceSize);
    shrink(el.querySelector('.wx-temp'), el.querySelector('.wx-icon'), t.tempSize);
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
  function stop(e) { if (e.preventDefault) e.preventDefault(); e.returnValue = false; return false; }

  function render() {
    renderWeather();
    renderMarket($('mk0'), data.markets[0]);
    renderMarket($('mk1'), data.markets[1]);
    renderNews($('news0'), data.news[0]);
    renderNews($('news1'), data.news[1]);
    renderTasks();
    renderAccount();
    renderInspiration(true);
    lastMinute = -1;
    tick();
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
    p.push('_=' + new Date().getTime());
    return (window.DASHBOARD_API || 'api/dashboard') + '?' + p.join('&');
  }

  function load() {
    var x = new XMLHttpRequest(), done = false;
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
        else if (d.deploy !== deploy) { window.location.reload(); return; }
      }
      data = d;
      skew = d.now - new Date().getTime();
      if (Math.abs(skew) < 3000) skew = 0;
      if (typeof d.offsetMin === 'number') offset = d.offsetMin;
      lastOk = new Date().getTime();
      // For theme.js: light or dark from the first paint of the next visit.
      if (d.weather && d.weather.today && d.weather.today.sunrise) store('sun', d.weather.today.sunrise + ',' + d.weather.today.sunset);
      try { render(); } catch (e) { if (window.console) console.log(e); }
      try { analytics(d); } catch (e) {}
    };
    x.open('GET', url(), true);
    x.send(null);
  }
  function failed() { if (data === null) data = false; renderStatus(); }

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

  // Hide the cursor when the mouse rests.
  var idleTimer;
  function wake() {
    Theme.cls('idle', false);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { Theme.cls('idle', true); }, 4000);
  }

  // ---------- start ----------
  $('themeBtn').onclick = cycleTheme;
  $('insp').onclick = function () { inspStep++; renderInspiration(); };
  $('pairClose').onclick = function () { $('pair').style.display = 'none'; return false; };
  $('stylesBtn').onclick = openThemes;
  $('themesClose').onclick = closeThemes;
  $('themes').onclick = function (e) { e = e || window.event; if ((e.target || e.srcElement) === $('themes')) closeThemes(); };
  $('themesBody').onscroll = showPreviews;
  document.onkeydown = function (e) {
    e = e || window.event;
    var key = e.keyCode || e.which;
    if (key === 84 && !e.ctrlKey && !e.metaKey && !e.altKey) cycleTheme();  // T
    else if (themesOpen()) return themesKey(e, key);
  };
  document.onmousemove = wake;
  var resizeTimer, lastWidth = screenWidth();
  window.onresize = function () {
    // Phones resize while scrolling, when the address bar hides. Only the width matters there.
    if (screenWidth() === lastWidth && lastWidth < PHONE) return;
    lastWidth = screenWidth();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { redraw(); if (themesOpen()) sizePreviews(); }, 150);
  };
  // Text is measured to fit its card, so measure again when a theme's fonts arrive.
  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener('loadingdone', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(function () { redraw(); for (var i = 0; i < previews.length; i++) if (previews[i].stage) fitPreview(previews[i]); }, 50); });
  }
  layout();
  applyTheme();
  tick();
  load();
  loadInspiration();
  browserLocation();
  wake();
  setInterval(tick, 1000);
  setInterval(load, REFRESH);
  // Reload the whole page every 6 hours: picks up new deploys and keeps an old browser fresh.
  setTimeout(function () { window.location.reload(); }, 6 * 3600 * 1000);
})();
