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
     big           weather drawings for Simple view only, where the usual ones are too light
     light, dark   colours. Required: bg surface text muted border accent success warning danger
                   chart1 (line, fill) chart2 (reference, echoes) chart3 (latest value).
                   Optional, with the default in brackets:
                     pageText pageMuted                   text outside the cards (text muted)
                     buttonText                           on filled buttons (bg)
                     hero heroText heroMuted heroAccent   the greeting card (surface text muted accent)
                     heroArt1 heroArt2 heroArt3           the inks of the poster in Simple view, on hero (heroText heroAccent heroAccent)
                     heroDay                              the name of the day there (heroAccent)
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
    // graphs: 'line', 'blocks', 'contour', 'wall', 'guide', 'flat', 'ink', 'plot', 'dial' or 'route' (charts.js); iconSize is the weather icon and skyTop the room around it in px,
    // todayShadow a box-shadow around today in the calendar
    chart: 'line', iconSize: 96, skyTop: 164, todayShadow: 'none',
    // the time in Simple view: one of the drawings in posters.js
    poster: 'type', simpleMarks: 0   // 1: the day on a route bullet
    // Optional, for the words and the temperature there: simpleFont simpleWeight simpleTracking (those of
    // the greeting) and simpleBody for the small print (fontBody)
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

  // A cloud: three circles [x, y, r] on a flat base. The outer two touch the base, so every end is round.
  function puff(L, M, R) {
    var B = L[1] + L[2];
    function meet(p, q) {
      var dx = q[0] - p[0], dy = q[1] - p[1], d = Math.sqrt(dx * dx + dy * dy), a = (p[2] * p[2] - q[2] * q[2] + d * d) / (2 * d), h = Math.sqrt(p[2] * p[2] - a * a);
      return [p[0] + a * dx / d + h * dy / d, p[1] + a * dy / d - h * dx / d];
    }
    function f(v) { return Math.round(v * 100) / 100; }
    function arc(c, large, x, y) { return 'A' + c[2] + ' ' + c[2] + ' 0 ' + (large ? 1 : 0) + ' 1 ' + f(x) + ' ' + f(y); }
    var a = meet(L, M), b = meet(M, R);
    return 'M' + L[0] + ' ' + B + arc(L, a[0] > L[0], a[0], a[1]) + arc(M, a[1] + b[1] > 2 * M[1], b[0], b[1]) + arc(R, b[0] < R[0], R[0], B) + 'z';
  }
  var PUFF = puff([28, 62, 22], [58, 46, 32], [91, 60, 24]);

  // ---------- Default, in Simple view: a poster in black, white and one red ----------
  // Red is the sun and the lightning. A cloud gets lighter towards its base, in bands.
  function swiss() {
    var i = {}, k, s;
    function bands(d, y, c) {
      var o = shape(c || 'a', d), at = y, dark = [4, 6, 8, 10], gap = [5.2, 4, 2.8, 1.6];
      for (var q = 0; q < 4; q++) { at -= dark[q] + gap[q]; o += '<rect class="gap" x="0" y="' + n1(at) + '" width="120" height="' + gap[q] + '"/>'; }
      return o;
    }
    function cloud(y) { return '<g transform="translate(0 ' + y + ')">' + bands(PUFF, 84) + '</g>'; }
    function front(y) { return shape('edge', PUFF, 'translate(0 ' + y + ')') + cloud(y); }
    i.clear = art(120, disc('b', 60, 60, 54));
    i['clear-night'] = art(120, shape('a', crescent(56, 60, 52, 80, 44, 43)));
    i.partly = art(120, disc('b', 82, 38, 34) + front(32));
    i['partly-night'] = art(120, shape('a', crescent(84, 36, 32, 99, 27, 26)) + front(32));
    i.cloud = art(120, cloud(10));
    s = ''; for (k = 0; k < 6; k++) s += '<rect class="a" x="' + [30, 14, 4, 10, 22, 40][k] + '" y="' + (16 + k * 15) + '" width="' + [56, 84, 98, 106, 82, 48][k] + '" height="' + [10, 8.6, 7.2, 5.8, 4.4, 3][k] + '"/>';
    i.fog = art(120, s);
    s = cloud(-12); for (k = 0; k < 4; k++) s += disc('a', 23 + k * 24, 92, 4.5); i.drizzle = art(120, s);
    s = cloud(-12); for (k = 0; k < 7; k++) s += '<rect class="a" x="' + (16 + k * 14) + '" y="82" width="4" height="' + [24, 34, 18, 30, 34, 22, 28][k] + '"/>'; i.rain = art(120, s);
    s = cloud(-12); for (k = 0; k < 7; k++) s += disc('a', 18 + k * 14, k % 2 ? 104 : 88, 5); i.snow = art(120, s);
    i.storm = art(120, cloud(-12) + shape('edge', 'M70 58H46L32 92H52L42 120L86 80H64z') + shape('b', 'M70 58H46L32 92H52L42 120L86 80H64z'));
    return i;
  }

  // ---------- Brut: heavy slabs, cut like the figures ----------
  // Classes: a b c are the three inks as fills, gap is a shape in the colour of the card.
  function brut() {
    var k, sun = '', i = {};
    for (k = 0; k < 8; k++) sun += '<rect class="a" x="53" y="3" width="14" height="19" transform="rotate(' + k * 45 + ' 60 60)"/>';
    // A cloud is one slab: a bar with round ends, and an arch standing on it.
    var SLAB = 'M23 28a23 23 0 0 1 0 -46H29V-19a27 27 0 0 1 54 0V-18H89a23 23 0 0 1 0 46z';
    function cloud(x, y, c) { return shape(c || 'a', SLAB, 'translate(' + x + ' ' + y + ')'); }
    // The same cloud in the colour of the card and a little bigger: cuts a hairline into whatever is behind.
    function front(x, y) { return cloud(x, y, 'edge') + cloud(x, y); }
    function bars(y, c, h) { var s = ''; for (k = 0; k < 4; k++) s += shape(c, 'M' + (20 + k * 25) + ' ' + y + 'h12l-' + n1(h * 0.36) + ' ' + h + 'h-12z'); return s; }
    i.clear = art(120, sun + disc('c', 60, 60, 31));
    i['clear-night'] = art(120, shape('a', crescent(58, 62, 50, 82, 44, 42)) + disc('c', 92, 34, 9));
    i.partly = art(120, disc('c', 86, 37, 33) + front(2, 84));
    i['partly-night'] = art(120, shape('c', crescent(86, 36, 32, 100, 26, 26)) + front(2, 84));
    i.cloud = art(120, shape('b', SLAB, 'translate(40 58) scale(.7)') + front(0, 86));
    i.fog = art(120, disc('a', 60, 60, 52) + '<rect class="gap" x="0" y="44" width="120" height="4"/><rect class="gap" x="0" y="58" width="120" height="7"/><rect class="gap" x="0" y="75" width="120" height="10"/><rect class="gap" x="0" y="94" width="120" height="13"/>');
    i.drizzle = art(120, cloud(4, 46) + disc('c', 26, 86, 6) + disc('c', 60, 86, 6) + disc('c', 94, 86, 6) + disc('c', 43, 106, 6) + disc('c', 77, 106, 6));
    i.rain = art(120, cloud(4, 46) + bars(82, 'c', 32));
    i.snow = art(120, cloud(4, 46) + disc('a', 26, 88, 9) + disc('a', 60, 88, 9) + disc('a', 94, 88, 9) + disc('c', 43, 108, 9) + disc('c', 77, 108, 9));
    i.storm = art(120, cloud(4, 46) + shape('edge', 'M66 62H46L34 92H52L42 119L82 82H63z') + shape('c', 'M66 62H46L34 92H52L42 119L82 82H63z'));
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
    var i = {}, k, s, V = 44;
    function arc(x, y, r, from, to, n) { var o = []; for (var q = 0; q <= n; q++) { var a = (from + (to - from) * q / n) * Math.PI / 180; o.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } return o; }
    function round(x, y, r) { return arc(x, y, r, 0, 356, 89); }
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
    // The shadow fades with the distance from the shape: longer and longer ones lie on top of each other,
    // each see-through enough that together they go from full to nothing in even steps.
    function tall(c, p, v) {
      var N = 22, o = '';
      for (var q = 1; q <= N; q++) o += '<path class="cast" d="' + sweep(p, v * (N - q + 1) / N) + '" fill-opacity="' + Math.round(1000 / (N - q + 1)) / 1000 + '"/>';
      return o + shape(c, poly(p));
    }
    // Three circles again: L and R stand on the base at 68, and each arc stops where the next one starts.
    function part(c, p, q) {
      var a = Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI, b = Math.atan2(q[1] - c[1], q[0] - c[0]) * 180 / Math.PI;
      if (b <= a) b += 360;
      return arc(c[0], c[1], c[2], a, b, Math.ceil((b - a) / 4));
    }
    function dent(p, q) {
      var dx = q[0] - p[0], dy = q[1] - p[1], d = Math.sqrt(dx * dx + dy * dy), a = (p[2] * p[2] - q[2] * q[2] + d * d) / (2 * d), h = Math.sqrt(p[2] * p[2] - a * a);
      return [p[0] + a * dx / d + h * dy / d, p[1] + a * dy / d - h * dx / d];
    }
    var L = [20, 48, 20], M = [47, 32, 29], R = [77, 46, 22], LM = dent(L, M), MR = dent(M, R);
    var CLOUD = part(L, [20, 68], LM).concat(part(M, LM, MR), part(R, MR, [77, 68]));
    var BOLT = [[24, 0], [2, 34], [17, 34], [9, 62], [38, 22], [22, 22], [32, 0]];
    function moon(x, y, z) { return move(arc(0, 0, 38, 24, 246, 56).concat(arc(17, -15, 31, 208, 62, 37)), x, y, z); }
    function cloud(x, y, z, v) { return tall('a', move(CLOUD, x, y, z), v); }
    function rod(x, y, h) { return [[x, y], [x + 7, y], [x + 7, y + h], [x, y + h]]; }
    i.clear = art(120, tall('b', round(42, 42, 38), V));
    i['clear-night'] = art(120, tall('a', moon(42, 44, 1), V) + tall('b', round(82, 18, 7), 26));
    i.partly = art(120, tall('b', round(66, 30, 28), 40) + cloud(-2, 26, 0.86, 36));
    i['partly-night'] = art(120, tall('b', moon(66, 32, 0.78), 40) + cloud(-2, 26, 0.86, 36));
    i.cloud = art(120, cloud(0, 8, 0.98, 40));
    s = ''; for (k = 0; k < 4; k++) { var row = [[14, 58], [0, 84], [22, 66], [6, 50]][k]; s += tall('a', [[row[0], 6 + k * 23], [row[0] + row[1], 6 + k * 23], [row[0] + row[1], 16 + k * 23], [row[0], 16 + k * 23]], 26); }
    i.fog = art(120, s);
    s = cloud(0, -2, 0.88, 26); for (k = 0; k < 3; k++) s += tall('a', round(17 + k * 27, 80 + (k % 2) * 10, 5), 14); i.drizzle = art(120, s);
    s = cloud(0, -2, 0.88, 26); for (k = 0; k < 4; k++) s += tall('a', rod(10 + k * 21, 72 + (k % 2) * 9, 20), 16); i.rain = art(120, s);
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
    var CLOUD = PUFF;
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

  // ---------- Bauhaus and Braun: a few solid shapes ----------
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

  var CLOUD = at(puff([28, 52, 22], [58, 36, 32], [91, 50, 24]));
  // Rain is a row of round holes, like the front of a radio.
  function braun() {
    return solid({
      round: 6, bolt: BOLT, sun: sunDisc, moon: crescentMoon, cloud: CLOUD,
      drop: function (x, y, big) { var t = ''; for (var q = 0; q < (big ? 3 : 1); q++) t += disc('c', x, y - 6 + q * 11, 3.6); return t; }
    });
  }
  // Circle, square and triangle only. A cloud is a circle on a bar with round ends, lightning two triangles.
  function bauhaus() {
    return solid({
      round: 0, bolt: 'M64 62V94H36zM56 88H84L56 120z', sun: sunDisc,
      moon: function (x, y, r) { return shape('b', 'M' + (x + r / 2) + ' ' + (y - r) + 'a' + r + ' ' + r + ' 0 0 0 0 ' + 2 * r + 'z'); },
      cloud: at('M26 74a22 22 0 0 1 0 -44H30.29A28 28 0 0 1 85.71 30H94a22 22 0 0 1 0 44z'),
      drop: function (x, y, big) { return '<rect class="c" x="' + (x - 5) + '" y="' + (y - 10) + '" width="10" height="' + (big ? 24 : 10) + '"/>'; }
    });
  }
  // ---------- Japan: the red sun, and the weather written on it ----------
  // One character, or two from top to bottom, cut out of the disc of the flag. Outlines from
  // Shippori Mincho B1 ExtraBold, each in a square of 100, so no Japanese font has to load.
  function japan() {
    var KANJI = {
      sunny: 'M80.1 22.4l1.5-2.2q.5-.5 1.2-1.5q.7-1.1 1.1-1.6q.5-.4.9-.4q.8 0 4.1 2.6q3.4 2.6 4.9 4.5q.5.7.5 1.2q0 .7-.6 1.2q-.9.6-2.1.6h-17.8q-1.1 0-1.7.6q-.6.5-.6 1.6v4.7q0 1.1.6 1.7q.6.6 1.7.6h5.8q1.7 0 2.7-1.4l1.7-2.5q.5-.7 1.2-1.6q.6-.9 1.3-1.6q.6-.7 1-.7q.9 0 4.6 3q3.7 3 5.3 5q.5.5.5 1.2q0 .6-.6 1.2q-.9.5-2 .5h-41.1q-6.5.1-14.1 1.2h-.7q-1.5 0-2.1-1.4l-.5-.9q-.3-.6-.3-1.1q0-.8.6-1.2q.5-.3 1.5-.2q3.7.3 11.1.5h8q1.1 0 1.6-.6q.6-.6.6-1.7v-4.7q0-1.1-.6-1.6q-.5-.6-1.6-.6h-4.2q-5.4.2-9.9 1q-.3.1-.7.1q-1.4 0-2.2-1.4l-.4-.7q-.3-.6-.3-1.2q0-1.6 2.1-1.4q3.7.3 11 .6h4.6q1.1 0 1.6-.6q.6-.6.6-1.7v-4.2q0-1.1-.6-1.7q-.5-.5-1.6-.5h-4.4q-5.4.2-10.1 1q-.3.1-.8.1q-1.4 0-2.1-1.4l-.4-.7q-.4-.7-.4-1.2q0-1.6 2.2-1.4q3.6.3 11 .5h5q2.2 0 2.2-2.2q-.2-5.4-.4-7.6v-.2q0-1.2.7-1.7q.7-.5 1.9-.2q6.9 1.6 9.5 2.6q2.6 1 2.6 1.6q0 .4-.8 1l-.4.2q-1.5 1-1.5 2.7v1.6q0 1.1.6 1.7q.6.5 1.7.5h4q1.7 0 2.6-1.3l1.8-2.4q.5-.7 1.3-1.7q.8-1.1 1.3-1.6q.5-.6.9-.6q.9 0 4.5 2.9q3.6 2.9 5.2 4.9q.5.7.5 1.2q0 .6-.5 1.1q-.9.6-2.1.6h-19.5q-1.1 0-1.7.5q-.6.6-.6 1.7v4.2q0 1.1.6 1.7q.6.6 1.7.6h3.6q1.8 0 2.7-1.4zM14.3 73.5v1.4l.3 5.2q0 .8-.1 1.5q-.1.7-.5 1.2q-1.2 1.3-3.5 2.2q-2.3.9-5.3.9q-1.4 0-2.3-.6q-.8-.7-.8-1.5q.4-6.4.7-12.3q.3-6 .4-15.6v-28.2q0-10.5-.9-19v-.4q0-1.6 1.4-1.6q.2 0 1 .2l9.7 3.8q1.6.5 2.7.5h3.9q1.7 0 2.7-1.3l1.4-1.7q.4-.4 1.1-1.3q.8-.9 1.2-1.3q.5-.4 1-.4q.7 0 4.1 2.6q3.4 2.6 5.2 4.6q.4.5.4 1.2q0 .8-.9 1.5l-.4.2q-1.8.8-1.8 2.5v33.2q.2 11.8.8 23.5v.5q0 1.6-1.2 2.3q-1.9 1.1-4.5 2q-2.5.8-4.5.8q-1.5 0-2.1-.8q-.3-.6-.3-1.1q0-.4.2-1.5q0-.3.2-2.5v-.7q0-1.1-.6-1.7q-.5-.6-1.6-.6h-4.9q-1 0-1.6.6q-.6.6-.6 1.7zM23.6 37v-20.4q0-1.1-.6-1.7q-.5-.6-1.6-.6h-4.9q-1 0-1.6.6q-.6.6-.6 1.7v20.4q0 1 .6 1.6q.6.6 1.6.6h4.9q1.1 0 1.6-.6q.6-.6.6-1.6zM54.5 79.2v4.3l.2 5.1q0 2.2.2 5.8v.7q0 1.2-.8 2q-1.3 1.2-3.7 2q-2.4.9-5.4.9q-1.4 0-2.2-.6q-.8-.7-.8-1.5q.8-10 1-22v-12.1q0-10.4-1-19v-.4q0-1.6 1.4-1.6q.2 0 1.1.2l10 4q1.6.5 2.6.5h18.1q1.7 0 2.8-1.4l1.3-1.7q.5-.6 1-1.3q.6-.8 1.1-1.3q.5-.5 1-.5q.8 0 4.6 2.8q3.8 2.7 5.6 4.7q.5.5.5 1q0 .9-.8 1.4l-1.1.6q-1.8.8-1.8 2.6v33.4q0 3.7-.9 6q-.9 2.3-3.4 3.8q-2.6 1.5-7.8 2.2h-.4q-1.8 0-2.1-2.1q-.6-3.3-2-4.7q-2-2-5.7-2.9q-2-.5-2-1.2q0-.4 1.6-.4q1.8 0 5.7.2l3.5.2q1.2 0 1.6-.5q.5-.5.5-1.6v-7.6q0-1.1-.6-1.7q-.6-.6-1.7-.6h-19q-1.1 0-1.7.6q-.5.6-.5 1.7zM14.3 44.5v21.5q0 1 .6 1.6q.6.6 1.6.6h4.9q1.1 0 1.6-.6q.6-.6.6-1.6v-21.5q0-1.1-.6-1.7q-.5-.6-1.6-.6h-4.9q-1 0-1.6.6q-.6.6-.6 1.7zM78 58v-5.4q0-1-.6-1.6q-.6-.6-1.7-.6h-19q-1.1 0-1.7.6q-.5.6-.5 1.6v5.4q0 1.1.5 1.7q.6.6 1.7.6h19q1.1 0 1.7-.6q.6-.6.6-1.7zM54.5 65.5v6q0 1.1.5 1.7q.6.6 1.7.6h19q1.1 0 1.7-.6q.6-.6.6-1.7v-6q0-1-.6-1.6q-.6-.6-1.7-.6h-19q-1.1 0-1.7.6q-.5.6-.5 1.6z',
      cloudy: 'M19.6 17.1q0-7.3-.7-13.5v-.4q0-1.7 1.4-1.7q.7 0 1.1.2l9.4 4q1.2.6 2.7.6h30.6q1.7 0 2.7-1.3l1.4-1.8q.3-.4 1.1-1.3q.7-.9 1.2-1.4q.5-.5.9-.5q.8 0 4.8 2.8q3.9 2.8 5.7 4.8q.5.6.5 1.2q0 .9-.8 1.4l-1.1.6q-1.8.9-1.8 2.5v3.8l.2 4.3q0 2.1.2 5q0 1.1-.2 1.7q-.2.6-.9.9q-1.6.8-4.4 1.6q-2.8.7-5 .7q-.8 0-1.3-.5q-.6-.4-.6-1.3q0-.7-.6-1.2q-.5-.5-1.6-.5h-30.9q-2.2 0-2.2 1.5q0 .6-1.6 1.5q-1.6.9-4 1.6q-2.3.7-4.5.7q-2.2 0-2.2-2.1q.3-2.8.4-5.7q0-1.7.1-2.8zM64.5 9.2h-30.9q-1.1 0-1.6.6q-.6.6-.6 1.7v1.8q0 1 .6 1.6q.5.6 1.6.6h30.9q1.1 0 1.6-.6q.6-.6.6-1.6v-1.8q0-1.1-.6-1.7q-.5-.6-1.6-.6zM64.5 18.6h-30.9q-1.1 0-1.6.6q-.6.5-.6 1.6v1.8q0 1.1.6 1.7q.5.5 1.6.5h30.9q1.1 0 1.6-.5q.6-.6.6-1.7v-1.8q0-1.1-.6-1.6q-.5-.6-1.6-.6zM91.1 40q5.6 5.4 5.6 6.6q0 .5-1 .7l-.4.2q-1.6.3-2.6 1.1q-4.5 4.1-9.8 7.1q-1.6 1-2.1.6q-.2-.2-.2-.8l.2-1.5l1.4-6l.1-.7q0-.8-.6-1.3q-.5-.5-1.5-.5h-23.9q-1 0-1.6.6q-.6.6-.6 1.7v3.5l.2 4.3q0 1.9.2 4.9q0 1.1-.2 1.7q-.2.5-1 1q-1.2.7-3.4 1.2q-2.2.6-4.8.6q-2.7 0-2.7-2.2q.4-4.3.6-10.8v-4.2q0-1.1-.5-1.7q-.6-.6-1.7-.6h-21.9q-2.1 0-2.1 1.3v1.2q0 3.8-1.1 6.6q-1.2 2.8-3.2 4.3q-1.6 1.3-3.6 1.3q-2.3 0-3.9-1.4q-1.7-1.4-1.7-4q0-3.4 4.1-6q1.7-1.1 3.3-3.4q1.6-2.2 2.2-4.7q.4-1.5.3-2.5h-.1h-.6q-1.5 0-2.1-1.4l-.5-.8q-.3-.6-.3-1.2q0-.7.5-1.1q.6-.4 1.5-.3q3.8.4 11.1.6h50.4q1.7 0 2.7-1.4l1.6-2.1q.6-.7 1.2-1.5q.6-.8 1.3-1.4q.6-.6 1-.6q.9 0 4.5 2.7q3.5 2.7 5.1 4.5q.5.5.5 1.2q0 .6-.4 1q-.7.6-2.1.6q-.3 0 2.6 3zM18.3 42.6h22.5q1.1 0 1.7-.6q.5-.6.5-1.7v-1q0-1.1-.5-1.7q-.6-.6-1.7-.6h-13.7q-4.9.2-9.6.7q-1.9.3-1.9 1.8l.2.8l.1.4q.5 1.9 2.4 1.9zM56.3 42.6h24.2q1.6 0 2.7-1.2l1.5-1.6q.7-.9.7-1.5q0-.5-.5-.9q-.6-.4-1.4-.4h-27.2q-1 0-1.6.6q-.6.6-.6 1.7v1q0 1.1.6 1.7q.6.6 1.6.6zM64.5 54.1q-1.7.1-3.3.7q-.8.2-1.1.2q-1.2 0-1.9-1.3l-.2-.4q-.3-.6-.3-1.3q0-1.4 2-1.2q1 .2 2.4.3q1.4.1 2.2.1h1.9q1.8 0 2.7-1.4l.8-1.1q.3-.4.9-1.1q.6-.8.9-1.1q.4-.3.8-.3q.8 0 3.3 1.7q2.5 1.8 3.8 3.3q.5.7.5 1.2q0 .6-.5 1.1q-.7.6-2.1.6zM26 54.1q-1.5.1-2.9.7q-.9.2-1.2.2q-1.1 0-1.8-1.3l-.2-.4q-.3-.6-.3-1.2q0-1.5 2.1-1.3q1.4.3 2.5.3q1 .1 1.6.1h1.6q1.7 0 2.7-1.4l.7-1q.4-.4 1.2-1.4q.7-1 1.4-1q.8 0 3.2 1.7q2.3 1.7 3.4 3.2q.5.7.5 1.2q0 .5-.3 1q-.8.6-2.1.6zM17.9 72.6q-1.5 0-2.1-1.4l-.5-.8q-.3-.7-.3-1.2q0-.7.6-1.1q.5-.4 1.4-.3q3.9.4 11.1.6h38.5q1.7 0 2.8-1.3l1.6-1.9q.5-.7.5-1.4q0-.6-.5-1q-.6-.4-1.4-.4h-1.6q-3.5.1-7 1q-.3.1-.9.1q-1.2 0-2-1.4l-.3-.7q-.3-.7-.3-1.3q0-1.4 2-1.2q2.1.2 6.2.4h2.7q1.8 0 2.8-1.3l.8-1.2q.3-.4.9-1.2q.6-.7 1-1q.4-.4.8-.4q.8 0 3.3 1.9q2.5 1.9 3.7 3.3q.5.8.5 1.3q0 .7-.6 1.2q-.8.5-1.9.5h-1.5q-.9 0-1.4.3q-.5.4-.5.9q0 .6.9 1.5l3.9 3.3q.9.9 1 1.6v.3q0 .8-1.3 1q-.3.1-.8.1h-47.5q-6.4.1-14 1.2zM21.4 63.6q-1.2 0-2-1.5l-.3-.6q-.4-.7-.4-1.3q0-1.4 2.1-1.2l4.7.3h1.9q1.8 0 2.8-1.3l.7-1.1q.5-.4 1.3-1.4q.8-1 1.4-1q.8 0 3.2 1.7q2.3 1.8 3.4 3.2q.5.8.5 1.3q0 .7-.6 1.2q-.8.5-1.9.5h-6.5q-5 .1-9.6 1.1q-.3.1-.7.1zM94 77.3q.6.6.6 1.3q0 .5-.6 1q-.8.5-2 .5h-44.9q-1.6 0-2.9 1l-5.3 4q-1.1.8-1.1 1.6q0 1.1 2 1.1l21.1-.1q1.1-.1 1.9-.4q.7-.4.7-.9q0-.4-.5-.7q-1.9-1.3-2.9-1.8q-1.6-.9-1.6-1.6q0-.8 2.3-.8q8.9.1 14.6 2.1q5.7 2 8.2 4.8q2.5 2.9 2.5 5.9q0 2.4-1.6 4.1q-1.6 1.6-4 1.6q-.8 0-1.3-.1q-.8-.1-1.3-.5q-.5-.5-1-1.2q-1.9-2.6-5.8-6.3q-1.2-1.1-2.9-.8q-15.9 2.6-46.5 6.4q-1.4.1-2.1.8q-.1.2-.5.6q-.5.5-1.1.5q-1.2 0-1.8-1.5l-3.5-7.6q-.3-.6-.3-1.1q0-.7.4-1.1q.5-.4 1.5-.3h11.4q2 0 2.7-1.6q.8-1.6 1.6-3.4q.3-.6.3-1.2q0-1.5-2-1.5h-6.5q-6.5.2-14 1.2h-.6q-1.5 0-2.2-1.4l-.4-.7q-.3-.6-.3-1.2q0-1.6 2.1-1.4q3.6.4 11 .6h59.3q1.7 0 2.8-1.3l1.6-2.1q.4-.6 1.2-1.6q.8-1 1.2-1.4q.5-.5.9-.5q.9 0 4.5 2.6q3.5 2.6 5.1 4.4z',
      rain: 'M79.7 7.4l2.3-3q.6-.9 1.4-1.8q.7-1 1.4-1.8q.7-.8 1.1-.8q.9 0 5.3 3.4q4.5 3.4 6.3 5.5q.7.7.7 1.3q0 .5-.7 1.1q-.8.5-2.1.5h-37.9q-1.1 0-1.7.6q-.6.6-.6 1.7v10.6q0 1.1.6 1.7q.6.6 1.7.6h18.9q1.7 0 2.8-1.3l1.5-2q.5-.6 1.1-1.4q.6-.7 1.2-1.3q.6-.6 1-.6q.9 0 4.8 3q3.9 2.9 5.8 5q.6.7.6 1.1q0 .9-1 1.5l-1 .6q-.9.4-1.4.9q-.5.6-.5 1.5v51.9q0 4.3-1 7q-.9 2.7-3.9 4.5q-2.9 1.7-8.6 2.5h-.4q-1.9 0-2.2-2q-.8-4.5-2.3-6.2q-1.3-1.3-2.9-2.1q-1.6-.9-4.3-1.5q-2.1-.3-2.1-1.1q0-.6 2.4-.6q2.9.2 5.9.4q3 .2 5 .2q1.3 0 1.8-.5q.5-.6.5-1.8v-52.5q0-1.1-.6-1.6q-.6-.6-1.7-.6h-19.4q-1.1 0-1.7.6q-.6.5-.6 1.6v37.5q.2 11.7.8 23.6v.6q0 1.4-1 2.2q-1.6 1.2-4.1 2.1q-2.5.8-5.7.8q-1.5 0-2.4-.6q-.9-.7-.9-1.5q.4-6.4.7-12.3q.4-6 .5-15.6v-36.8q0-1.1-.6-1.6q-.6-.6-1.7-.6h-19.3q-1.1 0-1.7.6q-.6.5-.6 1.6v37.6q.2 11.8.8 23.8v.6q0 1.3-.8 2q-1.5 1.5-4.2 2.7q-2.8 1.1-5.5 1.1q-1.4 0-2.3-.6q-.9-.7-.9-1.5q.5-6.4.8-12.3q.3-6 .4-15.7v-26.8q0-10.6-.9-18.9v-.5q0-1.7 1.3-1.7q.7 0 1.1.2l9.9 4.2q1.2.6 2.7.6h19.2q1.1 0 1.7-.6q.6-.6.6-1.7v-10.6q0-1.1-.6-1.7q-.6-.6-1.7-.6h-21.3q-6.5.1-14.1 1.2h-.7q-1.5 0-2.1-1.4l-.5-.8q-.3-.6-.3-1.2q0-.7.6-1.1q.5-.3 1.5-.2q3.6.3 11 .5h62.1q1.7 0 2.7-1.4zM22 37.5q0-.4.9-.4l1.4.2q7.8 1.4 11.5 4.6q3.7 3.2 3.7 6.9q0 2.4-1.5 4q-1.5 1.7-3.8 1.7q-1.7 0-3.2-.8q-1.1-.7-1.5-2.5q-.7-2.9-2.4-6.1q-1.8-3.2-3.9-5.7q-1.2-1.5-1.2-1.9zM57.7 37.4q.4-.2.9-.2q.8 0 1.2.1q8.2 1.4 12.1 4.6q3.8 3.2 3.8 6.9q0 2.3-1.5 3.9q-1.5 1.5-3.8 1.5q-1.4 0-2.8-.6q-1.3-.6-1.9-2.4q-.8-2.9-2.7-6q-1.9-3.1-4.1-5.7q-1.6-1.8-1.2-2.1zM21.9 60.3q.4-.3.8-.3l1.4.3q7.9 1.8 11.7 5.2q3.7 3.5 3.7 7.2q0 2.5-1.5 4.2q-1.6 1.7-4 1.7q-1.7 0-3.1-.8q-.7-.4-1-.9q-.4-.6-.7-1.6q-.7-3.2-2.5-6.7q-1.8-3.4-3.9-6.2q-1.3-1.7-.9-2.1zM57.9 60.5q0-.5.9-.5l1.4.3q7.8 1.8 11.4 5.1q3.6 3.3 3.6 6.9q0 2.5-1.6 4.2q-1.6 1.7-4 1.7q-1.5 0-3.2-.9q-.8-.4-1.1-1q-.3-.6-.5-1.5q-.7-3.2-2.2-6.4q-1.6-3.3-3.6-6q-1.1-1.2-1.1-1.9z',
      snow: 'M71.6 6.3l1.8-2.4q.7-.7 1.3-1.6q.7-.9 1.4-1.6q.6-.7 1-.7q.9 0 4.8 3q3.9 2.9 5.4 4.8q.7.6.7 1.3q0 .5-.7 1q-.8.6-1.9.6h-28.1q-1.1 0-1.7.5q-.5.6-.5 1.7v5.5q0 1 .5 1.6q.6.6 1.7.6h22.2q1.6 0 2.7-1.2l1.8-2q.4-.4 1.2-1.3q.9-.9 1.4-1.4q.5-.5 1-.5q.7 0 4.1 3.3q3.4 3.2 5.1 5.5q.5.5.5 1.2q0 1-1.1 1.3l-.8.2q-1.7.1-2.7 1.4q-5.3 6.1-10.4 9.9q-1.5 1.2-2 .8q-.4-.4-.4-.7v-.3q-.7.2-1.3.2h-6.9q-4.4.1-10.3 1.1q-.2.1-.7.1q-1.4 0-2.1-1.5l-.3-.6q-.3-.7-.3-1.2q0-1.5 2.1-1.3q1 .2 2.3.3q1.3.1 2.1.1h1.6q1.8 0 2.8-1.3l2.3-2.7q.8-1 1.7-1q.7 0 1.4.6q1.8 1.3 3.8 3q.6.5 1.3.5q1.4 0 1.5-1.6q.5-3.1.9-5.6v-.3q0-2-2.2-2h-22.3q-1.1 0-1.7.6q-.5.6-.5 1.6v7.6q.3 12 .6 17.4v.5q0 1.5-1.2 2.2q-3.8 2.1-9 2.1q-1.6 0-2.4-.6q-.7-.7-.7-1.5q.6-9.5.8-19.2v-8.5q0-1-.5-1.6q-.6-.6-1.7-.6h-21.2q-2.2 0-2.2 1.5q.1.5.1 1.5q0 4.4-1.6 7.6q-1.5 3.1-4 4.6q-1.7 1.1-3.7 1.1q-3.1 0-4.8-2.6l-.4-.7q-.5-.8-.5-1.7v-.5q0-2 1.3-3.7q1.2-1.6 3.3-2.5q2.5-1.5 4.3-4.8q1.8-3.4 1.8-7.4q.2-1.9.6-1.9q.7 0 1.4 1.7q.3.9.5 1.6q.2.7.5 1.3q.5 1.9 2.4 1.9h22.2q1.1 0 1.7-.6q.5-.6.5-1.6v-5.5q0-1.1-.5-1.7q-.6-.5-1.7-.5h-10.6q-6.5.1-13.9 1.1h-.7q-1.5 0-2.1-1.4l-.4-.7q-.3-.6-.3-1.2q0-1.5 2.1-1.3q3.6.3 10.8.5h43q1.8 0 2.7-1.4zM25.7 37q-1.6.2-3.4.7q-.9.2-1.1.2q-1.3 0-1.9-1.3l-.3-.5q-.3-.7-.3-1.2q0-.6.6-1q.5-.4 1.5-.3q1.5.3 2.5.3q1.1.1 1.8.1h1.8q1.7 0 2.6-1.4l1.1-1.4q.4-.4 1-1.2q.6-.8 1-1.1q.4-.4.8-.4q.9 0 3.5 2q2.7 2.1 3.9 3.7q.6.7.6 1.2q0 .6-.5 1q-.6.6-2 .6zM28.8 45.6l1.3-1.8q.4-.6 1.1-1.4q.7-.9 1.1-1.4q.4-.4.8-.4q.9 0 3.7 2.3q2.8 2.4 4.1 4q.6.8.6 1.3q0 .6-.7 1.2q-.7.5-1.9.5h-7.8q-5.8.1-12.6 1.2h-.7q-1.4 0-2.1-1.4l-.3-.8q-.3-.6-.3-1.2q0-1.4 2-1.2q2.1.2 6.3.4h2.8q1.6 0 2.6-1.3zM66.7 49.9q-3 .2-5 .8q-.3.1-.8.1q-1.3 0-2.1-1.3l-.3-.6q-.3-.6-.3-1.2q0-1.4 2-1.2q2.1.2 6.4.4h2.6q1.7 0 2.6-1.3l1.4-1.8q.3-.4 1.1-1.3q.7-.9 1.2-1.4q.4-.5.9-.5q.8 0 3.9 2.3q3.1 2.4 4.5 4.1q.5.6.5 1.2q0 .5-.5 1.1q-.7.6-2.1.6zM67.5 63.6h-34.4q-6.6.1-13.9 1.2h-.5q-1.5 0-2.2-1.4l-.5-.8q-.4-1.1-.4-1.3q0-.6.5-1q.6-.4 1.5-.3q3.6.3 10.9.5h38.5q1.7 0 2.7-1.2l1.5-1.9q.3-.4 1.1-1.3q.8-.9 1.3-1.4q.6-.5 1-.5q.8 0 4.6 2.9q3.8 2.9 5.6 4.9q.5.6.5 1.2q0 .7-.8 1.4q-.6.4-1.1.5q-.9.5-1.3 1q-.5.6-.5 1.5v8.5q.4 12.5.7 18.3v.5q0 1.5-1.1 2.1q-1.7 1.2-4.5 2.1q-2.8.9-5 .9q-1.6 0-2.1-.8q-.3-.5-.3-1q0-.5.2-1.2q.2-1.1.2-1.9q0-.5-.6-.7q-.5-.3-1.6-.3h-36.3q-6.6.1-13.9 1.2h-.5q-1.6 0-2.3-1.4l-.5-.8q-.3-.6-.3-1.2q0-.7.5-1q.6-.4 1.5-.3q3.6.3 10.9.5h40.9q1.1 0 1.6-.5q.6-.6.6-1.7v-8.2q0-1.1-.6-1.6q-.5-.6-1.6-.6h-32.7q-6.4.1-13.9 1.1h-.6q-1.5 0-2.2-1.3l-.4-.8q-.3-.6-.3-1.2q0-.7.5-1q.6-.4 1.5-.3q3.6.3 10.9.5h37.2q1.1 0 1.6-.6q.6-.5.6-1.6v-7.5q0-1-.6-1.6q-.5-.6-1.6-.6z',
      fog: 'M97.7 19.5q.4.6.4 1.2q0 .9-1.1 1.3q-.6.2-.8.2q-1.7.3-2.6 1.2q-4.5 4.2-8.6 6.7q-1.5 1.1-2.1.5q-.6-.3-.4-1.1q.1-.2-.1-.2q-.1 0-.4.1q-.2.1-.3.1q-.8.2-1.2.2h-7.2q-5.3.1-11.4 1.1h-.7q-1.4 0-2.1-1.3l-.3-.8q-.3-.6-.3-1.2q0-1.4 2-1.2q1.9.2 5.9.4h2.7q1.8 0 2.7-1.3l1.9-2.1q.9-.9 1.7-.9q.6 0 1.4.5l3.7 3q.8.6 1.4.6q1.2 0 1.5-1.6l.3-2.3v-.4q0-1.9-2-1.9h-24.1q-1.1 0-1.7.6q-.6.5-.6 1.6v4.8l.2 5.6q0 2.5.3 6.5v.4q0 1.5-1.2 2.2q-3.6 1.9-8.8 1.9q-1.6 0-2.2-.6q-.7-.6-.7-1.5q.5-5.2.7-13.6v-5.7q0-1.1-.6-1.6q-.6-.6-1.6-.6h-23.1q-2.2 0-2.2 1.3q.1.5.1 1.4q0 4.9-2.4 7.8q-2.4 3-5.8 3q-2.3 0-3.9-1.5q-1.7-1.5-1.7-4.1q0-2 1.3-3.5q1.4-1.5 3.5-2.2q2-1 3.5-2.9q1.4-2 1.9-4.4q.2-2.2.7-2.2q.6 0 1.4 1.7l.2.6q.6 1.9 2.5 1.9h24q1 0 1.6-.6q.6-.5.6-1.6v-2.4q0-1.1-.6-1.7q-.6-.6-1.6-.6h-11.9q-6.5.2-14 1.2h-.6q-1.5 0-2.1-1.4l-.4-.8q-.4-.6-.4-1.2q0-.7.6-1.1q.5-.3 1.4-.2q3.7.3 11 .5h45.5q1.7 0 2.8-1.4l1.7-2.2q.4-.5 1.2-1.6q.9-1 1.4-1.6q.5-.5 1-.5q.8 0 4.6 2.8q3.8 2.8 5.4 4.7q.5.5.5 1.2q0 .6-.6 1.1q-.7.5-1.9.5h-29q-1.1 0-1.7.6q-.6.6-.6 1.7v2.4q0 1.1.6 1.6q.6.6 1.7.6h24q1.8 0 2.8-1.3l1.3-1.5q.5-.6 1.2-1.4q.7-.8 1.2-1.2q.5-.4.9-.4q.8 0 3.9 3q3.2 2.9 4.8 5.1zM24.4 29.7q-2.1.2-3.5.7q-.6.2-.9.2q-1.3 0-2-1.3l-.3-.5q-.3-.6-.3-1.2q0-1.4 2-1.2l5.2.3h2.2q1.8 0 2.8-1.4l.8-1.1q.3-.3.9-1.1q.6-.7 1-1.1q.4-.4.9-.4q.8 0 3.2 1.9q2.5 1.8 3.5 3.3q.5.8.5 1.2q0 .5-.5 1q-.6.7-1.9.7zM88.7 51.2q-1.7 0-2.6 1.6q-2.2 3.7-5.4 6.8q-.9.8-.9 1.4q0 1.1 1.6 1.4q6.4 1.2 14.4 1.7q2.1.2 2.1.7q0 .5-.8.9q-.7.4-.9.5q-3.4 1.8-4.6 6.3q-.6 2.2-2.7 1.7q-9.8-2.4-17-6.5q-1-.5-1.7-.5q-.5 0-1.4.3l-.9.4q-1.3.6-1.3 1.3q0 .7 2 1q4.6.5 4.6 1.5q0 .4-.9 1l-.4.2q-1.2.8-1.7 2.4q.4 2.3 1.9 2.3h4.5q1.5 0 2.6-1.1l1.2-1.3q.5-.4 1.4-1.4q1-1 1.6-1q.8 0 3.7 2.2q2.9 2.2 4.5 4q.4.5.4 1.1q0 .9-1 1.4l-.5.1q-1.7.7-2 2.6q-.5 5.8-1.8 8.9q-1.2 3.2-3.6 4.8q-2.8 1.8-8 2.1h-.3q-1.8 0-2-2.1q-.4-2.7-1.5-4.1q-1.5-1.5-5.4-2.6q-2-.4-2-1.1q0-.8 2.3-.6q5.9.5 7.8.5q2 0 2.8-.8q.9-.8 1.8-6.1v-.5q0-1.9-2-1.9h-6.3q-1.7 0-2.5 1.6q-3.1 6-9.5 10.3q-6.5 4.3-17.6 7q-1.3.2-1.5.2q-.8 0-.9-.4v-.2q0-.4.5-.7q.5-.4 1.3-.7q12.5-5.2 16.8-14.6q.3-.6.3-1q0-.7-.5-1.1q-.6-.4-1.5-.4h-1q-2.5.2-4.4.7q-.6.2-.9.2q-1.3 0-2-1.3l-.3-.7q-.3-.6-.3-1.2q0-1.4 2.1-1.2q2 .2 6 .4h2.4q2.1 0 2.4-2q.3-1.3.3-2v-.2q0-1.2-.7-1.6q-.6-.5-1.8-.2q-4.8 1.3-10.9 2.3q-.4.1-1 .1q-1 0-1.2-.5v-.1q0-.6 2-1.3q10.4-3.1 17.4-7.9q.9-.8.9-1.6q0-.8-.7-1.6q-2-2-3.9-4.9q-.9-1.2-1.7-1.2q-.6 0-1.4.5q-4.1 2.8-7.4 4.4q-1.3.4-1.3 1.4q0 .8.8 1.5q1.5 1.5 2.3 2.9q.3.4.3 1q0 1-1 1.3l-.7.2q-1 .2-1.6.5q-.6.2-1.1.9q-4.4 4.7-9.3 8.3q-1.2.9-1.7.9q-.5 0-.5-.8q0-.6.3-1.6q1.3-4.3 1.9-7.5q.1-.2.1-.7q0-1.7-2-1.7h-.4q-1.1 0-1.7.6q-.6.6-.6 1.6v19.4q0 5.3-1.9 8.1q-2 2.7-8 3.6l-.6.1q-1.6 0-1.8-2.1q-.3-2.9-1.4-4.2q-1.5-1.9-4.3-2.7q-2-.4-2-1.1q0-.6 2.3-.6l2.3.1l3.6.2q1.8 0 1.8-1.6v-6.7q0-1.9-1.1-1.9q-.7 0-1.5.8q-6.7 6.6-16 11.4q-1.8 1.1-2.3.3q-.1-.1-.1-.5q0-.6 1.2-1.7q8.9-8.2 14.2-20.5l.2-1q0-.7-.5-1.2q-.5-.4-1.4-.4h-1.9q-3.1.1-6.3 1q-.3.1-.9.1q-1.2 0-2-1.4l-.4-.7q-.3-.7-.3-1.3q0-.6.5-1q.6-.4 1.5-.3q3.6.3 10.9.6h5.1q1.9 0 1.9-1.4q0-.6-.7-1.4q-2.7-2.8-6.5-5.6q-2-1.5-1.6-1.9q.5-.5 2-.5h1.8q4.7 0 8.3 1.3q.9.3 1.4.3q1 0 1.7-1l1.3-1.5q.5-.6.5-1.3q0-.7-.5-1q-.6-.4-1.4-.4h-5.8q-6.7.1-14 1.2h-.5q-1.5 0-2.2-1.4l-.4-.9q-.4-1-.4-1.2q0-.7.5-1q.5-.4 1.5-.3q3.5.3 10.8.5h13.1q1.8 0 2.8-1.2l1.1-1.4q.6-.5 1.5-1.6q1-1 1.6-1q.7 0 3.6 2.6q2.8 2.6 4.3 4.6q.4.5.4 1.1q0 1.1-1.1 1.4l-1.2.2q-1.5.1-2.7.8q-3.1 1.9-9.3 4.7q-1.3.4-1.3 1.5q0 .5.3 1.1q.5 1 .5 2v.2q0 2.5 1.7 2.5h1.1q1.7 0 2.7-1.3l1.3-1.4q.4-.4 1.1-1.2q.7-.8 1.1-1.2q.5-.3.9-.3q.4 0 2.9 2.1v-.1q0-.3.6-.9l.6-.7q3.1-3.2 5.6-8q2.5-4.8 3.7-9.2q.5-2.2 1.8-1.9h.2q.4 0 .4-.5q0-.4-.3-1q-.3-.6-.3-1.3q0-1.3 2.1-1.1q2.4.2 7.3.4h3.3q1.6 0 2.6-1.4l1.1-1.3q.3-.4.8-1.2q.6-.9 1.1-1.2q.4-.4.8-.4q.8 0 3.5 2q2.7 2 4 3.6q.5.7.5 1.2q0 .6-.5 1.1q-.9.6-2 .6h-16.1h-.6q-.7.1-1.2.4q-.4.3-.4.7q0 1.1 1.7 1.7q4.3 1.4 4.3 2.1q0 .3-.8.5l-.3.2q-1.6.3-2.5 1.4l-.1.8q0 1.8 1.5 1.8h10.7q1.7 0 2.6-1.4l1.5-2q.5-.6 1.1-1.4q.6-.8 1.2-1.5q.6-.6 1-.6q.8 0 4 2.5q3.2 2.6 4.6 4.4q.6.7.6 1.2q0 .6-.6 1.1q-.8.5-2.1.5zM18.3 39.9q-1.5 0-2.1-1.4l-.4-.7q-.3-.6-.3-1.3q0-1.3 2-1.1q2.1.2 6.6.4h2.9q1.7 0 2.8-1.4l.9-1.2q.3-.5.9-1.2q.6-.7 1-1.1q.5-.4.9-.4q.8 0 3.2 1.9q2.5 1.9 3.6 3.5q.6.7.6 1.2q0 .6-.6 1.1q-.8.6-1.9.6h-7.5q-5.6.1-12 1.1zM69.1 58.4q1 0 1.8-1q1.5-1.9 2.5-3.5q.4-.6.4-1.2q0-.6-.6-1.1q-.5-.4-1.4-.4h-8.5q-1.6 0-2.5.8v.4q0 1 .8 1.8q2.4 2 6.2 3.9q.6.3 1.3.3z',
      thunder: 'M72.2 6l1.8-2.3q.4-.5 1.3-1.6q.8-1 1.4-1.6q.5-.5.9-.5q.8 0 4.7 2.8q3.8 2.9 5.4 4.8q.6.6.6 1.2q0 .6-.6 1.1q-.8.5-1.9.5h-28.5q-1 0-1.6.6q-.6.6-.6 1.6v5.1q0 1 .6 1.6q.6.6 1.6.6h22.2q1.6 0 2.6-1.2l1.8-2q.5-.5 1.3-1.4q.8-.9 1.3-1.4q.6-.4 1-.4q.7 0 4.1 3.2q3.4 3.3 5 5.6q.5.5.5 1.1q0 1.1-1.2 1.4l-.5.2q-1.1.2-1.7.5q-.5.3-1.1.9q-4.5 5.3-10.4 9.9q-1.1.8-1.7.8q-.4 0-.5-.3q-.2-.3-.1-.7q.1-.2-.1-.4q-.2-.2-.6-.1q-.2.2-.9.2h-6.6q-4.4.1-10.3 1q-.2.1-.7.1q-1.4 0-2-1.5l-.3-.5q-.4-.6-.4-1.1q0-.7.6-1q.6-.4 1.5-.3q1.4.2 2.5.3q1 0 1.6 0h1.7q1.7 0 2.8-1.3l2.2-2.8q.6-.9 1.6-.9q.8 0 1.4.6l4.2 3.3q.7.5 1.4.5q1.2 0 1.5-1.6q.2-1.3.7-5.5v-.3q0-2-2.1-2h-22.3q-1 0-1.6.6q-.6.6-.6 1.6v7.4q.3 11.8.6 17v.5q0 1.5-1 2.2q-3.6 2.2-9.2 2.2q-1.5 0-2.3-.7q-.7-.6-.7-1.4q.6-9.3.8-18.9v-8.3q0-1-.6-1.6q-.5-.6-1.6-.6h-21.1q-2.2 0-2.2 1.6q.1.5.1 1.6q0 4.4-1.6 7.5q-1.6 3.2-4.1 4.6q-1.8.9-3.6.9q-1.4 0-2.8-.7q-1.3-.7-2-1.9q-.5-.9-.8-2q-.1-.3-.1-.9q0-3.8 4.7-6.3q2.5-1.3 4.2-4.5q1.8-3.2 1.8-7.1q.2-1.9.6-1.9q.7 0 1.5 1.7q.7 2.2.8 2.6q.6 1.9 2.5 1.9h22.1q1.1 0 1.6-.6q.6-.6.6-1.6v-5.1q0-1-.6-1.6q-.5-.6-1.6-.6h-10.9q-6.4.1-13.9 1.2h-.6q-1.5 0-2.1-1.4l-.5-.8q-.3-.7-.3-1.2q0-.7.6-1.1q.5-.4 1.4-.3q3.7.4 11 .6h43.7q1.7 0 2.7-1.4zM25.9 35.8q-2.1.2-3.5.7q-.6.2-.9.2q-1.3 0-2-1.4l-.3-.4q-.3-.6-.3-1.3q0-1.3 2-1.1q1.5.2 2.5.3q1.1 0 1.8 0h1.8q1.7 0 2.7-1.4l1-1.3q.4-.6.9-1.2q.5-.6 1-1.1q.5-.6.9-.6q.9 0 3.5 2.1q2.6 2 3.9 3.6q.5.7.5 1.3q0 .5-.4.9q-.6.7-2 .7zM23.4 47.8q-2.8.3-4.7.9q-.3.1-.8.1q-1.4 0-2.1-1.4l-.2-.5q-.4-.6-.4-1.3q0-1.3 2-1.1q2.1.2 6.4.4h2.7q1.7 0 2.6-1.4l1.3-1.8q.4-.5 1.1-1.4q.7-.9 1.1-1.3q.4-.4.8-.4q.9 0 3.7 2.3q2.7 2.3 4.1 4q.5.7.5 1.3q0 .5-.5 1q-.7.6-2 .6zM66.7 47.8q-3 .3-5 .9q-.3.1-.8.1q-1.3 0-2.1-1.4l-.2-.5q-.3-.6-.3-1.3q0-1.3 2-1.1q2.1.2 6.3.4h2.6q1.7 0 2.6-1.4l1.4-1.8q.3-.4 1-1.3q.8-.9 1.2-1.3q.5-.5.9-.5q.9 0 4 2.3q3.1 2.3 4.5 4.1q.5.5.5 1.2q0 .5-.5 1q-.8.6-2.2.6zM27.4 95.1v1q0 .6-1.5 1.6q-1.5.9-3.8 1.6q-2.2.7-4.4.7q-1.3 0-1.9-.6q-.7-.7-.7-1.5q.6-5.9.8-15.8v-9q0-10.3-1-18.6v-.5q0-1.5 1.4-1.5q.2 0 1.1.2l9.5 3.9q1.2.5 2.6.5h39.7q1.7 0 2.7-1.3l1.4-1.8q.4-.5 1.1-1.4q.8-.9 1.3-1.3q.4-.4.9-.4q.8 0 4.6 2.8q3.8 2.9 5.6 4.9q.5.5.5 1.1q0 .8-.9 1.4l-.9.5q-1 .4-1.4 1q-.5.5-.5 1.4v9.6q.3 14.1.6 20.7v.4q0 1.7-1.2 2.3q-1.8.9-4.5 1.7q-2.7.8-4.8.8q-1.5 0-2-.9q-.3-.4-.3-1q0-.3.2-1.4l.2-1.1q0-1.1-.6-1.7q-.5-.6-1.6-.6h-39.9q-1.1 0-1.7.6q-.6.6-.6 1.7zM43.4 70.9v-8.5q0-1.1-.6-1.7q-.5-.6-1.6-.6h-11.5q-1.1 0-1.7.6q-.6.6-.6 1.7v8.5q0 1 .6 1.6q.6.6 1.7.6h11.5q1.1 0 1.6-.6q.6-.6.6-1.6zM71.8 70.9v-8.5q0-1.1-.6-1.7q-.5-.6-1.6-.6h-12.4q-1 0-1.6.6q-.6.6-.6 1.7v8.5q0 1 .6 1.6q.6.6 1.6.6h12.4q1.1 0 1.6-.6q.6-.6.6-1.6zM41.2 76.1h-11.5q-1.1 0-1.7.6q-.6.6-.6 1.6v9.3q0 1 .6 1.6q.6.6 1.7.6h11.5q1.1 0 1.6-.6q.6-.6.6-1.6v-9.3q0-1-.6-1.6q-.5-.6-1.6-.6zM55 78.3v9.3q0 1 .6 1.6q.6.6 1.6.6h12.4q1.1 0 1.6-.6q.6-.6.6-1.6v-9.3q0-1-.6-1.6q-.5-.6-1.6-.6h-12.4q-1 0-1.6.6q-.6.6-.6 1.6z',
      moon: 'M72.3 59.8h-30.7q-2.1 0-2.4 2.1q-2.2 11.8-8.7 21.3q-6.6 9.4-19.5 16.2q-1.5.9-2.2.5q-.1 0-.1-.3q0-.4 1.3-1.9q7.6-7.4 11.6-16.3q4-8.9 5.3-18.4q1.3-9.5 1.3-21.5v-19.9q0-9.1-.9-17.3v-.5q0-1.7 1.5-1.7l1 .2l11.6 4.2q1.6.5 2.7.5h27.7q1.8 0 2.8-1.4l1.6-2.1q.3-.4 1.1-1.5q.8-1 1.4-1.5q.5-.5 1-.5q.9 0 5 3.2q4.1 3.2 6.1 5.4q.5.5.5 1.2q0 .7-.9 1.4l-1 .5q-.9.5-1.4 1q-.5.6-.5 1.6v70.2q0 4.7-1.1 7.7q-1.1 3-4.4 5q-3.2 1.9-9.5 2.8h-.5q-1.9 0-2.2-2q-.8-5.2-2.6-7.3q-1.5-1.4-3.4-2.4q-2-1.1-5.4-1.8q-2.1-.5-2.1-1.2q0-.6 2.4-.6q3.4.3 7.2.6q3.8.2 6.2.2q1.4 0 2-.6q.5-.6.5-1.9v-20.9q0-1.1-.6-1.7q-.6-.6-1.7-.6zM74.6 29.2v-16.7q0-1.1-.6-1.7q-.6-.6-1.7-.6h-29.3q-1.1 0-1.7.6q-.6.6-.6 1.7v16.7q0 1.1.6 1.7q.6.6 1.7.6h29.3q1.1 0 1.7-.6q.6-.6.6-1.7zM40.7 36.9v4.5q0 7.4-.5 12.9v.3q0 2.1 2.2 2.1h29.9q1.1 0 1.7-.6q.6-.6.6-1.7v-17.5q0-1.1-.6-1.7q-.6-.6-1.7-.6h-29.3q-1.1 0-1.7.6q-.6.6-.6 1.7z',
      small: 'M45.2 21.7q0-10.9-1-19.5v-.4q0-1 .6-1.5q.7-.5 1.9-.2q14.2 3.1 14.2 4.6q0 .3-.9 1l-.4.2q-1.5 1-1.5 2.8v75.3q0 5-1.2 8.1q-1.1 3-4.6 5q-3.4 2-10.2 2.9h-.3q-2.1 0-2.4-2.1q-.6-5-3-7.3q-1.9-1.6-4.1-2.6q-2.2-1-6.1-1.8q-2.2-.5-2.2-1.2q0-.5 1.8-.5q2.9 0 10.3.4q4.2.3 6.4.3q1.5 0 2.1-.5q.6-.5.6-1.7zM21.7 25.5q.7 0 1.1.2l7.3 3.2q7.7 2.6 7.7 3.9q0 .5-1.1.9l-.3.1q-1.8.6-2.3 2q-5.3 11.4-12.8 21.6q-7.5 10.1-17.5 17q-1.6 1.2-2.2.6q-.1-.1-.1-.3q0-.4.9-1.8q7.8-10.6 13.7-27.3q3-8.6 4-18.2q.2-1.9 1.6-1.9zM67.1 27.2q.1-.1.4-.1q.6 0 1.8.6q10.3 5.3 16.8 11.6q6.5 6.3 9.4 12.4q3 6.1 3 11.2q0 4.2-1.9 6.8q-1.8 2.6-4.6 2.6q-2.1 0-4.6-1.6q-1.2-.8-1.5-2.5q-1.7-9.2-6.6-19.4q-4.9-10.1-11.4-19.4q-.7-.8-.9-1.4q-.1-.6.1-.8z'
    };
    function cut(name, x, y, size) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + size / 100 + ')">' + shape('gap', KANJI[name]) + '</g>'; }
    function one(name) { return art(120, disc('b', 60, 60, 60) + cut(name, 24, 24, 72)); }
    function two(top, below) { return art(120, disc('b', 60, 60, 60) + cut(top, 37, 12, 46) + cut(below, 37, 62, 46)); }
    var i = solid({ round: 6, bolt: BOLT, sun: sunDisc, moon: crescentMoon, cloud: CLOUD, drop: function () { return ''; } });
    i.clear = one('sunny'); i['clear-night'] = one('moon');
    i.partly = two('sunny', 'cloudy'); i['partly-night'] = two('moon', 'cloudy');
    i.cloud = one('cloudy'); i.fog = one('fog'); i.drizzle = two('small', 'rain');
    i.rain = one('rain'); i.snow = one('snow'); i.storm = two('thunder', 'rain');
    return i;
  }

  // In Simple view: the same words built like modern Japanese lettering. Bars and quarter circles of one
  // thickness fill a block, a hairline apart, and the sun in a character is a red disc.
  function lettering() {
    var i = {}, G = 1.5, out;
    function s(d, t) { out += '<path class="kg" stroke-width="' + n1(t + 2 * G) + '" d="' + d + '"/><path class="k" stroke-width="' + t + '" d="' + d + '"/>'; }
    function h(x1, x2, y, t) { s('M' + n1(x1) + ' ' + n1(y) + 'H' + n1(x2), t); }
    function v(x, y1, y2, t) { s('M' + n1(x) + ' ' + n1(y1) + 'V' + n1(y2), t); }
    function dot(x, y, r) { out += disc('gap', x, y, r + G) + disc('b', x, y, r); }
    function q(r, sweep, x, y) { return 'A' + n1(r) + ' ' + n1(r) + ' 0 0 ' + sweep + ' ' + n1(x) + ' ' + n1(y); }
    // An open frame: up the left, over the top, down the right.
    function gate(x, y, w, b, t, r) { return 'M' + n1(x + t / 2) + ' ' + n1(b) + 'V' + n1(y + t / 2 + r) + q(r, 1, x + t / 2 + r, y + t / 2) + 'H' + n1(x + w - t / 2 - r) + q(r, 1, x + w - t / 2, y + t / 2 + r) + 'V' + n1(b); }
    // 日, with the sun itself inside
    function sun(x, y, w, b, t) {
      var m = (y + b) / 2;
      h(x + t, x + w - t, m, t);
      s('M' + n1(x + t / 2) + ' ' + n1(m) + 'V' + n1(y + t * 1.5) + q(t, 1, x + t * 1.5, y + t / 2) + 'H' + n1(x + w - t * 1.5) + q(t, 1, x + w - t / 2, y + t * 1.5) + 'V' + n1(b - t / 2) + 'H' + n1(x + t / 2) + 'V' + n1(m), t);
      dot(x + w / 2, m, Math.min(w, b - y) / 2 - t - G);
    }
    // 雨 on top of another character, or alone when it is tall: then the drops are discs of ink.
    function rain(x, y, w, b, t, alone) {
      var c = x + w / 2, y2 = y + t + 2 * G + (alone ? 5 : 0), k, side, in1 = x + t + 2.2 * G, in2 = c - t / 2 - 2.2 * G, top = y2 + t, rows = [0.33, 0.8];
      s(gate(x, y2, w, b, t, t * 1.1), t);
      for (k = 0; k < 2; k++) for (side = 0; side < 2; side++) {
        var yy = top + (b - top) * rows[k], from = side ? 2 * c - in2 : in1, to = side ? 2 * c - in1 : in2;
        if (alone) { var R = Math.min((to - from) / 2, 8.5); out += disc('a', (from + to) / 2, top + (b - top) * [0.27, 0.73][k], R); }
        else h(from, to, yy, t * 0.74);
      }
      v(c, y + t / 2, b, t);
      h(x + w * 0.07, x + w * 0.93, y + t / 2, t);
    }
    // 月, also the lower half of 青
    function moon(x, y, w, b, t) {
      var m = b - y, r = Math.min(w * 0.3, m * 0.3);
      h(x + t, x + w - t, y + t + (m - t) * 0.27, t); h(x + t, x + w - t, y + t + (m - t) * 0.62, t);
      s('M' + n1(x) + ' ' + n1(b - t / 2) + q(t * 0.8, 0, x + t * 0.5 + 0.1, b - t * 1.4) + 'V' + n1(y + t / 2 + r) + q(r, 1, x + t / 2 + r, y + t / 2) + 'H' + n1(x + w - t / 2 - r) + q(r, 1, x + w - t / 2, y + t / 2 + r) + 'V' + n1(b), t);
    }
    var CHAR = {
      sunny: function (x, w) {
        var a = w * 0.38, X = x + a + 2.5 * G, W = w - a - 2.5 * G, t = w < 100 ? 7.4 : 9, c = X + W / 2;
        sun(x, 10, a, 90, t);
        moon(X + W * 0.09, 47, W * 0.82, 100, t);
        h(X + W * 0.06, X + W * 0.94, 9.5, t); h(X + W * 0.13, X + W * 0.87, 23, t); h(X, X + W, 36.5, t); v(c, 0, 36.5 + t / 2, t);
      },
      cloudy: function (x, w) {
        var t = 7.4;
        sun(x + w * 0.12, 0, w * 0.76, 31, t);
        rain(x, 32.5, w, 65, t);
        // 云
        s('M' + n1(x + w * 0.4) + ' 84' + q(10, 1, x + w * 0.4 - 10, 94) + 'V96.3H' + n1(x + w * 0.7), t);
        s('M' + n1(x + w * 0.66) + ' 86' + q(14, 1, x + w * 0.66 + 14, 100), t);
        h(x + w * 0.12, x + w * 0.88, 70.2, t); h(x, x + w, 81.4, t);
      },
      rain: function (x, w) { rain(x, 0, w, 100, 11, true); },
      snow: function (x, w) { var t = 9.5; rain(x, 0, w, 52, t); s('M' + n1(x + w * 0.08) + ' 60.5H' + n1(x + w * 0.9 - 9) + q(9, 1, x + w * 0.9, 69.5) + 'V100', t); h(x + w * 0.13, x + w * 0.9 - t / 2, 77.8, t); h(x + w * 0.04, x + w * 0.9 + t / 2, 95.2, t); },
      thunder: function (x, w) { var t = 9.5, c = x + w / 2, l = x + w * 0.08 + t / 2, r = x + w * 0.92 - t / 2; rain(x, 0, w, 50, t); h(l, r, 75.5, t); v(c, 58, 95, t); s('M' + n1(l) + ' 75V65' + q(8, 1, l + 8, 57) + 'H' + n1(r - 8) + q(8, 1, r, 65) + 'V95.2H' + n1(l) + 'V75', t); },
      moon: function (x, w) { moon(x + w * 0.1, 0, w * 0.8, 100, 12); },
      small: function (x, w) {
        var t = 12, c = x + w / 2;
        s('M' + n1(x + t / 2) + ' 78V' + 48 + q(16, 1, x + t / 2 + 16, 32), t);
        s('M' + n1(x + w - t / 2) + ' 78V' + 48 + q(16, 0, x + w - t / 2 - 16, 32), t);
        s('M' + n1(c) + ' 0V84' + q(10, 1, c - 10, 94) + 'H' + n1(c - 20), t);
      },
      fog: function (x, w) {
        var t = 6.4, a = w * 0.44, X = x + a + 2.5 * G, W = w - a - 2.5 * G, c = x + a * 0.52;
        rain(x, 0, w, 39, t);
        // 矛
        h(x + 2, x + a - 7, 45.2, t); s('M' + n1(x + a - 7) + ' 42Q' + n1(x + a - 8) + ' 54 ' + n1(x + a * 0.46) + ' 60', t);
        s('M' + n1(c) + ' 66V90' + q(6, 1, c - 6, 96.8) + 'H' + n1(x + 5), t);
        s('M' + n1(x + a * 0.42) + ' 72' + q(20, 1, x + 1, 87), t);
        h(x, x + a, 66, t); s('M' + n1(x + a - t / 2) + ' 66V77', t);
        // 務, right half
        s('M' + n1(X + W * 0.34) + ' 42' + q(18, 1, X + 2, 55), t);
        h(X + W * 0.26, X + W * 0.84, 48.5, t);
        s('M' + n1(X + W * 0.8) + ' 45.3Q' + n1(X + W * 0.7) + ' 65 ' + n1(X) + ' 70.5', t);
        s('M' + n1(X + W * 0.28) + ' 54Q' + n1(X + W * 0.46) + ' 67 ' + n1(X + W) + ' 70.5', t);
        s('M' + n1(X + W * 0.42) + ' 72V80' + q(17, 1, X + 3, 98), t);
        s('M' + n1(X + 3) + ' 79.5H' + n1(X + W - 9) + q(6, 1, X + W - 3.4, 85.5) + 'V91' + q(6, 1, X + W - 9.4, 96.8) + 'H' + n1(X + W * 0.62), t);
      }
    };
    function word(a, b) {
      out = '';
      CHAR[a](0, b ? 82 : 116);
      if (b) CHAR[b](87, 82);
      return '<svg class="art" data-whole="' + (b ? 169 : 116) + ' 100" viewBox="0 0 ' + (b ? 169 : 116) + ' 100">' + out + '</svg>';
    }
    i.clear = word('sunny'); i['clear-night'] = word('moon'); i.partly = word('sunny', 'cloudy'); i['partly-night'] = word('moon', 'cloudy');
    i.cloud = word('cloudy'); i.fog = word('fog'); i.drizzle = word('small', 'rain'); i.rain = word('rain'); i.snow = word('snow'); i.storm = word('thunder', 'rain');
    return i;
  }

  // ---------- Terminal: pixels ----------
  // Rows of pixels from top to bottom: # o x are the three inks.
  function terminal() {
    var i = {}, k, BITS = {
      clear: '.......oo......./.......oo......./..o..........o../...o...oo...o.../.....oooooo...../....oooooooo..../....oooooooo..../oo.oooooooooo.oo/oo.oooooooooo.oo/....oooooooo..../....oooooooo..../.....oooooo...../...o...oo...o.../..o..........o../.......oo......./.......oo.......',
      'clear-night': '.......o......../....ooo........./...ooo........../..oooo........../.oooo.........../.oooo.........../.oooo.........../oooooo........../oooooo........../.oooooo........./.ooooooo......../.ooooooooo....o./..oooooooooooo../...oooooooooo.../....oooooooo..../.......oo.......',
      partly: '.........oooo.../........oooooo../.......oooooooo./.......oooooooo./.......oooooooo./.......oooooooo./.......oooooooo./..........oooo../.....#####.oo.../....#######...../..##########..../.#############../################/################/.##############./................',
      'partly-night': '.........o....../........oo....../.......oo......./......ooo......./......oooo....../......oooo....../.......oooo...../..........ooooo./.....#####.ooo../....#######...../..##########..../.#############../################/################/.##############./................',
      cloud: '................/................/................/................/................/.....#####....../....#######...../..##########..../.#############../################/################/.##############./................/................/................/................',
      fog: '................/................/................/..###########.../................/#############.../................/...#############/................/.##########...../................/....#########.../................/................/................/................',
      drizzle: '................/.....#####....../....#######...../..##########..../.#############../################/################/.##############./................/................/...x....x....x../................/.....x....x...../................/................/................',
      rain: '................/.....#####....../....#######...../..##########..../.#############../################/################/.##############./................/..x.......x...../..x.......x...../..x...x...x..x../..x...x...x..x../......x......x../......x......x../................',
      snow: '................/.....#####....../....#######...../..##########..../.#############../################/################/.##############./................/................/..xx....xx...xx./..xx....xx...xx./................/.....xx....xx.../.....xx....xx.../................',
      storm: '................/.....#####....../....#######...../..##########..../.#############../################/################/.########o#####./........oo....../.......oo......./......ooooo...../........oo....../.......oo......./......oo......../......o........./................',
      umbrella: '....xxxx..../..xxxxxxxx../.xxxxxxxxxx./xxxxxxxxxxxx/xxxxxxxxxxxx/.....##...../.....##...../.....##...../.....##...../.....##..##./.....######./......####..',
      check: '............/..........xx/.........xxx/........xxx./.......xxx../xx....xxx.../xxx..xxx..../.xxxxxxx..../..xxxxx...../...xxx....../....x......./............',
      shirt: '..##....##../.####..####./############/############/##.######.##/...######.../...######.../...######.../...######.../...######.../...######.../............'
    };
    function draw(bits, size) {
      var rows = bits.split('/'), u = size / rows.length, d = { '#': '', o: '', x: '' };
      for (var y = 0; y < rows.length; y++) for (var x = 0; x < rows.length; x++) {
        var c = rows[y].charAt(x), from = x;
        if (c === '.') continue;
        while (rows[y].charAt(x + 1) === c) x++;
        d[c] += 'M' + n1(from * u) + ' ' + n1(y * u) + 'H' + n1((x + 1) * u) + 'V' + n1((y + 1) * u) + 'H' + n1(from * u) + 'z';
      }
      return art(size, (d['#'] ? shape('a', d['#']) : '') + (d.o ? shape('b', d.o) : '') + (d.x ? shape('c', d.x) : ''));
    }
    for (k in BITS) i[k] = draw(BITS[k], BITS[k].indexOf('/') === 12 ? 24 : 112);
    return i;
  }

  // ---------- Metro: subway signs ----------
  // The weather on route bullets: a circle for local, a diamond for express, which is the storm.
  function metro() {
    var i = {}, k, s, CLOUD = PUFF;
    function bullet(c) { return disc(c, 60, 60, 58); }
    function put(c, d, x, y, z) { return shape(c, d, 'translate(' + x + ' ' + y + ') scale(' + z + ')'); }
    function bar(c, x, y, w, h) { return '<rect class="' + c + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/>'; }
    function sun(x, y, z) { var o = ''; for (var q = 0; q < 8; q++) o += '<rect class="gap" x="-4" y="-40" width="8" height="13" transform="rotate(' + q * 45 + ')"/>'; return '<g transform="translate(' + x + ' ' + y + ') scale(' + z + ')">' + o + disc('gap', 0, 0, 20) + '</g>'; }
    function falling() { return bullet('c') + put('a', CLOUD, 24, 12, 0.6); }
    i.clear = art(120, bullet('b') + sun(60, 60, 1));
    i['clear-night'] = art(120, bullet('c') + shape('a', crescent(56, 62, 36, 74, 50, 31)));
    i.partly = art(120, disc('b', 74, 46, 46) + sun(80, 38, 0.72) + put('edge', CLOUD, 0, 44, 0.8) + put('a', CLOUD, 0, 44, 0.8));
    i['partly-night'] = art(120, disc('c', 74, 46, 46) + shape('b', crescent(80, 36, 24, 92, 28, 21)) + put('edge', CLOUD, 0, 44, 0.8) + put('a', CLOUD, 0, 44, 0.8));
    i.cloud = art(120, bullet('a') + put('gap', CLOUD, 16, 23, 0.73));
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

  // A look shared by two themes, with its own poster in Simple view.
  function poster(look, name) { var l = { poster: name }; for (var k in look) l[k] = look[k]; return l; }

  // Shared by Vermilion and Carbon.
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
      id: 'default', name: 'Default', big: swiss(),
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
      look: poster(BRUT_LOOK, 'block'), fonts: BRUT_FONTS, icons: BRUT_ICONS,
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
      look: poster(BRUT_LOOK, 'blocks'), fonts: BRUT_FONTS, icons: BRUT_ICONS,
      // One solid colour per card: red greeting, blue weather, yellow and teal prices, black news.
      light: {
        bg: '#F2F2F7', surface: '#FFFFFF', text: '#000000', muted: '#464168', border: '#000000', accent: '#DE2C00',
        success: '#0B6B3A', warning: '#8A5200', danger: '#DE2C00', chart1: '#000000', chart2: '#DE2C00', chart3: '#2C47DE',
        hero: '#DE2C00', heroText: '#FFFFFF', heroMuted: '#FFFFFF', heroAccent: '#FFCC33', heroArt3: '#000000',
        sky: '#2C47DE', skyText: '#FFFFFF', skyMuted: '#DDE2FF', skyRule: '#6A80F7', skyChart1: '#FFFFFF', skyChart2: '#6A80F7', skyChart3: '#FFCC33',
        art1: '#FFFFFF', art2: '#61C9C8', art3: '#FFCC33', rule: '#DCDCE4', active: '#DE2C00', activeText: '#FFFFFF',
        market1: '#FFBF00', market2: '#61C9C8', marketText: '#000000', marketMuted: '#191439', priceChart1: '#000000', priceChart2: '#000000', marketChart2: '#A61E00', marketChart3: '#2C47DE', marketUp: '#0B5C32', marketDown: '#A61E00',
        news: '#000000', newsText: '#FFFFFF', newsMuted: '#B3B3B3', newsRule: '#474747'
      },
      dark: {
        bg: '#000000', surface: '#1C1C1C', text: '#FFFFFF', muted: '#B3B3B3', border: '#FFFFFF', accent: '#FF7452',
        success: '#61C9C8', warning: '#FFCC33', danger: '#FF7452', chart1: '#FFFFFF', chart2: '#FF7452', chart3: '#FFCC33',
        hero: '#DE2C00', heroText: '#FFFFFF', heroMuted: '#FFFFFF', heroAccent: '#FFCC33', heroArt3: '#000000',
        sky: '#2C47DE', skyText: '#FFFFFF', skyMuted: '#DDE2FF', skyRule: '#6A80F7', skyChart1: '#FFFFFF', skyChart2: '#6A80F7', skyChart3: '#FFCC33',
        art1: '#FFFFFF', art2: '#61C9C8', art3: '#FFCC33', rule: '#474747', active: '#FFCC33', activeText: '#000000',
        market1: '#FFBF00', market2: '#61C9C8', marketText: '#000000', marketMuted: '#191439', priceChart1: '#000000', priceChart2: '#000000', marketChart2: '#A61E00', marketChart3: '#2C47DE', marketUp: '#0B5C32', marketDown: '#A61E00'
      }
    },
    {
      id: 'echo', name: 'Echo',
      look: {
        // in Simple view a plain sans, so only the time has the lines
        poster: 'lines', simpleFont: SYSTEM, simpleBody: SYSTEM, simpleWeight: 400, simpleTracking: '-0.035em',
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
        poster: 'roof',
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
      look: poster(VERMILION_LOOK, 'guides'),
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
      id: 'carbon', name: 'Carbon',
      // Vermilion in black and white.
      look: poster(VERMILION_LOOK, 'guides'),
      icons: VERMILION_ICONS,
      light: {
        bg: '#FFFFFF', surface: '#FFFFFF', text: '#000000', muted: '#595959', border: '#000000', accent: '#767676',
        success: '#000000', warning: '#595959', danger: '#8A8A8A', chart1: '#000000', chart2: '#A6A6A6', chart3: '#767676',
        art1: '#000000', art2: '#767676', art3: '#767676', rule: '#C4C4C4', heroDay: '#000000', active: '#000000', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#000000', surface: '#000000', text: '#FFFFFF', muted: '#A3A3A3', border: '#5C5C5C', accent: '#9A9A9A',
        success: '#FFFFFF', warning: '#A3A3A3', danger: '#757575', chart1: '#FFFFFF', chart2: '#5C5C5C', chart3: '#9A9A9A',
        art1: '#FFFFFF', art2: '#9A9A9A', art3: '#9A9A9A', rule: '#3A3A3A', heroDay: '#FFFFFF', active: '#FFFFFF', activeText: '#000000'
      }
    },
    {
      id: 'bauhaus', name: 'Bauhaus',
      look: {
        poster: 'shapes',
        // black, white and the three primary colours, no tints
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
        hero: '#1B479B', heroText: '#FFFFFF', heroMuted: '#D5DFF3', heroAccent: '#FFC61A', heroArt3: '#F0483A',
        sky: '#F5B700', skyText: '#141414', skyMuted: '#3A2E05', skyRule: '#141414', skyChart1: '#141414', skyChart2: '#1B479B', skyChart3: '#C21D17',
        art1: '#141414', art2: '#C21D17', art3: '#1B479B', rule: '#141414', active: '#C8201A', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#0B0B0B', surface: '#1B1B1B', text: '#F3F0E8', muted: '#A5A198', border: '#3A3936', accent: '#FFC61A',
        success: '#6CCB8E', warning: '#FFC61A', danger: '#FF6A55', chart1: '#F3F0E8', chart2: '#1B479B', chart3: '#F0483A',
        hero: '#1B479B', heroText: '#FFFFFF', heroMuted: '#D5DFF3', heroAccent: '#FFC61A', heroArt3: '#F0483A',
        skyChart1: '#F5B700', skyChart2: '#1B479B', skyChart3: '#F0483A',
        art1: '#F3F0E8', art2: '#F5B700', art3: '#4C82E6', rule: '#6A6862', active: '#F5B700', activeText: '#141414'
      }
    },
    {
      id: 'japan', name: 'Japan',
      look: {
        poster: 'joints', simpleFont: '"Archivo Wide", Archivo, "Arial Black", sans-serif', simpleWeight: 800, simpleTracking: '-0.03em',
        fontDisplay: '"Shippori Mincho B1", "Hiragino Mincho ProN", Georgia, serif', fontNumber: '"Shippori Mincho B1", "Hiragino Mincho ProN", Georgia, serif', fontBrand: '"Shippori Mincho B1", "Hiragino Mincho ProN", Georgia, serif',
        displaySize: 60, displayLine: 70, displayWeight: 800, displayTracking: '-0.03em', headingWeight: 800, headingTracking: '-0.01em',
        priceSize: 50, priceWeight: 800, priceTracking: '-0.03em', tempSize: 116, tempWeight: 800, tempTracking: '-0.05em',
        labelCase: 'none', labelTracking: '0.02em', brandWeight: 800, brandSize: 20, brandTracking: '-0.01em',
        radius: '0', radiusSmall: '0', radiusField: '0', radiusPill: '0', gap: 10,
        chart: 'ink', iconSize: 132, skyTop: 172
      },
      fonts: [['Shippori Mincho B1', 'shippori-mincho-b1-800', 800, 'normal'], ['Archivo Wide', 'archivo-wide-800', 800, 'normal']],
      icons: japan(), big: lettering(),
      light: {
        bg: '#ECEAE5', surface: '#FFFFFF', text: '#111111', muted: '#63605A', border: '#D9D6CF', accent: '#C8161D',
        success: '#111111', warning: '#8A5200', danger: '#C8161D', chart1: '#111111', chart2: '#B9B5AC', chart3: '#D7141C',
        art1: '#111111', art2: '#D7141C', art3: '#111111', heroDay: '#D7141C', active: '#C8161D', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#000000', surface: '#151413', text: '#F6F3EC', muted: '#A5A098', border: '#383632', accent: '#FF5A50',
        success: '#F6F3EC', warning: '#F2C071', danger: '#FF5A50', chart1: '#F6F3EC', chart2: '#4A4741', chart3: '#E8262C',
        art1: '#F6F3EC', art2: '#E8262C', art3: '#F6F3EC', heroDay: '#E8262C', active: '#D01F25', activeText: '#FFFFFF'
      }
    },
    {
      id: 'metro', name: 'NYC Metro',
      look: {
        // the day on a route bullet, the time in the plain type of the signs
        poster: 'plain', simpleMarks: 1,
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
    },
    {
      id: 'terminal', name: 'Terminal',
      look: {
        poster: 'pixels',
        fontBody: '"JetBrains Mono", Menlo, Consolas, monospace', fontDisplay: '"JetBrains Mono", Menlo, Consolas, monospace', fontNumber: '"JetBrains Mono", Menlo, Consolas, monospace', fontBrand: '"JetBrains Mono", Menlo, Consolas, monospace',
        displaySize: 44, displayLine: 60, displayWeight: 400, displayTracking: '-0.03em', headingWeight: 700, headingTracking: '-0.03em',
        priceSize: 44, priceWeight: 400, priceTracking: '-0.04em', tempSize: 104, tempTracking: '-0.08em',
        medium: 700, labelWeight: 700, labelCase: 'none', labelTracking: '0', brandSize: 16, brandTracking: '0',
        radius: '0', radiusSmall: '0', radiusField: '0', radiusPill: '0', borderWidth: '1px', gap: 8,
        chart: 'plot', iconSize: 112, skyTop: 172
      },
      fonts: [['JetBrains Mono', 'jetbrains-mono-400', 400, 'normal', { ext: 1 }], ['JetBrains Mono', 'jetbrains-mono-700', 700, 'normal', { ext: 1 }]],
      icons: terminal(),
      light: {
        bg: '#F1F3EC', surface: '#FAFBF7', text: '#12301D', muted: '#52695A', border: '#A9B9AD', accent: '#0B7A38',
        success: '#0B7A38', warning: '#8A5200', danger: '#B3261E', chart1: '#12301D', chart2: '#A9B9AD', chart3: '#0B8A3E',
        art1: '#12301D', art2: '#B86E00', heroDay: '#B86E00', art3: '#0B8A3E', rule: '#CBD5CD', active: '#0B7A38', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#050805', surface: '#090E0A', text: '#B9F5CB', muted: '#6FA481', border: '#23462F', accent: '#3DFF7C',
        success: '#3DFF7C', warning: '#FFC247', danger: '#FF7A66', chart1: '#7FE3A0', chart2: '#2C5A3B', chart3: '#3DFF7C',
        art1: '#7FE3A0', art2: '#FFC247', heroDay: '#FFC247', art3: '#3DFF7C', rule: '#1B3624', active: '#3DFF7C', activeText: '#050805'
      }
    },
    {
      id: 'braun', name: 'Braun',
      look: {
        poster: 'dial',
        displaySize: 58, displayLine: 64, displayWeight: 500, displayTracking: '-0.035em', headingWeight: 500, headingTracking: '-0.015em',
        priceSize: 48, priceWeight: 500, priceTracking: '-0.03em', tempSize: 120, tempWeight: 300,
        strong: 600, medium: 500, labelWeight: 500, labelCase: 'none', labelTracking: '0', brandWeight: 500, brandSize: 18,
        radius: '14px', radiusSmall: '8px', radiusField: '8px', gap: 12,
        chart: 'dial', iconSize: 120, skyTop: 172
      },
      icons: braun(),
      light: {
        bg: '#D9D7D0', surface: '#F1EFE9', text: '#1F1E1C', muted: '#65625B', border: '#CFCCC3', accent: '#D4480B',
        success: '#5E7F2A', warning: '#8A5200', danger: '#C8321E', chart1: '#1F1E1C', chart2: '#A5A198', chart3: '#E0520F',
        pageMuted: '#57544E', art1: '#1F1E1C', art2: '#E0520F', art3: '#1F1E1C', active: '#1F1E1C', activeText: '#F1EFE9',
        cardShadow: 'inset 0 1px 0 #FFFFFF, 0 1px 2px rgba(0,0,0,.14)'
      },
      dark: {
        bg: '#111110', surface: '#1F1F1D', text: '#EDEBE4', muted: '#A19E96', border: '#383733', accent: '#FF7A33',
        success: '#A9C26B', warning: '#F2C071', danger: '#FF7A66', chart1: '#EDEBE4', chart2: '#5F5D57', chart3: '#FF6A1F',
        art1: '#EDEBE4', art2: '#FF6A1F', art3: '#EDEBE4', active: '#EDEBE4', activeText: '#1F1F1D',
        cardShadow: 'inset 0 1px 0 rgba(255,255,255,.08), 0 1px 2px rgba(0,0,0,.6)'
      }
    }
  ];
})();
