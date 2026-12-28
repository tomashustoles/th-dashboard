/* The graphs. A theme picks its style with chart: 'line', 'blocks', 'contour', 'wall', 'guide' or 'stem'.

     hourly   the next hours: temperature, time and chance of rain
     spark    a price against its previous close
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

  // A flower: n petals with a dent in the edge. And a leaf that starts in x y and grows towards angle a.
  function at(x, y, r, a) { return f(x + r * Math.cos(a)) + ' ' + f(y + r * Math.sin(a)); }
  function flower(cls, x, y, r, n) {
    var d = '', b = Math.PI / n;
    for (var i = 0; i < n; i++) {
      var a = i * 2 * b - Math.PI / 2;
      d += 'M' + at(x, y, r * 0.1, a) + 'C' + at(x, y, r * 0.5, a - b * 1.1) + ' ' + at(x, y, r * 0.95, a - b) + ' ' + at(x, y, r, a - b * 0.4) + 'Q' + at(x, y, r * 0.86, a) + ' ' + at(x, y, r, a + b * 0.4) +
        'C' + at(x, y, r * 0.95, a + b) + ' ' + at(x, y, r * 0.5, a + b * 1.1) + ' ' + at(x, y, r * 0.1, a) + 'z';
    }
    return '<path class="' + cls + '" d="' + d + '"/><circle class="ringbg" stroke="none" stroke-width="0" cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r * 0.27) + '"/>';
  }
  function leaf(cls, x, y, len, a) {
    return '<path class="' + cls + '" d="M' + f(x) + ' ' + f(y) + 'C' + at(x, y, len * 0.55, a - 0.95) + ' ' + at(x, y, len * 0.95, a - 0.5) + ' ' + at(x, y, len, a) +
      'C' + at(x, y, len * 0.95, a + 0.5) + ' ' + at(x, y, len * 0.55, a + 0.95) + ' ' + f(x) + ' ' + f(y) + 'z"/>';
  }
  function hair(d, dash) { return '<path class="hair" d="' + d + '" fill="none" stroke-width="1"' + (dash ? ' stroke-dasharray="2 4"' : '') + '/>'; }
  function dot(x, y, r) { return '<circle class="dotfg" cx="' + f(x) + '" cy="' + f(y) + '" r="' + r + '"/>'; }

  var hourly = {
    line: function (pts, w, phone) {
      var h = 132, n = pts.length, r = span(pts, 'temp', 4), lo = r[0], hi = r[1], i;
      var x0 = 16, dx = (w - 32) / Math.max(1, n - 1), yTop = 26, yBot = 70;
      function X(k) { return x0 + k * dx; }
      function Y(t) { return yBot - (t - lo) / (hi - lo) * (yBot - yTop); }
      var d = '', s = '';
      for (i = 0; i < n; i++) d += (i ? ' L' : 'M') + X(i).toFixed(1) + ' ' + Y(pts[i].temp).toFixed(1);
      s += fade(d, X(0), X(n - 1), 86);
      s += '<path class="ln" d="' + d + '" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      for (i = 0; i < n; i++) {
        var x = X(i).toFixed(1), y = Y(pts[i].temp);
        s += '<circle class="' + (i ? 'dotbg' : 'dotfg') + '" cx="' + x + '" cy="' + y.toFixed(1) + '" r="4.5" stroke-width="2"/>';
        s += '<text class="tx t" x="' + x + '" y="' + (y - 12).toFixed(1) + '" text-anchor="middle">' + deg(pts[i].temp) + '</text>';
        s += '<text class="tx2" x="' + x + '" y="100" text-anchor="middle">' + esc(pts[i].label) + '</text>';
        s += rain(pts[i], X(i), 126, phone && dx < 50);
      }
      return svg(w, h, s);
    },
    // One arch per reading, standing side by side. Now is in the accent colour.
    blocks: function (pts, w, phone, h) {
      var n = pts.length, r = span(pts, 'temp', 4), gap = 4, bw = (w - gap * (n - 1)) / n, s = '', base = h - 50, rad = Math.min(bw / 2, (base - 18) * 0.6);
      for (var i = 0; i < n; i++) {
        var x = i * (bw + gap), hgt = rad + 4 + (pts[i].temp - r[0]) / (r[1] - r[0]) * (base - 18 - rad - 4), y = base - hgt, cx = x + bw / 2;
        s += '<path class="' + (i ? 'fl' : 'flx') + '" d="M' + f(x) + ' ' + base + 'V' + f(y + rad) + 'a' + f(bw / 2) + ' ' + f(rad) + ' 0 0 1 ' + f(bw) + ' 0V' + base + 'z"/>';
        s += text('tx t', cx, y - 6, deg(pts[i].temp)) + text('tx2', cx, h - 30, esc(pts[i].label)) + rain(pts[i], cx, h - 6, phone && bw < 48, 'M4 -0.5L0.7 4.2a4 4 0 1 0 6.6 0z');
      }
      return svg(w, h, s);
    },
    // The curve, and its echoes settling down to a flat line.
    contour: function (pts, w, phone, h) {
      var n = pts.length, r = span(pts, 'temp', 4), xs = [], ys = [], i, s = '', dx = (w - 32) / Math.max(1, n - 1);
      var base = h - 46, low = base - 22, m = Math.round((base - 24) / 6.5);
      for (i = 0; i < n; i++) { xs.push(16 + i * dx); ys.push(low - (pts[i].temp - r[0]) / (r[1] - r[0]) * (low - 24)); }
      var c = curve(xs, ys);
      for (i = m; i > 0; i--) s += '<path class="ln2" d="' + path(c, base, i / m) + '" fill="none" stroke-width="1"/>';
      s += '<path class="ln" d="' + path(c, base, 0) + '" fill="none" stroke-width="2" stroke-linecap="round"/>';
      for (i = 0; i < n; i++) s += text('tx t', xs[i], ys[i] - (i ? 11 : 15), deg(pts[i].temp)) + text('tx2', xs[i], h - 26, esc(pts[i].label)) + rain(pts[i], xs[i], h - 5, phone && dx < 50);
      s += '<circle class="ringbg" cx="16" cy="' + f(ys[0]) + '" r="7.5" stroke-width="1.2"/><circle class="dotfg" cx="16" cy="' + f(ys[0]) + '" r="4"/>';
      return svg(w, h, s);
    },
    // The line is the top edge of a tall folded wall.
    wall: function (pts, w, phone, h) {
      var n = pts.length, r = span(pts, 'temp', 4), xs = [], ys = [], i, dx = (w - 32) / Math.max(1, n - 1), base = h - 46, low = base - (base - 24) * 0.52;
      for (i = 0; i < n; i++) { xs.push(16 + i * dx); ys.push(low - (pts[i].temp - r[0]) / (r[1] - r[0]) * (low - 26)); }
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
      var n = pts.length, r = span(pts, 'temp', 4), xs = [], ys = [], i, dx = (w - 32) / Math.max(1, n - 1), base = h - 46, top = 38, low = base - 16, bw = Math.min(26, dx * 0.5);
      for (i = 0; i < n; i++) { xs.push(16 + i * dx); ys.push(low - (pts[i].temp - r[0]) / (r[1] - r[0]) * (low - top)); }
      var s = '';
      for (i = 0; i < n; i++) if (pts[i].rain >= 10) { var bh = pts[i].rain / 100 * (base - top); s += '<rect class="tint" x="' + f(xs[i] - bw / 2) + '" y="' + f(base - bh) + '" width="' + f(bw) + '" height="' + f(bh) + '"/>'; }
      s += hair('M0 ' + top + '.5H' + w + 'M0 ' + f(low) + 'H' + w, 1) + hair('M0 ' + base + '.5H' + w);
      s += '<path class="ln" d="' + path(curve(xs, ys), base, 0) + '" fill="none" stroke-width="4" stroke-linecap="round"/>';
      for (i = 0; i < n; i++) s += '<path class="lnx" d="M' + f(xs[i]) + ' 20V' + f(ys[i]) + '" stroke-width="1"/>' + dot(xs[i], ys[i], i ? 3.5 : 5.5) +
        text('tx t', xs[i], 13, deg(pts[i].temp)) + text('tx2', xs[i], h - 26, esc(pts[i].label)) + rain(pts[i], xs[i], h - 5, phone && dx < 50);
      return svg(w, h, s);
    },
    // A plant for every reading: the warmer, the taller it grows. Only now is in flower.
    stem: function (pts, w, phone, h) {
      var n = pts.length, r = span(pts, 'temp', 4), i, dx = (w - 32) / Math.max(1, n - 1), base = h - 46, top = 34, low = base - Math.max(24, (base - top) * 0.34), s = '';
      var big = Math.min(13, dx * 0.36), tip = Math.min(13, dx * 0.36);
      for (i = 0; i < n; i++) {
        var x = 16 + i * dx, y = low - (pts[i].temp - r[0]) / (r[1] - r[0]) * (low - top), way = i % 2 ? 1 : -1, tall = base - y, bend = Math.min(9, tall * 0.12) * way, size = Math.min(17, tall * 0.3);
        s += '<path class="ln" d="M' + f(x) + ' ' + base + 'C' + f(x + bend) + ' ' + f(base - tall * 0.35) + ' ' + f(x - bend) + ' ' + f(base - tall * 0.65) + ' ' + f(x) + ' ' + f(y) + '" fill="none" stroke-width="2" stroke-linecap="round"/>';
        s += leaf('fl', x + bend * 0.35, base - tall * 0.22, size, way > 0 ? -0.55 : Math.PI + 0.55) + (tall > 40 ? leaf('fl', x + bend * 0.1, base - tall * 0.45, size * 0.85, way > 0 ? Math.PI + 0.6 : -0.6) : '');
        s += i ? leaf('fl', x, y + tip * 0.6, tip, -Math.PI / 2) : flower('flx', x, y, big, 8);
        s += text('tx t', x, y - (i ? tip * 0.4 : big) - 7, deg(pts[i].temp)) + text('tx2', x, h - 26, esc(pts[i].label)) + rain(pts[i], x, h - 5, phone && dx < 50, 'M4 -1C0.4 1.6 -0.6 6 4 10.6C8.6 6 7.6 1.6 4 -1z');
      }
      return svg(w, h, s + hair('M0 ' + base + '.5H' + w));
    }
  };

  function frame(pts, prev) {
    var lo = prev, hi = prev;
    for (var i = 0; i < pts.length; i++) { lo = Math.min(lo, pts[i]); hi = Math.max(hi, pts[i]); }
    if (hi === lo) { hi += 1; lo -= 1; }
    return [lo, hi];
  }
  // The average of each of n equal parts; the last one is the latest value.
  function thin(pts, n) {
    if (pts.length <= n) return pts;
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = Math.floor(i * pts.length / n), b = Math.max(a + 1, Math.floor((i + 1) * pts.length / n)), t = 0;
      for (var k = a; k < b; k++) t += pts[k];
      out.push(t / (b - a));
    }
    out[n - 1] = pts[pts.length - 1];
    return out;
  }
  var spark = {
    line: function (pts, prev, w) {
      var h = 64, n = pts.length, r = frame(pts, prev), lo = r[0], hi = r[1], i;
      function X(k) { return k / (n - 1) * w; }
      function Y(v) { return 2 + (hi - v) / (hi - lo) * (h - 4); }
      var d = '';
      for (i = 0; i < n; i++) d += (i ? ' L' : 'M') + X(i).toFixed(1) + ' ' + Y(pts[i]).toFixed(1);
      return svg(w, h, fade(d, 0, w, h) + '<path class="ln2" d="M0 ' + Y(prev).toFixed(1) + ' H' + w + '" stroke-width="1" stroke-dasharray="2 4" fill="none"/>' +
        '<path class="ln" d="' + d + '" stroke-width="1.6" fill="none" stroke-linejoin="round"/>' +
        '<circle class="dotfg" cx="' + X(n - 1).toFixed(1) + '" cy="' + Y(pts[n - 1]).toFixed(1) + '" r="3.5"/>');
    },
    // Columns standing on the previous close: up is a gain, hanging down is a loss.
    blocks: function (pts, prev, w) {
      var n = Math.max(12, Math.round(w / 13)), h = 64, i, s = '';
      pts = thin(pts, n); n = pts.length;
      var r = frame(pts, prev), gap = 3, bw = (w - gap * (n - 1)) / n;
      function Y(v) { return (r[1] - v) / (r[1] - r[0]) * h; }
      for (i = 0; i < n; i++) {
        var y = Y(pts[i]), z = Y(prev), top = Math.min(y, z), hgt = Math.max(3, Math.abs(y - z));
        if (top + hgt > h) top = h - hgt;
        s += '<rect class="' + (i === n - 1 ? 'flx' : pts[i] >= prev ? 'fl' : 'fl2') + '" x="' + f(i * (bw + gap)) + '" y="' + f(top) + '" width="' + f(bw) + '" height="' + f(hgt) + '"/>';
      }
      return svg(w, h, s);
    },
    // The price, with its echoes settling on the previous close: the wider they fan, the further it moved.
    contour: function (pts, prev, w) {
      var h = 64, i, s = '', xs = [], ys = [];
      pts = thin(pts, 30);
      var n = pts.length, r = frame(pts, prev);
      for (i = 0; i < n; i++) { xs.push(i / (n - 1) * (w - 4)); ys.push(4 + (r[1] - pts[i]) / (r[1] - r[0]) * (h - 6)); }
      var z = 4 + (r[1] - prev) / (r[1] - r[0]) * (h - 6), c = curve(xs, ys);
      for (i = 8; i > 0; i--) s += '<path class="ln2" d="' + path(c, z, i / 8) + '" fill="none" stroke-width="1"/>';
      s += '<path class="ln" d="' + path(c, z, 0) + '" fill="none" stroke-width="1.8" stroke-linecap="round"/>';
      s += '<circle class="ringbg" cx="' + f(w - 4) + '" cy="' + f(ys[n - 1]) + '" r="7" stroke-width="1.2"/><circle class="dotfg" cx="' + f(w - 4) + '" cy="' + f(ys[n - 1]) + '" r="3.5"/>';
      return svg(w, h, s);
    },
    wall: function (pts, prev, w) {
      var q = points(pts, prev, w, 24, 6, 30);
      return svg(w, 64, folded(q.xs, q.ys, w, 64) + hair('M0 ' + f(q.z) + 'H' + w, 1) +
        '<path class="ln" d="' + edge(q.xs, q.ys) + '" fill="none" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' + dot(w - 6, q.ys[q.ys.length - 1], 5));
    },
    // Guides at the high and the low, a leader line at the latest price; the tint is the distance to the previous close.
    guide: function (pts, prev, w) {
      var q = points(pts, prev, w, 30, 5, 5), c = curve(q.xs, q.ys), n = q.xs.length, end = f(q.xs[n - 1]);
      return svg(w, 64, '<path class="tint" d="' + path(c, 0, 0) + 'V' + f(q.z) + 'H' + f(q.xs[0]) + 'z"/>' + hair('M0 5.5H' + w + 'M0 59.5H' + w, 1) + hair('M0 ' + f(q.z) + 'H' + w) +
        '<path class="ln" d="' + path(c, 0, 0) + '" fill="none" stroke-width="3" stroke-linecap="round"/><path class="lnx" d="M' + end + ' -2V66" stroke-width="1"/>' + dot(q.xs[n - 1], q.ys[n - 1], 4.5));
    },
    // A vine with a leaf at every step and a berry at the latest price. The dotted line is the previous close.
    stem: function (pts, prev, w) {
      var q = points(pts, prev, w, Math.max(12, Math.round(w / 21)), 6, 10), n = q.xs.length, s = hair('M0 ' + f(q.z) + 'H' + w, 1);
      s += '<path class="ln" d="' + path(curve(q.xs, q.ys), 0, 0) + '" fill="none" stroke-width="1.8" stroke-linecap="round"/>';
      for (var i = 1; i < n - 1; i++) {
        var a = Math.atan2(q.ys[i + 1] - q.ys[i - 1], q.xs[i + 1] - q.xs[i - 1]);
        s += leaf('fl', q.xs[i], q.ys[i], 11, a + (i % 2 ? -0.95 : 0.95));
      }
      return svg(w, 64, s + dot(q.xs[n - 1], q.ys[n - 1], 5));
    }
  };
  // At most n points of a price, end px from the right edge and pad px from the top and bottom. z: the previous close.
  function points(pts, prev, w, n, end, pad) {
    pts = thin(pts, n);
    var r = frame(pts, prev), xs = [], ys = [], top = Math.min(pad, 10);
    function Y(v) { return top + (r[1] - v) / (r[1] - r[0]) * (64 - top - pad); }
    for (var i = 0; i < pts.length; i++) { xs.push(2 + i / (pts.length - 1) * (w - end - 2)); ys.push(Y(pts[i])); }
    return { xs: xs, ys: ys, z: Y(prev) };
  }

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
    // One stem that grows a leaf every month.
    stem: function (part, w) {
      var x = Math.max(5, Math.min(w - 5, w * part)), s = hair('M0 7H' + w);
      for (var i = 1; i < 12; i++) if (i <= part * 12) s += leaf('fl', w * i / 12 - 5, 7, 9, i % 2 ? -0.8 : 0.8);
      return svg(w, 14, s + '<path class="ln" d="M0 7H' + f(x) + '" stroke-width="1.8"/>' + dot(x, 7, 4), 'year');
    }
  };

  window.AhoyCharts = {
    // h: the height there is room for, at least 132. The line keeps its own.
    hourly: function (style, pts, w, phone, h) { return pts.length ? hourly[style](pts, w, phone, h || 132) : ''; },
    spark: function (style, pts, prev, w) { return pts.length < 2 ? '' : spark[style](pts, prev, w); },
    year: function (style, part, w) { return year[style](part, w); }
  };
})();
