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
                     pageText pageMuted                   text outside the cards (text muted)
                     buttonText                           on filled buttons (bg)
                     hero heroText heroMuted heroAccent   the greeting card (surface text muted accent)
                     sky skyText skyMuted skyRule         the weather card (surface text muted rule)
                     skyChart1 skyChart2 skyChart3        its graph (chart1 chart2 chart3)
                     skyNumber                            the temperature (skyText)
                     market1 market2                      the two price cards (surface)
                     marketText marketMuted               text on both (text muted)
                     price1 price2                        the two prices (marketText)
                     priceChart1 priceChart2              their graphs, in place of chart1 (chart1)
                     marketChart2 marketChart3            and in place of chart2 and chart3 (chart2 chart3)
                     marketUp marketDown                  their dots (success danger)
                     news newsText newsMuted newsRule     the news cards (surface text muted rule)
                     art1 art2 art3                       the inks of the icons (skyText accent chart2)
                     rule                                 divider lines inside cards (border)
                     active activeText                    today, progress bar (text, bg)
                     panel panelBorder                    dialogs (surface, border)
                     pill                                 labels on the inspiration image (surface)
                     cardShadow                           a box-shadow for every card (none)
                     wallTop wallSide wallFront           walls below the cards, as if they were rooftops
                                                          (none, see walls.js): facing up, sideways and down the page
                     cast                                 long shadows in the icons (chart2)
                     chartFill chartFade                  gradient under a 'line' graph: colour and strength '0' to '1' (none)
                     scrim hover shadow focus             (from bg and pageText)

   Colours become CSS variables (heroText -> --hero-text) that style.css uses. Plain ES5. */

