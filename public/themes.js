/* AhoyBoard themes. The only place that knows about any single theme.

   To add a theme, add one entry to AHOY_THEMES. Nothing else needs to change:
   the picker, the previews, the fonts and the tests all read this list.

   An entry has:
     id, name      id is what gets saved, so keep it stable
     look          type, shape and graph style. Only what differs from AHOY_BASE
     icons         its own drawings for the weather and the advice, by name (see ICON in app.js).
                   A missing one falls back to the default line icon
     fonts         files in /fonts, loaded only while the theme is active or previewed:
                   [family, file, weight, style, options]
                     ext: 1       there is a Latin Extended file too (body fonts: names, places, tasks)
     light, dark   colours. Required: bg surface text muted border accent success warning danger
                   chart1 (line, fill) chart2 (reference, echoes) chart3 (latest value).
                   Optional, with the default in brackets:
                     hero heroText heroMuted heroAccent   the greeting card (surface text muted accent)
                     sky skyText skyMuted skyRule         the weather card (surface text muted rule)
                     skyChart1 skyChart2 skyChart3        its graph (chart1 chart2 chart3)
                     art1 art2 art3                       the inks of the icons (skyText accent chart2)
                     rule                                 divider lines inside cards (border)
                     active activeText                    today, progress bar (text, bg)
                     panel panelBorder                    dialogs (surface, border)
                     pill                                 labels on the inspiration image (surface)
                     cardShadow                           light on the edges of the cards (none)
                     wallTop wallSide wallFront           walls below the cards, as if they were rooftops
                                                          (none, see walls.js): facing up, sideways and down the page
                     chartFill chartFade                  gradient under a 'line' graph: colour and strength '0' to '1' (none)
                     scrim hover shadow focus             (from bg and text)

   Colours become CSS variables (heroText -> --hero-text) that style.css uses. Plain ES5. */

