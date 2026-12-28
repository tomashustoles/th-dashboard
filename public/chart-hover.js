/* Pointing at a graph: one tooltip, one thin line and one dot, shared by every graph on the page.

     AhoyFormat   numbers, dates and changes as text. No page needed, so the tests can run it
     AhoyHover    mouse, touch and keyboard. app.js describes each graph after drawing it:

       AhoyHover.set('mk0', {
         xs, ys      where the points are, in the graph's own pixels. ys: null for no dot
         w, h        the size of the graph
         tip(i)      { title, rows: [[name, value], ...] } for point i
         key(i)      what point i is (its time), to find it again after new data
         whole       true: one tooltip for all of it, shown above (the year)
         down        the thin line goes from the point down to here, not across the whole graph, and there is
                     no dot: for a graph that marks its own points and has text above them
         inside      true: the thin line runs over a filled shape, so it takes the colour of the card
         gap         room between the point and the tooltip
       });

   The graph sits in an element with data-hv="mk0". Drawing it again keeps an open tooltip on the same point.
   Plain ES5. */
(function () {
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MINUS = '\u2212';

  // ---------- text ----------
  function ok(n) { return typeof n === 'number' && isFinite(n); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function num(n, d) {
    if (!ok(n)) return '\u2013';
    var parts = Math.abs(n).toFixed(d).split('.');
    return (n < 0 && +n.toFixed(d) !== 0 ? MINUS : '') + parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (parts[1] ? '.' + parts[1] : '');
  }
  // The change since the start of a range, or null when there is nothing to compare.
  function change(price, start) {
    if (!ok(price) || !ok(start) || start === 0) return null;
    return { value: price - start, pct: (price - start) / start * 100, up: price >= start };
  }
  function changeText(price, start, prefix, d) {
    var c = change(price, start);
    if (!c) return '\u2013';
    var sign = c.up ? '+' : MINUS;
    return sign + prefix + num(Math.abs(c.value), d) + ' (' + sign + num(Math.abs(c.pct), 2) + '%)';
  }

  // Minutes from UTC at a moment. Old browsers don't know time zones: there it is the offset of now.
  var formats = {};
  function zone(tz, name) {
    var k = tz + (name || '');
    if (formats[k] === undefined) {
      try {
        formats[k] = new window.Intl.DateTimeFormat(name || 'en-US', name ? { timeZone: tz, hour: 'numeric', timeZoneName: 'short' } :
          { timeZone: tz, hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
        if (!formats[k].formatToParts) formats[k] = null;
      } catch (e) { formats[k] = null; }
    }
    return formats[k];
  }
  function offsetAt(t, tz, fallback) {
    var fmt = tz && window.Intl ? zone(tz) : null;
    if (!fmt) return fallback;
    var p = fmt.formatToParts(new Date(t * 1000)), g = {};
    for (var i = 0; i < p.length; i++) g[p[i].type] = +p[i].value;
    return Math.round((Date.UTC(g.year, g.month - 1, g.day, g.hour % 24, g.minute) - Math.floor(t / 60) * 60000) / 60000);
  }
  // CET, EST, or UTC+9 where a zone has no short name.
  function zoneName(t, tz, offset) {
    var names = ['en-US', 'en-GB'];
    for (var k = 0; k < 2; k++) {
      var fmt = tz && window.Intl ? zone(tz, names[k]) : null, p = fmt ? fmt.formatToParts(new Date(t * 1000)) : [];
      for (var i = 0; i < p.length; i++) if (p[i].type === 'timeZoneName' && !/^(GMT|UTC)[+\-\u2212]/.test(p[i].value)) return p[i].value;
    }
    var a = Math.abs(offset);
    return 'UTC' + (offset < 0 ? MINUS : '+') + Math.floor(a / 60) + (a % 60 ? ':' + pad(a % 60) : '');
  }
  // t in seconds, shown at an offset in minutes.
  function parts(t, offset) { return new Date((t + (offset || 0) * 60) * 1000); }
  function monthDay(d) { return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate(); }
  function fullDate(t, offset) { var d = parts(t, offset); return monthDay(d) + ', ' + d.getUTCFullYear(); }
  function clock(t, offset) { var d = parts(t, offset); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
  function dayTime(t, offset) { return monthDay(parts(t, offset)) + ', ' + clock(t, offset); }
  // "2026-12-24" -> Dec 24
  function shortDay(ymd) { var a = ymd.split('-'); return MONTHS[a[1] - 1].slice(0, 3) + ' ' + +a[2]; }

  // What the change in a tile is measured over.
  function period(m, range) {
    return range === '12m' ? '12 months' : m.allDay ? '24h' : m.open ? 'Today' : shortDay(m.session);
  }
  function rangeName(m, range) { return range === '12m' ? '12M' : m.allDay ? '24H' : '1D'; }
  // Can this be drawn? Everything a tile needs, or it keeps what it has.
  function usable(v) {
    if (!v || !v.p || !v.t || v.p.length < 2 || v.p.length !== v.t.length || !ok(v.start) || !ok(v.high) || !ok(v.low)) return false;
    for (var i = 0; i < v.p.length; i++) if (!ok(v.p[i]) || !ok(v.t[i])) return false;
    return true;
  }
  // A range with the price of the tile as its last point: the two may have been fetched a moment apart.
  function latest(m, range) {
    var v = m.views[range], n = v.p.length - 1;
    if (v.p[n] === m.price) return v;
    return { start: v.start, high: Math.max(v.high, m.price), low: Math.min(v.low, m.price), t: v.t, p: v.p.slice(0, n).concat(m.price) };
  }
  // The date, and in the short range the time, of point i. where: { tz, offset } of the dashboard.
  function when(m, range, i, where) {
    var v = m.views[range], t = v.t[i], last = i === v.t.length - 1;
    if (range === '12m') {
      // Days are dates, whatever the time zone. The latest price of a market that never closes is a moment.
      if (!last || !m.allDay) return fullDate(t, 0);
      return fullDate(t, offsetAt(t, where.tz, where.offset)) + ', ' + clock(t, offsetAt(t, where.tz, where.offset));
    }
    var o = offsetAt(t, where.tz, where.offset);
    return dayTime(t, o) + (!m.allDay && m.offsetMin !== null && o !== m.offsetMin ? ' ' + zoneName(t, where.tz, o) : '');
  }
  function marketTip(m, range, i, where) {
    var v = latest(m, range);
    return { title: m.prefix + num(v.p[i], m.decimals), rows: [[when(m, range, i, where)], [changeText(v.p[i], v.start, m.prefix, m.decimals)]] };
  }
  function marketSummary(m, range) {
    var v = latest(m, range), d = m.decimals;
    return m.label + ' chart, ' + (range === '12m' ? 'last 12 months' : m.allDay ? 'last 24 hours' : m.open ? 'today' : 'session of ' + shortDay(m.session)) + '. Now ' + m.prefix + num(m.price, d) +
      ', change ' + changeText(m.price, v.start, m.prefix, d) + '. High ' + m.prefix + num(v.high, d) + ', low ' + m.prefix + num(v.low, d) + '.';
  }

  function deg(t) { return (t < 0 ? MINUS + -t : '' + t) + '\u00b0'; }
  // Only what the weather service returned.
  function weatherTip(h, windUnit) {
    var rows = [];
    if (h.text) rows.push([h.text]);
    if (ok(h.feels)) rows.push(['Feels like', deg(h.feels)]);
    if (ok(h.rain)) rows.push(['Chance of rain', h.rain + '%']);
    if (ok(h.wind)) rows.push(['Wind', h.wind + ' ' + windUnit]);
    return { title: h.label + (ok(h.temp) ? ' \u00b7 ' + deg(h.temp) : ''), rows: rows };
  }
  function yearTip(doy, total, week, year) {
    return { title: String(year), rows: [['Days passed', String(doy)], ['Days left', String(total - doy)], ['Current week', String(week)]] };
  }
  function tipText(tip) {
    var s = tip.title;
    for (var i = 0; i < tip.rows.length; i++) s += ', ' + tip.rows[i].join(' ');
    return s;
  }

  window.AhoyFormat = {
    num: num, change: change, changeText: changeText, offsetAt: offsetAt, zoneName: zoneName, fullDate: fullDate, dayTime: dayTime, shortDay: shortDay,
    period: period, rangeName: rangeName, usable: usable, latest: latest, marketTip: marketTip, marketSummary: marketSummary, weatherTip: weatherTip, yearTip: yearTip, tipText: tipText
  };

  // ---------- where the tooltip goes ----------
  // Beside the point, on the side with room; if neither has any, above or below the whole graph.
  // p: the point, box: the graph, both on the screen. Returns the top left corner.
  function position(p, box, tw, th, vw, vh, whole, gap) {
    var GAP = gap || 14, EDGE = 8, x, y;
    function keep(v, size, max) { return Math.max(EDGE, Math.min(max - size - EDGE, v)); }
    if (!whole) {
      y = keep(Math.max(p.y - th / 2, box.top - 4), th, vh);   // the change and High and Low above stay readable
      if (p.x + GAP + tw <= vw - EDGE) return { x: p.x + GAP, y: y };
      if (p.x - GAP - tw >= EDGE) return { x: p.x - GAP - tw, y: y };
    }
    x = keep(p.x - tw / 2, tw, vw);
    y = box.top - GAP - th;
    if (y < EDGE) y = keep(box.bottom + GAP, th, vh);
    return { x: x, y: y };
  }
  // The point nearest to x. xs go up.
  function nearest(xs, x) {
    var lo = 0, hi = xs.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (xs[mid] < x) lo = mid; else hi = mid; }
    return x - xs[lo] <= xs[hi] - x ? lo : hi;
  }

  // ---------- on the page ----------
  var moving = false;                           // app.js is drawing a card again, see redraw
  var graphs = {}, open = null, tipEl = null;   // open: { id, i, key }
  function find(id) { var list = document.querySelectorAll('[data-hv="' + id + '"]'); return list.length ? list[0] : null; }
  function graphOf(el) {
    while (el && el !== document) { if (el.getAttribute && el.getAttribute('data-hv')) return el; el = el.parentNode; }
    return null;
  }
  function drop(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }
  function clearMark() { var list = document.querySelectorAll('.hv-mark'); for (var i = 0; i < list.length; i++) drop(list[i]); }
  function hide() {
    if (!open) return;
    open = null; clearMark();
    if (tipEl) tipEl.style.display = 'none';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function show(id, i) {
    var g = graphs[id], el = find(id);
    if (!g || !el) return hide();
    i = Math.max(0, Math.min(g.xs.length - 1, i));
    if (open && open.id === id && open.i === i && open.g === g) return;
    open = { id: id, i: i, key: g.key ? g.key(i) : i, g: g };
    clearMark();
    if (!g.whole) {
      var mark = document.createElement('div');
      mark.className = 'hv-mark'; mark.setAttribute('aria-hidden', 'true');
      mark.innerHTML = '<svg width="' + g.w + '" height="' + g.h + '" viewBox="0 0 ' + g.w + ' ' + g.h + '"><path class="hv-line' + (g.inside ? ' hv-inside' : '') + '" d="M' + g.xs[i].toFixed(1) + ' ' + (g.down ? g.ys[i].toFixed(1) + 'V' + g.down : '0V' + g.h) + '"/>' +
        (g.down ? '' : '<circle class="hv-dot" cx="' + g.xs[i].toFixed(1) + '" cy="' + g.ys[i].toFixed(1) + '" r="4"/>') + '</svg>';
      el.appendChild(mark);
    }
    var t = g.tip(i), html = '<b>' + esc(t.title) + '</b>';
    for (var k = 0; k < t.rows.length; k++) html += '<div>' + (t.rows[k].length > 1 ? '<span>' + esc(t.rows[k][0]) + '</span><i>' + esc(t.rows[k][1]) + '</i>' : esc(t.rows[k][0])) + '</div>';
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'tip'; tipEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(tipEl); }
    tipEl.innerHTML = html;
    if (!g.whole) el.setAttribute('aria-valuenow', i + 1);
    if (!g.whole) el.setAttribute('aria-valuetext', tipText(t));
    // The page is zoomed to fit the screen, the tooltip isn't: follow it, within limits.
    var r = el.getBoundingClientRect(), s = r.width / g.w || 1, st = tipEl.style;
    st.fontSize = 13 * Math.max(1, Math.min(1.6, s)) + 'px';
    st.left = st.top = '0'; st.display = 'block';
    var vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight || window.innerHeight;
    var at = position({ x: r.left + g.xs[i] * s, y: r.top + (g.ys ? g.ys[i] : g.h / 2) * s }, r, tipEl.offsetWidth, tipEl.offsetHeight, vw, vh, g.whole, (g.gap || 14) * s);
    st.left = Math.round(at.x) + 'px'; st.top = Math.round(at.y) + 'px';
  }
  function pointAt(el, clientX) {
    var g = graphs[el.getAttribute('data-hv')];
    if (!g) return;
    var r = el.getBoundingClientRect();
    show(el.getAttribute('data-hv'), nearest(g.xs, (clientX - r.left) / (r.width / g.w || 1)));
  }

  function set(id, g) {
    graphs[id] = g;
    var el = find(id);
    if (!g || !el) { if (open && open.id === id) hide(); return; }
    if (!g.whole) {
      el.setAttribute('aria-valuemin', 1); el.setAttribute('aria-valuemax', g.xs.length);
      el.setAttribute('aria-valuenow', g.xs.length); el.setAttribute('aria-valuetext', tipText(g.tip(g.xs.length - 1)));
    }
    if (!open || open.id !== id) return;
    // Drawn again under an open tooltip: stay on the same point, or on the last one if that was open.
    var i = open.i === open.g.xs.length - 1 ? g.xs.length - 1 : -1;
    for (var k = 0; i < 0 && k < g.xs.length; k++) if ((g.key ? g.key(k) : k) === open.key) i = k;
    open.i = -1;
    if (i < 0) hide(); else show(id, i);
  }

  function start() {
    var touched = 0, touch = null;
    function on(name, fn, opt) { document.addEventListener(name, fn, opt); }
    // A tap also sends mouse events a moment later. Those are not a mouse.
    function byTouch() { return new Date().getTime() - touched < 1000; }
    on('mousemove', function (e) {
      if (byTouch()) return;
      var el = graphOf(e.target);
      if (el) pointAt(el, e.clientX);
      else if (open && !open.keys) hide();
    }, false);
    document.documentElement.addEventListener('mouseleave', function () { if (!byTouch()) hide(); }, false);

    // Touch: tap, or drag sideways. Dragging up or down scrolls the page as always.
    on('touchstart', function (e) {
      touched = new Date().getTime();
      var el = graphOf(e.target), t = e.touches[0];
      touch = el && e.touches.length === 1 ? { el: el, x: t.clientX, y: t.clientY, way: '' } : null;
      if (!el) hide();
    }, false);
    // passive: false, or the browser won't let a sideways drag keep the page still. Old ones read it as true, which is fine.
    on('touchmove', function (e) {
      touched = new Date().getTime();
      if (!touch) return;
      var t = e.touches[0], dx = Math.abs(t.clientX - touch.x), dy = Math.abs(t.clientY - touch.y);
      if (!touch.way && Math.max(dx, dy) > 6) touch.way = dx > dy ? 'x' : 'y';
      if (touch.way === 'y') { touch = null; hide(); return; }
      if (touch.way === 'x') { if (e.cancelable !== false) e.preventDefault(); pointAt(touch.el, t.clientX); }
    }, { passive: false });
    on('touchend', function () {
      touched = new Date().getTime();
      if (touch && !touch.way) pointAt(touch.el, touch.x);
      touch = null;
    }, false);
    on('touchcancel', function () { touch = null; }, false);
    window.addEventListener('scroll', function () { if (!touch) hide(); }, false);
    window.addEventListener('resize', hide, false);

    // Keyboard: Tab to a graph, arrows, Home and End to move, Esc to close.
    var pressed = false;
    on('mousedown', function () { pressed = true; setTimeout(function () { pressed = false; }, 0); }, true);
    on('focus', function (e) {
      var el = e.target.getAttribute && e.target.getAttribute('data-hv') ? e.target : null;
      if (!el || pressed || moving || byTouch() || !graphs[el.getAttribute('data-hv')]) return;
      if (open && open.id === el.getAttribute('data-hv')) return;
      show(el.getAttribute('data-hv'), graphs[el.getAttribute('data-hv')].xs.length - 1);
      if (open) open.keys = true;
    }, true);
    on('blur', function (e) { if (open && e.target.getAttribute && e.target.getAttribute('data-hv') === open.id && !moving) hide(); }, true);
    on('keydown', function (e) {
      var key = e.keyCode || e.which, el = document.activeElement, id = el && el.getAttribute && el.getAttribute('data-hv');
      if (key === 27 && open) { hide(); return; }
      if (!id || !graphs[id] || e.ctrlKey || e.metaKey || e.altKey) return;
      var last = graphs[id].xs.length - 1, i = open && open.id === id ? open.i : last + (key === 37 ? 1 : 0);
      if (key === 37) i--; else if (key === 39) i++; else if (key === 36) i = 0; else if (key === 35) i = last; else return;
      e.preventDefault();
      show(id, i);
      if (open) open.keys = true;
    }, false);
  }

  // app.js draws whole cards again. Focus on a graph or a switch inside one must survive that.
  function redraw(el, draw) {
    var a = document.activeElement, mark = a && el.contains(a) && a.getAttribute && a.getAttribute('data-f');
    moving = true;
    draw();
    var again = mark && el.querySelector('[data-f="' + mark + '"]');
    if (again) again.focus();
    moving = false;
  }

  window.AhoyHover = { set: set, hide: hide, start: start, redraw: redraw, position: position, nearest: nearest };
})();
