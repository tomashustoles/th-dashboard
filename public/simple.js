/* Simple view: the time as a poster, the date, the weather and two prices, straight on the page.
   It is a layer next to the dashboard (#simple). The dashboard stays loaded underneath, hidden by
   style.css, so the full view comes back as it was. app.js decides when it is on and what it says:

     AhoySimple.draw(el, {
       time, date       text, time as hh:mm
       look             the tokens of the theme, from theme.js
       weather          { icon: <svg>, temp, text } or null
       note             a line next to the prices, or ''
       prices           [{ label, price, change }], or [] for none
     })

   The posters are in posters.js. Everything is sized here, because old browsers can't size type by
   the screen. Plain ES5. */
(function () {
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function px(n) { return Math.round(n) + 'px'; }

  // Two copies of one icon on the page must not share the ids of their gradients.
  function ownIds(svg) { return svg.replace(/ id="/g, ' id="simple-').replace(/url\(#/g, 'url(#simple-'); }

  // The lines under the poster. inArt: the weather icon is part of the poster.
  function words(o, inArt) {
    var s = '<div class="s-foot"><div class="s-main"><div class="s-date"><span>' + esc(o.date) + '</span></div>';
    if (o.weather) s += '<div class="s-wx"><span class="s-fit">' + (inArt ? '' : '<span class="s-icon">' + ownIds(o.weather.icon) + '</span>') + '<b>' + esc(o.weather.temp) + '</b>' + (o.weather.text ? '<span class="s-text">' + esc(o.weather.text) + '</span>' : '') + '</span></div>';
    s += '</div><div class="s-tiny">';
    for (var i = 0; i < o.prices.length; i++) {
      var p = o.prices[i];
      s += '<div class="s-price ' + (i ? 'right' : 'left') + '"><b>' + esc(p.label) + '</b> <span class="s-now">' + esc(p.price) + '</span>' + (p.change ? ' <span>' + esc(p.change) + '</span>' : '') + '</div>';
    }
    return s + (o.note ? '<div class="s-note">' + esc(o.note) + '</div>' : '') + '</div></div>';
  }
  // Text that is never wider than the room there is.
  function fit(el, inner, size, room) {
    el.style.fontSize = px(size);
    if (inner.offsetWidth > room) el.style.fontSize = Math.floor(size * room / inner.offsetWidth) + 'px';
  }

  function draw(el, o) {
    var W = el.clientWidth, H = el.clientHeight, t = o.look;
    if (!W || !H) return;
    var stacked = W < H * 0.9, short = Math.min(W, H), small = short < 500;
    // The margin is the room for the button in the corner.
    var side = Math.max(20, Math.min(120, short * 0.053)), top = Math.max(small ? 44 : 56, side), room = W - 2 * side;
    var inArt = t.poster === 'sun' && !stacked && o.weather;
    var key = [W, H, t.poster, words(o, inArt)].join();
    if (el.getAttribute('data-foot') !== key) {
      el.innerHTML = '<div class="s-art"></div>' + words(o, inArt);
      el.setAttribute('data-foot', key);
    }
    function q(c) { return el.querySelector(c); }
    var foot = q('.s-foot'), date = q('.s-date'), wx = q('.s-wx'), prices = el.querySelectorAll('.s-price'), note = q('.s-note'), i;
    foot.style.left = foot.style.right = px(side); foot.style.bottom = px(side * 0.8);
    foot.className = 's-foot' + (stacked ? ' stacked' : '');
    var big = stacked ? Math.max(24, Math.min(room * 0.092, H * 0.06)) : Math.max(22, Math.min(W * 0.036, H * 0.062)), tiny = Math.max(12, Math.min(26, short * 0.0172));
    fit(date, date.firstChild, big, stacked ? room : room * 0.56);
    if (wx) fit(wx, wx.firstChild, stacked ? big * 0.8 : big, stacked ? room : room - date.firstChild.offsetWidth - big);
    var both = 0;
    for (i = 0; i < prices.length; i++) { prices[i].style.fontSize = px(tiny); both += prices[i].offsetWidth; }
    // One line each, or two on narrow screens.
    var wrap = both > room - 24;
    foot.className += wrap ? ' wrap' : '';
    if (note) { note.style.fontSize = px(tiny); }
    q('.s-tiny').style.marginTop = px(stacked ? big * 0.75 : big * 0.62);
    q('.s-tiny').style.height = o.prices.length || o.note ? '' : '0';

    var gap = big * 1.3, h = H - top - foot.offsetHeight - side * 0.8 - gap, art = q('.s-art');
    var p = window.AhoyPoster(t.poster, {
      time: o.time, w: room, h: h, bleed: side, below: gap * 0.45, stacked: stacked, icon: inArt ? ownIds(o.weather.icon) : '',
      ink: { text: t.pageText, muted: t.pageMuted, bg: t.bg, accent: t.accent, a: t.pageArt1, b: t.pageArt2, c: t.pageArt3, cast: t.pageCast, sun: t.pageArt4 },
      font: { family: t.fontDisplay, weight: t.displayWeight }
    });
    // A poster that isn't as tall as its room stands in the middle of it.
    var spare = Math.max(0, h - (p.h || h)) / 2;
    var svg = '<svg width="' + W + '" height="' + Math.ceil(top + h + gap) + '"><g transform="translate(' + side + ' ' + (top + spare) + ')">' + p.svg + '</g></svg>';
    if (art.getAttribute('data-key') !== svg) { art.innerHTML = svg; art.setAttribute('data-key', svg); }
    art.setAttribute('role', 'img'); art.setAttribute('aria-label', o.time);
  }

  window.AhoySimple = { draw: draw };
})();