(function () {
  var SYSTEM = '"Helvetica Neue", Helvetica, Inter, Arial, sans-serif';
  var HELVETICA = '"Helvetica Neue", Helvetica, Arial, sans-serif';

  // Type and shape of the default look. Every theme starts from these.
  window.AHOY_BASE = {
    fontBody: SYSTEM, fontDisplay: SYSTEM, fontNumber: SYSTEM, fontBrand: SYSTEM,
    // the greeting: size and line height in px, chosen so its longest first line fits
    displaySize: 56, displayLine: 60, displayWeight: 700, displayTracking: '-0.03em',
    displayCase: 'none',   // text-transform of the greeting, the headings and the name
    headingWeight: 700, headingTracking: '-0.01em',
    priceSize: 48, priceWeight: 700, priceTracking: '-0.02em',
    tempSize: 112, tempWeight: 400, tempTracking: '-0.05em',
    strong: 700, medium: 600,
    labelWeight: 600, labelCase: 'uppercase', labelTracking: '0.12em',
    brandSize: 17, brandWeight: 700, brandTracking: '-0.02em',
    radius: '24px', radiusSmall: '12px', radiusField: '16px', radiusPill: '9999px',
    borderWidth: '0', gap: 16,
    // graphs: 'line', 'blocks', 'contour', 'wall', 'guide', 'flat', 'ink', 'hill' or 'route' (charts.js); iconSize is the weather icon and skyTop the room around it in px,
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
    var k, sun = '', i = {};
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

  // ---------- Skyline: flat shapes on top of long shadows ----------
  // Every shape is a list of points, so its shadow is one simple outline: the shape swept along a line.
  function skyline() {
    var i = {}, k, s, V = 44, casts = 0;
    function arc(x, y, r, from, to, n) { var o = []; for (var q = 0; q <= n; q++) { var a = (from + (to - from) * q / n) * Math.PI / 180; o.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } return o; }
    function round(x, y, r) { return arc(x, y, r, 0, 351, 39); }
    function move(p, x, y, z) { var o = []; for (var q = 0; q < p.length; q++) o.push([x + p[q][0] * z, y + p[q][1] * z]); return o; }
    function poly(p) { var d = 'M'; for (var q = 0; q < p.length; q++) d += (q ? 'L' : '') + n1(p[q][0]) + ' ' + n1(p[q][1]); return d + 'z'; }
    // The sides facing down and right, joined to the same sides v further on.
    function sweep(p, v) {
      var n = p.length, area = 0, q, d = '', run = [], start = 0;
      for (q = 0; q < n; q++) area += p[q][0] * p[(q + 1) % n][1] - p[(q + 1) % n][0] * p[q][1];
      function faces(q) { var a = p[q % n], b = p[(q + 1) % n]; return ((b[1] - a[1]) - (b[0] - a[0])) * (area > 0 ? 1 : -1) > 0.01; }
      while (start < n && faces(start)) start++;
      function end() {
        if (run.length > 1) { var back = []; for (var m = run.length - 1; m >= 0; m--) back.push([run[m][0] + v, run[m][1] + v]); d += poly(run.concat(back)); }
        run = [];
      }
      for (q = start; q <= start + n; q++) if (faces(q) && q < start + n) { if (!run.length) run.push(p[q % n]); run.push(p[(q + 1) % n]); } else end();
      return d;
    }
    function tall(c, p, v) {
      var id = 'cast' + (++casts), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (var q = 0; q < p.length; q++) { x0 = Math.min(x0, p[q][0]); y0 = Math.min(y0, p[q][1]); x1 = Math.max(x1, p[q][0]); y1 = Math.max(y1, p[q][1]); }
      var x = (x0 + x1) / 2, y = (y0 + y1) / 2, far = v + (x1 - x0 + y1 - y0) / 5;
      return '<defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + n1(x) + '" y1="' + n1(y) + '" x2="' + n1(x + far) + '" y2="' + n1(y + far) + '"><stop class="cast1" offset=".35"/><stop class="cast0" offset="1"/></linearGradient></defs>' +
        '<path d="' + sweep(p, v) + '" fill="url(#' + id + ')" stroke="none"/>' + shape(c, poly(p));
    }
    var CLOUD = arc(22, 46, 22, 90, 262, 14).concat(arc(48, 30, 28, 192, 352, 16), arc(78, 46, 22, 282, 450, 14));
    var BOLT = [[24, 0], [2, 34], [17, 34], [9, 62], [38, 22], [22, 22], [32, 0]];
    function moon(x, y, z) { return move(arc(0, 0, 38, 24, 246, 30).concat(arc(17, -15, 31, 208, 62, 24)), x, y, z); }
    function cloud(x, y, z, v) { return tall('a', move(CLOUD, x, y, z), v); }
    function rod(x, y, h) { return [[x, y], [x + 7, y], [x + 7, y + h], [x, y + h]]; }
    i.clear = art(120, tall('b', round(42, 42, 38), V));
    i['clear-night'] = art(120, tall('a', moon(42, 44, 1), V) + tall('b', round(82, 18, 7), 26));
    i.partly = art(120, tall('b', round(66, 30, 28), 40) + cloud(-2, 26, 0.86, 36));
    i['partly-night'] = art(120, tall('b', moon(66, 32, 0.78), 40) + cloud(-2, 26, 0.86, 36));
    i.cloud = art(120, cloud(34, -2, 0.6, 32) + cloud(-2, 20, 0.92, 38));
    s = ''; for (k = 0; k < 4; k++) { var L = [[14, 58], [0, 84], [22, 66], [6, 50]][k]; s += tall(k === 1 ? 'a' : 'b', [[L[0], 6 + k * 23], [L[0] + L[1], 6 + k * 23], [L[0] + L[1], 16 + k * 23], [L[0], 16 + k * 23]], 26); }
    i.fog = art(120, s);
    s = cloud(0, -2, 0.88, 26); for (k = 0; k < 3; k++) s += tall('b', round(17 + k * 27, 80 + (k % 2) * 10, 5), 14); i.drizzle = art(120, s);
    s = cloud(0, -2, 0.88, 26); for (k = 0; k < 4; k++) s += tall('b', rod(10 + k * 21, 72 + (k % 2) * 9, 20), 16); i.rain = art(120, s);
    s = cloud(0, -2, 0.88, 26); for (k = 0; k < 3; k++) s += tall('a', arc(17 + k * 27, 82 + (k % 2) * 12, 9, 0, 315, 7), 14); i.snow = art(120, s);
    i.storm = art(120, cloud(0, -2, 0.88, 30) + tall('b', move(BOLT, 28, 48, 1.02), 26));
    i.umbrella = art(24, shape('a', 'M1 13a11 11 0 0 1 22 0z') + shape('b', 'M11 13h2v6a1.5 1.5 0 0 0 3 0h2a3.5 3.5 0 0 1 -7 0z'));
    i.check = art(24, disc('a', 12, 12, 11) + shape('gap', 'M10.2 17.2L5.6 12.6L7.4 10.8L10.2 13.6L16.6 7.2L18.4 9z'));
    i.shirt = art(24, shape('a', 'M7.5 1.5L1 5L3.6 10L6 8.8V22.5H18V8.8L20.4 10L23 5L16.5 1.5a4.5 4.5 0 0 1 -9 0z'));
    return i;
  }

  // ---------- Vermilion: letterforms under study ----------
  // Solid black shapes with the circles, guides and leader lines they are built on.
  function vermilion() {
    var i = {}, k, s;
    function guide(d) { return shape('guide', d); }
    // A line that ends in a dot, like a label pointing at a part.
    function leader(x1, y1, x2, y2, r) { return shape('leader', 'M' + n1(x1) + ' ' + n1(y1) + 'L' + n1(x2) + ' ' + n1(y2)) + disc('b', x2, y2, r || 3); }
    function across(y) { return 'M-6 ' + y + 'H126'; }
    var CLOUD = 'M26 84a23 23 0 0 1 -1 -46a32 32 0 0 1 60 -4a25.5 25.5 0 0 1 10 50z';
    function cloud(y, body) {
      return '<g transform="translate(0 ' + y + ')">' + (body || '') + shape('a', CLOUD) + '</g>';
    }
    function lines(y) { return guide(across(y + 15) + across(y + 84)); }
    function rays(x, y, from, to, first, last) { var o = ''; for (var q = first; q <= last; q++) { var a = q * Math.PI / 4; o += leader(x + from * Math.cos(a), y + from * Math.sin(a), x + to * Math.cos(a), y + to * Math.sin(a), 3); } return o; }
    i.clear = art(120, guide(across(28) + across(92)) + shape('a', 'M60 28a32 32 0 1 0 0.01 0zM60 45a15 15 0 1 1 -0.01 0z') + disc('part', 60, 60, 15) + rays(60, 60, 39, 55, 0, 7));
    i['clear-night'] = art(120, guide(across(12) + across(108)) + '<circle class="guide" cx="58" cy="60" r="47"/>' + shape('a', crescent(58, 60, 48, 78, 46, 40)) + disc('part', 88, 42, 13) + leader(88, 6, 88, 42));
    i.partly = art(120, lines(24) + rays(84, 38, 31, 44, -3, 0) + disc('part', 84, 38, 25) + cloud(24));
    i['partly-night'] = art(120, lines(24) + '<circle class="guide" cx="84" cy="36" r="29"/>' + shape('b', crescent(84, 36, 30, 97, 27, 25)) + cloud(24));
    i.cloud = art(120, lines(14) + cloud(14, '<circle class="guide" cx="56" cy="47" r="42"/>') + disc('lens', 56, 61, 19) + disc('gap', 56, 61, 3) + leader(56, 2, 56, 22));
    s = guide(across(16) + across(104)); for (k = 0; k < 4; k++) s += '<rect class="a" x="' + [20, 2, 28, 10][k] + '" y="' + (21 + k * 21) + '" width="' + [78, 100, 88, 70][k] + '" height="13"/>';
    i.fog = art(120, s + disc('lens', 60, 59, 27) + leader(60, -2, 60, 14));
    s = lines(-10) + cloud(-10); for (k = 0; k < 4; k++) s += leader(24 + k * 24, 80, 24 + k * 24, k % 2 ? 100 : 91, 3); i.drizzle = art(120, s);
    s = lines(-10) + cloud(-10); for (k = 0; k < 5; k++) s += leader(16 + k * 22, 80, 16 + k * 22, [104, 116, 98, 114, 106][k], 4); i.rain = art(120, s);
    s = lines(-10) + cloud(-10); for (k = 0; k < 4; k++) { var x = 24 + k * 24, y = k % 2 ? 108 : 96; s += shape('leader', 'M' + x + ' 80V' + (y - 8)) + shape('leader', 'M' + (x - 8) + ' ' + y + 'h16M' + (x - 4) + ' ' + (y - 7) + 'l8 14M' + (x + 4) + ' ' + (y - 7) + 'l-8 14') + disc('b', x, y, 2.5); } i.snow = art(120, s);
    i.storm = art(120, lines(-10) + cloud(-10) + '<g class="cover">' + shape('', 'M70 52H44L32 88H52L42 126L92 74H68L80 52z') + '</g>' + shape('b', 'M66 57H48L38 83H58L51 110L80 79H60L73 57z'));
    i.umbrella = art(24, shape('a', 'M1 13a11 11 0 0 1 22 0z') + shape('leader', 'M12 13v6.500a2.3 2.3 0 0 0 4.6 0'));
    i.check = art(24, disc('a', 12, 12, 11) + shape('gap', 'M10.2 17.200L5.6 12.600L7.4 10.800L10.2 13.600L16.6 7.200L18.4 9z'));
    i.shirt = art(24, shape('a', 'M7.5 1.500L1 5L3.6 10L6 8.800V22.500H18V8.800L20.4 10L23 5L16.5 1.500a4.5 4.5 0 0 1 -9 0z') + shape('gap', 'M11.5 9h1v11h-1z'));
    return i;
  }

  // ---------- Garden, Bauhaus and Japan: a few solid shapes ----------
  // The same drawings from different parts. sun(x y r), moon(x y r), cloud(y, class), drop(x y, big) and bolt(y).
  function solid(o) {
    var i = {}, k, s;
    function row(n, big) { var t = ''; for (k = 0; k < n; k++) t += o.drop(60 + (k - (n - 1) / 2) * 24, k % 2 ? 104 : 94, big); return t; }
    i.clear = art(120, o.sun(60, 60, 50));
    i['clear-night'] = art(120, o.moon(60, 60, 50));
    i.partly = art(120, o.sun(80, 38, 32) + o.cloud(42, 'edge') + o.cloud(42, 'a'));
    i['partly-night'] = art(120, o.moon(82, 36, 32) + o.cloud(42, 'edge') + o.cloud(42, 'a'));
    i.cloud = art(120, o.cloud(22, 'a'));
    s = ''; for (k = 0; k < 4; k++) s += '<rect class="a" x="' + [22, 4, 14, 34][k] + '" y="' + (18 + k * 24) + '" width="' + [76, 92, 102, 60][k] + '" height="12" rx="' + o.round + '"/>';
    i.fog = art(120, s);
    i.drizzle = art(120, o.cloud(0, 'a') + row(3));
    i.rain = art(120, o.cloud(0, 'a') + row(4, true));
    s = ''; for (k = 0; k < 4; k++) s += disc('c', 24 + k * 24, k % 2 ? 108 : 94, 6.5);
    i.snow = art(120, o.cloud(0, 'a') + s);
    i.storm = art(120, o.cloud(0, 'a') + shape('edge', o.bolt) + shape('b', o.bolt));
    i.umbrella = art(24, shape('b', 'M1 13a11 11 0 0 1 22 0z') + shape('a', 'M11 13h2v6a1.5 1.5 0 0 0 3 0h2a3.5 3.5 0 0 1 -7 0z'));
    i.check = art(24, disc('c', 12, 12, 11) + shape('gap', 'M10.2 17.2L5.6 12.6L7.4 10.8L10.2 13.6L16.6 7.2L18.4 9z'));
    i.shirt = art(24, shape('a', 'M7.5 1.5L1 5L3.6 10L6 8.8V22.5H18V8.8L20.4 10L23 5L16.5 1.5a4.5 4.5 0 0 1 -9 0z'));
    return i;
  }
  var BOLT = 'M68 58L40 92H57L48 118L82 80H64L76 58z';
  function sunDisc(x, y, r) { return disc('b', x, y, r); }
  function crescentMoon(x, y, r) { return shape('b', crescent(x, y, r, x + r * 0.42, y - r * 0.3, r * 0.82)); }
  function at(d) { return function (y, c) { return shape(c, d, 'translate(0 ' + y + ')'); }; }

  var CLOUD = at('M27 74a23 23 0 0 1 -2 -46a32 32 0 0 1 60 -4a25 25 0 0 1 8 50z');
  function garden() {
    return solid({
      round: 6, bolt: BOLT, sun: sunDisc, moon: crescentMoon,
      cloud: CLOUD,
      drop: function (x, y, big) { return shape('c', 'M0 -11C5 -4 7 0 7 4a7 7 0 0 1 -14 0C-7 0 -5 -4 0 -11z', 'translate(' + x + ' ' + y + ') scale(' + (big ? 1.15 : 0.8) + ')'); }
    });
  }
  // Half circles and squares only.
  function bauhaus() {
    return solid({
      round: 0, bolt: BOLT, sun: sunDisc,
      moon: function (x, y, r) { return shape('b', 'M' + (x + r / 2) + ' ' + (y - r) + 'a' + r + ' ' + r + ' 0 0 0 0 ' + 2 * r + 'z'); },
      cloud: at('M4 74V60a22 22 0 0 1 24 -22a34 34 0 0 1 66 0H94a22 22 0 0 1 22 22V74z'),
      drop: function (x, y, big) { return '<rect class="c" x="' + (x - 5) + '" y="' + (y - 10) + '" width="10" height="' + (big ? 24 : 10) + '"/>'; }
    });
  }
  // The red sun, and rain in thin lines.
  function japan() {
    return solid({
      round: 6, bolt: BOLT, sun: sunDisc, moon: crescentMoon,
      cloud: CLOUD,
      drop: function (x, y, big) { return '<rect class="c" x="' + (x - 2.5) + '" y="' + (y - 10) + '" width="5" height="' + (big ? 26 : 12) + '" rx="2.5"/>'; }
    });
  }

  // ---------- Metro: subway signs ----------
  // The weather on route bullets: a circle for local, a diamond for express, which is the storm.
  function metro() {
    var i = {}, k, s, CLOUD = 'M26 84a23 23 0 0 1 -1 -46a32 32 0 0 1 60 -4a25.5 25.5 0 0 1 10 50z';
    function bullet(c) { return disc(c, 60, 60, 58); }
    function put(c, d, x, y, z) { return shape(c, d, 'translate(' + x + ' ' + y + ') scale(' + z + ')'); }
    function bar(c, x, y, w, h) { return '<rect class="' + c + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/>'; }
    function sun(x, y, z) { var o = ''; for (var q = 0; q < 8; q++) o += '<rect class="gap" x="-4" y="-40" width="8" height="13" transform="rotate(' + q * 45 + ')"/>'; return '<g transform="translate(' + x + ' ' + y + ') scale(' + z + ')">' + o + disc('gap', 0, 0, 20) + '</g>'; }
    function falling() { return bullet('c') + put('a', CLOUD, 24, 12, 0.6); }
    i.clear = art(120, bullet('b') + sun(60, 60, 1));
    i['clear-night'] = art(120, bullet('c') + shape('a', crescent(56, 62, 36, 74, 50, 31)));
    i.partly = art(120, disc('b', 74, 46, 46) + sun(80, 38, 0.72) + put('edge', CLOUD, 0, 44, 0.8) + put('a', CLOUD, 0, 44, 0.8));
    i['partly-night'] = art(120, disc('c', 74, 46, 46) + shape('b', crescent(80, 36, 24, 92, 28, 21)) + put('edge', CLOUD, 0, 44, 0.8) + put('a', CLOUD, 0, 44, 0.8));
    i.cloud = art(120, bullet('a') + put('gap', CLOUD, 16, 20, 0.73));
    s = bullet('a'); for (k = 0; k < 4; k++) s += bar('gap', [34, 22, 30, 40][k], 32 + k * 16, [44, 70, 66, 40][k], 8);
    i.fog = art(120, s);
    s = falling(); for (k = 0; k < 3; k++) s += disc('a', 40 + k * 20, k % 2 ? 86 : 76, 4.5); i.drizzle = art(120, s);
    s = falling(); for (k = 0; k < 4; k++) s += shape('a', 'M' + (36 + k * 16) + ' 70h7l-9 26h-7z'); i.rain = art(120, s);
    s = falling(); for (k = 0; k < 5; k++) s += '<rect class="a" x="-5" y="-5" width="10" height="10" transform="translate(' + (32 + k * 14) + ' ' + (k % 2 ? 95 : 79) + ') rotate(45)"/>'; i.snow = art(120, s);
    i.storm = art(120, shape('b', 'M60 0L120 60L60 120L0 60z') + shape('gap', 'M66 22L36 66H56L48 98L84 52H62L74 22z'));
    i.umbrella = art(24, disc('c', 12, 12, 12) + shape('a', 'M4 12.500a8 8 0 0 1 16 0zM11 12h2v5a1 1 0 0 0 2 0h1.800a2.900 2.900 0 0 1 -5.800 0z'));
    i.check = art(24, disc('b', 12, 12, 12) + shape('gap', 'M10.200 17.800L5.200 12.800L7.200 10.800L10.200 13.800L16.800 7.200L18.800 9.200z'));
    i.shirt = art(24, disc('a', 12, 12, 12) + shape('gap', 'M9.300 5L4.500 7.500L6.300 11L8 10.200V18.500H16V10.200L17.700 11L19.500 7.500L14.700 5a2.800 2.800 0 0 1 -5.400 0z'));
    return i;
  }

  // Brut and Brut Pop differ only in colour.
  var BRUT_LOOK = {
    fontBody: 'Archivo, "Helvetica Neue", Helvetica, Arial, sans-serif', fontDisplay: 'Archivo, "Arial Black", sans-serif', fontNumber: 'Archivo, "Arial Black", sans-serif', fontBrand: 'Archivo, "Arial Black", sans-serif',
    displaySize: 60, displayLine: 60, displayWeight: 800, displayTracking: '-0.045em', headingWeight: 800, headingTracking: '-0.02em',
    priceSize: 54, priceWeight: 800, priceTracking: '-0.045em', tempSize: 128, tempWeight: 800, tempTracking: '-0.07em',
    medium: 700, labelWeight: 700, labelCase: 'none', labelTracking: '0', brandWeight: 800, brandTracking: '-0.03em',
    radius: '0', radiusSmall: '0', radiusField: '0', radiusPill: '0', gap: 4,
    chart: 'blocks', iconSize: 132, skyTop: 172
  };
  var BRUT_FONTS = [['Archivo', 'archivo-400', 400, 'normal', { ext: 1 }], ['Archivo', 'archivo-700', 700, 'normal', { ext: 1 }], ['Archivo', 'archivo-800', 800, 'normal']];
  var BRUT_ICONS = brut();

  // Shared by Vermilion and Vermilion Mono.
  var VERMILION_ICONS = vermilion();
  var VERMILION_LOOK = {
    displaySize: 64, displayLine: 68, displayWeight: 400, displayTracking: '-0.055em', headingWeight: 400, headingTracking: '-0.035em',
    priceSize: 52, priceWeight: 400, priceTracking: '-0.05em', tempSize: 132, tempTracking: '-0.07em',
    labelWeight: 400, labelCase: 'none', labelTracking: '0', brandWeight: 400, brandSize: 18, brandTracking: '-0.03em',
    radius: '0', radiusSmall: '0', radiusField: '0', radiusPill: '0', borderWidth: '1px', gap: -1,
    chart: 'guide', iconSize: 124, skyTop: 172
  };

  window.AHOY_THEMES = [
    {
      id: 'default', name: 'Default',
      light: {
        bg: '#FFFFFF', surface: '#F2F2F2', text: '#0A0A0A', muted: '#6B6B6B', border: '#E0E0E0', accent: '#D7261E',
        success: '#0E9F7E', warning: '#8A5200', danger: '#D7261E', chart1: '#0A0A0A', chart2: '#BDBDBD', chart3: '#0A0A0A',
        panel: '#FFFFFF', pill: 'rgba(255,255,255,.9)', shadow: '0 12px 32px -12px rgba(0,0,0,.25)',
        cardShadow: 'inset 0 1px 0 #FFFFFF, 0 1px 2px rgba(0,0,0,.08), 0 6px 14px -4px rgba(0,0,0,.12), 0 18px 32px -12px rgba(0,0,0,.18)', chartFill: '#FFFFFF', chartFade: '1'
      },
      dark: {
        bg: '#000000', surface: '#141414', text: '#F5F5F5', muted: '#8E8E8E', border: '#262626', accent: '#FF453A',
        success: '#63E6BE', warning: '#FFB340', danger: '#FF453A', chart1: '#F5F5F5', chart2: '#3A3A3A', chart3: '#F5F5F5',
        panelBorder: '#3A3A3A', pill: 'rgba(0,0,0,.78)', hover: 'rgba(255,255,255,.1)', shadow: '0 12px 32px -12px rgba(0,0,0,.8)',
        cardShadow: 'inset 0 1px 0 rgba(255,255,255,.14), 0 1px 2px rgba(0,0,0,.6), 0 16px 32px -12px rgba(0,0,0,.8)', chartFill: '#FFFFFF', chartFade: '.24'
      }
    },
    {
      id: 'brut', name: 'Brut',
      look: BRUT_LOOK, fonts: BRUT_FONTS, icons: BRUT_ICONS,
      light: {
        bg: '#F1E9C6', surface: '#FAF5DF', text: '#191714', muted: '#5E5742', border: '#191714', accent: '#BE2717',
        success: '#2F6B3A', warning: '#8F4A08', danger: '#BE2717', chart1: '#2C47DE', chart2: '#FF3300', chart3: '#191714',
        price1: '#2C47DE', price2: '#35898A', priceChart1: '#2C47DE', priceChart2: '#35898A',
        hero: '#191714', heroText: '#F1E9C6', heroMuted: '#B8B095', heroAccent: '#FFCC33',
        sky: '#CB2C1D', skyText: '#FFF6D9', skyMuted: '#FFF6D9', skyRule: '#E4715F', skyNumber: '#FFCC33', skyChart1: '#FFCC33', skyChart2: '#F0A08F', skyChart3: '#191714',
        art1: '#FFF6D9', art2: '#191714', art3: '#FFB62D', rule: '#DCD2A8', active: '#D73324', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#0E0D0B', surface: '#1D1B17', text: '#F1E9C6', muted: '#A59D83', border: '#F1E9C6', accent: '#FF7A5C',
        success: '#8CCB92', warning: '#FFB62D', danger: '#FF7A5C', chart1: '#6A80F7', chart2: '#FF5A33', chart3: '#F1E9C6',
        price1: '#6A80F7', price2: '#61C9C8', priceChart1: '#6A80F7', priceChart2: '#61C9C8',
        hero: '#1D1B17', heroText: '#F1E9C6', heroMuted: '#A59D83', heroAccent: '#FFCC33',
        sky: '#BF2A1C', skyText: '#FFF6D9', skyMuted: '#FFF6D9', skyRule: '#D85C4B', skyNumber: '#FFCC33', skyChart1: '#FFCC33', skyChart2: '#E89584', skyChart3: '#0E0D0B',
        art1: '#FFF6D9', art2: '#0E0D0B', art3: '#FFB62D', rule: '#39352C', active: '#FFB62D', activeText: '#0E0D0B'
      }
    },
    {
      id: 'brut-pop', name: 'Brut Pop',
      look: BRUT_LOOK, fonts: BRUT_FONTS, icons: BRUT_ICONS,
      // One solid colour per card: red greeting, blue weather, yellow and teal prices, black news.
      light: {
        bg: '#F2F2F7', surface: '#FFFFFF', text: '#000000', muted: '#464168', border: '#000000', accent: '#DE2C00',
        success: '#0B6B3A', warning: '#8A5200', danger: '#DE2C00', chart1: '#000000', chart2: '#DE2C00', chart3: '#2C47DE',
        hero: '#DE2C00', heroText: '#FFFFFF', heroMuted: '#FFFFFF', heroAccent: '#FFCC33',
        sky: '#2C47DE', skyText: '#FFFFFF', skyMuted: '#DDE2FF', skyRule: '#6A80F7', skyChart1: '#FFFFFF', skyChart2: '#6A80F7', skyChart3: '#FFCC33',
        art1: '#FFFFFF', art2: '#61C9C8', art3: '#FFCC33', rule: '#DCDCE4', active: '#DE2C00', activeText: '#FFFFFF',
        market1: '#FFBF00', market2: '#61C9C8', marketText: '#000000', marketMuted: '#191439', priceChart1: '#000000', priceChart2: '#000000', marketChart2: '#A61E00', marketChart3: '#2C47DE', marketUp: '#0B5C32', marketDown: '#A61E00',
        news: '#000000', newsText: '#FFFFFF', newsMuted: '#B3B3B3', newsRule: '#474747'
      },
      dark: {
        bg: '#000000', surface: '#1C1C1C', text: '#FFFFFF', muted: '#B3B3B3', border: '#FFFFFF', accent: '#FF7452',
        success: '#61C9C8', warning: '#FFCC33', danger: '#FF7452', chart1: '#FFFFFF', chart2: '#FF7452', chart3: '#FFCC33',
        hero: '#DE2C00', heroText: '#FFFFFF', heroMuted: '#FFFFFF', heroAccent: '#FFCC33',
        sky: '#2C47DE', skyText: '#FFFFFF', skyMuted: '#DDE2FF', skyRule: '#6A80F7', skyChart1: '#FFFFFF', skyChart2: '#6A80F7', skyChart3: '#FFCC33',
        art1: '#FFFFFF', art2: '#61C9C8', art3: '#FFCC33', rule: '#474747', active: '#FFCC33', activeText: '#000000',
        market1: '#FFBF00', market2: '#61C9C8', marketText: '#000000', marketMuted: '#191439', priceChart1: '#000000', priceChart2: '#000000', marketChart2: '#A61E00', marketChart3: '#2C47DE', marketUp: '#0B5C32', marketDown: '#A61E00'
      }
    },
    {
      id: 'echo', name: 'Echo',
      look: {
        fontBody: 'Poppins, "Century Gothic", Futura, sans-serif', fontDisplay: 'Poppins, "Century Gothic", Futura, sans-serif', fontNumber: 'Poppins, "Century Gothic", Futura, sans-serif', fontBrand: 'Poppins, "Century Gothic", Futura, sans-serif',
        displaySize: 57, displayLine: 66, displayWeight: 300, displayTracking: '-0.03em', headingWeight: 400, headingTracking: '-0.01em',
        priceSize: 52, priceWeight: 300, priceTracking: '-0.02em', tempSize: 120, tempWeight: 300, tempTracking: '-0.04em',
        strong: 500, medium: 500, labelWeight: 500, labelTracking: '0.1em', brandWeight: 500, brandSize: 18, brandTracking: '-0.01em',
        radius: '28px', radiusSmall: '14px', chart: 'contour', iconSize: 132, skyTop: 172, todayShadow: '0 0 0 2.5px var(--surface), 0 0 0 3.7px var(--active)'
      },
      fonts: [['Poppins', 'poppins-300', 300, 'normal'], ['Poppins', 'poppins-400', 400, 'normal', { ext: 1 }], ['Poppins', 'poppins-500', 500, 'normal', { ext: 1 }]],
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
    },
    {
      id: 'skyline', name: 'Skyline',
      look: {
        fontDisplay: '"Barlow Condensed", "Arial Narrow", sans-serif', fontNumber: '"Barlow Condensed", "Arial Narrow", sans-serif', fontBrand: '"Barlow Condensed", "Arial Narrow", sans-serif',
        displaySize: 74, displayLine: 74, displayWeight: 600, displayTracking: '-0.015em', headingWeight: 600, headingTracking: '-0.005em',
        priceSize: 56, priceWeight: 600, priceTracking: '-0.01em', tempSize: 132, tempWeight: 600, tempTracking: '-0.03em',
        labelCase: 'none', labelTracking: '0', brandWeight: 600, brandSize: 22, brandTracking: '0',
        gap: 24, chart: 'wall', iconSize: 124, skyTop: 172
      },
      fonts: [['Barlow Condensed', 'barlow-condensed-600', 600, 'normal']],
      icons: skyline(),
      light: {
        bg: '#DDE6FF', surface: '#2347E6', text: '#FFF9EA', muted: '#D3DBFF', border: '#5674FF', accent: '#FFAECC',
        success: '#7DF0B5', warning: '#FFD98A', danger: '#FFB3A6', chart1: '#FFF9EA', chart2: '#0A1A7D', chart3: '#FFAECC',
        pageText: '#0E1C6B', pageMuted: '#46559C', buttonText: '#0E1C6B', panelBorder: '#5674FF',
        art1: '#FFF9EA', art2: '#FFAECC', art3: '#FFAECC', cast: '#0A1A7D', active: '#FFAECC', activeText: '#0E1C6B',
        cardShadow: 'inset 0 1px 0 rgba(255,255,255,.35)', wallTop: '#6F8BFF', wallSide: '#1A36B8', wallFront: '#0B1B80'
      },
      dark: {
        bg: '#070818', surface: '#1B1F4E', text: '#F5F0D8', muted: '#A9AFDB', border: '#343B85', accent: '#FFAECC',
        success: '#7DE3B0', warning: '#FFCF7D', danger: '#FF9F92', chart1: '#F5F0D8', chart2: '#5059BE', chart3: '#FFAECC',
        art1: '#F5F0D8', art2: '#FFAECC', art3: '#FFAECC', cast: '#4A53B5', active: '#FFAECC', activeText: '#14173F',
        cardShadow: 'inset 0 1px 0 rgba(255,255,255,.16)', wallTop: '#6E78E8', wallSide: '#434CB0', wallFront: '#333A8E'
      }
    },
    {
      id: 'vermilion', name: 'Vermilion',
      look: VERMILION_LOOK,
      icons: VERMILION_ICONS,
      light: {
        bg: '#EE3B22', surface: '#EE3B22', text: '#000000', muted: '#240700', border: '#9E1C0B', accent: '#FFFFFF',
        success: '#063A20', warning: '#240D00', danger: '#5E000F', chart1: '#000000', chart2: '#9E1C0B', chart3: '#5E000F',
        art1: '#000000', art2: '#5E000F', art3: '#5E000F', rule: '#B32612', active: '#000000', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#5A0F0A', surface: '#5A0F0A', text: '#FFE9DF', muted: '#E3A99A', border: '#96392B', accent: '#FF9A7A',
        success: '#8FE0A8', warning: '#FFC97A', danger: '#FFB0A0', chart1: '#FFE9DF', chart2: '#96392B', chart3: '#FF9A7A',
        art1: '#FFE9DF', art2: '#FF8460', art3: '#FF8460', rule: '#7E2A1F', active: '#FF8460', activeText: '#2E0603'
      }
    },
    {
      id: 'vermilion-mono', name: 'Vermilion Mono',
      // The same in black and white.
      look: VERMILION_LOOK,
      icons: VERMILION_ICONS,
      light: {
        bg: '#FFFFFF', surface: '#FFFFFF', text: '#000000', muted: '#595959', border: '#000000', accent: '#767676',
        success: '#000000', warning: '#595959', danger: '#8A8A8A', chart1: '#000000', chart2: '#A6A6A6', chart3: '#767676',
        art1: '#000000', art2: '#767676', art3: '#767676', rule: '#C4C4C4', active: '#000000', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#000000', surface: '#000000', text: '#FFFFFF', muted: '#A3A3A3', border: '#5C5C5C', accent: '#9A9A9A',
        success: '#FFFFFF', warning: '#A3A3A3', danger: '#757575', chart1: '#FFFFFF', chart2: '#5C5C5C', chart3: '#9A9A9A',
        art1: '#FFFFFF', art2: '#9A9A9A', art3: '#9A9A9A', rule: '#3A3A3A', active: '#FFFFFF', activeText: '#000000'
      }
    },
    {
      id: 'garden', name: 'Garden',
      look: {
        fontDisplay: '"EB Garamond", Georgia, serif', fontNumber: '"EB Garamond", Georgia, serif', fontBrand: '"EB Garamond", Georgia, serif',
        displaySize: 70, displayLine: 76, displayWeight: 500, displayTracking: '-0.025em', headingWeight: 500, headingTracking: '-0.01em',
        priceSize: 56, priceWeight: 500, priceTracking: '-0.02em', tempSize: 138, tempWeight: 500, tempTracking: '-0.04em',
        labelCase: 'none', labelTracking: '0', brandWeight: 500, brandSize: 24, brandTracking: '-0.01em',
        radius: '32px', radiusSmall: '16px', chart: 'hill', iconSize: 128, skyTop: 172
      },
      fonts: [['EB Garamond', 'eb-garamond-500', 500, 'normal']],
      icons: garden(),
      light: {
        bg: '#A8C7B4', surface: '#DDEBDF', text: '#0C2A1D', muted: '#35523F', border: '#8FB39D', accent: '#B01E50',
        success: '#0E6B3C', warning: '#6B3A00', danger: '#B01E50', chart1: '#1C6B45', chart2: '#B4D1BD', chart3: '#C22A60',
        art1: '#0C2A1D', art2: '#C22A60', art3: '#1C6B45', rule: '#B9D2C1', active: '#B01E50', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#0B271D', surface: '#123E30', text: '#FBF2CE', muted: '#A9C4AE', border: '#2B5F4B', accent: '#FAACC3',
        success: '#82D781', warning: '#F4C667', danger: '#FF9C94', chart1: '#82D781', chart2: '#245745', chart3: '#FAACC3',
        art1: '#FBF2CE', art2: '#FAACC3', art3: '#82D781', rule: '#2B5F4B', active: '#FAACC3', activeText: '#0C3226'
      }
    },
    {
      id: 'bauhaus', name: 'Bauhaus',
      look: {
        // Herbert Bayer's rule: no capitals
        displayCase: 'lowercase',
        fontBody: 'Jost, Futura, "Century Gothic", sans-serif', fontDisplay: 'Jost, Futura, "Century Gothic", sans-serif', fontNumber: 'Jost, Futura, "Century Gothic", sans-serif', fontBrand: 'Jost, Futura, "Century Gothic", sans-serif',
        displaySize: 60, displayLine: 64, displayWeight: 700, displayTracking: '-0.03em', headingWeight: 700, headingTracking: '-0.01em',
        priceSize: 52, priceWeight: 700, priceTracking: '-0.03em', tempSize: 128, tempWeight: 700, tempTracking: '-0.05em',
        medium: 700, labelWeight: 700, labelCase: 'none', labelTracking: '0', brandWeight: 700, brandSize: 21, brandTracking: '-0.02em',
        radius: '0', radiusSmall: '0', radiusField: '0', radiusPill: '0', gap: 8,
        chart: 'flat', iconSize: 128, skyTop: 172
      },
      fonts: [['Jost', 'jost-400', 400, 'normal', { ext: 1 }], ['Jost', 'jost-700', 700, 'normal', { ext: 1 }]],
      icons: bauhaus(),
      light: {
        bg: '#DEDCD6', surface: '#F6F5F1', text: '#141414', muted: '#5C5A55', border: '#C9C6BE', accent: '#C8201A',
        success: '#1F7A45', warning: '#8A5200', danger: '#C8201A', chart1: '#141414', chart2: '#F5B700', chart3: '#D3251D',
        hero: '#1B479B', heroText: '#FFFFFF', heroMuted: '#D5DFF3', heroAccent: '#FFC61A',
        sky: '#F5B700', skyText: '#141414', skyMuted: '#3A2E05', skyRule: '#B98A00', skyChart1: '#141414', skyChart2: '#FFD75A', skyChart3: '#C21D17',
        art1: '#141414', art2: '#C21D17', art3: '#1B479B', active: '#C8201A', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#0B0B0B', surface: '#1B1B1B', text: '#F3F0E8', muted: '#A5A198', border: '#3A3936', accent: '#FFC61A',
        success: '#6CCB8E', warning: '#FFC61A', danger: '#FF6A55', chart1: '#F3F0E8', chart2: '#24478A', chart3: '#F0483A',
        hero: '#1B479B', heroText: '#FFFFFF', heroMuted: '#D5DFF3', heroAccent: '#FFC61A',
        skyChart1: '#F5B700', skyChart2: '#4A3A08', skyChart3: '#F0483A',
        art1: '#F3F0E8', art2: '#F5B700', art3: '#4C82E6', active: '#F5B700', activeText: '#141414'
      }
    },
    {
      id: 'japan', name: 'Japan',
      look: {
        fontDisplay: '"Shippori Mincho B1", "Hiragino Mincho ProN", Georgia, serif', fontNumber: '"Shippori Mincho B1", "Hiragino Mincho ProN", Georgia, serif', fontBrand: '"Shippori Mincho B1", "Hiragino Mincho ProN", Georgia, serif',
        displaySize: 60, displayLine: 70, displayWeight: 800, displayTracking: '-0.03em', headingWeight: 800, headingTracking: '-0.01em',
        priceSize: 50, priceWeight: 800, priceTracking: '-0.03em', tempSize: 116, tempWeight: 800, tempTracking: '-0.05em',
        labelCase: 'none', labelTracking: '0.02em', brandWeight: 800, brandSize: 20, brandTracking: '-0.01em',
        radius: '2px', radiusSmall: '2px', radiusField: '2px', borderWidth: '1px', gap: 12,
        chart: 'ink', iconSize: 128, skyTop: 172
      },
      fonts: [['Shippori Mincho B1', 'shippori-mincho-b1-800', 800, 'normal']],
      icons: japan(),
      light: {
        bg: '#ECE6D8', surface: '#FAF7EF', text: '#1A1815', muted: '#665F52', border: '#D3CAB6', accent: '#C5281C',
        success: '#3F7348', warning: '#8A5200', danger: '#C5281C', chart1: '#1A1815', chart2: '#A9B6CC', chart3: '#D02A1E',
        art1: '#1A1815', art2: '#D02A1E', art3: '#27477A', rule: '#DDD5C3', active: '#C5281C', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#0B101B', surface: '#141C2E', text: '#F3EDDD', muted: '#A3A8B5', border: '#2B3650', accent: '#FF6B55',
        success: '#8CC79A', warning: '#F2C071', danger: '#FF8371', chart1: '#F3EDDD', chart2: '#3A4C73', chart3: '#F04A38',
        art1: '#F3EDDD', art2: '#F04A38', art3: '#7F9FD6', active: '#D33424', activeText: '#FFFFFF'
      }
    },
    {
      id: 'metro', name: 'NYC Metro',
      look: {
        // the subway's own Helvetica, white on black. Arial is closer to it than Inter
        fontBody: HELVETICA, fontDisplay: HELVETICA, fontNumber: HELVETICA, fontBrand: HELVETICA,
        displaySize: 60, displayLine: 62, displayTracking: '-0.035em', headingTracking: '-0.02em',
        priceSize: 52, priceTracking: '-0.035em', tempSize: 128, tempWeight: 700, tempTracking: '-0.06em',
        labelWeight: 700, labelCase: 'none', labelTracking: '0', brandSize: 20, brandTracking: '-0.03em',
        radius: '0', radiusSmall: '0', radiusField: '0', gap: 12,
        chart: 'route', iconSize: 124, skyTop: 172
      },
      icons: metro(),
      light: {
        bg: '#E9E8E3', surface: '#111111', text: '#FFFFFF', muted: '#B9B9B9', border: '#454545', accent: '#FCCC0A',
        success: '#6CBE45', warning: '#FF8A3D', danger: '#FF5A50', chart1: '#FF6319', chart2: '#6B6B6B', chart3: '#FFFFFF',
        pageText: '#111111', pageMuted: '#5A5955', buttonText: '#111111', skyChart1: '#FCCC0A', priceChart1: '#FF6319', priceChart2: '#00A84E',
        art1: '#FFFFFF', art2: '#FCCC0A', art3: '#1F6FE0', active: '#EE352E', activeText: '#000000',
        cardShadow: 'inset 0 9px 0 #111111, inset 0 11px 0 #FFFFFF'
      },
      dark: {
        bg: '#000000', surface: '#161616', text: '#FFFFFF', muted: '#A8A8A8', border: '#3E3E3E', accent: '#FCCC0A',
        success: '#6CBE45', warning: '#FF8A3D', danger: '#FF5A50', chart1: '#FF6319', chart2: '#6B6B6B', chart3: '#FFFFFF',
        skyChart1: '#FCCC0A', priceChart1: '#FF6319', priceChart2: '#00A84E',
        art1: '#FFFFFF', art2: '#FCCC0A', art3: '#2A78EA', active: '#EE352E', activeText: '#000000',
        cardShadow: 'inset 0 9px 0 #161616, inset 0 11px 0 #BDBDBD'
      }
    }
  ];
})();
