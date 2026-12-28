/* The graphs, each in three styles. A theme picks one with chart: 'line', 'blocks' or 'contour'.

     hourly   the next hours: temperature, time and chance of rain
     spark    a price against its previous close
     year     how much of the year is gone

   Every function gets numbers and a width and returns SVG. Colours come from the classes in
   style.css: ln ln2 lnx (lines), dotfg dotbg (points), fl fl2 flx (fills), tx tx2 (text). Plain ES5. */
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
    }
  };

  window.AhoyCharts = {
    // h: the height there is room for, at least 132. The line keeps its own.
    hourly: function (style, pts, w, phone, h) { return pts.length ? hourly[style](pts, w, phone, h || 132) : ''; },
    spark: function (style, pts, prev, w) { return pts.length < 2 ? '' : spark[style](pts, prev, w); },
    year: function (style, part, w) { return year[style](part, w); }
  };
})();
