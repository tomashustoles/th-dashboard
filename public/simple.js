/* Simple view: the first two cards of the dashboard, without anything that can wait. The greeting is
   down to the day and the time, drawn as a poster, and the weather to its picture, the temperature and
   a few words. Both fill the screen, side by side, or below each other on upright screens. The two
   prices are small in the bottom corners.

   It is a layer next to the dashboard (#simple). The dashboard stays loaded underneath, hidden by
   style.css, so the full view comes back as it was. app.js decides when it is on and what it says:

     AhoySimple.draw(el, {
       time             hh:mm
       say              the lines of text above it
       look             the tokens of the theme, from theme.js
       weather          { icon: <svg>, temp, text } or null
       note             a line next to the prices, or ''
       prices           [{ label, price, change }], or [] for none
       theme            the id of the theme. With another look and the same id, only light and dark changed
       way              1 for the next theme, -1 for the one before, else 0
       move             'enter' when Simple view opens, 'none' to put everything there at once
     })

   What moves: a digit that changes fades out upwards while the new one rises, and the others glide to
   their new places. In a price or the temperature that is only the figures that differ. Another theme
   comes in through the old one, which keeps its colours until it is gone (Theme.freeze). Everything is
   opacity and transform, once, and only then: between two changes the page does nothing.
   Nothing moves with "reduce motion", in a hidden tab, or while the window is resized.

   The posters are in posters.js. Everything is sized here, because old browsers can't size type by
   the screen. Plain ES5. */
