/* Simple view: the time, the date, the weather and two prices, as plain type on the page.
   It is a layer next to the dashboard (#simple). The dashboard stays loaded underneath, hidden by
   style.css, so the full view comes back as it was. app.js decides when it is on and what it says:

     AhoySimple.draw(el, {
       time, date       text
       weather          { icon: <svg>, temp, text } or null
       note             a line under the weather, or ''
       prices           [{ label, price, change }], or [] for none
     })

   Everything is sized here, because old browsers can't size type by the screen. Plain ES5. */
(function () {
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function px(n) { return Math.round(n) + 'px'; }

  // Two copies of one icon on the page must not share the ids of their gradients.
  function ownIds(svg) { return svg.replace(/ id="/g, ' id="simple-').replace(/url\(#/g, 'url(#simple-'); }

  function html(o) {
    // Every digit is as wide as the widest one while measuring, so the time never changes size.
    var s = '<div class="s-mid"><div class="s-time"><span class="s-now">' + esc(o.time) + '</span><span class="s-wide" aria-hidden="true">';
    for (var i = 0; i < 10; i++) s += '<span>' + i + i + ':' + i + i + '</span>';
    s += '</span></div><div class="s-date"><span>' + esc(o.date) + '</span></div>';
    if (o.weather) s += '<div class="s-wx"><span class="s-icon">' + ownIds(o.weather.icon) + '</span><span class="s-text">' + esc(o.weather.temp) + (o.weather.text ? '<i></i>' + esc(o.weather.text) : '') + '</span></div>';
    if (o.note) s += '<div class="s-note">' + esc(o.note) + '</div>';
    s += '</div>';
    for (i = 0; i < o.prices.length; i++) {
      var p = o.prices[i];
      s += '<div class="s-price ' + (i ? 'right' : 'left') + '"><b>' + esc(p.label) + '</b><span>' + esc(p.price) + '</span>' + (p.change ? ' <span class="s-change">' + esc(p.change) + '</span>' : '') + '</div>';
    }
    return s;
  }

  // A line of text that is never wider than the room there is.
  function fit(el, inner, size, room) {
    el.style.fontSize = px(size);
    if (inner.offsetWidth > room) el.style.fontSize = Math.floor(size * room / inner.offsetWidth) + 'px';
  }

  function place(el) {
    var W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    var small = Math.min(W, H) < 500, edge = small ? 20 : 32, room = W - 2 * Math.max(edge, W * 0.06), i;
    function q(c) { return el.querySelector(c); }
    var mid = q('.s-mid'), time = q('.s-time'), date = q('.s-date'), wx = q('.s-wx'), note = q('.s-note'), prices = el.querySelectorAll('.s-price');
    var tiny = Math.max(13, Math.min(24, Math.min(W, H) * 0.018)), corner = 0;
    for (i = 0; i < prices.length; i++) { prices[i].style.fontSize = px(tiny); corner += prices[i].offsetWidth; }
    // Both on a very narrow phone: a little smaller, so they keep apart.
    if (corner > W - 2 * edge - 16) tiny = Math.max(10, Math.floor(tiny * (W - 2 * edge - 16) / corner));
    for (i = corner = 0; i < prices.length; i++) {
      prices[i].style.fontSize = px(tiny);
      prices[i].style.bottom = px(edge * 0.75);
      prices[i].style[i ? 'right' : 'left'] = px(edge);
      corner = Math.max(corner, prices[i].offsetHeight + edge * 1.5);
    }
    if (note) note.style.fontSize = px(Math.max(13, tiny));
    time.style.fontSize = '100px';
    var size = Math.min(100 * room / q('.s-wide').offsetWidth, H * 0.42);
    // The same air above and below, for the button at the top and the prices at the bottom.
    var most = H - 2 * Math.max(corner, small ? 44 : 64);
    for (i = 0; i < 30; i++) {
      var line = Math.max(small ? 22 : 26, size * 0.16);
      time.style.fontSize = px(size);
      fit(date, date.firstChild, line, room);
      date.style.marginTop = px(size * 0.07);
      if (wx) {
        wx.style.marginTop = px(line * 0.6);
        fit(wx, wx, Math.max(small ? 18 : 20, line * 0.74), room);
      }
      if (mid.offsetHeight <= most || size < 48) break;
      size *= 0.95;
    }
    mid.style.top = px((H - mid.offsetHeight) / 2);
  }

  window.AhoySimple = {
    draw: function (el, o) {
      var h = html(o);
      // The same again: leave it alone, only the screen may have changed.
      if (el.getAttribute('data-html') !== h) { el.innerHTML = h; el.setAttribute('data-html', h); }
      place(el);
    }
  };
})();
