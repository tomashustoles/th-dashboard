/* Turns a theme from themes.js into CSS variables. Runs in the page head, before
   anything is drawn, so the saved theme and mode are there from the first paint.

   Theme and mode are two separate settings on this machine:
     dash.style   a theme id from themes.js      (?style=block)
     dash.theme   the mode: auto, light or dark  (?theme=dark)
   And whether Simple view was on (see app.js), so the other view never flashes.

   Browsers without CSS variables (Safari 9.0 and older) get the same stylesheet
   with every variable already filled in. Plain ES5. */
(function () {
  var THEMES = window.AHOY_THEMES, BASE = window.AHOY_BASE;
  var html = document.documentElement;
  var hasVars = !!(window.CSS && window.CSS.supports && window.CSS.supports('color', 'var(--a)'));
  var LATIN = 'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+2000-206F,U+20AC,U+2122,U+2190-2193,U+2212,U+2215,U+FEFF,U+FFFD';
  var LATIN_EXT = 'U+100-130,U+132-151,U+154-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+1E00-1EFF,U+20A0-20AB,U+20AD-20C0';

  function read(k) { try { return window.localStorage.getItem('dash.' + k) || ''; } catch (e) { return ''; } }
  function param(k) { var m = new RegExp('[?&]' + k + '=([^&]*)').exec(window.location.search); return m ? decodeURIComponent(m[1]) : null; }

  function find(id) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return THEMES[0];
  }

  // ---------- html classes ----------
  function cls(name, on) {
    var c = (' ' + html.className + ' ').replace(' ' + name + ' ', ' ') + (on ? name : '');
    c = c.replace(/^\s+|\s+$/g, '').replace(/\s+/g, ' ');
    if (c !== html.className) html.className = c;
  }

  // ---------- tokens ----------
  // One wall below a card, for cards that stand alone or in one column (phones). walls.js draws the others.
  function drop(t) {
    if (!t.wallFront) return t.cardShadow;
    var s = t.cardShadow, n = 28;
    for (var i = 1; i <= n; i++) {
      var c = '#';
      for (var k = 1; k < 7; k += 2) {
        var a = parseInt(t.wallFront.slice(k, k + 2), 16), b = parseInt(t.bg.slice(k, k + 2), 16);
        c += ('0' + Math.round(a + (b - a) * i / (n + 4)).toString(16)).slice(-2);
      }
      s += ', 0 ' + 2 * i + 'px 0 ' + -i + 'px ' + c;
    }
    return s;
  }
  function rgba(hex, a) {
    return 'rgba(' + parseInt(hex.slice(1, 3), 16) + ',' + parseInt(hex.slice(3, 5), 16) + ',' + parseInt(hex.slice(5, 7), 16) + ',' + a + ')';
  }
  // Every token of a theme in one mode, as plain values.
  function tokens(theme, dark) {
    var t = {}, k, c = dark ? theme.dark : theme.light, look = theme.look || {};
    for (k in BASE) t[k] = BASE[k];
    for (k in look) t[k] = look[k];
    for (k in c) t[k] = c[k];
    function or(name, value) { if (t[name] === undefined) t[name] = value; }
    or('pageText', t.text); or('pageMuted', t.muted); or('buttonText', t.bg);
    or('hero', t.surface); or('heroText', t.text); or('heroMuted', t.muted); or('heroAccent', t.accent);
    or('rule', t.border); or('active', t.text); or('activeText', t.bg);
    or('panel', t.surface); or('panelBorder', t.border); or('pill', t.surface); or('focus', t.pageText);
    or('scrim', rgba(t.bg, 0.86)); or('hover', rgba(t.pageText, 0.1)); or('shadow', 'none');
    or('sky', t.surface); or('skyText', t.text); or('skyMuted', t.muted); or('skyRule', t.rule);
    or('skyChart1', t.chart1); or('skyChart2', t.chart2); or('skyChart3', t.chart3);
    or('skyNumber', t.skyText);
    or('market1', t.surface); or('market2', t.surface); or('marketText', t.text); or('marketMuted', t.muted);
    or('price1', t.marketText); or('price2', t.marketText); or('priceChart1', t.chart1); or('priceChart2', t.chart1);
    or('marketChart2', t.chart2); or('marketChart3', t.chart3); or('marketUp', t.success); or('marketDown', t.danger);
    or('news', t.surface); or('newsText', t.text); or('newsMuted', t.muted); or('newsRule', t.rule);
    or('art1', t.skyText); or('art2', t.accent); or('art3', t.chart2); or('cast', t.chart2);
    or('heroArt1', t.heroText); or('heroArt2', t.heroAccent); or('heroArt3', t.heroAccent); or('heroDay', t.heroAccent);
    or('simpleFont', t.fontDisplay); or('simpleWeight', t.displayWeight); or('simpleTracking', t.displayTracking); or('simpleBody', t.fontBody);
    or('cardShadow', 'none'); or('cardDrop', drop(t)); or('chartFill', t.surface); or('chartFade', '0');
    // On a phone the greeting is smaller.
    t.displaySizePhone = Math.round(t.displaySize * 0.68);
    t.displayLinePhone = Math.round(t.displayLine * 0.68);
    return t;
  }
  // heroText -> --hero-text, chart1 -> --chart-1. Numbers are px, except font weights.
  var UNITLESS = /Weight$|^strong$|^medium$/;
  function each(t, fn) {
    for (var k in t) fn('--' + k.replace(/([A-Z0-9]+)/g, '-$1').toLowerCase(), typeof t[k] === 'number' && !UNITLESS.test(k) ? t[k] + 'px' : String(t[k]));
  }
  function vars(t) { var s = ''; each(t, function (k, v) { s += k + ':' + v + ';'; }); return s; }

  // ---------- old browsers: fill the variables in ----------
  var source = null, sheet = null;
  function fill(css, t) {
    var map = {};
    each(t, function (k, v) { map[k] = v; });
    for (var i = 0; i < 3 && /var\(/.test(css); i++) css = css.replace(/var\((--[a-z0-9-]+)\)/g, function (m, k) { return map[k]; });
    return css;
  }
  function original() {
    if (source !== null) return source;
    var links = document.getElementsByTagName('link'), x = new XMLHttpRequest();
    source = '';
    for (var i = 0; i < links.length; i++) if (links[i].rel === 'stylesheet') sheet = links[i];
    if (!sheet) return source;
    try { x.open('GET', sheet.href, false); x.send(null); source = x.responseText.replace(/\/\*[\s\S]*?\*\//g, ''); } catch (e) {}
    return source;
  }
  // The same rules, limited to one element: how each preview gets its own theme there.
  function scoped(css, scope) {
    return css.replace(/@media[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '').replace(/([^{}]+)\{([^}]*)\}/g, function (m, sel, body) {
      if (!/var\(/.test(body) || /^\s*@/.test(sel)) return '';
      return sel.replace(/(^|,)\s*/g, '$1' + scope + ' ') + '{' + body + '}\n';
    });
  }

  function style(id, css) {
    var el = document.getElementById(id);
    if (!el) { el = document.createElement('style'); el.id = id; document.getElementsByTagName('head')[0].appendChild(el); }
    if (el.styleSheet) el.styleSheet.cssText = css; else { while (el.firstChild) el.removeChild(el.firstChild); el.appendChild(document.createTextNode(css)); }
  }

  // ---------- fonts: only for themes that are on screen ----------
  var loaded = {};
  function fonts(theme, preload) {
    var css = '', list = theme.fonts || [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i], o = f[4] || {};
      if (preload && hasVars) {
        var l = document.createElement('link');
        l.rel = 'preload'; l.as = 'font'; l.type = 'font/woff2'; l.crossOrigin = 'anonymous'; l.href = '/fonts/' + f[1] + '.woff2';
        document.getElementsByTagName('head')[0].appendChild(l);
      }
      if (loaded[f[1]]) continue;
      loaded[f[1]] = 1;
      for (var e = o.ext ? 1 : 0; e >= 0; e--) {
        var file = '/fonts/' + f[1] + (e ? '-ext' : '');
        css += '@font-face{font-family:"' + f[0] + '";font-weight:' + f[2] + ';font-style:' + f[3] + ';font-display:swap;' +
          'src:url(' + file + '.woff2) format("woff2"),url(' + file + '.woff) format("woff");unicode-range:' + (e ? LATIN_EXT : LATIN) + '}\n';
      }
    }
    if (css) style('fonts-' + theme.id, css);
  }

  // ---------- light or dark ----------
  // Night by the last known sunrise and sunset (app.js saves them), else 19:00 to 7:00.
  function night() {
    var s = read('sun').split(','), DAY = 864e5, d = new Date();
    if (s.length === 2 && +s[0] && +s[1]) {
      var t = d.getTime() % DAY, up = s[0] % DAY, down = s[1] % DAY;
      return up < down ? t < up || t > down : t < up && t > down;
    }
    return d.getHours() < 7 || d.getHours() >= 19;
  }

  var api = window.AhoyTheme = {
    list: THEMES, id: null, dark: null, now: null, icons: {}, big: {}, cls: cls, night: night,
    // Show a theme on the whole page. An unknown id gives the default theme.
    apply: function (id, dark, first) {
      var theme = find(id), t;
      if (theme.id === api.id && !!dark === api.dark) return false;
      api.id = theme.id; api.dark = !!dark; t = api.now = tokens(theme, dark); api.icons = theme.icons || {}; api.big = theme.big || {};
      fonts(theme, first);
      cls('dark', dark); cls('light', !dark);
      html.setAttribute('data-theme', theme.id);
      if (hasVars) style('theme-vars', ':root{' + vars(t) + '}');
      else { var css = original(); if (css) { style('theme-vars', fill(css, t)); sheet.disabled = true; } }
      var metas = document.getElementsByTagName('meta');
      for (var i = 0; i < metas.length; i++) if (metas[i].name === 'theme-color') metas[i].content = t.bg;
      return true;
    },
    // Show a theme inside one element only.
    scope: function (el, id, dark) {
      var theme = find(id), t = tokens(theme, dark);
      fonts(theme);
      if (!hasVars) { el.id = 'scope-' + theme.id; style('scope-css-' + theme.id, fill(scoped(original(), '#' + el.id), t)); }
      api.freeze(el, t);
      el.style.background = t.bg; el.style.fontFamily = t.fontBody;
    },
    // Keep one element in these tokens whatever the page changes to. False where that can't be done.
    freeze: function (el, t) {
      if (hasVars) each(t, function (k, v) { el.style.setProperty(k, v); });
      el.style.color = t.pageText; el.style.fontFamily = t.simpleBody;
      return hasVars;
    },
    // Get the fonts of a theme before it is shown, so its type doesn't jump.
    warm: function (id) {
      var theme = find(id), list = theme.fonts || [];
      fonts(theme);
      if (document.fonts && document.fonts.load) for (var i = 0; i < list.length; i++) document.fonts.load(list[i][2] + ' 20px "' + list[i][0] + '"', 'a0');
    },
    tokens: function (id, dark) { return tokens(find(id), dark); },
    iconsOf: function (id) { return find(id).icons || {}; }
  };

  var reset = param('reset');
  var mode = param('theme') || (reset ? '' : read('theme')) || 'auto';
  api.apply(param('style') || (reset ? '' : read('style')), mode === 'dark' || (mode === 'auto' && night()), true);
  if (!/\/pair/.test(window.location.pathname || '') && !reset && (read('simpleAccount') || read('simple')).charAt(0) === '1') { cls('simple', true); cls('idle', true); }
})();