(function () {
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // Copies of one icon on the page must not share the ids of their gradients.
  var copies = 0;
  function ownIds(svg) { var own = 'simple-' + (++copies) + '-'; return svg.replace(/ id="/g, ' id="' + own).replace(/url\(#/g, 'url(#' + own); }

  // ---------- movement ----------
  var OUT = 260, IN = 620, WAIT = 150, TURN = 700, MELT = 600;
  var EASE = 'cubic-bezier(.22,.7,.25,1)', probe = document.documentElement.style;
  var able = 'transition' in probe || 'webkitTransition' in probe, prefix = 'transition' in probe ? '' : '-webkit-', shape = 'transform' in probe ? 'transform' : '-webkit-transform';
  var queue = [], serial = 0;
  function calm() {
    return !able || document.hidden || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function set(el, at) {
    if (at.o !== undefined) el.style.opacity = at.o;
    if (at.t !== undefined) el.style[shape === 'transform' ? 'transform' : 'webkitTransform'] = at.t;
  }
  function timing(el, v) { el.style[prefix ? 'webkitTransition' : 'transition'] = v; }
  // m: { from, to: { o, t }, ms, wait, then }. Without from it starts where it is now. All of one
  // drawing start together, in run(), so the page is measured once.
  function go(el, m) { m.el = el; queue.push(m); }
  function start(m) {
    var el = m.el, id = el.ahoyMove = ++serial, how = m.ms + 'ms ' + (m.ease || EASE) + ' ' + (m.wait || 0) + 'ms';
    timing(el, prefix + 'opacity ' + how + ',' + shape + ' ' + how);
    set(el, m.to);
    setTimeout(function () {
      if (el.ahoyMove === id && !m.stay) { timing(el, ''); set(el, { o: '', t: '' }); }
      if (m.then) m.then();
    }, m.ms + (m.wait || 0) + 60);
  }
  function run(el) {
    var list = queue, i;
    queue = [];
    if (!list.length) return;
    for (i = 0; i < list.length; i++) if (list[i].from) { timing(list[i].el, 'none'); set(list[i].el, list[i].from); }
    el.getBoundingClientRect();
    for (i = 0; i < list.length; i++) start(list[i]);
  }
  function remove(node) { return function () { if (node.parentNode) node.parentNode.removeChild(node); }; }
  // The same thing at another place or size.
  function box(el) { return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }; }
  function glide(el, was, middle) {
    var is = box(el), k = was.h && is.h ? was.h / is.h : 1, x = was.x - is.x, y = was.y - is.y;
    if (middle) { x += (was.w - is.w) / 2; y += (was.h - is.h) / 2; }   // the picture turns on its middle
    if (Math.abs(x) + Math.abs(y) < 1.5 && Math.abs(k - 1) < 0.01) return;
    go(el, { from: { t: 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')' }, to: { t: 'translate(0,0) scale(1)' }, ms: IN });
  }
  function swap(old, now, by, wait, small) {
    var size = small ? ' scale(.94)' : '', still = small ? ' scale(1)' : '';
    if (old) go(old, { from: { o: 1, t: 'translateY(0)' + still }, to: { o: 0, t: 'translateY(-' + by + ')' + size }, ms: OUT, wait: wait, stay: true });
    if (now) go(now, { from: { o: 0, t: 'translateY(' + by + ')' + size }, to: { o: 1, t: 'translateY(0)' + still }, ms: IN, wait: wait + (old ? WAIT : 0) });
  }

  // ---------- one line of figures: only those that differ move ----------
  function figures(a, b) {
    var x = a.textContent, y = b.textContent, from = 0, to = 0;
    if (x === y) { a.style.visibility = 'hidden'; return; }
    if (x.length === y.length) {
      while (x.charAt(from) === y.charAt(from)) from++;
      while (x.charAt(x.length - 1 - to) === y.charAt(y.length - 1 - to)) to++;
    }
    function mark(el, s) {
      var end = s.length - to;
      el.innerHTML = '<span class="s-same">' + esc(s.slice(0, from)) + '</span><span class="s-diff">' + esc(s.slice(from, end)) + '</span><span class="s-same">' + esc(s.slice(end)) + '</span>';
      return el.childNodes[1];
    }
    swap(mark(a, x), mark(b, y), '.22em', 0);
  }
  function change(old, f) {
    var a = old.node, b = f.node, raw = f.raw, i;
    a.className += ' s-old';
    a.setAttribute('aria-hidden', 'true');
    setTimeout(remove(a), OUT + 80);
    if (f.kind === 'whole' || f.kind === 'picture' || a.children.length !== b.children.length && f.kind === 'price') return swap(a, b, f.kind === 'picture' ? '0px' : '.18em', 0, f.kind === 'picture');
    if (f.kind === 'price') for (i = 0; i < b.children.length; i++) figures(a.children[i], b.children[i]);
    else figures(a, b);
    // Back to plain text, unless it has changed again.
    setTimeout(function () { if (f.node === b && f.raw === raw) b.innerHTML = f.html; }, IN + WAIT + 90);
  }

  // ---------- the time ----------
  function paint(art, p, look, w, h, move) {
    var key = [w, h].join(), old = art.ahoy, i, all = '';
    if (!old || old.key !== key || old.look !== look || old.parts.length !== p.parts.length) {
      for (i = 0; i < p.parts.length; i++) all += '<div class="s-piece">' + svg(p.parts[i]) + '</div>';
      art.innerHTML = all;
      art.ahoy = { key: key, look: look, parts: p.parts, nodes: [].slice.call(art.childNodes) };
      return;
    }
    function svg(part) { return '<svg width="' + w + '" height="' + h + '">' + part.svg + '</svg>'; }
    var turn = 0;
    for (i = p.parts.length - 1; i >= 0; i--) {
      var a = old.parts[i], b = p.parts[i], node = old.nodes[i], ghost = null;
      if (a.svg === b.svg) continue;
      if (move && (b.x === undefined || a.was !== b.was)) { ghost = node.cloneNode(true); timing(ghost, ''); set(ghost, { o: '', t: '' }); }
      node.innerHTML = svg(b);
      if (!move) continue;
      if (ghost && b.x === undefined) {
        // What is behind the digits: the new one comes over the old one, so what they share stays.
        art.insertBefore(ghost, node);
        go(node, { from: { o: 0 }, to: { o: 1 }, ms: IN * 0.7, ease: 'ease' });
        go(ghost, { from: { o: 1 }, to: { o: 0 }, ms: OUT, wait: IN * 0.7, ease: 'ease', stay: true, then: remove(ghost) });
      } else if (ghost) {
        art.insertBefore(ghost, node.nextSibling);
        swap(ghost, node, Math.round(h * 0.045) + 'px', turn++ * 70);
        setTimeout(remove(ghost), OUT + turn * 70 + 80);
      } else {
        var k = b.w ? a.w / b.w : 1;
        go(node, { from: { t: 'translateX(' + (a.x - b.x * k) + 'px) scaleX(' + k + ')' }, to: { t: 'translateX(0) scaleX(1)' }, ms: IN + WAIT });
      }
    }
    old.parts = p.parts;
  }

  // ---------- the date on route bullets ----------
  // The first letter of the day and the number of the month, in the colours of the real lines:
  // M and F orange, T turquoise, W yellow, S grey; 1 to 3 red, 4 to 6 green, 7 purple.
  var DAY = { M: '#FF6319', T: '#00838F', W: '#FCCC0A', F: '#FF6319', S: '#808183' };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MONTH = ['#EE352E', '#EE352E', '#EE352E', '#00933C', '#00933C', '#00933C', '#B933AD', '#0039A6', '#0039A6', '#996633', '#996633', '#0039A6'];
  function mark(text, fill, font) {
    var a = window.AhoyPoster.ink('H', font), size = text.length > 1 ? 58 : 72;
    return '<span class="s-mark" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="' + fill + '"/><text x="50" y="' + (50 + a.up * size / 2) + '" font-size="' + size + '" text-anchor="middle" letter-spacing="' + (text.length > 1 ? -3 : 0) + '" fill="' + (fill === DAY.W ? '#111111' : '#FFFFFF') + '">' + text + '</text></svg></span>';
  }
  function marked(html, font) {
    html = html.replace(/(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day/, function (d) { return mark(d.charAt(0), DAY[d.charAt(0)], font) + d; });
    for (var i = 0; i < 12; i++) if (html.indexOf(MONTHS[i] + ' ') >= 0) return html.replace(MONTHS[i], mark('' + (i + 1), MONTH[i], font) + MONTHS[i]);
    return html;
  }

  // ---------- the picture ----------
  // Where the drawing itself is, without its guides and shadows: that is what lines up with the rest.
  function drawn(svg) {
    var list = svg.querySelectorAll('path, circle, rect'), root, b = null;
    try {
      root = svg.getScreenCTM().inverse();
      for (var i = 0; i < list.length; i++) {
        var e = list[i], c = ' ' + e.getAttribute('class') + ' ' + e.parentNode.getAttribute('class') + ' ', r = e.getBBox(), m = root.multiply(e.getScreenCTM());
        if (/ (guide|edge|gap|cover|lens|cast) /.test(c)) continue;
        var css = window.getComputedStyle(e), thick = css.stroke && css.stroke !== 'none' ? parseFloat(css.strokeWidth) / 2 || 0 : 0;
        for (var q = 0; q < 4; q++) {
          var x = r.x + (q % 2 ? r.width + thick : -thick), y = r.y + (q > 1 ? r.height + thick : -thick), X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f;
          if (!b) b = { l: X, r: X, t: Y, b: Y };
          b.l = Math.min(b.l, X); b.r = Math.max(b.r, X); b.t = Math.min(b.t, Y); b.b = Math.max(b.b, Y);
        }
      }
    } catch (err) { b = null; }
    return b && b.r > b.l && b.b > b.t ? { x: b.l, y: b.t, w: b.r - b.l, h: b.b - b.t } : null;
  }
  function frame(node) {
    var svg = node.getElementsByTagName('svg')[0], b;
    if (!svg) return { w: 1, h: 1 };
    if (node.ahoyFrame && node.ahoyFrame.svg === svg) return node.ahoyFrame;
    b = drawn(svg) || { x: 0, y: 0, w: 120, h: 120 };
    svg.setAttribute('viewBox', [b.x, b.y, b.w, b.h].join(' '));
    b.svg = svg;
    return (node.ahoyFrame = b);
  }

  // ---------- the page ----------
  // What is on it. kind: how it changes.
  function wanted(o, upright) {
    var list = [], w = o.weather, i, say = '';
    function add(key, ground, cls, kind, html) { list.push({ key: key, ground: ground, cls: cls, kind: kind, html: html }); }
    for (i = 0; i < o.say.length; i++) say += (i ? '<br>' : '') + esc(o.say[i]);
    if (o.look.simpleMarks) say = marked(say, { family: o.look.simpleFont, weight: o.look.simpleWeight });
    add('say', 'day', 's-say', 'whole', say);
    if (w) {
      add('icon', 'side', 's-icon', 'picture', w.icon);
      if (w.temp) add('temp', 'side', 's-temp', 'figures', esc(w.temp));
      add('text', 'side', 's-text', 'whole', esc(w.text));
    }
    for (i = 0; i < 2; i++) {
      var p = o.prices[i];
      if (p) add(i ? 'right' : 'left', i || upright ? 'side' : 'day', 's-price ' + (i ? 'right' : 'left'), 'price', '<b>' + esc(p.label) + '</b> <span class="s-now">' + esc(p.price) + '</span>' + (p.change ? ' <span>' + esc(p.change) + '</span>' : ''));
    }
    if (o.note) add('note', upright ? 'side' : 'day', 's-note', 'whole', esc(o.note));
    return list;
  }
  function newPage(el, o, upright) {
    var node = document.createElement('div');
    node.className = 's-page';
    node.innerHTML = '<div class="s-day hero"><div class="s-art" role="img"></div></div><div class="s-side sky"></div>';
    el.insertBefore(node, el.firstChild);
    return { node: node, day: node.firstChild, side: node.lastChild, art: node.firstChild.firstChild, look: o.look, theme: o.theme, upright: upright, fields: {}, busy: 0 };
  }
  // Put what it says on the page. Returns what has changed, for later: it is measured first.
  function fill(p, list, move) {
    var keep = {}, news = [], i, k;
    for (i = 0; i < list.length; i++) {
      var w = list[i], f = p.fields[w.key], old = null;
      keep[w.key] = 1;
      if (f && f.raw === w.html) continue;
      if (f && !move) { f.raw = w.html; f.html = f.kind === 'picture' ? ownIds(w.html) : w.html; f.node.innerHTML = f.html; continue; }
      if (f) old = { node: f.node }; else f = p.fields[w.key] = { kind: w.kind };
      f.raw = w.html; f.html = w.kind === 'picture' ? ownIds(w.html) : w.html;
      f.node = document.createElement('div'); f.node.className = w.cls; f.node.innerHTML = f.html;
      p[w.ground].appendChild(f.node);
      if (move) news.push({ old: old, f: f });
    }
    for (k in p.fields) if (!keep[k]) {
      var gone = p.fields[k].node;
      delete p.fields[k];
      if (!move) { remove(gone)(); continue; }
      gone.setAttribute('aria-hidden', 'true');
      go(gone, { from: { o: 1 }, to: { o: 0 }, ms: OUT, stay: true, then: remove(gone) });
    }
    return news;
  }
  function contents(p) {
    var order = ['say', 'art', 'icon', 'temp', 'text', 'left', 'note', 'right'], out = [];
    for (var i = 0; i < order.length; i++) {
      var n = order[i] === 'art' ? p.art : p.fields[order[i]] && p.fields[order[i]].node;
      if (n) out.push(n);
    }
    return out;
  }
  // One after the other, from a little to the side or below.
  function arrive(p, from, wait) {
    var list = contents(p);
    for (var i = 0; i < list.length; i++) go(list[i], { from: { o: 0, t: from }, to: { o: 1, t: 'translate(0,0)' }, ms: IN + 80, wait: wait + i * 40 });
    p.busy = new Date().getTime() + IN + 80 + wait + i * 40;
  }
  function leave(el, old, whole) {
    var list = whole ? [] : contents(old);
    old.node.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < list.length; i++) go(list[i], { to: { o: 0 }, ms: OUT, ease: 'ease', stay: true });
    go(old.node, { from: { o: 1 }, to: { o: 0 }, ms: whole ? MELT : TURN, ease: 'ease', stay: true, then: remove(old.node) });
    // Through many themes at once: three on top of each other are enough.
    while (el.children.length > 4) el.removeChild(el.lastChild);
  }

  function place(el, box) { for (var k in box) el.style[k] = Math.round(box[k]) + 'px'; }
  // Type in one size, or smaller if it is wider than its room.
  function fit(el, size, room) {
    el.style.fontSize = Math.round(size) + 'px';
    if (el.offsetWidth > room) { size = Math.floor(size * room / el.offsetWidth); el.style.fontSize = size + 'px'; }
    return size;
  }

  var page = null, last = '';
  function draw(el, o) {
    var W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    var upright = W < H * 0.95, size = W + 'x' + H, still = o.move || size !== last || calm(), old = page, now = new Date().getTime(), i, k;
    last = size;
    window.AhoyTheme.cls('upright', upright);
    var fresh = !page || page.look !== o.look || page.upright !== upright || !!o.move;
    if (fresh) page = newPage(el, o, upright);
    var p = page, move = !fresh && !still && now > p.busy, boxes = {};
    if (move) { for (k in p.fields) boxes[k] = box(p.fields[k].node); boxes.art = box(p.art); }
    var news = fill(p, wanted(o, upright), move);
    layout(p, o, W, H, move);

    if (fresh) {
      var turn = old && !still && window.AhoyTheme.freeze(old.node, old.look), same = old && old.theme === o.theme;
      if (turn) leave(el, old, same); else while (p.node.nextSibling) el.removeChild(p.node.nextSibling);
      if (o.move === 'enter' && !calm()) arrive(p, 'translate(0,' + Math.round(H * 0.014) + 'px)', 60);
      else if (old && !still && !(turn && same)) arrive(p, o.way ? 'translate(' + o.way * Math.round(W * 0.014) + 'px,0)' : 'translate(0,' + Math.round(H * 0.012) + 'px)', turn ? 180 : 0);
      else p.busy = now + (turn ? MELT : 0);
    } else if (move) {
      var fields = {};
      for (i = 0; i < news.length; i++) {
        for (k in p.fields) if (p.fields[k] === news[i].f) fields[k] = 1;
        if (news[i].old) change(news[i].old, news[i].f); else swap(null, news[i].f.node, '.18em', 0);
      }
      for (k in boxes) if (!fields[k] && (k === 'art' || p.fields[k])) glide(k === 'art' ? p.art : p.fields[k].node, boxes[k], k === 'icon');
    }
    run(el);
  }

  // How far below its top the last line of an element stands.
  function baseline(el) {
    var probe = document.createElement('span'), y;
    probe.className = 's-foot';
    el.appendChild(probe);
    y = probe.offsetTop + probe.offsetHeight;
    el.removeChild(probe);
    return y;
  }

  // The grid, side by side: the capitals of the first line and the foot of the second are the top and the
  // bottom of the temperature. The time and the picture start on the same line, and the time and the words
  // stand on the same line. Everything on a side starts at the same distance from its edge.
  function layout(p, o, W, H, move) {
    var t = o.look, f = p.fields, upright = p.upright, short = Math.min(W, H), pad = Math.max(20, Math.min(110, short * 0.053)), tiny = Math.max(12, Math.min(26, short * 0.0172));
    function node(k) { return f[k] ? f[k].node : null; }
    // The two grounds.
    var dw = upright ? W : Math.round(W * 0.62), dh = upright ? Math.round(H * 0.58) : H, sw = upright ? W : W - dw, sh = upright ? H - dh : H, line = parseFloat(t.borderWidth) || 0;
    place(p.day, { left: 0, top: 0, width: dw, height: dh });
    place(p.side, { left: W - sw, top: H - sh, width: sw, height: sh });
    p.node.className = 's-page' + (t.hero === t.sky && !line ? ' one-ground' : '');
    p.side.style.borderWidth = upright ? line + 'px 0 0' : '0 0 0 ' + line + 'px';

    // The bottom line: the prices, and the note above the left one.
    var prices = [], sides = [], note = node('note'), both = 0, foot = pad * 0.8, i;
    if (f.left) { prices.push(f.left.node); sides.push('left'); }
    if (f.right) { prices.push(f.right.node); sides.push('right'); }
    for (i = 0; i < prices.length; i++) { prices[i].className = 's-price ' + sides[i]; prices[i].style.fontSize = Math.round(tiny) + 'px'; both = upright ? both + prices[i].offsetWidth : Math.max(both, prices[i].offsetWidth); }
    var wrap = both > (upright ? W : sw) - 2 * pad - (upright && prices.length > 1 ? 20 : 0), end = foot;
    for (i = 0; i < prices.length; i++) {
      prices[i].className = 's-price ' + sides[i] + (wrap ? ' wrap' : '');
      prices[i].style[sides[i]] = Math.round(pad) + 'px'; prices[i].style.bottom = Math.round(foot) + 'px';
      end = Math.max(end, foot + prices[i].offsetHeight);
    }
    if (note) { note.style.fontSize = Math.round(tiny) + 'px'; place(note, { left: pad, bottom: prices.length ? end : foot }); }
    var low = Math.max(end, note ? note.offsetHeight + (prices.length ? end : foot) : 0) + (prices.length || note ? pad * 0.85 : 0);

    // The day and the time.
    var type = { family: t.simpleFont, weight: t.simpleWeight }, ink = window.AhoyPoster.ink, cap = ink('T', type).up;
    // Put a line of text on y, its first letter exactly at the margin.
    function stand(el, size, y) { place(el, { left: pad - ink(el.textContent.charAt(0), type).l * size, top: y - baseline(el) }); }
    var say = node('say'), room = dw - 2 * pad, top = upright ? Math.max(pad, 44) : pad;
    var size = fit(say, Math.min(H * (upright ? 0.056 : 0.088), room * 0.105), room), second = top + size * (cap + 1.12);
    place(say, { left: pad - ink('T', type).l * size, top: second - baseline(say) });
    var from = second + size * 0.62, till = dh - (upright ? pad * 1.2 : Math.max(low, end)), h = Math.min(till - from, room * 0.64);
    var poster = window.AhoyPoster(t.poster, {
      time: o.time, w: room, h: h, bleed: pad, below: Math.min(dh - till, pad) * 0.4,
      ink: { text: t.heroText, muted: t.heroMuted, bg: t.hero, accent: t.heroAccent, a: t.heroArt1, b: t.heroArt2, c: t.heroArt3, cast: t.cast },
      font: { family: t.simpleFont, weight: t.simpleWeight }
    });
    var tall = Math.min(h, poster.h || h);
    paint(p.art, poster, t, Math.round(room), Math.ceil(tall), move);
    place(p.art, { left: pad, top: till - tall, width: room, height: tall });
    p.art.setAttribute('aria-label', o.time);

    // The weather.
    var icon = node('icon'), temp = node('temp'), text = node('text');
    if (!icon) return;
    var wide = sw - 2 * pad, base = upright ? sh - low : till, words = fit(text, size * (upright ? 0.8 : 1), wide), up = base - words * cap, big, box, k;
    stand(text, words, base);
    if (!temp) { place(icon, { left: 0, top: 0, width: 0, height: 0 }); return; }
    var high = ink('0', type).up, free = { l: pad, r: sw - pad, t: from, b: up - pad * 0.8 };
    if (upright) {
      big = fit(temp, Math.min(sh * 0.36, W * 0.25), wide * 0.55);
      free.b = up - words * 0.5; free.t = pad;
      stand(temp, big, free.b);
      free.l = sw - pad - wide * 0.42;
    } else {
      // The picture starts where the time does, if the time fills its side.
      if (tall > h * 0.75) free.t = till - tall;
      // Small screens need the corner for the buttons.
      big = fit(temp, size * (cap + 1.12) / high, wide - (pad < 44 ? 170 : 0));
      stand(temp, big, second);
    }
    box = frame(icon); k = Math.min((free.r - free.l) / box.w, (free.b - free.t) / box.h);
    place(icon, { left: upright ? free.r - box.w * k : free.l, top: upright ? free.b - box.h * k : free.t, width: box.w * k, height: box.h * k });
  }

  window.AhoySimple = { draw: draw };
})();