(function () {
  var SYSTEM = '"Helvetica Neue", Helvetica, Inter, Arial, sans-serif';

  // Type and shape of the default look. Every theme starts from these.
  window.AHOY_BASE = {
    fontBody: SYSTEM, fontDisplay: SYSTEM, fontNumber: SYSTEM, fontBrand: SYSTEM,
    // the greeting: size and line height in px, chosen so its longest first line fits
    displaySize: 56, displayLine: 60, displayWeight: 700, displayTracking: '-0.03em',
    headingWeight: 700, headingTracking: '-0.01em',
    priceSize: 48, priceWeight: 700, priceTracking: '-0.02em',
    tempSize: 112, tempWeight: 400, tempTracking: '-0.05em',
    strong: 700, medium: 600,
    labelWeight: 600, labelCase: 'uppercase', labelTracking: '0.12em',
    brandSize: 17, brandWeight: 700, brandTracking: '-0.02em',
    radius: '24px', radiusSmall: '12px', radiusField: '16px', radiusPill: '9999px',
    borderWidth: '0', gap: 16,
    // graphs: 'line', 'blocks' or 'contour' (charts.js); iconSize is the weather icon and skyTop the room around it in px,
    // todayShadow a box-shadow around today in the calendar
    chart: 'line', iconSize: 96, skyTop: 164, todayShadow: 'none'
  };

  function art(size, body) { return '<svg class="art" viewBox="0 0 ' + size + ' ' + size + '">' + body + '</svg>'; }
  function n1(n) { return Math.round(n * 10) / 10; }
  function disc(c, x, y, r) { return '<circle class="' + c + '" cx="' + n1(x) + '" cy="' + n1(y) + '" r="' + n1(r) + '"/>'; }
  function shape(c, d, t) { return '<path class="' + c + '" d="' + d + '"' + (t ? ' transform="' + t + '"' : '') + '/>'; }
  // A moon: the part of circle 1 that circle 2 doesn't cover.
  function crescent(x1, y1, r1, x2, y2, r2) {
    var dx = x2 - x1, dy = y2 - y1, d = Math.sqrt(dx * dx + dy * dy), a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
    if (d >= r1 + r2 || a * a >= r1 * r1) return '';
    var h = Math.sqrt(r1 * r1 - a * a), mx = x1 + a * dx / d, my = y1 + a * dy / d;
    var ax = mx + h * dy / d, ay = my - h * dx / d, bx = mx - h * dy / d, by = my + h * dx / d;
    return 'M' + n1(ax) + ' ' + n1(ay) + 'A' + n1(r1) + ' ' + n1(r1) + ' 0 ' + (a > 0 ? 1 : 0) + ' 0 ' + n1(bx) + ' ' + n1(by) + 'A' + n1(r2) + ' ' + n1(r2) + ' 0 ' + (a > d ? 1 : 0) + ' 1 ' + n1(ax) + ' ' + n1(ay) + 'z';
  }

  // ---------- Brut: solid discs, arches and quarter circles, a hairline apart ----------
  // Classes: a b c are the three inks as fills, gap is a shape in the colour of the card.
  function brut() {
    var k, sun = '', sunSmall = '', i = {};
    for (k = 0; k < 8; k++) sun += '<rect class="a" x="53" y="3" width="14" height="19" transform="rotate(' + k * 45 + ' 60 60)"/>';
    // A cloud is a quarter circle, an arch and a quarter circle.
    function cloud(x, y, c1, c2, c3) {
      return '<g transform="translate(' + x + ' ' + y + ')">' + shape(c1, 'M0 28A28 28 0 0 1 28 0V28z') + shape(c2, 'M31 28V2a24 24 0 0 1 48 0V28z') + shape(c3, 'M82 28V-6A34 34 0 0 1 112 28z') + '</g>';
    }
    // The same cloud in the colour of the card and a little bigger: cuts a hairline into whatever is behind.
    function gapCloud(x, y) { return cloud(x, y, 'edge', 'edge', 'edge') + '<g transform="translate(' + x + ' ' + y + ')"><path class="edge" d="M28 14H86V28H28z"/></g>'; }
    function bars(y, c, h) { var s = ''; for (k = 0; k < 4; k++) s += shape(c, 'M' + (20 + k * 25) + ' ' + y + 'h12l-' + n1(h * 0.36) + ' ' + h + 'h-12z'); return s; }
    i.clear = art(120, sun + disc('c', 60, 60, 31));
    i['clear-night'] = art(120, shape('a', crescent(58, 62, 50, 82, 44, 42)) + disc('c', 92, 34, 9));
    i.partly = art(120, disc('c', 78, 42, 34) + gapCloud(4, 74) + cloud(4, 74, 'a', 'a', 'a'));
    i['partly-night'] = art(120, shape('c', crescent(84, 38, 33, 98, 27, 27)) + gapCloud(4, 74) + cloud(4, 74, 'a', 'a', 'a'));
    i.cloud = art(120, shape('b', 'M52 84V44a26 26 0 0 1 52 0V84z') + gapCloud(4, 70) + cloud(4, 70, 'a', 'a', 'a'));
    i.fog = art(120, disc('a', 60, 60, 52) + '<rect class="gap" x="0" y="44" width="120" height="4"/><rect class="gap" x="0" y="58" width="120" height="7"/><rect class="gap" x="0" y="75" width="120" height="10"/><rect class="gap" x="0" y="94" width="120" height="13"/>');
    i.drizzle = art(120, cloud(4, 44, 'a', 'a', 'a') + disc('c', 26, 86, 6) + disc('c', 60, 86, 6) + disc('c', 94, 86, 6) + disc('c', 43, 106, 6) + disc('c', 77, 106, 6));
    i.rain = art(120, cloud(4, 44, 'a', 'a', 'a') + bars(80, 'c', 34));
    i.snow = art(120, cloud(4, 44, 'a', 'a', 'a') + disc('a', 26, 88, 9) + disc('a', 60, 88, 9) + disc('a', 94, 88, 9) + disc('c', 43, 108, 9) + disc('c', 77, 108, 9));
    i.storm = art(120, cloud(4, 44, 'b', 'a', 'b') + shape('c', 'M64 76H46L34 100H52L42 120L80 90H62L72 76z'));
    i.umbrella = art(24, shape('a', 'M1 13A11 11 0 0 1 11 2v11zM13 2a11 11 0 0 1 10 11H13z') + shape('c', 'M11 15h2v4a1.5 1.5 0 0 0 3 0h2a3.5 3.5 0 0 1 -7 0z'));
    i.check = art(24, disc('a', 12, 12, 11) + shape('gap', 'M10.2 17.2L5.6 12.6L7.4 10.8L10.2 13.6L16.6 7.2L18.4 9z'));
    i.shirt = art(24, shape('a', 'M1 4L7 1.5V8L3 10zM17 1.5L23 4L21 10L17 8zM8.5 1.5a3.5 3.5 0 0 0 7 0V22h-7z'));
    return i;
  }

  // ---------- Echo: one line, repeated inwards ----------
  // Classes: l1 l2 are lines in the first two inks, on the colour of the card so shapes cover each other.
  function echo() {
    var i = {}, k, s, STEP = 5.2;
    function rings(c, x, y, from, to, step) { var o = ''; for (var r = from; r >= to; r -= step) o += disc(c, x, y, r); return o; }
    // A cloud is three circles on a flat base. Each contour lies exactly d inside the outline:
    // the circles shrink by d, and round the two dents between them.
    var L = [30, 66, 22], M = [60, 50, 31], R = [91, 67, 21], BASE = 88;
    function dent(p, q) {
      var dx = q[0] - p[0], dy = q[1] - p[1], d = Math.sqrt(dx * dx + dy * dy), a = (p[2] * p[2] - q[2] * q[2] + d * d) / (2 * d), h = Math.sqrt(p[2] * p[2] - a * a);
      return [p[0] + a * dx / d + h * dy / d, p[1] + a * dy / d - h * dx / d];
    }
    var D1 = dent(L, M), D2 = dent(M, R);
    function towards(c, p, d) { var dx = p[0] - c[0], dy = p[1] - c[1], k = (c[2] - d) / Math.sqrt(dx * dx + dy * dy); return n1(c[0] + dx * k) + ' ' + n1(c[1] + dy * k); }
    function arc(r, large, sweep, to) { return 'A' + n1(r) + ' ' + n1(r) + ' 0 ' + large + ' ' + sweep + ' ' + to; }
    function outline(d) {
      return 'M' + L[0] + ' ' + n1(BASE - d) + arc(L[2] - d, D1[0] > L[0] ? 1 : 0, 1, towards(L, D1, d)) + (d ? arc(d, 0, 0, towards(M, D1, d)) : '') + arc(M[2] - d, 0, 1, towards(M, D2, d)) +
        (d ? arc(d, 0, 0, towards(R, D2, d)) : '') + arc(R[2] - d, D2[0] < R[0] ? 1 : 0, 1, R[0] + ' ' + n1(BASE - d)) + 'z';
    }
    function cloud(dx, dy, z, levels) {
      var o = '';
      for (var q = 0; q < levels; q++) o += shape('l1', outline(q * STEP));
      return '<g transform="translate(' + dx + ' ' + dy + ') scale(' + z + ')">' + o + '</g>';
    }
    function moon(c, x, y, r, levels) { var o = ''; for (var q = 0; q < levels; q++) { var d = crescent(x, y, r - q * STEP * 0.8, x + r * 0.46, y - r * 0.34, r * 0.8 + q * STEP * 0.8); if (d) o += shape(c, d); } return o; }
    function falling(c) { var o = ''; for (k = 0; k < 4; k++) for (var q = 0; q < 3; q++) o += shape(c, 'M' + n1(28 + k * 22 + q * 4.5) + ' ' + (92 + q * 2) + 'l-8 ' + 20); return o; }
    var sun = rings('l1', 60, 60, 56, 20, STEP) + disc('dot3', 60, 60, 13);
    i.clear = art(120, sun);
    i['clear-night'] = art(120, moon('l1', 56, 62, 52, 6) + disc('dot3', 90, 30, 5) + rings('l2', 90, 30, 14, 9, 5));
    i.partly = art(120, '<g>' + rings('l2', 80, 40, 38, 12, STEP) + disc('dot3', 80, 40, 6) + '</g>' + cloud(-2, 24, 0.98, 4));
    i['partly-night'] = art(120, moon('l2', 80, 40, 37, 4) + cloud(-2, 24, 0.98, 4));
    i.cloud = art(120, cloud(28, -2, 0.78, 3) + cloud(-2, 22, 0.98, 4));
    s = ''; for (k = 0; k < 17; k++) { var y = 8 + k * 6.5, half = Math.sqrt(Math.max(0, 54 * 54 - (y - 60) * (y - 60))), sh = (k % 4 - 1.5) * 4; s += shape(k % 5 === 2 ? 'l2' : 'l1', 'M' + n1(Math.max(1, 60 - half + sh)) + ' ' + y + 'H' + n1(Math.min(119, 60 + half + sh))); }
    i.fog = art(120, s);
    i.drizzle = art(120, cloud(-1, -6, 1, 4) + rings('l2', 32, 97, 5, 5, 9) + rings('l2', 60, 97, 5, 5, 9) + rings('l2', 88, 97, 5, 5, 9) + rings('l2', 46, 112, 5, 5, 9) + rings('l2', 74, 112, 5, 5, 9));
    i.rain = art(120, cloud(-1, -10, 1, 4) + falling('l2'));
    i.snow = art(120, cloud(-1, -14, 1, 4) + rings('l2', 30, 94, 9, 3, 3.5) + rings('l2', 60, 94, 9, 3, 3.5) + rings('l2', 90, 94, 9, 3, 3.5) + rings('l1', 45, 111, 7, 2, 3.5) + rings('l1', 75, 111, 7, 2, 3.5));
    s = ''; for (k = 0; k < 3; k++) s += shape('l2', 'M64 66H48L38 92H55L46 118L82 84H64L74 66z', 'translate(59 91) scale(' + (1 - k * 0.27) + ') translate(-59 -91)');
    i.storm = art(120, cloud(-1, -10, 1, 4) + '<g class="cover">' + shape('', 'M66 62H45L33 95H50L41 125L90 81H68L78 62z') + '</g>' + s);
    i.umbrella = art(24, shape('l1', 'M1.5 13a10.5 10.5 0 0 1 21 0z') + shape('l1', 'M4.5 13a7.5 7.5 0 0 1 15 0M8 13a4 4 0 0 1 8 0') + shape('l2', 'M12 13v6.5a2 2 0 0 0 4 0'));
    i.check = art(24, rings('l1', 12, 12, 11, 8, 3) + shape('l2', 'M8 12.3l2.8 2.8L16 9.6'));
    i.shirt = art(24, shape('l1', 'M8 2.5L2.5 5.5L4.5 10L7 9V21.5H17V9L19.5 10L21.5 5.5L16 2.5a4 4 0 0 1 -8 0z') + shape('l2', 'M9.5 9.5V19M12 9.5V19M14.5 9.5V19'));
    return i;
  }

  window.AHOY_THEMES = [
    {
      id: 'default', name: 'Default',
      look: { gap: 24 },
      light: {
        bg: '#FFFFFF', surface: '#F2F2F2', text: '#0A0A0A', muted: '#6B6B6B', border: '#E0E0E0', accent: '#D7261E',
        success: '#0E9F7E', warning: '#8A5200', danger: '#D7261E', chart1: '#0A0A0A', chart2: '#BDBDBD', chart3: '#0A0A0A',
        panel: '#FFFFFF', pill: 'rgba(255,255,255,.9)', shadow: '0 12px 32px -12px rgba(0,0,0,.25)',
        cardShadow: 'inset 0 1px 0 #FFFFFF', wallTop: '#CFCFCF', wallSide: '#A6A6A6', wallFront: '#7E7E7E', chartFill: '#FFFFFF', chartFade: '1'
      },
      dark: {
        bg: '#000000', surface: '#141414', text: '#F5F5F5', muted: '#8E8E8E', border: '#262626', accent: '#FF453A',
        success: '#63E6BE', warning: '#FFB340', danger: '#FF453A', chart1: '#F5F5F5', chart2: '#3A3A3A', chart3: '#F5F5F5',
        panelBorder: '#3A3A3A', pill: 'rgba(0,0,0,.78)', hover: 'rgba(255,255,255,.1)', shadow: '0 12px 32px -12px rgba(0,0,0,.8)',
        cardShadow: 'inset 0 1px 0 rgba(255,255,255,.18)', wallTop: '#4C4C4C', wallSide: '#3A3A3A', wallFront: '#2A2A2A', chartFill: '#FFFFFF', chartFade: '.24'
      }
    },
    {
      id: 'brut', name: 'Brut',
      look: {
        fontBody: 'Archivo, "Helvetica Neue", Helvetica, Arial, sans-serif', fontDisplay: 'Archivo, "Arial Black", sans-serif', fontNumber: 'Archivo, "Arial Black", sans-serif', fontBrand: 'Archivo, "Arial Black", sans-serif',
        displaySize: 60, displayLine: 60, displayWeight: 800, displayTracking: '-0.045em', headingWeight: 800, headingTracking: '-0.02em',
        priceSize: 54, priceWeight: 800, priceTracking: '-0.045em', tempSize: 128, tempWeight: 800, tempTracking: '-0.07em',
        medium: 700, labelWeight: 700, labelCase: 'none', labelTracking: '0', brandWeight: 800, brandTracking: '-0.03em',
        radius: '0', radiusSmall: '0', radiusField: '0', radiusPill: '0', gap: 4,
        chart: 'blocks', iconSize: 132, skyTop: 172
      },
      fonts: [['Archivo', 'archivo-400', 400, 'normal', { ext: 1 }], ['Archivo', 'archivo-700', 700, 'normal', { ext: 1 }], ['Archivo', 'archivo-800', 800, 'normal']],
      icons: brut(),
      light: {
        bg: '#F1E9C6', surface: '#FAF5DF', text: '#191714', muted: '#5E5742', border: '#191714', accent: '#BE2717',
        success: '#2F6B3A', warning: '#8F4A08', danger: '#BE2717', chart1: '#191714', chart2: '#E06510', chart3: '#D73324',
        hero: '#191714', heroText: '#F1E9C6', heroMuted: '#B8B095', heroAccent: '#FFB62D',
        sky: '#CB2C1D', skyText: '#FFF6D9', skyMuted: '#FFF6D9', skyRule: '#E4715F', skyChart1: '#FFF6D9', skyChart2: '#F0A08F', skyChart3: '#191714',
        art1: '#FFF6D9', art2: '#191714', art3: '#FFB62D', rule: '#DCD2A8', active: '#D73324', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#0E0D0B', surface: '#1D1B17', text: '#F1E9C6', muted: '#A59D83', border: '#F1E9C6', accent: '#FF7A5C',
        success: '#8CCB92', warning: '#FFB62D', danger: '#FF7A5C', chart1: '#F1E9C6', chart2: '#ED742D', chart3: '#FFB62D',
        hero: '#1D1B17', heroText: '#F1E9C6', heroMuted: '#A59D83', heroAccent: '#FFB62D',
        sky: '#BF2A1C', skyText: '#FFF6D9', skyMuted: '#FFF6D9', skyRule: '#D85C4B', skyChart1: '#FFF6D9', skyChart2: '#E89584', skyChart3: '#0E0D0B',
        art1: '#FFF6D9', art2: '#0E0D0B', art3: '#FFB62D', rule: '#39352C', active: '#FFB62D', activeText: '#0E0D0B'
      }
    },
    {
      id: 'echo', name: 'Echo',
      look: {
        fontBody: 'Jost, Futura, "Century Gothic", sans-serif', fontDisplay: 'Jost, Futura, "Century Gothic", sans-serif', fontNumber: 'Jost, Futura, "Century Gothic", sans-serif', fontBrand: 'Jost, Futura, "Century Gothic", sans-serif',
        displaySize: 62, displayLine: 66, displayWeight: 300, displayTracking: '-0.03em', headingWeight: 400, headingTracking: '-0.01em',
        priceSize: 58, priceWeight: 300, priceTracking: '-0.03em', tempSize: 132, tempWeight: 300, tempTracking: '-0.05em',
        strong: 500, medium: 500, labelWeight: 500, labelTracking: '0.1em', brandWeight: 500, brandSize: 18, brandTracking: '-0.01em',
        radius: '28px', radiusSmall: '14px', chart: 'contour', iconSize: 132, skyTop: 172, todayShadow: '0 0 0 2.5px var(--surface), 0 0 0 3.7px var(--active)'
      },
      fonts: [['Jost', 'jost-300', 300, 'normal'], ['Jost', 'jost-400', 400, 'normal', { ext: 1 }], ['Jost', 'jost-500', 500, 'normal', { ext: 1 }]],
      icons: echo(),
      light: {
        bg: '#FAEBDD', surface: '#FFF8F0', text: '#2B1610', muted: '#7C5A4C', border: '#EBD3C2', accent: '#C93208',
        success: '#2E6B45', warning: '#8A4B00', danger: '#C93208', chart1: '#E13C11', chart2: '#F0A88F', chart3: '#2B1610',
        art1: '#E13C11', art2: '#2B1610', art3: '#E13C11', active: '#C93208', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#0C0B0B', surface: '#171413', text: '#FFDBB7', muted: '#AE937B', border: '#2F2722', accent: '#FF7A4D',
        success: '#9CCFA0', warning: '#FFC27A', danger: '#FF7A4D', chart1: '#FFDBB7', chart2: '#7A6350', chart3: '#FF612F',
        art1: '#FFDBB7', art2: '#FF612F', art3: '#FF612F', active: '#FF612F', activeText: '#0C0B0B'
      }
    }
  ];
})();
