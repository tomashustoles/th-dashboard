/* Turns every card into the roof of a very tall building, seen from straight above.

   The walls run towards one vanishing point in the middle of the page and fade into the
   background, so they only show in the streets between the cards. They are drawn on a canvas
   behind the cards: the sides of every card again and again, deeper and deeper, from the
   bottom up, so near buildings hide far ones.

     AhoyWalls(box, cards, theme, ratio)

   box is the positioned parent, theme gives wallTop wallSide wallFront bg and radius, ratio is
   canvas pixels per layout pixel. A theme without wallTop has no walls. Plain ES5. */
(function () {
  function rgb(hex) { return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]; }
  function mix(a, b, k) { return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * k) + ',' + Math.round(a[1] + (b[1] - a[1]) * k) + ',' + Math.round(a[2] + (b[2] - a[2]) * k) + ')'; }

  // The sides from edge a to edge b (0 top, 1 right, 2 bottom, 3 left, clockwise) with the round corners at their ends.
  function sides(g, x, y, w, h, r, a, b) {
    function X(n) { n = (n + 4) % 4; return n === 1 || n === 2 ? x + w : x; }
    function Y(n) { n = (n + 4) % 4; return n > 1 ? y + h : y; }
    var dx = X(a - 1) - X(a), dy = Y(a - 1) - Y(a);
    g.beginPath();
    g.moveTo(X(a) + (dx > 0 ? r : dx < 0 ? -r : 0), Y(a) + (dy > 0 ? r : dy < 0 ? -r : 0));
    for (var n = a; n <= b + 1; n++) g.arcTo(X(n), Y(n), X(n + 1), Y(n + 1), r);
  }

  window.AhoyWalls = function (box, cards, t, ratio) {
    var c = box.firstChild, on = !!t.wallTop && cards.length > 0, w = box.offsetWidth, h = box.offsetHeight, i, k;
    var has = !!c && c.nodeName === 'CANVAS';
    if (!on) { if (has) box.removeChild(c); return; }
    if (!has) { c = document.createElement('canvas'); c.className = 'walls'; box.insertBefore(c, box.firstChild); }
    var g = c.getContext && c.getContext('2d');
    if (!g) return;

    var rects = [], key = [w, h, ratio, t.wallTop, t.wallSide, t.wallFront, t.bg];
    for (i = 0; i < cards.length; i++) { rects.push([cards[i].offsetLeft, cards[i].offsetTop, cards[i].offsetWidth, cards[i].offsetHeight]); key.push(rects[i].join()); }
    key = key.join('|');
    if (c.wallsKey === key) return;               // nothing moved, nothing changed colour
    c.wallsKey = key;
    c.width = Math.round(w * ratio); c.height = Math.round(h * ratio);
    c.style.width = w + 'px'; c.style.height = h + 'px';

    // Only the sides that face the middle can be seen.
    var vx = w / 2, vy = h / 2, r = parseInt(t.radius, 10) || 0, walls = [], q;
    for (i = 0; i < rects.length; i++) {
      q = rects[i];
      var see = [q[1] - vy, vx - q[0] - q[2], vy - q[1] - q[3], q[0] - vx], first = -1, last = -1;
      for (k = 0; k < 4; k++) if (see[k] > 0) { if (first < 0) first = k; last = k; }
      if (first < 0) continue;
      if (first === 0 && last === 3) { first = 3; last = 4; }        // left and top: around the corner
      walls.push({ q: q, first: first, last: last });
    }
    // How far each layer has shrunk towards the middle, in steps of about 1 px where it shows.
    var steps = [], u = 1 / vx;
    while (u < 0.75) { steps.push(u); u += Math.max(1.2 / vx, 1.2 * u / t.gap); }
    var top = rgb(t.wallTop), side = rgb(t.wallSide), front = rgb(t.wallFront), bg = rgb(t.bg);
    for (k = steps.length - 1; k >= 0; k--) {
      u = steps[k];
      var s = (1 - u) * ratio, fog = 1 - Math.exp(-3.2 * u / (1 - u)), a = mix(top, bg, fog), b = mix(side, bg, fog), d = mix(front, bg, fog);
      // Each layer is only a band along the walls, wide enough to reach the next one; the layers above cover the rest.
      var band = 5 + 2 * ((steps[k + 1] || u) - u) * (vx + vy) / (1 - u);
      g.lineWidth = band;
      g.setTransform(s, 0, 0, s, vx * u * ratio, vy * u * ratio);
      for (i = 0; i < walls.length; i++) {
        q = walls[i].q;
        var round = Math.min(0.5, Math.max(r, 1) / q[3]), wall = g.createLinearGradient(0, q[1], 0, q[1] + q[3]);
        wall.addColorStop(0, a); wall.addColorStop(round, b); wall.addColorStop(1 - round, b); wall.addColorStop(1, d);
        g.strokeStyle = wall;
        sides(g, q[0] + band / 2, q[1] + band / 2, q[2] - band, q[3] - band, Math.max(0, r - band / 2), walls[i].first, walls[i].last);
        g.stroke();
      }
    }
  };
})();
