/* The graphs. A theme picks its style with chart: 'line', 'blocks', 'contour', 'wall', 'guide', 'flat',
   'ink', 'plot', 'dial' or 'route'.

     hourly   the next hours: temperature, time and chance of rain
     spark    a price against the start of its range
     year     how much of the year is gone

   Every function gets numbers and a width and returns SVG. Colours come from the classes in
   style.css: ln ln2 lnx hair (lines), dotfg dotbg (points), fl fl2 flx (fills), tx tx2 (text). Plain ES5. */
(function () {
  function svg(w, h, body, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + body + '</svg>'; }
  function f(n) { return (Math.round(n * 10) / 10).toString(); }
  function deg(t) { return (t < 0 ? '\u2212' + (-t) : '' + t) + '\u00b0'; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function text(cls, x, y, s) { return '<text class="' + cls + '" x="' + f(x) + '" y="' + f(y) + '" text-anchor="middle">' + s + '</text>'; }
  function span(pts, key, least) {
    var lo = 1e9, hi = -1e9;
    for (var i = 0; i < pts.length; i++) { lo = Math.min(lo, pts[i][key]); hi = Math.max(hi, pts[i][key]); }
    if (hi - lo < least) { hi += least / 2; lo -= least / 2; }
    return [lo, hi];
  }
  // Times, and the chance of rain from 10% up. tight: no room for the drops (phones).
  var DROP = 'M4 0C4 0 0 4.5 0 7a4 4 0 0 0 8 0C8 4.5 4 0 4 0z';
  function rain(p, x, y, tight, drop) {
    if (p.rain < 10) return '';
    if (tight) return text('tx2', x, y, p.rain + '%');
    var sx = x - (p.rain >= 100 ? 23 : 19);
    return '<path class="tx2" transform="translate(' + sx.toFixed(1) + ',' + (y - 10) + ')" d="' + (drop || DROP) + '"/><text class="tx2" x="' + (sx + 11).toFixed(1) + '" y="' + y + '">' + p.rain + '%</text>';
  }

  // A smooth curve through the points that never overshoots them (monotone cubic).
  // Returned as numbers, so the same curve can be flattened towards a line.
  function curve(xs, ys) {
    var n = xs.length, d = [], m = [], i, out = [[xs[0], ys[0]]];
    for (i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    for (i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    for (i = 0; i < n - 1; i++) {
      var h = (xs[i + 1] - xs[i]) / 3;
      out.push([xs[i] + h, ys[i] + m[i] * h, xs[i + 1] - h, ys[i + 1] - m[i + 1] * h, xs[i + 1], ys[i + 1]]);
    }
    return out;
  }
  // The curve, k of the way (0 to 1) towards the flat line at y = base.
  function path(c, base, k) {
    function y(v) { return f(v + (base - v) * k); }
    var s = 'M' + f(c[0][0]) + ' ' + y(c[0][1]);
    for (var i = 1; i < c.length; i++) s += 'C' + f(c[i][0]) + ' ' + y(c[i][1]) + ' ' + f(c[i][2]) + ' ' + y(c[i][3]) + ' ' + f(c[i][4]) + ' ' + y(c[i][5]);
    return s;
  }

  // The area under a line, fading out downwards. Its colour and strength are the theme's (chartFill, chartFade).
  var fades = 0;
  function fade(d, x0, x1, base) {
    var id = 'fade' + (++fades);
    return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop class="fade1" offset="0"/><stop class="fade0" offset="1"/></linearGradient></defs>' +
      '<path d="' + d + ' L' + x1.toFixed(1) + ' ' + base + ' L' + x0.toFixed(1) + ' ' + base + 'z" fill="url(#' + id + ')"/>';
  }

  // A folded wall seen from above: its top edge is the line, and it runs down to a point far below the graph.
  // Three tones by the way a part faces, fading into the card at y = base.
  function folded(xs, ys, w, base) {
    var cx = w / 2, cy = base * 3.4, order = [], i, s = '', id = 'fade' + (++fades);
    function foot(k) { return cx + (xs[k] - cx) * (cy - base) / (cy - ys[k]); }
    for (i = 0; i < xs.length - 1; i++) order.push(i);
    order.sort(function (a, b) { return Math.abs(xs[b] + xs[b + 1] - w) - Math.abs(xs[a] + xs[a + 1] - w); });   // the nearest to the middle is in front
    for (i = 0; i < order.length; i++) {
      var k = order[i], slope = (ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]), tone = slope > 0.12 ? 0.95 : slope < -0.12 ? 0.4 : 0.66;
      s += '<path class="fl2" fill-opacity="' + tone + '" d="M' + f(xs[k]) + ' ' + f(ys[k]) + 'L' + f(xs[k + 1]) + ' ' + f(ys[k + 1]) + 'L' + f(foot(k + 1)) + ' ' + base + 'H' + f(foot(k)) + 'z"/>';
    }
    return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop class="fog0" offset=".3"/><stop class="fog1" offset="1"/></linearGradient></defs>' + s +
      '<rect x="-2" y="0" width="' + f(w + 4) + '" height="' + (base + 1) + '" fill="url(#' + id + ')"/>';
  }
  function edge(xs, ys) { var d = ''; for (var i = 0; i < xs.length; i++) d += (i ? 'L' : 'M') + f(xs[i]) + ' ' + f(ys[i]); return d; }

  function hair(d, dash) { return '<path class="hair" d="' + d + '" fill="none" stroke-width="1"' + (dash ? ' stroke-dasharray="2 4"' : '') + '/>'; }
  // A subway line: level or at 45 degrees where there is room for it.
  function route(xs, ys) {
    var d = 'M' + f(xs[0]) + ' ' + f(ys[0]);
    for (var i = 1; i < xs.length; i++) {
      var flat = (xs[i] - xs[i - 1] - Math.abs(ys[i] - ys[i - 1])) / 2;
      if (flat > 0) d += 'H' + f(xs[i - 1] + flat) + 'L' + f(xs[i] - flat) + ' ' + f(ys[i]);
      d += 'L' + f(xs[i]) + ' ' + f(ys[i]);
    }
    return d;
  }
  // Level from point to point, with a step halfway.
  function stairs(xs, ys) {
    var d = 'M' + f(xs[0]) + ' ' + f(ys[0]);
    for (var i = 1; i < xs.length; i++) d += 'H' + f((xs[i - 1] + xs[i]) / 2) + 'V' + f(ys[i]);
    return d + 'H' + f(xs[xs.length - 1]);
  }
  function cursor(x, y, rx, ry) { return '<rect class="flx" x="' + f(x - rx) + '" y="' + f(y - ry) + '" width="' + 2 * rx + '" height="' + 2 * ry + '"/>'; }
  // n + 1 marks standing on y, every big-th one is longer.
  function scale(x0, x1, y, n, big) {
    var s = '';
    for (var i = 0; i <= n; i++) s += 'M' + f(x0 + i * (x1 - x0) / Math.max(1, n)) + ' ' + y + 'V' + (y - (i % big ? 4 : 9));
    return '<path class="ln2" d="' + s + '" fill="none" stroke-width="1"/>';
  }
  function station(x, y, r) { return '<circle class="tx" cx="' + f(x) + '" cy="' + f(y) + '" r="' + r + '"/>'; }
  function dot(x, y, r) { return '<circle class="dotfg" cx="' + f(x) + '" cy="' + f(y) + '" r="' + r + '"/>'; }

  // Where the readings of the weather graph sit. base: where the times below begin. h: the height, for all but the line.
  function spots(style, pts, w, h) {
    var n = pts.length, r = span(pts, 'temp', 4), base = style === 'line' ? 86 : style === 'blocks' ? h - 50 : h - 46, gap = 4, bw = (w - gap * (n - 1)) / n;
    var rad = Math.min(bw / 2, (base - 18) * 0.6), dx = (w - 32) / Math.max(1, n - 1), top, low, xs = [], ys = [];
    if (style === 'line') { top = 26; low = 70; }
    else if (style === 'blocks') { top = 18; low = base - rad - 4; }
    else if (style === 'contour') { top = 24; low = base - 22; }
    else if (style === 'wall') { top = 26; low = base - (base - 24) * 0.52; }
    else if (style === 'guide') { top = 38; low = base - 16; }
    else if (style === 'flat') { top = 30; low = base - (base - 30) * 0.4; }
    else if (style === 'ink' || style === 'plot' || style === 'dial') { top = 30; low = base - 20; }
    else if (style === 'route') { top = 34; low = base - 18; }
    for (var i = 0; i < n; i++) {
      xs.push(style === 'blocks' ? i * (bw + gap) + bw / 2 : 16 + i * dx);
      ys.push(low - (pts[i].temp - r[0]) / (r[1] - r[0]) * (low - top));
    }
    return { xs: xs, ys: ys, base: base, top: top, low: low, dx: dx, bw: bw, gap: gap, rad: rad };
  }

  // Temperature, time and rain at every point.
  function readings(pts, q, h, tight) {
    var s = '';
    for (var i = 0; i < pts.length; i++) s += text('tx t', q.xs[i], q.ys[i] - (i ? 13 : 16), deg(pts[i].temp)) + text('tx2', q.xs[i], h - 26, esc(pts[i].label)) + rain(pts[i], q.xs[i], h - 5, tight);
    return s;
  }

  var hourly = {
    line: function (pts, w, phone) {
      var h = 132, n = pts.length, q = spots('line', pts, w, h), d = '', s = '', i;
      for (i = 0; i < n; i++) d += (i ? ' L' : 'M') + q.xs[i].toFixed(1) + ' ' + q.ys[i].toFixed(1);
      s += fade(d, q.xs[0], q.xs[n - 1], q.base);
      s += '<path class="ln" d="' + d + '" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      for (i = 0; i < n; i++) {
        var x = q.xs[i].toFixed(1), y = q.ys[i];
        s += '<circle class="' + (i ? 'dotbg' : 'dotfg') + '" cx="' + x + '" cy="' + y.toFixed(1) + '" r="4.5" stroke-width="2"/>';
        s += '<text class="tx t" x="' + x + '" y="' + (y - 12).toFixed(1) + '" text-anchor="middle">' + deg(pts[i].temp) + '</text>';
        s += '<text class="tx2" x="' + x + '" y="100" text-anchor="middle">' + esc(pts[i].label) + '</text>';
        s += rain(pts[i], q.xs[i], 126, phone && q.dx < 50);
      }
      return svg(w, h, s);
    },
    // One arch per reading, standing side by side. Now is in the accent colour.
    blocks: function (pts, w, phone, h) {
      var n = pts.length, q = spots('blocks', pts, w, h), bw = q.bw, rad = q.rad, base = q.base, s = '';
      for (var i = 0; i < n; i++) {
        var x = i * (bw + q.gap), y = q.ys[i], cx = q.xs[i];
        s += '<path class="' + (i ? 'fl' : 'flx') + '" d="M' + f(x) + ' ' + base + 'V' + f(y + rad) + 'a' + f(bw / 2) + ' ' + f(rad) + ' 0 0 1 ' + f(bw) + ' 0V' + base + 'z"/>';
        s += text('tx t', cx, y - 6, deg(pts[i].temp)) + text('tx2', cx, h - 30, esc(pts[i].label)) + rain(pts[i], cx, h - 6, phone && bw < 48, 'M4 -0.5L0.7 4.2a4 4 0 1 0 6.6 0z');
      }
      return svg(w, h, s);
    },
    // The curve, and its echoes settling down to a flat line.
    contour: function (pts, w, phone, h) {
      var n = pts.length, q = spots('contour', pts, w, h), xs = q.xs, ys = q.ys, base = q.base, dx = q.dx, i, s = '', m = Math.round((base - 24) / 6.5);
      var c = curve(xs, ys);
      for (i = m; i > 0; i--) s += '<path class="ln2" d="' + path(c, base, i / m) + '" fill="none" stroke-width="1"/>';
      s += '<path class="ln" d="' + path(c, base, 0) + '" fill="none" stroke-width="2" stroke-linecap="round"/>';
      for (i = 0; i < n; i++) s += text('tx t', xs[i], ys[i] - (i ? 11 : 15), deg(pts[i].temp)) + text('tx2', xs[i], h - 26, esc(pts[i].label)) + rain(pts[i], xs[i], h - 5, phone && dx < 50);
      s += '<circle class="ringbg" cx="16" cy="' + f(ys[0]) + '" r="7.5" stroke-width="1.2"/><circle class="dotfg" cx="16" cy="' + f(ys[0]) + '" r="4"/>';
      return svg(w, h, s);
    },
    // The line is the top edge of a tall folded wall.
    wall: function (pts, w, phone, h) {
      var n = pts.length, q = spots('wall', pts, w, h), xs = q.xs, ys = q.ys, base = q.base, dx = q.dx, i;
      var s = folded(xs, ys, w, base) + '<path class="ln" d="' + edge(xs, ys) + '" fill="none" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>';
      for (i = 0; i < n; i++) {
        s += i ? '<circle class="fl" cx="' + f(xs[i]) + '" cy="' + f(ys[i]) + '" r="4.5"/>' : dot(xs[0], ys[0], 7);
        s += text('tx t', xs[i], ys[i] - 13, deg(pts[i].temp)) + text('tx2', xs[i], h - 26, esc(pts[i].label)) + rain(pts[i], xs[i], h - 5, phone && dx < 50);
      }
      return svg(w, h, s);
    },
    // Measured like a letter: guides at the highest and lowest reading, a leader line to every point.
    // The bars are the chance of rain: 100% reaches the top guide.
    guide: function (pts, w, phone, h) {
      var n = pts.length, q = spots('guide', pts, w, h), xs = q.xs, ys = q.ys, base = q.base, top = q.top, low = q.low, dx = q.dx, i, bw = Math.min(26, dx * 0.5);
      var s = '';
      for (i = 0; i < n; i++) if (pts[i].rain >= 10) { var bh = pts[i].rain / 100 * (base - top); s += '<rect class="tint" x="' + f(xs[i] - bw / 2) + '" y="' + f(base - bh) + '" width="' + f(bw) + '" height="' + f(bh) + '"/>'; }
      s += hair('M0 ' + top + '.5H' + w + 'M0 ' + f(low) + 'H' + w, 1) + hair('M0 ' + base + '.5H' + w);
      s += '<path class="ln" d="' + path(curve(xs, ys), base, 0) + '" fill="none" stroke-width="4" stroke-linecap="round"/>';
      for (i = 0; i < n; i++) s += '<path class="lnx" d="M' + f(xs[i]) + ' 20V' + f(ys[i]) + '" stroke-width="1"/>' + dot(xs[i], ys[i], i ? 3.5 : 5.5) +
        text('tx t', xs[i], 13, deg(pts[i].temp)) + text('tx2', xs[i], h - 26, esc(pts[i].label)) + rain(pts[i], xs[i], h - 5, phone && dx < 50);
      return svg(w, h, s);
    },
    // One flat shape with straight edges, and a big circle for now.
    flat: function (pts, w, phone, h) {
      var q = spots('flat', pts, w, h), line = 'M0 ' + f(q.ys[0]) + 'L' + edge(q.xs, q.ys).slice(1) + 'H' + w;
      return svg(w, h, '<path class="fl2" d="' + line + 'V' + q.base + 'H0z"/><path class="ln" d="' + line + '" fill="none" stroke-width="4" stroke-linejoin="round"/>' +
        dot(q.xs[0], q.ys[0], 9) + readings(pts, q, h, phone && q.dx < 50));
    },
    // One stroke of the brush, and the sun for now.
    ink: function (pts, w, phone, h) {
      var q = spots('ink', pts, w, h);
      return svg(w, h, hair('M0 ' + q.base + '.5H' + w) + '<path class="ln" d="' + path(curve(q.xs, q.ys), 0, 0) + '" fill="none" stroke-width="4" stroke-linecap="round"/>' +
        dot(q.xs[0], q.ys[0], 9) + readings(pts, q, h, phone && q.dx < 50));
    },
    // Characters on a screen: a thin line that moves in steps, and a block cursor for now.
    plot: function (pts, w, phone, h) {
      var q = spots('plot', pts, w, h), s = '';
      for (var i = 0; i < pts.length; i++) s += 'M' + f(q.xs[i]) + ' ' + f(q.ys[i] + 5) + 'V' + q.base;
      return svg(w, h, hair(s, 1) + hair('M0 ' + q.base + '.5H' + w) + '<path class="ln" d="' + stairs(q.xs, q.ys) + '" fill="none" stroke-width="1.5"/>' +
        cursor(q.xs[0], q.ys[0], 5, 9) + readings(pts, q, h, phone && q.dx < 50));
    },
    // The scale of a radio, with the needle on now.
    dial: function (pts, w, phone, h) {
      var q = spots('dial', pts, w, h), x = f(q.xs[0]);
      return svg(w, h, scale(q.xs[0], q.xs[q.xs.length - 1], q.base, (pts.length - 1) * 5, 5) + '<path class="ln" d="' + path(curve(q.xs, q.ys), 0, 0) + '" fill="none" stroke-width="2" stroke-linecap="round"/>' +
        '<path class="lnx" d="M' + x + ' ' + f(q.ys[0]) + 'V' + (q.base + 1) + '" stroke-width="2"/>' + dot(q.xs[0], q.ys[0], 5.5) + readings(pts, q, h, phone && q.dx < 50));
    },
    // A subway line with a stop for every reading. Now is the terminal.
    route: function (pts, w, phone, h) {
      var n = pts.length, q = spots('route', pts, w, h), xs = q.xs, ys = q.ys, s = hair('M0 ' + q.base + '.5H' + w);
      s += '<path class="ln" d="' + route(xs, ys) + '" fill="none" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>';
      for (var i = 0; i < n; i++) s += (i ? station(xs[i], ys[i], 3.5) : '<circle class="fl" cx="' + f(xs[0]) + '" cy="' + f(ys[0]) + '" r="11"/>' + dot(xs[0], ys[0], 7)) +
        text('tx t', xs[i], ys[i] - (i ? 13 : 17), deg(pts[i].temp)) + text('tx2', xs[i], h - 26, esc(pts[i].label)) + rain(pts[i], xs[i], h - 5, phone && q.dx < 50);
      return svg(w, h, s);
    }
  };

  // ---------- prices ----------
  // pts are real prices in order, prev is the price at the start of the range (the dotted line).
  // room: how far the line stays from the left, right, top and bottom of its 64 px.
  var H = 64, ROOM = { line: [0, 0, 2, 2], blocks: [0, 0, 0, 0], contour: [0, 4, 4, 2], wall: [2, 6, 10, 30], guide: [2, 5, 5, 5], flat: [0, 6, 6, 6], ink: [2, 7, 7, 7], plot: [0, 9, 6, 6], dial: [1, 5, 5, 16], route: [4, 8, 8, 8] };
  function columns(w) { return Math.max(12, Math.round(w / 13)); }
  // Where every price sits, also those a simplified line leaves out. z: the start of the range.
  function place(style, pts, prev, w) {
    var m = ROOM[style], n = pts.length, lo = prev, hi = prev, xs = [], ys = [], i;
    for (i = 0; i < n; i++) { lo = Math.min(lo, pts[i]); hi = Math.max(hi, pts[i]); }
    if (hi === lo) { hi += 1; lo -= 1; }
    function Y(v) { return m[2] + (hi - v) / (hi - lo) * (H - m[2] - m[3]); }
    for (i = 0; i < n; i++) {
      xs.push(style === 'blocks' ? (i + 0.5) / n * w : m[0] + i / (n - 1) * (w - m[0] - m[1]));
      ys.push(Y(pts[i]));
    }
    return { xs: xs, ys: ys, z: Y(prev) };
  }
  // At most n of the points, for a calmer line: the first, the last and one real price from each equal part
  // between them, the one furthest from the middle of its part, so peaks stay.
  function pick(pts, n) {
    var out = [], i, k, N = pts.length;
    if (N <= n) { for (i = 0; i < N; i++) out.push(i); return out; }
    out.push(0);
    for (i = 0; i < n - 2; i++) {
      var a = 1 + Math.floor(i * (N - 2) / (n - 2)), b = 1 + Math.floor((i + 1) * (N - 2) / (n - 2)), mean = 0, best = a;
      for (k = a; k < b; k++) mean += pts[k] / (b - a);
      for (k = a; k < b; k++) if (Math.abs(pts[k] - mean) > Math.abs(pts[best] - mean)) best = k;
      out.push(best);
    }
    out.push(N - 1);
    return out;
  }
  // The simplified line of a style: positions of the picked points.
  function simple(style, pts, prev, w, n) {
    var q = place(style, pts, prev, w), at = pick(pts, n), xs = [], ys = [];
    for (var i = 0; i < at.length; i++) { xs.push(q.xs[at[i]]); ys.push(q.ys[at[i]]); }
    return { xs: xs, ys: ys, z: q.z, at: at };
  }
  var spark = {
    line: function (pts, prev, w) {
      var q = place('line', pts, prev, w), n = pts.length, d = edge(q.xs, q.ys);
      return svg(w, H, fade(d, 0, w, H) + '<path class="ln2" d="M0 ' + f(q.z) + 'H' + w + '" stroke-width="1" stroke-dasharray="2 4" fill="none"/>' +
        '<path class="ln" d="' + d + '" stroke-width="1.6" fill="none" stroke-linejoin="round"/>' + dot(q.xs[n - 1], q.ys[n - 1], 3.5));
    },
    // Columns standing on the start of the range: up is a gain, hanging down is a loss.
    blocks: function (pts, prev, w) {
      var q = simple('blocks', pts, prev, w, columns(w)), n = q.at.length, gap = 3, bw = (w - gap * (n - 1)) / n, s = '';
      for (var i = 0; i < n; i++) {
        var y = q.ys[i], top = Math.min(y, q.z), hgt = Math.max(3, Math.abs(y - q.z));
        if (top + hgt > H) top = H - hgt;
        s += '<rect class="' + (i === n - 1 ? 'flx' : pts[q.at[i]] >= prev ? 'fl' : 'fl2') + '" x="' + f(i * (bw + gap)) + '" y="' + f(top) + '" width="' + f(bw) + '" height="' + f(hgt) + '"/>';
      }
      return svg(w, H, s);
    },
    // The price, with its echoes settling on the start of the range: the wider they fan, the further it moved.
    contour: function (pts, prev, w) {
      var q = simple('contour', pts, prev, w, 30), n = q.at.length, c = curve(q.xs, q.ys), s = '', i, end = f(q.ys[n - 1]);
      for (i = 8; i > 0; i--) s += '<path class="ln2" d="' + path(c, q.z, i / 8) + '" fill="none" stroke-width="1"/>';
      s += '<path class="ln" d="' + path(c, q.z, 0) + '" fill="none" stroke-width="1.8" stroke-linecap="round"/>';
      s += '<circle class="ringbg" cx="' + f(w - 4) + '" cy="' + end + '" r="7" stroke-width="1.2"/><circle class="dotfg" cx="' + f(w - 4) + '" cy="' + end + '" r="3.5"/>';
      return svg(w, H, s);
    },
    wall: function (pts, prev, w) {
      var q = simple('wall', pts, prev, w, 24);
      return svg(w, H, folded(q.xs, q.ys, w, H) + hair('M0 ' + f(q.z) + 'H' + w, 1) +
        '<path class="ln" d="' + edge(q.xs, q.ys) + '" fill="none" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' + dot(w - 6, q.ys[q.ys.length - 1], 5));
    },
    // Guides at the high and the low, a leader line at the latest price; the tint is the distance to the start of the range.
    guide: function (pts, prev, w) {
      var q = simple('guide', pts, prev, w, 30), c = curve(q.xs, q.ys), n = q.xs.length, end = f(q.xs[n - 1]);
      return svg(w, H, '<path class="tint" d="' + path(c, 0, 0) + 'V' + f(q.z) + 'H' + f(q.xs[0]) + 'z"/>' + hair('M0 5.5H' + w + 'M0 59.5H' + w, 1) + hair('M0 ' + f(q.z) + 'H' + w) +
        '<path class="ln" d="' + path(c, 0, 0) + '" fill="none" stroke-width="3" stroke-linecap="round"/><path class="lnx" d="M' + end + ' -2V66" stroke-width="1"/>' + dot(q.xs[n - 1], q.ys[n - 1], 4.5));
    },
    // The flat colour is the distance to the start of the range.
    flat: function (pts, prev, w) {
      var q = simple('flat', pts, prev, w, 24), n = q.xs.length, line = edge(q.xs, q.ys);
      return svg(w, H, '<path class="fl2" d="' + line + 'V' + f(q.z) + 'H0z"/>' + hair('M0 ' + f(q.z) + 'H' + w) +
        '<path class="ln" d="' + line + '" fill="none" stroke-width="3" stroke-linejoin="round"/>' + dot(q.xs[n - 1], q.ys[n - 1], 6));
    },
    ink: function (pts, prev, w) {
      var q = simple('ink', pts, prev, w, 30), n = q.xs.length;
      return svg(w, H, hair('M0 ' + f(q.z) + 'H' + w, 1) + '<path class="ln" d="' + path(curve(q.xs, q.ys), 0, 0) + '" fill="none" stroke-width="2.6" stroke-linecap="round"/>' + dot(q.xs[n - 1], q.ys[n - 1], 6.5));
    },
    plot: function (pts, prev, w) {
      var q = simple('plot', pts, prev, w, Math.max(16, Math.round(w / 9))), n = q.xs.length;
      return svg(w, H, hair('M0 ' + f(q.z) + 'H' + w, 1) + '<path class="ln" d="' + stairs(q.xs, q.ys) + '" fill="none" stroke-width="1.5"/>' + cursor(q.xs[n - 1] + 4, q.ys[n - 1], 4, 7));
    },
    dial: function (pts, prev, w) {
      var q = place('dial', pts, prev, w), n = q.xs.length, x = q.xs[n - 1];
      return svg(w, H, scale(1, x, H - 1, 60, 5) + '<path class="ln2" d="M0 ' + f(q.z) + 'H' + w + '" fill="none" stroke-width="1" stroke-dasharray="2 4"/>' +
        '<path class="ln" d="' + edge(q.xs, q.ys) + '" fill="none" stroke-width="1.6" stroke-linejoin="round"/><path class="lnx" d="M' + f(x) + ' ' + f(q.ys[n - 1]) + 'V' + H + '" stroke-width="2"/>' + dot(x, q.ys[n - 1], 4.5));
    },
    // A subway line that ends at the latest price.
    route: function (pts, prev, w) {
      var q = simple('route', pts, prev, w, Math.max(10, Math.round(w / 26))), n = q.xs.length, x = q.xs[n - 1], y = q.ys[n - 1];
      return svg(w, H, '<path class="ln2" d="M0 ' + f(q.z) + 'H' + w + '" fill="none" stroke-width="1" stroke-dasharray="2 4"/>' +
        '<path class="ln" d="' + route(q.xs, q.ys) + '" fill="none" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/><circle class="fl" cx="' + f(x) + '" cy="' + f(y) + '" r="8"/>' + dot(x, y, 4.5));
    }
  };
  var year = {
    line: function (part) { return '<div class="bar"><i style="width:' + (part * 100).toFixed(2) + '%"></i></div>'; },
    // Twelve months.
    blocks: function (part, w) {
      var s = '', gap = 3, bw = (w - gap * 11) / 12;
      for (var i = 0; i < 12; i++) {
        var x = i * (bw + gap), k = Math.max(0, Math.min(1, part * 12 - i));
        s += '<rect class="fl0" x="' + f(x) + '" y="0" width="' + f(bw) + '" height="10"/>';
        if (k > 0) s += '<rect class="' + (k < 1 ? 'flx' : 'fl') + '" x="' + f(x) + '" y="0" width="' + f(bw * k) + '" height="10"/>';
      }
      return svg(w, 10, s, 'year');
    },
    // Fifty-two weeks.
    contour: function (part, w) {
      var s = '', now = Math.min(51, Math.floor(part * 52));
      for (var i = 0; i < 52; i++) {
        var x = 1 + i * (w - 2) / 51;
        s += '<path class="' + (i === now ? 'lnx' : i < now ? 'ln' : 'ln2') + '" d="M' + f(x) + ' ' + (i === now ? 0 : 2) + 'V10" stroke-width="' + (i === now ? 2.4 : 1.2) + '"/>';
      }
      return svg(w, 10, s, 'year');
    },
    // One long wall, light above and dark below.
    wall: function (part, w) {
      return svg(w, 10, '<rect class="fl0" x="0" y="0" width="' + w + '" height="4"/><path class="fl2" d="M0 4H' + f(w * part) + 'L' + f(Math.max(0, w * part - 6)) + ' 10H6z"/><rect class="fl" x="0" y="0" width="' + f(w * part) + '" height="4"/>', 'year');
    },
    // A ruler with twelve months.
    guide: function (part, w) {
      var d = '', x = Math.max(4, Math.min(w - 4, w * part));
      for (var i = 0; i <= 12; i++) d += 'M' + f(0.5 + i * (w - 1) / 12) + ' ' + (i % 3 ? 5 : 1) + 'V10';
      return svg(w, 10, hair(d + 'M0 9.5H' + w) + '<path class="ln" d="M0 9H' + f(x) + '" stroke-width="2.5"/>' + dot(x, 8.5, 4), 'year');
    },
    flat: function (part, w) { return svg(w, 10, '<rect class="fl0" x="0" y="0" width="' + w + '" height="10"/><rect class="fl" x="0" y="0" width="' + f(w * part) + '" height="10"/>', 'year'); },
    ink: function (part, w) {
      var x = Math.max(5, Math.min(w - 5, w * part));
      return svg(w, 10, hair('M0 5H' + w) + '<path class="ln" d="M0 5H' + f(x) + '" stroke-width="2.5"/>' + dot(x, 5, 5), 'year');
    },
    // A progress bar made of characters.
    plot: function (part, w) {
      var s = '', n = Math.max(12, Math.round(w / 9)), step = w / n, on = Math.floor(part * n);
      for (var i = 0; i < n; i++) s += '<rect class="' + (i < on ? 'fl' : i === on ? 'flx' : 'fl0') + '" x="' + f(i * step) + '" y="0" width="' + f(step - 2) + '" height="10"/>';
      return svg(w, 10, s, 'year');
    },
    dial: function (part, w) {
      var x = f(Math.max(1, Math.min(w - 1, w * part)));
      return svg(w, 12, scale(0.5, w - 0.5, 11, 60, 5) + '<path class="lnx" d="M' + x + ' -1V12" stroke-width="2"/>', 'year');
    },
    // A line with thirteen stops, from January to January.
    route: function (part, w) {
      var x = Math.max(5, Math.min(w - 5, w * part)), s = '<path class="hair" d="M4 7H' + f(w - 4) + '" stroke-width="6" stroke-linecap="round"/><path class="ln" d="M4 7H' + f(x) + '" stroke-width="6" stroke-linecap="round"/>';
      for (var i = 0; i <= 12; i++) s += station(4 + i * (w - 8) / 12, 7, 1.6);
      return svg(w, 14, s + '<circle class="fl" cx="' + f(x) + '" cy="7" r="6.5"/>' + dot(x, 7, 3.5), 'year');
    }
  };

  window.AhoyCharts = {
    // h: the height there is room for, at least 132. The line keeps its own.
    hourly: function (style, pts, w, phone, h) { return pts.length ? hourly[style](pts, w, phone, h || 132) : ''; },
    spark: function (style, pts, prev, w) { return pts.length < 2 ? '' : spark[style](pts, prev, w); },
    // For pointing at a graph: where each of its points is.
    sparkAt: function (style, pts, prev, w) { return place(style, pts, prev, w); },
    hourlyAt: function (style, pts, w, h) { return spots(style, pts, w, h || 132); },
    year: function (style, part, w) { return year[style](part, w); }
  };
})();
