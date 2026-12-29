/* The time in Simple view, drawn as a poster. Every theme names one of these in its look (poster):

     type    big type from edge to edge, the colon in the accent colour
     block   heavy slabs with slits for counters            blocks  the same, one ink per digit
     lines   digits made of parallel lines
     roof    digits as rooftops, with a long shadow
     guides  type with its construction lines and pins
     shapes  digits whose counters are filled with circles, squares and arches
     sun     the weather on a red sun, in place of the colon
     route   subway bullets on a line, coloured like the real lines
     pixels  a dot matrix
     dial    type over a radio scale, the needle at the time of day

   AhoyPoster(kind, o) returns { svg, sun }. sun: the weather icon is already in the drawing.
     o  { time: 'hh:mm', w, h, bleed, below, stacked, ink: { text, muted, bg, accent, a, b, c, cast }, font: { family, weight }, icon }
   w and h are the room there is, bleed how far the page goes on at both sides, below how far fine
   lines may go on at the bottom. stacked: hours above
   minutes, for upright screens. Plain ES5. */
(function () {
  function n(v) { return Math.round(v * 10) / 10; }
  function el(name, a, body) { var s = '<' + name; for (var k in a) if (a[k] !== undefined) s += ' ' + k + '="' + (typeof a[k] === 'number' ? n(a[k]) : a[k]) + '"'; return s + (body === undefined ? '/>' : '>' + body + '</' + name + '>'); }
  function group(x, y, body) { return el('g', { transform: 'translate(' + n(x) + ' ' + n(y) + ')' }, body); }
  function circle(x, y, r, fill) { return el('circle', { cx: x, cy: y, r: r, fill: fill }); }
  function rect(x, y, w, h, fill) { return el('rect', { x: x, y: y, width: w, height: h, fill: fill }); }
  function line(x1, y1, x2, y2, stroke, wide, dash) { return el('line', { x1: x1, y1: y1, x2: x2, y2: y2, stroke: stroke, 'stroke-width': wide || 1, 'stroke-dasharray': dash }); }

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

  // Where the digits go so that they fill the room: [{ d, x, y, w, h }], and the colon between them.
  // A one is narrower than the rest.
  function boxes(o, gap, colon) {
    var d = [+o.time.charAt(0), +o.time.charAt(1), +o.time.charAt(3), +o.time.charAt(4)], rows = o.stacked ? [[0, 1], [2, 3]] : [[0, 1, 2, 3]], out = { list: [], colon: null };
    var h = o.stacked ? (o.h - gap) / 2 : o.h;
    for (var r = 0; r < rows.length; r++) {
      var sum = 0, i, x = 0, room = o.w - gap * (rows[r].length - 1) - (o.stacked ? 0 : colon + gap);
      for (i = 0; i < rows[r].length; i++) sum += d[rows[r][i]] === 1 ? 0.62 : 1;
      for (i = 0; i < rows[r].length; i++) {
        var w = room / sum * (d[rows[r][i]] === 1 ? 0.62 : 1);
        out.list.push({ d: d[rows[r][i]], x: x, y: r * (h + gap), w: w, h: h, i: rows[r][i], unit: room / sum });
        x += w + gap;
        if (!o.stacked && i === 1) { out.colon = { x: x + colon / 2, w: colon }; x += colon + gap; }
      }
    }
    return out;
  }
  function weightOf(b, part) { return Math.min(b.unit * part, b.h * part * 0.62); }

  var POSTER = {};

  function slabs(o, inks) {
    var gap = o.w * 0.011, b = boxes(o, gap, o.w * 0.085), s = '';
    for (var i = 0; i < b.list.length; i++) {
      var q = b.list[i], t = Math.min(q.unit * 0.43, q.h * 0.28);
      s += group(q.x, q.y, stroke(spine(q.d, q.w, q.h, t, t * 0.5), t, inks[q.i]));
    }
    if (b.colon) {
      var r = b.colon.w / 2;
      s += circle(b.colon.x, o.h * 0.3, r, inks[4]) + el('path', { d: 'M' + n(b.colon.x - r) + ' ' + n(o.h * 0.7 + r) + 'v' + n(-r) + 'a' + n(r) + ' ' + n(r) + ' 0 0 1 ' + n(2 * r) + ' 0v' + n(r) + 'z', fill: inks[5] });
    }
    return { svg: s };
  }
  POSTER.block = function (o) { var k = o.ink; return slabs(o, [k.text, k.text, o.stacked ? k.c : k.text, o.stacked ? k.c : k.text, k.c, k.b]); };
  POSTER.blocks = function (o) { var k = o.ink; return slabs(o, [k.c, k.a, k.b, k.c, k.a, k.b]); };

  // The same path again and again, each time thinner and in the other colour: that leaves lines.
  POSTER.lines = function (o) {
    var b = boxes(o, o.w * 0.016, o.w * 0.08), s = '', i, k;
    for (i = 0; i < b.list.length; i++) {
      var q = b.list[i], t = weightOf(q, 0.36), step = Math.max(4.4, Math.min(o.w, 1400) * 0.0078), rings = Math.max(3, Math.round(t / step / 2)), one = t / (rings * 2 + 0.45), p = spine(q.d, q.w, q.h, t, q.unit * 0.3), body = '';
      for (k = 0; k < rings; k++) body += stroke(p, t - k * 2 * one, o.ink.text) + stroke(p, t - k * 2 * one - one * 0.9, o.ink.bg);
      // The innermost line.
      body += stroke(p, one * 0.45, o.ink.text);
      s += group(q.x, q.y, body);
    }
    if (b.colon) for (k = 0; k < 2; k++) {
      var y = o.h * (k ? 0.68 : 0.32), r = b.colon.w / 2, rays = '';
      for (i = 0; i < 24; i++) rays += el('rect', { x: -r * 0.055, y: -r, width: r * 0.11, height: r * 0.7, transform: 'rotate(' + i * 15 + ')' });
      s += group(b.colon.x, y, el('g', { fill: o.ink.c }, rays + el('circle', { r: r * 0.52 })));
    }
    return { svg: s };
  };

  function mix(a, b, k) {
    var c = '#';
    for (var i = 1; i < 7; i += 2) { var x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16); c += ('0' + Math.round(x + (y - x) * k).toString(16)).slice(-2); }
    return c;
  }
  POSTER.roof = function (o) {
    var far = Math.min(o.w, o.h) * (o.stacked ? 0.16 : 0.24), gap = o.w * 0.022, size = { time: o.time, w: o.w - far * 0.35, h: o.h - far * 0.6, stacked: o.stacked };
    var b = boxes(size, o.stacked ? gap * 2.4 : gap, o.w * 0.05), s = '', i, k, steps = Math.round(far / 1.5), list = [];
    for (i = 0; i < b.list.length; i++) { var q = b.list[i], t = weightOf(q, 0.3); list.push({ y: q.y, x: q.x, p: spine(q.d, q.w, q.h, t, q.unit * 0.34), t: t }); }
    // From far to near, all digits at once, so no shadow falls on a roof.
    for (k = steps; k >= 0; k--) {
      var at = k / steps, ink = k ? mix(o.ink.cast, o.ink.bg, Math.pow(at, 0.8)) : o.ink.a, body = '';
      for (i = 0; i < list.length; i++) body += group(list[i].x, list[i].y, stroke(list[i].p, list[i].t, ink));
      if (b.colon) body += circle(b.colon.x, size.h * 0.32, b.colon.w / 2, k ? ink : o.ink.c) + circle(b.colon.x, size.h * 0.68, b.colon.w / 2, k ? ink : o.ink.c);
      s += group(at * far, at * far, body);
    }
    return { svg: s };
  };

  function oval(x, w, y0, y1, ink) { var r = Math.min(w / 2, (y1 - y0) / 2); return el('rect', { x: x, y: y0, width: w, height: y1 - y0, rx: r, ry: r, fill: ink }); }
  POSTER.shapes = function (o) {
    var k = o.ink, b = boxes(o, o.w * 0.014, o.w * 0.095), s = '', fills = [k.b, k.c, k.sun, k.b];
    for (var i = 0; i < b.list.length; i++) {
      var q = b.list[i], t = Math.min(q.unit * 0.29, q.h * 0.2), r = q.unit, p = spine(q.d, q.w, q.h, t, r), f = fills[q.i], under = '';
      var m = q.h / 2, x0 = t * 0.5, w = q.w - t, mid = q.w / 2;
      
      if (q.d === 0) under = oval(x0, w, t / 2, q.h - t / 2, f);
      if (q.d === 6 || q.d === 8) under += oval(x0, w, m, q.h - t / 2, f);
      if (q.d === 9 || q.d === 8) under += oval(x0, w, t / 2, m, q.d === 8 ? fills[(q.i + 1) % 4] : f);
      if (q.d === 4) under = rect(t, 0, q.w - 2 * t, q.h * 0.64, f);
      // The open ones get a disc where the page shows through.
      var disc = Math.min(w - t, m - 1.5 * t) / 2 * 0.92;
      if (q.d === 2 || q.d === 3) under = circle(mid, m / 2 + t * 0.25, disc, f);
      if (q.d === 5) under = circle(mid, m * 1.5 - t * 0.25, disc, f);
      if (q.d === 7) under = circle(q.w * 0.3, q.h - q.w * 0.18, q.w * 0.18, f);
      if (q.d === 1) under = rect(0, q.h - (q.w - t) , q.w - t, q.w - t, f);
      s += group(q.x, q.y, under + stroke(p, t, k.text));
    }
    if (b.colon) { var c = b.colon.w; s += circle(b.colon.x, o.h * 0.3, c / 2, k.c) + rect(b.colon.x - c / 2, o.h * 0.7 - c / 2, c, c, k.b); }
    return { svg: s };
  };

  var GLYPH = {
    0: '01110 10001 10001 10001 10001 10001 10001 10001 01110', 1: '00100 01100 10100 00100 00100 00100 00100 00100 11111', 2: '01110 10001 00001 00001 00110 01000 10000 10000 11111',
    3: '01110 10001 00001 00001 00110 00001 00001 10001 01110', 4: '10001 10001 10001 10001 11111 00001 00001 00001 00001', 5: '11111 10000 10000 11110 00001 00001 00001 10001 01110',
    6: '01110 10001 10000 10000 11110 10001 10001 10001 01110', 7: '11111 00001 00001 00010 00010 00100 00100 00100 00100', 8: '01110 10001 10001 10001 01110 10001 10001 10001 01110', 9: '01110 10001 10001 10001 01111 00001 00001 10001 01110'
  };
  POSTER.pixels = function (o) {
    var cols = o.stacked ? 11 : 25, need = o.stacked ? 19 : 9, cell = Math.min(o.w / cols, o.h / need), rows = Math.floor(o.h / cell), on = {}, x, y;
    // More columns when the screen is low and wide.
    var all = Math.floor(o.w / cell + 0.01), left = Math.floor((all - cols) / 2), top = Math.floor((rows - need) / 2), size = o.w / all;
    function put(d, cx, cy) { var g = GLYPH[d].split(' '); for (var r = 0; r < 9; r++) for (var c = 0; c < 5; c++) if (g[r].charAt(c) === '1') on[(cx + c) + ',' + (cy + r)] = 1; }
    var at = o.stacked ? [[0, 0], [6, 0], [0, 10], [6, 10]] : [[0, 0], [6, 0], [14, 0], [20, 0]];
    for (x = 0; x < 4; x++) put(+o.time.charAt(x < 2 ? x : x + 1), left + at[x][0], top + at[x][1]);
    if (!o.stacked) on[(left + 12) + ',' + (top + 2)] = on[(left + 12) + ',' + (top + 6)] = 2;
    var dim = '', lit = '', dots = '';
    for (y = 0; y < rows; y++) for (x = 0; x < all; x++) {
      var v = on[x + ',' + y], z = v ? size * 0.88 : size * 0.12, px = n(x * size + (size - z) / 2), py = n(y * size + (size - z) / 2), one = 'M' + px + ' ' + py + 'h' + n(z) + 'v' + n(z) + 'h' + n(-z) + 'z';
      if (v === 2) dots += one; else if (v) lit += one; else dim += one;
    }
    return { svg: el('path', { d: dim, fill: o.ink.muted, 'fill-opacity': 0.45 }) + el('path', { d: lit, fill: o.ink.text }) + (dots ? el('path', { d: dots, fill: o.ink.b }) : ''), h: rows * size };
  };

  // ---------- type: the theme's own digits, placed by their ink ----------
  var pen = null;
  function ink(ch, font) {
    // Left, right and height of a digit at 1 px. Old browsers don't say: there it is about right.
    try {
      pen = pen || document.createElement('canvas').getContext('2d');
      pen.font = font.weight + ' 200px ' + font.family;
      var m = pen.measureText(ch);
      if (m.actualBoundingBoxAscent !== undefined) return { l: -m.actualBoundingBoxLeft / 200, w: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 200, up: m.actualBoundingBoxAscent / 200, down: m.actualBoundingBoxDescent / 200 };
      return { l: 0.04, w: m.width / 200 - 0.08, up: 0.72, down: 0.01 };
    } catch (e) { return { l: 0.04, w: 0.5, up: 0.72, down: 0.01 }; }
  }
  // Always the same size, and always from edge to edge: what narrow digits leave is shared by the gaps.
  // middle: the room for what stands between hours and minutes, in ems.
  function setType(o, middle, tight) {
    var widest = 0, cap = 0, i, r, all = [], G = tight === undefined ? 0.05 : tight;
    for (i = 0; i < 10; i++) { var g = ink('' + i, o.font); widest = Math.max(widest, g.w); cap = Math.max(cap, g.up); all.push(g); }
    var d = [+o.time.charAt(0), +o.time.charAt(1), +o.time.charAt(3), +o.time.charAt(4)], rows = o.stacked ? [[0, 1], [2, 3]] : [[0, 1, 2, 3]];
    var ems = o.stacked ? 2 * widest + G : 4 * widest + 4 * G + middle, between = 0.1, tall = o.stacked ? 2 * cap + between : cap;
    var size = Math.min(o.w / ems, o.h / tall), out = { size: size, cap: cap * size, list: [], middle: null, h: tall * size };
    for (r = 0; r < rows.length; r++) {
      var used = 0, x = 0, count = o.stacked ? 1 : 4, wide = Math.min(o.w, ems * size);
      for (i = 0; i < rows[r].length; i++) used += all[d[rows[r][i]]].w * size;
      var gap = (wide - used - (o.stacked ? 0 : middle * size)) / count; if (o.stacked) gap = Math.min(gap, size * 0.17);
      var base = cap * size + r * (cap + between) * size;
      for (i = 0; i < rows[r].length; i++) {
        var a = all[d[rows[r][i]]];
        out.list.push({ d: d[rows[r][i]], x: x - a.l * size, left: x, w: a.w * size, base: base, i: rows[r][i] });
        x += a.w * size + gap;
        if (!o.stacked && i === 1) { out.middle = { x: x + middle * size / 2, w: middle * size }; x += middle * size + gap; }
      }
    }
    return out;
  }
  function digits(o, set, inkOf) {
    var s = '';
    for (var i = 0; i < set.list.length; i++) s += el('text', { x: set.list[i].x, y: set.list[i].base, fill: inkOf(set.list[i].i) }, set.list[i].d);
    return el('g', { 'font-family': o.font.family.replace(/"/g, "'"), 'font-weight': o.font.weight, 'font-size': set.size, 'letter-spacing': 0 }, s);
  }
  function dots(set, inkA, inkB, part) {
    if (!set.middle) return '';
    var r = set.middle.w * (part || 0.5);
    return circle(set.middle.x, set.cap * 0.3, r, inkA) + circle(set.middle.x, set.cap - r, r, inkB || inkA);
  }

  POSTER.type = function (o) {
    var set = setType(o, 0.17, 0.035);
    return { svg: digits(o, set, function (i) { return o.stacked && i > 1 ? o.ink.accent : o.ink.text; }) + dots(set, o.ink.accent), h: set.h };
  };

  POSTER.guides = function (o) {
    var set = setType(o, 0.13), k = o.ink, s = '', b = o.bleed, cap = set.cap, hair = Math.max(1, o.w / 1100), dash = n(hair * 4) + ' ' + n(hair * 4), i, pins = '';
    var levels = o.stacked ? [0, cap, set.h - cap, set.h] : [0, cap / 2, cap];
    for (i = 0; i < levels.length; i++) s += line(-b, levels[i], o.w + b, levels[i], k.text, hair, dash);
    for (i = 0; i < set.list.length; i++) {
      var q = set.list[i], x = q.left + q.w / 2, top = q.base - cap, out = Math.min(cap * 0.2, o.below), r = q.w * 0.2;
      // The round parts of a digit, as the circles they are drawn from.
      if (q.d === 0 || q.d === 8 || q.d === 6 || q.d === 9) {
        var low = q.d === 6 || q.d === 8, y = q.d === 0 ? top + cap / 2 : low ? q.base - cap * 0.29 : top + cap * 0.31;
        s += el('circle', { cx: x, cy: y, r: q.w * 0.5, fill: 'none', stroke: k.b, 'stroke-width': hair, 'stroke-dasharray': dash }) + el('circle', { cx: x, cy: y, r: r, fill: k.b, 'fill-opacity': 0.35 });
        pins += line(x, y, x, q.base + out, k.b, hair * 1.4) + circle(x, y, hair * 3.4, k.b) + circle(x, q.base + out, hair * 3.4, k.b);
      } else {
        s += line(q.left, top - out * 0.6, q.left, q.base + out * 0.6, k.b, hair, dash) + line(q.left + q.w, top - out * 0.6, q.left + q.w, q.base + out * 0.6, k.b, hair, dash);
        pins += circle(q.left, top, hair * 3.4, k.b) + circle(q.left + q.w, q.base, hair * 3.4, k.b);
      }
    }
    return { svg: s + digits(o, set, function () { return k.text; }) + dots(set, k.b) + pins, h: set.h };
  };

  POSTER.sun = function (o) {
    var set = setType(o, o.stacked ? 0 : 0.5, 0.03), k = o.ink, s = digits(o, set, function () { return k.text; });
    if (!set.middle) return { svg: s, h: set.h };
    return { svg: s + sunAt(o, set.middle.x, set.cap * 0.5, set.middle.w * 0.56), h: set.h, sun: true };
  };
  function sunAt(o, x, y, r) {
    if (!o.icon) return circle(x, y, r, o.ink.b);
    return el('g', { transform: 'translate(' + n(x - r) + ' ' + n(y - r) + ')' }, o.icon.replace('<svg', '<svg width="' + n(2 * r) + '" height="' + n(2 * r) + '"'));
  }

  // The lines that carry each number in New York. 0, 8 and 9 are free (or retired).
  var LINE = ['#0039A6', '#EE352E', '#EE352E', '#EE352E', '#00933C', '#00933C', '#00933C', '#B933AD', '#FF6319', '#FCCC0A'];
  POSTER.route = function (o) {
    var gap = o.w * 0.022, wide = o.stacked ? Math.min((o.w - gap) / 2, (o.h - gap) / 2) : Math.min((o.w - 4 * gap) / 4.12, o.h), r = wide / 2, d = [0, 1, 3, 4], s, marks = '', k = o.ink, i, thick = r * 0.2;
    var span = o.stacked ? 2 * wide + gap : 4 * wide + 4 * gap + wide * 0.12, x0 = (o.w - span) / 2, tall = o.stacked ? 2 * wide + gap : wide, f = null;
    for (i = 0; i < 4; i++) {
      var v = o.time.charAt(d[i]), g = ink(v, o.font), x = o.stacked ? x0 + r + (i % 2) * (wide + gap) : x0 + r + i * (wide + gap) + (i > 1 ? gap + wide * 0.12 : 0), y = o.stacked && i > 1 ? wide * 1.5 + gap : r;
      f = f || wide * 0.74;
      marks += circle(x, y, r, LINE[+v]) + el('text', { x: x - (g.l + g.w / 2) * f, y: y + (g.up - g.down) / 2 * f, fill: v === '9' ? '#111111' : '#FFFFFF' }, v);
    }
    if (o.stacked) {
      var e = o.w + o.bleed * 0.5, y2 = wide * 1.5 + gap, q = (y2 - r) / 2;
      s = el('path', { d: 'M' + n(-o.bleed) + ' ' + n(r) + 'H' + n(e - q) + 'M' + n(-o.bleed) + ' ' + n(y2) + 'H' + n(o.w + o.bleed), fill: 'none', stroke: k.text, 'stroke-width': thick });
    } else {
      s = line(-o.bleed, r, o.w + o.bleed, r, k.text, thick);
      var cx = x0 + 2 * wide + 1.5 * gap + (gap + wide * 0.12) / 2;
      marks += circle(cx, r - thick * 1.5, thick * 0.5, k.text) + circle(cx, r + thick * 1.5, thick * 0.5, k.text);
    }
    return { svg: s + el('g', { 'font-family': o.font.family.replace(/"/g, "'"), 'font-weight': 700, 'font-size': f, 'letter-spacing': 0 }, marks), h: tall };
  };

  POSTER.dial = function (o) {
    var room = Math.min(o.h * (o.stacked ? 0.17 : 0.22), o.w * 0.16), set = setType({ time: o.time, w: o.w, h: o.h - room * 1.25, stacked: o.stacked, font: o.font }, 0.13), k = o.ink, s = digits(o, set, function () { return k.text; }) + dots(set, k.text, k.text, 0.45);
    var top = o.h - room, every = o.w < 700 ? 2 : 4, count = 24 * every, i, fine = Math.max(1, o.w / 900), size = Math.max(11, room * 0.16);
    for (i = 0; i <= count; i++) {
      var x = i / count * o.w, hour = i % every === 0, main = i % (6 * every) === 0;
      s += line(x, top + room * 0.62, x, top + room * (main ? 0.14 : hour ? 0.3 : 0.46), k.text, hour ? fine * 1.4 : fine * 0.8);
      if (i % ((o.w < 700 ? 6 : 2) * every) === 0) s += el('text', { x: x, y: top + room * 0.62 + size * 1.5, 'font-size': size, fill: k.muted, 'text-anchor': i === 0 ? 'start' : i === count ? 'end' : 'middle' }, i / every);
    }
    var at = (+o.time.slice(0, 2) + o.time.slice(3) / 60) / 24 * o.w;
    s += rect(at - fine * 2, top, fine * 4, room * 0.74, k.b) + circle(at, top, Math.min(fine * 8, room * 0.12), k.b);
    return { svg: s, h: o.h };
  };

  window.AhoyPoster = function (kind, o) { return (POSTER[kind] || POSTER.type)(o); };
  window.AhoyPoster.kinds = POSTER;
})();
