/* Which tiles are shown, in what order and how big. Only rules, nothing here touches the page.

   A layout is what the account saves (lib/layout.mjs checks it on the server):
     { v: 1, markets: [ids], bottom: [ids], hidden: [ids] }
   Tiles move only inside their group. The greeting is fixed, the weather can only be hidden.
   No function changes the layout it gets: each returns a new one. Plain ES5. */
(function () {
  var GROUPS = ['markets', 'bottom'];
  var WEATHER = 'weather';
  var BASE = { v: 1, markets: ['BTC-USD', '^GSPC'], bottom: ['calendar', 'inspiration', 'news', 'reminders'], hidden: [] };

  function has(list, id) { return list.indexOf(id) >= 0; }
  function copy(l) { return { v: l.v, markets: l.markets.slice(), bottom: l.bottom.slice(), hidden: l.hidden.slice() }; }
  function without(list, id) { var out = []; for (var i = 0; i < list.length; i++) if (list[i] !== id) out.push(list[i]); return out; }
  function groupOf(l, id) { for (var i = 0; i < 2; i++) if (has(l[GROUPS[i]], id)) return GROUPS[i]; return null; }
  function isHidden(l, id) { return has(l.hidden, id); }
  function visible(l, group) { var out = []; for (var i = 0; i < l[group].length; i++) if (!isHidden(l, l[group][i])) out.push(l[group][i]); return out; }
  // Every tile that can be edited, in the order of the page.
  function all(l) { return l.markets.concat(WEATHER, l.bottom); }
  // In a fixed order, whatever was hidden first.
  function hiddenTiles(l) { var out = [], a = all(l); for (var i = 0; i < a.length; i++) if (isHidden(l, a[i])) out.push(a[i]); return out; }
  function same(a, b) {
    return a.markets.join() === b.markets.join() && a.bottom.join() === b.bottom.join() && a.hidden.slice().sort().join() === b.hidden.slice().sort().join();
  }

  function canSwap(l, a, b) { var g = groupOf(l, a); return !!g && a !== b && g === groupOf(l, b); }
  function swap(l, a, b) {
    var out = copy(l), g = groupOf(l, a);
    if (!canSwap(l, a, b)) return out;
    out[g][l[g].indexOf(a)] = b; out[g][l[g].indexOf(b)] = a;
    return out;
  }
  // The tile next to it, dir -1 or 1. any: hidden ones count too, for the list on phones.
  function neighbour(l, id, dir, any) {
    var g = groupOf(l, id), list = g ? any ? l[g] : visible(l, g) : [], at = list.indexOf(id);
    return at < 0 ? null : list[at + dir] || null;
  }
  function hide(l, id) {
    var out = copy(l);
    if (has(all(l), id) && !isHidden(l, id)) out.hidden.push(id);
    return out;
  }
  function show(l, id) { var out = copy(l); out.hidden = without(l.hidden, id); return out; }
  // Hidden tiles that fit where id is now.
  function choices(l, id) {
    var g = groupOf(l, id), out = [];
    if (g) for (var i = 0; i < l[g].length; i++) if (l[g][i] !== id && isHidden(l, l[g][i])) out.push(l[g][i]);
    return out;
  }
  function replace(l, id, by) { return has(choices(l, id), by) ? hide(show(swap(l, id, by), by), id) : copy(l); }

  // A layout kept in this browser: is it one? base: the default from the server.
  function valid(l, base) {
    if (!l || l.v !== base.v || !l.markets || !l.bottom || !l.hidden) return false;
    for (var i = 0; i < 2; i++) if (l[GROUPS[i]].slice().sort().join() !== base[GROUPS[i]].slice().sort().join()) return false;
    for (i = 0; i < l.hidden.length; i++) if (!has(all(base), l.hidden[i])) return false;
    return true;
  }

  // Where everything goes: { greet, weather, <id>: { left, top, width, height } }, only what is shown.
  // o: width and height of the page, gap, and top, bottom and side margins, all in layout pixels.
  // 12 columns. Tiles share their row evenly, and the rows that are left share the height.
  function place(l, o) {
    var G = o.gap, col = (o.width - 2 * o.side - 11 * G) / 12, out = {}, wx = !isHidden(l, WEATHER);
    var markets = visible(l, 'markets'), bottom = visible(l, 'bottom'), cols = wx ? 8 : 12, full = o.height - o.top - o.bottom;
    function x(c) { return o.side + c * (col + G); }
    function put(id, c, n, top, h) {
      var left = Math.round(x(c));
      out[id] = { left: left, top: top, width: Math.round(x(c + n)) - G - left, height: h };   // so neighbours always stay one gap apart
    }
    function row(ids, n, top, h) { for (var i = 0; i < ids.length; i++) put(ids[i], i * n / ids.length, n / ids.length, top, h); }

    var low = !bottom.length ? 0 : markets.length || wx ? Math.round((full - 2 * G) * 0.39) : Math.round((full - G) * 0.53);
    var high = low ? full - low - G : full;             // greeting, markets and weather together
    var first = markets.length ? Math.round((high - G) * 4 / 7) : high;
    put('greet', 0, cols, o.top, first);
    row(markets, cols, o.top + first + G, high - first - G);
    if (wx) put(WEATHER, 8, 4, o.top, high);
    row(bottom, 12, o.top + high + G, low);
    return out;
  }

  window.AhoyLayout = {
    BASE: BASE, all: all, visible: visible, hiddenTiles: hiddenTiles, isHidden: isHidden, groupOf: groupOf, same: same, valid: valid,
    canSwap: canSwap, swap: swap, neighbour: neighbour, hide: hide, show: show, choices: choices, replace: replace, place: place
  };
})();
