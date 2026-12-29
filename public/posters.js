/* The time in Simple view, drawn as a poster. Every theme names one of these in its look (poster):

     type    big type in one ink, spaced by eye
     block   heavy slabs with slits for counters            blocks  the same, one ink per digit
     lines   digits made of parallel lines
     roof    digits as rooftops, with a long shadow
     guides  type with its construction lines and pins
     shapes  digits of circles and straight lines, two squares between them
     joints  strokes of Japanese lettering, a hairline apart, and one disc between them
     plain   the same with a smaller colon
     pixels  a dot matrix
     dial    type over a radio scale, the needle at the time of day

   AhoyPoster(kind, o) returns { parts, h }: the pieces from back to front, and how much of the room
   they take. Each piece is the inside of an <svg>, so simple.js can move one digit and leave the rest:
     { key, svg, x, w, was }   x and w: where a digit is and how wide. was: the digit, or nothing for the rest
     o  { time: 'hh:mm', w, h, bleed, below, ink: { text, muted, bg, a, b, c, cast }, font: { family, weight } }
   The colon is in the colour of the digits. The colour that stands out is for the day (heroDay).
   w and h are the room there is, bleed how far the ground goes on at both sides, below how far fine
   lines may go on at the bottom. Plain ES5. */
(function () {
  function n(v) { return Math.round(v * 10) / 10; }
  function el(name, a, body) { var s = '<' + name; for (var k in a) if (a[k] !== undefined) s += ' ' + k + '="' + (typeof a[k] === 'number' ? n(a[k]) : a[k]) + '"'; return s + (body === undefined ? '/>' : '>' + body + '</' + name + '>'); }
  function group(x, y, body) { return el('g', { transform: 'translate(' + n(x) + ' ' + n(y) + ')' }, body); }
  function circle(x, y, r, fill) { return el('circle', { cx: x, cy: y, r: r, fill: fill }); }
  function rect(x, y, w, h, fill) { return el('rect', { x: x, y: y, width: w, height: h, fill: fill }); }
  function line(x1, y1, x2, y2, stroke, wide, dash) { return el('line', { x1: x1, y1: y1, x2: x2, y2: y2, stroke: stroke, 'stroke-width': wide || 1, 'stroke-dasharray': dash }); }

  function piece(key, svg, x, w, was) { return { key: key, svg: svg, x: x, w: w, was: was }; }

  // ---------- drawn digits: one centre line per digit, in a box of any size ----------
  // t is the thickness of the stroke, r the radius of its corners.
  function spine(d, w, h, t, r) {
    var L = t / 2, R = w - t / 2, T = t / 2, B = h - t / 2, M = h / 2, c, p;
    r = Math.min(r, (R - L) / 2, (M - T) / 2);
    c = r + ' ' + r + ' 0 0 ';
    function a(sweep, x, y) { return 'A' + c + sweep + ' ' + x + ' ' + y; }
    function loop(y0, y1) { return 'M' + (L + r) + ' ' + y0 + 'H' + (R - r) + a(1, R, y0 + r) + 'V' + (y1 - r) + a(1, R - r, y1) + 'H' + (L + r) + a(1, L, y1 - r) + 'V' + (y0 + r) + a(1, L + r, y0) + 'z'; }
    // Where an open end stops. A very heavy stroke has no room to hang down.
    var end = t > h * 0.24 ? Math.max(t, T + r) : h * 0.3;
    var top = 'M' + L + ' ' + end + 'V' + (T + r) + a(1, L + r, T) + 'H' + (R - r) + a(1, R, T + r) + 'V' + (M - r) + a(1, R - r, M);
    var bowl = a(1, R, M + r) + 'V' + (B - r) + a(1, R - r, B) + 'H' + (L + r) + a(1, L, B - r) + 'V' + (h - end);
    if (d === 0) p = loop(T, B);
    else if (d === 1) p = 'M0 ' + T + 'H' + (R - Math.min(r, t / 2)) + 'A' + Math.min(r, t / 2) + ' ' + Math.min(r, t / 2) + ' 0 0 1 ' + R + ' ' + (T + Math.min(r, t / 2)) + 'V' + h;
    else if (d === 2) p = top + 'H' + (L + r) + a(0, L, M + r) + 'V' + B + 'H' + w;
    else if (d === 3) p = top + 'H' + w * 0.34 + 'M' + (R - r) + ' ' + M + bowl;
    else if (d === 4) p = 'M' + L + ' 0V' + h * 0.64 + 'H' + w + 'M' + R + ' 0V' + h;
    else if (d === 5) p = 'M' + w + ' ' + T + 'H' + L + 'V' + M + 'H' + (R - r) + bowl;
    else if (d === 6) p = 'M' + R + ' ' + end + 'V' + (T + r) + a(0, R - r, T) + 'H' + (L + r) + a(0, L, T + r) + 'V' + (B - r) + a(0, L + r, B) + 'H' + (R - r) + a(0, R, B - r) + 'V' + (M + r) + a(0, R - r, M) + 'H' + L;
    else if (d === 7) p = 'M0 ' + T + 'H' + R + 'V' + h * 0.34 + 'C' + R + ' ' + h * 0.58 + ' ' + w * 0.46 + ' ' + h * 0.56 + ' ' + w * 0.46 + ' ' + h * 0.82 + 'V' + h;
    else if (d === 8) p = loop(T, M) + loop(M, B);
    else p = 'M' + L + ' ' + (h - end) + 'V' + (B - r) + a(0, L + r, B) + 'H' + (R - r) + a(0, R, B - r) + 'V' + (T + r) + a(0, R - r, T) + 'H' + (L + r) + a(0, L, T + r) + 'V' + (M - r) + a(0, L + r, M) + 'H' + R;
    return p.replace(/-?\d+\.\d+/g, function (v) { return n(+v); });
  }
  function stroke(d, wide, ink) { return el('path', { d: d, fill: 'none', stroke: ink, 'stroke-width': wide, 'stroke-linejoin': 'miter', 'stroke-miterlimit': 8 }); }

  // Where the digits go so that they fill the room: [{ d, x, w, h, i, unit }], and the colon between
  // them. A one is narrower than the rest.
  function boxes(o, gap, colon) {
    var out = { list: [], colon: null }, x = 0, sum = 0, i, d = figures(o.time);
    for (i = 0; i < 4; i++) sum += d[i] === 1 ? 0.62 : 1;
    var unit = (o.w - 4 * gap - colon) / sum;
    for (i = 0; i < 4; i++) {
      var w = unit * (d[i] === 1 ? 0.62 : 1);
      out.list.push({ d: d[i], x: x, w: w, h: o.h, i: i, unit: unit });
      x += w + gap;
      if (i === 1) { out.colon = { x: x + colon / 2, w: colon }; x += colon + gap; }
    }
    return out;
  }
  function figures(time) { return [+time.charAt(0), +time.charAt(1), +time.charAt(3), +time.charAt(4)]; }
  function weightOf(b, part) { return Math.min(b.unit * part, b.h * part * 0.62); }

  var POSTER = {};

  function slabs(o, inks) {
    var gap = o.w * 0.011, b = boxes(o, gap, o.w * 0.085), s = [];
    for (var i = 0; i < b.list.length; i++) {
      var q = b.list[i], t = Math.min(q.unit * 0.43, q.h * 0.28);
      s.push(piece('d' + i, group(q.x, 0, stroke(spine(q.d, q.w, q.h, t, t * 0.5), t, inks[q.i])), q.x, q.w, q.d));
    }
    var r = b.colon.w / 2;
    s.push(piece('colon', circle(b.colon.x, o.h * 0.3, r, inks[4]) + el('path', { d: 'M' + n(b.colon.x - r) + ' ' + n(o.h * 0.7 + r) + 'v' + n(-r) + 'a' + n(r) + ' ' + n(r) + ' 0 0 1 ' + n(2 * r) + ' 0v' + n(r) + 'z', fill: inks[4] }), b.colon.x, 0));
    return { parts: s };
  }
  POSTER.block = function (o) { var k = o.ink; return slabs(o, [k.text, k.text, k.text, k.text, k.text]); };
  POSTER.blocks = function (o) { var k = o.ink; return slabs(o, [k.a, k.b, k.c, k.a, k.text]); };

  // The same path again and again, each time thinner and in the other colour: that leaves lines.
  POSTER.lines = function (o) {
    var b = boxes(o, o.w * 0.016, o.w * 0.08), s = [], colon = '', i, k;
    for (i = 0; i < b.list.length; i++) {
      var q = b.list[i], t = weightOf(q, 0.36), step = Math.max(4.4, Math.min(o.w, 1400) * 0.0078), rings = Math.max(3, Math.round(t / step / 2)), one = t / (rings * 2 + 0.45), p = spine(q.d, q.w, q.h, t, q.unit * 0.3), body = '';
      for (k = 0; k < rings; k++) body += stroke(p, t - k * 2 * one, o.ink.text) + stroke(p, t - k * 2 * one - one * 0.9, o.ink.bg);
      // The innermost line.
      body += stroke(p, one * 0.45, o.ink.text);
      s.push(piece('d' + i, group(q.x, 0, body), q.x, q.w, q.d));
    }
    for (k = 0; k < 2; k++) {
      var y = o.h * (k ? 0.68 : 0.32), r = b.colon.w / 2, rays = '';
      for (i = 0; i < 24; i++) rays += el('rect', { x: -r * 0.055, y: -r, width: r * 0.11, height: r * 0.7, transform: 'rotate(' + i * 15 + ')' });
      colon += group(b.colon.x, y, el('g', { fill: o.ink.text }, rays + el('circle', { r: r * 0.52 })));
    }
    s.push(piece('colon', colon, b.colon.x, 0));
    return { parts: s };
  };

  function mix(a, b, k) {
    var c = '#';
    for (var i = 1; i < 7; i += 2) { var x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16); c += ('0' + Math.round(x + (y - x) * k).toString(16)).slice(-2); }
    return c;
  }
  POSTER.roof = function (o) {
    var far = Math.min(o.w, o.h) * 0.2, gap = o.w * 0.022, size = o;
    var b = boxes(size, gap, o.w * 0.05), s = '', roofs = [], i, k, steps = Math.round(far / 1.5), list = [];
    for (i = 0; i < b.list.length; i++) { var q = b.list[i], t = weightOf(q, 0.3); list.push({ x: q.x, p: spine(q.d, q.w, q.h, t, q.unit * 0.34), t: t }); }
    // From far to near, all digits at once, so no shadow falls on a roof.
    for (k = steps; k >= 0; k--) {
      var at = k / steps, ink = k ? mix(o.ink.cast, o.ink.bg, Math.pow(at, 0.8)) : o.ink.a, body = '';
      for (i = 0; i < list.length; i++) {
        var one = group(list[i].x, 0, stroke(list[i].p, list[i].t, ink));
        if (k) body += one; else roofs.push(piece('d' + i, one, b.list[i].x, b.list[i].w, b.list[i].d));
      }
      body += circle(b.colon.x, size.h * 0.32, b.colon.w / 2, ink) + circle(b.colon.x, size.h * 0.68, b.colon.w / 2, ink);
      if (k) s += group(at * far, at * far, body); else roofs.push(piece('colon', body, b.colon.x, 0));
    }
    return { parts: [piece('back', s)].concat(roofs) };
  };

  // Circles and straight lines of one thickness, and nothing in them.
  POSTER.shapes = function (o) {
    var k = o.ink, b = boxes(o, o.w * 0.02, o.w * 0.06), s = [], c = b.colon.w;
    for (var i = 0; i < b.list.length; i++) {
      var q = b.list[i], t = Math.min(q.unit * 0.3, q.h * 0.2);
      s.push(piece('d' + i, group(q.x, 0, stroke(spine(q.d, q.w, q.h, t, q.unit), t, k.text)), q.x, q.w, q.d));
    }
    s.push(piece('colon', rect(b.colon.x - c / 2, o.h * 0.3 - c / 2, c, c, k.text) + rect(b.colon.x - c / 2, o.h * 0.7 - c / 2, c, c, k.text), b.colon.x, 0));
    return { parts: s };
  };

  // Japanese lettering: each figure is a few heavy strokes. A stroke cuts a hairline into those before it.
  POSTER.joints = function (o) {
    var k = o.ink, b = boxes(o, o.w * 0.026, o.w * 0.11), s = [], c = b.colon.w / 2;
    for (var i = 0; i < b.list.length; i++) {
      var q = b.list[i], t = Math.min(q.unit * 0.36, q.h * 0.25), g = Math.max(1.2, t * 0.055), list = joints(q.d, q.w, q.h, t, g), body = '';
      for (var m = 0; m < list.length; m++) body += stroke(list[m], t + 2 * g, k.bg) + stroke(list[m], t, k.text);
      s.push(piece('d' + i, group(q.x, 0, q.d === 9 ? el('g', { transform: 'rotate(180 ' + n(q.w / 2) + ' ' + n(q.h / 2) + ')' }, body) : body), q.x, q.w, q.d));
    }
    s.push(piece('colon', circle(b.colon.x, o.h / 2, c * 0.94, k.text), b.colon.x, 0));
    return { parts: s };
  };
  function joints(d, w, h, t, g) {
    var L = t / 2, R = w - t / 2, T = t / 2, B = h - t / 2, M = h / 2, C = w / 2, r = Math.min((R - L) / 2 * 0.96, (M - T) / 2 * 0.96), e = g / 2 + 0.3;
    function p(x, y) { return n(x) + ' ' + n(y); }
    function a(sweep, x, y) { return 'A' + p(r, r) + ' 0 0 ' + sweep + ' ' + p(x, y); }
    // Half of a ring from y0 to y1, open to the right (-1) or to the left (1).
    function half(side, y0, y1) { var x = side < 0 ? L : R, i = side < 0 ? L + r : R - r, w1 = side < 0 ? 0 : 1; return 'M' + p(C + side * e, y0) + 'H' + n(i) + a(w1, x, y0 + r) + 'V' + n(y1 - r) + a(w1, i, y1) + 'H' + n(C + side * e); }
    if (d === 0) return [half(-1, T, B), half(1, T, B)];
    if (d === 1) return ['M' + p(0, T) + 'H' + n(R) + 'V' + n(h)];
    if (d === 2) return ['M' + p(L, Math.max(t + r * 0.5, h * 0.3)) + 'V' + n(T + r) + a(1, L + r, T) + 'H' + n(R - r) + a(1, R, T + r) + 'V' + n(M), 'M' + p(w, M) + 'H' + n(L + r) + a(0, L, M + r) + 'V' + n(B), 'M' + p(0, B) + 'H' + n(w)];
    if (d === 3) return ['M' + p(0, T) + 'H' + n(R - r) + a(1, R, T + r) + 'V' + n(M), 'M' + p(0, B) + 'H' + n(R - r) + a(0, R, B - r) + 'V' + n(M), 'M' + p(w * 0.22, M) + 'H' + n(w)];
    if (d === 4) return ['M' + p(L, 0) + 'V' + n(h * 0.66 - r) + a(0, L + r, h * 0.66) + 'H' + n(w), 'M' + p(R, 0) + 'V' + n(h)];
    if (d === 5) return ['M' + p(L, T) + 'V' + n(M), 'M' + p(0, T) + 'H' + n(w), 'M' + p(0, M) + 'H' + n(R - r) + a(1, R, M + r) + 'V' + n(B - r) + a(1, R - r, B) + 'H0'];
    if (d === 7) return ['M' + p(R, T) + 'V' + n(h * 0.42) + 'C' + p(R, h * 0.6) + ' ' + p(w * 0.42, h * 0.56) + ' ' + p(w * 0.42, h * 0.78) + 'V' + n(h), 'M' + p(0, T) + 'H' + n(w)];
    if (d === 8) return [half(-1, T, M), half(1, T, M), half(-1, M, B), half(1, M, B)];
    // Six, and nine is the same upside down.
    return ['M' + p(L, M) + 'H' + n(R - r) + a(1, R, M + r) + 'V' + n(B - r) + a(1, R - r, B) + 'H' + n(C + e), 'M' + p(w, T) + 'H' + n(L + r) + a(0, L, T + r) + 'V' + n(B - r) + a(0, L + r, B) + 'H' + n(C - e)];
  }

  var GLYPH = {
    0: '01110 10001 10001 10001 10001 10001 10001 10001 01110', 1: '00100 01100 10100 00100 00100 00100 00100 00100 11111', 2: '01110 10001 00001 00001 00110 01000 10000 10000 11111',
    3: '01110 10001 00001 00001 00110 00001 00001 10001 01110', 4: '10001 10001 10001 10001 11111 00001 00001 00001 00001', 5: '11111 10000 10000 11110 00001 00001 00001 10001 01110',
    6: '01110 10001 10000 10000 11110 10001 10001 10001 01110', 7: '11111 00001 00001 00010 00010 00100 00100 00100 00100', 8: '01110 10001 10001 10001 01110 10001 10001 10001 01110', 9: '01110 10001 10001 10001 01111 00001 00001 10001 01110'
  };
  POSTER.pixels = function (o) {
    var cols = 25, need = 9, cell = Math.min(o.w / cols, o.h / need), rows = Math.floor(o.h / cell), x, y;
    // More columns when the screen is low and wide.
    var all = Math.floor(o.w / cell + 0.01), left = Math.floor((all - cols) / 2), top = rows - need, size = o.w / all, lit = ['', '', '', ''], dim = '', out;
    function dot(cx, cy, part) { var z = size * part; return 'M' + n(cx * size + (size - z) / 2) + ' ' + n(cy * size + (size - z) / 2) + 'h' + n(z) + 'v' + n(z) + 'h' + n(-z) + 'z'; }
    function put(d, cx, cy) { var g = GLYPH[d].split(' '); for (var r = 0; r < 9; r++) for (var c = 0; c < 5; c++) if (g[r].charAt(c) === '1') lit[x] += dot(cx + c, cy + r, 0.88); }
    var at = [0, 6, 14, 20];
    for (x = 0; x < 4; x++) put(+o.time.charAt(x < 2 ? x : x + 1), left + at[x], top);
    // The small dots are there everywhere. A digit is large ones on top.
    for (y = 0; y < rows; y++) for (x = 0; x < all; x++) dim += dot(x, y, 0.12);
    out = [piece('back', el('path', { d: dim, fill: o.ink.muted, 'fill-opacity': 0.45 }))];
    for (x = 0; x < 4; x++) out.push(piece('d' + x, el('path', { d: lit[x], fill: o.ink.text }), (left + at[x]) * size, 5 * size, +o.time.charAt(x < 2 ? x : x + 1)));
    out.push(piece('colon', el('path', { d: dot(left + 12, top + 2, 0.88) + dot(left + 12, top + 6, 0.88), fill: o.ink.text }), (left + 12) * size, 0));
    return { parts: out, h: rows * size };
  };

  // ---------- type: the theme's own digits, placed by their ink ----------
  // Left, width and height of a character at 1 px, and how far its ink is from both sides at twelve
  // heights of a capital (left, right), from its pixels: some browsers answer wrongly when
  // asked (Safari says that no digit starts to the right of its origin). Old answers go when a font loads.
  var pen = null, known = {}, S = 300;
  function ink(ch, font) {
    try {
      if (!pen) { pen = document.createElement('canvas'); pen.width = pen.height = S * 2; pen = pen.getContext('2d', { willReadFrequently: true }); }
      pen.font = font.weight + ' ' + S + 'px ' + font.family;
      var wide = pen.measureText(ch).width, key = [ch, pen.font, wide].join(), x, y, l = 1e9, r = -1, top = 1e9, low = -1, from = [], to = [];
      if (known[key]) return known[key];
      pen.clearRect(0, 0, S * 2, S * 2);
      pen.fillText(ch, S / 4, S * 1.25);
      var px = pen.getImageData(0, 0, S * 2, S * 2).data;
      for (y = 0; y < S * 2; y++) for (x = 0; x < S * 2; x++) if (px[(y * S * 2 + x) * 4 + 3] > 127) { if (x < l) l = x; if (x > r) r = x; if (y < top) top = y; low = y; if (from[y] === undefined) from[y] = x; to[y] = x; }
      if (r < 0 || r - l > wide * 1.5) return { l: 0.04, w: wide / S - 0.08, up: 0.72, down: 0.01 };
      var left = [], right = [];
      for (x = 0; x < 12; x++) {
        y = Math.round(top + (low - top) * (x + 0.5) / 12);
        left.push(from[y] === undefined ? 1 : (from[y] - l) / S); right.push(to[y] === undefined ? 1 : (r - to[y]) / S);
      }
      return (known[key] = { left: left, right: right, l: (l - S / 4) / S, w: (r + 1 - l) / S, up: (S * 1.25 - top) / S, down: (low + 1 - S * 1.25) / S });
    } catch (e) { return { l: 0.04, w: 0.5, up: 0.72, down: 0.01 }; }
  }
  // The room between two digits, in ems, by eye: the more they lean or curve away from each other, the
  // closer they stand. The fonts' own spacing is no help, most give every digit the same width.
  function kern(a, b, room) {
    if (!a.right || !b.left) return room;
    var open = 0, i, count = a.right.length;
    for (i = 0; i < count; i++) open += Math.min(a.right[i], 0.14) + Math.min(b.left[i], 0.14);
    return Math.max(room * 0.85, Math.min(room * 1.3, room * 2 - open / count));
  }
  // Always the same size, the one at which four of the widest digits fill the room, and from the left edge.
  // colon: how wide its dots are, room: about how far two digits are apart, both in ems.
  function setType(o, colon, room) {
    var widest = 0, cap, x = 0, i, all = [], d = figures(o.time);
    cap = ink('1', o.font).up;
    for (i = 0; i < 10; i++) { var g = ink('' + i, o.font); widest = Math.max(widest, g.w); all.push(g); }
    var beside = room * 1.2, size = Math.min(o.w / (4 * widest + 2 * room + 2 * beside + colon), o.h / cap), out = { size: size, cap: cap * size, list: [], h: cap * size };
    for (i = 0; i < 4; i++) {
      var a = all[d[i]];
      out.list.push({ d: d[i], x: x - a.l * size, left: x, w: a.w * size, base: cap * size });
      x += a.w * size;
      if (i === 1) { x += beside * size; out.middle = { x: x + colon * size / 2, w: colon * size }; x += (colon + beside) * size; }
      else if (i < 3) x += kern(a, all[d[i + 1]], room) * size;
    }
    return out;
  }
  function lettering(o, size, body, weight) { return el('g', { 'font-family': o.font.family.replace(/"/g, "'"), 'font-weight': weight || o.font.weight, 'font-size': size, 'letter-spacing': 0 }, body); }
  // under and over: what a theme draws behind and in front of each digit.
  function digits(o, set, under, over) {
    var s = [];
    for (var i = 0; i < 4; i++) {
      var q = set.list[i];
      s.push(piece('d' + i, (under ? under[i] : '') + lettering(o, set.size, el('text', { x: q.x, y: q.base, fill: o.ink.text }, q.d)) + (over ? over[i] : ''), q.left, q.w, q.d));
    }
    return s;
  }
  function dots(set, fill, part) {
    var r = set.middle.w * (part || 0.5);
    return piece('colon', circle(set.middle.x, set.cap * 0.3, r, fill) + circle(set.middle.x, set.cap - r, r, fill), set.middle.x, 0);
  }

  POSTER.type = function (o) {
    var set = setType(o, 0.17, 0.082);
    return { parts: digits(o, set).concat(dots(set, o.ink.text)), h: set.h };
  };

  POSTER.plain = function (o) {
    var set = setType(o, 0.13, 0.082);
    return { parts: digits(o, set).concat(dots(set, o.ink.text)), h: set.h };
  };

  POSTER.guides = function (o) {
    var set = setType(o, 0.13, 0.1), k = o.ink, s = '', b = o.bleed, cap = set.cap, hair = Math.max(1, o.w / 1100), dash = n(hair * 4) + ' ' + n(hair * 4), i, under = [], over = [];
    var levels = [0, cap / 2, cap];
    for (i = 0; i < levels.length; i++) s += line(-b, levels[i], o.w + b, levels[i], k.text, hair, dash);
    for (i = 0; i < set.list.length; i++) {
      var q = set.list[i], x = q.left + q.w / 2, top = q.base - cap, out = Math.min(cap * 0.2, o.below), r = q.w * 0.2, lines, pins;
      // The round parts of a digit, as the circles they are drawn from.
      if (q.d === 0 || q.d === 8 || q.d === 6 || q.d === 9) {
        var low = q.d === 6 || q.d === 8, y = q.d === 0 ? top + cap / 2 : low ? q.base - cap * 0.29 : top + cap * 0.31;
        lines = el('circle', { cx: x, cy: y, r: q.w * 0.5, fill: 'none', stroke: k.b, 'stroke-width': hair, 'stroke-dasharray': dash }) + el('circle', { cx: x, cy: y, r: r, fill: k.b, 'fill-opacity': 0.35 });
        pins = line(x, y, x, q.base + out, k.b, hair * 1.4) + circle(x, y, hair * 3.4, k.b) + circle(x, q.base + out, hair * 3.4, k.b);
      } else {
        lines = line(q.left, top - out * 0.6, q.left, q.base + out * 0.6, k.b, hair, dash) + line(q.left + q.w, top - out * 0.6, q.left + q.w, q.base + out * 0.6, k.b, hair, dash);
        pins = circle(q.left, top, hair * 3.4, k.b) + circle(q.left + q.w, q.base, hair * 3.4, k.b);
      }
      under.push(lines); over.push(pins);
    }
    return { parts: [piece('back', s)].concat(digits(o, set, under, over), dots(set, k.text)), h: set.h };
  };

  POSTER.dial = function (o) {
    // From the top: the time, the scale, its numbers. The numbers stand on the bottom line.
    var size = Math.max(11, Math.min(o.h * 0.045, o.w * 0.026)), room = Math.min(o.h * 0.16, o.w * 0.1), k = o.ink;
    var set = setType({ time: o.time, w: o.w, h: o.h - room * 1.5 - size * 1.7, font: o.font }, 0.13, 0.1), s = '';
    var low = o.h - size * 1.45, every = o.w < 700 ? 2 : 4, count = 24 * every, i, fine = Math.max(1, o.w / 900);
    for (i = 0; i <= count; i++) {
      var x = i / count * o.w, hour = i % every === 0, main = i % (6 * every) === 0;
      s += line(x, low, x, low - room * (main ? 1 : hour ? 0.66 : 0.34), k.text, hour ? fine * 1.4 : fine * 0.8);
      if (i % ((o.w < 700 ? 6 : 2) * every) === 0) s += el('text', { x: x, y: o.h, 'font-size': size, fill: k.muted, 'text-anchor': i === 0 ? 'start' : i === count ? 'end' : 'middle' }, i / every);
    }
    var at = (+o.time.slice(0, 2) + o.time.slice(3) / 60) / 24 * o.w, dot = Math.min(fine * 8, room * 0.12);
    var needle = rect(at - fine * 2, low - room * 1.25, fine * 4, room * 1.25, k.b) + circle(at, low - room * 1.25, dot, k.b);
    return { parts: [piece('back', s)].concat(digits(o, set), dots(set, k.text, 0.45), piece('needle', needle, at, 0)), h: o.h };
  };

  window.AhoyPoster = function (kind, o) { return (POSTER[kind] || POSTER.type)(o); };
  window.AhoyPoster.kinds = POSTER;
  window.AhoyPoster.ink = ink;
})();
