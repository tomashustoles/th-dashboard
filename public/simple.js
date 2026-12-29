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
     })

   The posters are in posters.js. Everything is sized here, because old browsers can't size type by
   the screen. Plain ES5. */
(function () {
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // Two copies of one icon on the page must not share the ids of their gradients.
  function ownIds(svg) { return svg.replace(/ id="/g, ' id="simple-').replace(/url\(#/g, 'url(#simple-'); }

  function price(p, side) {
    return p ? '<div class="s-price ' + side + '"><b>' + esc(p.label) + '</b> <span class="s-now">' + esc(p.price) + '</span>' + (p.change ? ' <span>' + esc(p.change) + '</span>' : '') + '</div>' : '';
  }
  function html(o, upright) {
    var say = '', w = o.weather, note = o.note ? '<div class="s-note">' + esc(o.note) + '</div>' : '';
    for (var i = 0; i < o.say.length; i++) say += (i ? '<br>' : '') + esc(o.say[i]);
    return '<div class="s-day hero"><div class="s-say">' + say + '</div><div class="s-art"></div>' + (upright ? '' : price(o.prices[0], 'left') + note) + '</div>' +
      '<div class="s-side sky">' + (w ? '<div class="s-icon">' + ownIds(w.icon) + '</div>' + (w.temp ? '<div class="s-temp">' + esc(w.temp) + '</div>' : '') + '<div class="s-text">' + esc(w.text) + '</div>' : '') +
      (upright ? price(o.prices[0], 'left') + note : '') + price(o.prices[1], 'right') + '</div>';
  }
  function place(el, box) { for (var k in box) el.style[k] = Math.round(box[k]) + 'px'; }
  // Type in one size, or smaller if it is wider than its room.
  function fit(el, size, room) {
    el.style.fontSize = Math.round(size) + 'px';
    if (el.offsetWidth > room) { size = Math.floor(size * room / el.offsetWidth); el.style.fontSize = size + 'px'; }
    return size;
  }

  function draw(el, o) {
    var W = el.clientWidth, H = el.clientHeight, t = o.look;
    if (!W || !H) return;
    var upright = W < H * 0.95, short = Math.min(W, H), pad = Math.max(26, Math.min(170, short * 0.086)), tiny = Math.max(12, Math.min(26, short * 0.0172));
    window.AhoyTheme.cls('upright', upright);
    var body = [W, H, html(o, upright)].join();
    if (el.getAttribute('data-html') !== body) { el.innerHTML = html(o, upright); el.setAttribute('data-html', body); }
    function q(c) { return el.querySelector(c); }
    // The two grounds.
    var dw = upright ? W : Math.round(W * 0.62), dh = upright ? Math.round(H * 0.58) : H, sw = upright ? W : W - dw, sh = upright ? H - dh : H, line = parseFloat(t.borderWidth) || 0;
    place(q('.s-day'), { left: 0, top: 0, width: dw, height: dh });
    place(q('.s-side'), { left: W - sw, top: H - sh, width: sw, height: sh });
    el.className = t.hero === t.sky && !line ? 'one-ground' : '';
    q('.s-side').style.borderWidth = upright ? line + 'px 0 0' : '0 0 0 ' + line + 'px';

    // The bottom line: the prices, and the note above the left one.
    var prices = el.querySelectorAll('.s-price'), note = q('.s-note'), both = 0, foot = pad * 0.75, i;
    for (i = 0; i < prices.length; i++) { prices[i].className = prices[i].className.replace(' wrap', ''); prices[i].style.fontSize = Math.round(tiny) + 'px'; both = upright ? both + prices[i].offsetWidth : Math.max(both, prices[i].offsetWidth); }
    var wrap = both > (upright ? W : sw) - 2 * pad - (upright && prices.length > 1 ? 28 : 0), end = foot;
    for (i = 0; i < prices.length; i++) {
      var side = /left/.test(prices[i].className) ? 'left' : 'right';
      prices[i].className = 's-price ' + side + (wrap ? ' wrap' : '');
      prices[i].style[side] = Math.round(pad) + 'px'; prices[i].style.bottom = Math.round(foot) + 'px';
      end = Math.max(end, foot + prices[i].offsetHeight);
    }
    if (note) { note.style.fontSize = Math.round(tiny) + 'px'; place(note, { left: pad, bottom: prices.length ? end : foot }); }
    var low = Math.max(end, note ? note.offsetHeight + (prices.length ? end : foot) : 0) + (prices.length || note ? pad * 0.85 : 0);

    // The day and the time.
    var say = q('.s-say'), room = dw - 2 * pad, top = upright ? Math.max(pad, 44) : pad;
    var size = fit(say, Math.min(H * (upright ? 0.042 : 0.058), room * 0.085), room);
    place(say, { left: pad - size * 0.04, top: top - size * 0.12 });
    var wide = room * (upright ? 0.92 : 0.86), from = top + say.offsetHeight + size * 0.9, till = dh - (upright ? pad * 1.2 : Math.max(low, end)), h = Math.min(till - from, wide * 0.52), art = q('.s-art');
    var p = window.AhoyPoster(t.poster, {
      time: o.time, w: wide, h: h, bleed: pad + room - wide, below: Math.min(dh - till, pad) * 0.4,
      ink: { text: t.heroText, muted: t.heroMuted, bg: t.hero, accent: t.heroAccent, a: t.heroArt1, b: t.heroArt2, c: t.heroArt3, cast: t.cast },
      font: { family: t.fontDisplay, weight: t.displayWeight }
    });
    var tall = Math.min(h, p.h || h), svg = '<svg width="' + Math.round(wide) + '" height="' + Math.ceil(tall) + '">' + p.svg + '</svg>';
    if (art.getAttribute('data-svg') !== svg) { art.innerHTML = svg; art.setAttribute('data-svg', svg); }
    place(art, { left: pad, top: till - tall });
    art.setAttribute('role', 'img'); art.setAttribute('aria-label', o.time);

    // The weather: the words at the bottom, the picture in what is left.
    var icon = q('.s-icon'), temp = q('.s-temp'), text = q('.s-text');
    if (!icon) return;
    wide = sw - 2 * pad;
    var base = sh - low, words = fit(text, size * 0.8, wide);
    place(text, { left: pad, top: base - words * 1.05 });
    var up = base - words * 1.05, big = 0;
    if (temp) {
      big = fit(temp, upright ? Math.min(sh * 0.26, W * 0.17) : Math.min(H * 0.13, wide * 0.3), wide * 0.6);
      place(temp, { left: pad - big * 0.05, top: up - big * 1.02 });
    }
    var x, y, s;
    if (upright) { y = pad; s = Math.min(up - pad - words * 0.3, wide * 0.36); x = sw - pad - s; }
    else { y = Math.max(pad, 56); s = Math.min(wide * 0.72, up - big - y - pad * 0.5); x = pad; if (!temp) s = 0; }
    place(icon, { left: x, top: y, width: s, height: s });
  }

  window.AhoySimple = { draw: draw };
})();
