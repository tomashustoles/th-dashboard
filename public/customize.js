/* Customize: hide, replace and swap tiles. Loaded for signed-in people only, never on a paired device.

     var editor = AhoyCustomize(host)     starts, and stays until it calls host.close()

   host is app.js: { layout(), base(), name(id), card(id), phone(), change(layout), save(layout, done), close() }.
   Every step is a new layout given to host.change, which draws the page again and calls editor.sync().
   Nothing is saved before Done.

   Each tile gets a frame on top, next to the card and not inside it, because cards are drawn again
   whenever new data arrives. The frame also keeps clicks away from what is below. Phones get a list.
   Plain ES5. */
(function () {
  var L = window.AhoyLayout;
  var DOTS = '<svg viewBox="0 0 24 24"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg>';
  var MORE = '<svg viewBox="0 0 24 24"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>';
  var UP = '<svg viewBox="0 0 24 24"><path d="M6 14l6-6 6 6"/></svg>', DOWN = '<svg viewBox="0 0 24 24"><path d="M6 10l6 6 6-6"/></svg>';
  var MS = 180;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function stop(e) { e.preventDefault(); return false; }
  function add(parent, tag, cls, id) {
    var el = document.createElement(tag);
    el.className = cls || '';
    if (id) el.id = id;
    parent.appendChild(el);
    return el;
  }
  function still() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function upTo(el, test) { while (el && el.getAttribute) { if (test(el)) return el; el = el.parentNode; } return null; }

  window.AhoyCustomize = function (host) {
    var html = document.documentElement, stage = $('stage'), bar = $('editBar');
    var frames = {}, open = null, drag = null, state = '', busy = false, problem = '', closed = false;   // state: '' or 'reset'
    var strip = add(stage, 'div', '', 'editStrip'), list = add(stage, 'div', 'editlist'), live = add(document.body, 'div', 'sr');
    live.setAttribute('aria-live', 'polite');
    strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Hidden tiles');
    html.className += ' editing';

    // Everything that isn't part of editing rests, for the mouse and for Tab.
    var quiet = [document.querySelector('#stage > .brand')], cards = document.querySelectorAll('#stage > section.card'), i;
    for (i = 0; i < cards.length; i++) quiet.push(cards[i]);
    for (i = 0; i < quiet.length; i++) quiet[i].setAttribute('inert', '');

    function say(text) { live.innerHTML = ''; setTimeout(function () { live.innerHTML = esc(text); }, 30); }
    function where(id) {
      var l = host.layout(), g = L.groupOf(l, id), row = g ? host.phone() ? l[g] : L.visible(l, g) : [];
      return row.length ? 'position ' + (row.indexOf(id) + 1) + ' of ' + row.length : '';
    }

    // ---------- changes ----------
    // from: where the dragged card is now, { id, x, y } from its old place.
    function change(l, text, focus, from) {
      var before = from !== undefined && !host.phone() && !still() ? spots() : null;
      open = null; problem = '';
      host.change(l);
      if (before) glide(before, from);
      if (text) say(text());
      if (focus) focusOn(focus);
    }
    function swapped(id, other, from) {
      change(L.swap(host.layout(), id, other), function () { return host.name(id) + ' moved to ' + where(id) + '.'; }, [id, 'grip'], from || null);
    }
    function move(id, dir) {
      var other = L.neighbour(host.layout(), id, dir, host.phone());
      if (other) swapped(id, other); else say(host.name(id) + ' is already ' + (dir < 0 ? 'first' : 'last') + '.');
      return !!other;
    }
    function hide(id) {
      change(L.hide(host.layout(), id), function () { return host.name(id) + ' hidden.'; }, [id, host.phone() ? 'show' : 'back']);
    }
    function show(id) {
      change(L.show(host.layout(), id), function () { return host.name(id) + ' shown' + (where(id) ? ', ' + where(id) : '') + '.'; }, [id, host.phone() ? 'show' : 'more']);
    }
    function replace(id, by) {
      change(L.replace(host.layout(), id, by), function () { return host.name(id) + ' replaced by ' + host.name(by) + '.'; }, [by, 'more']);
    }
    // what: the button of a tile, by its data-do.
    function focusOn(at) {
      var all = stage.querySelectorAll('[data-do="' + at[1] + '"]');
      for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-id') === at[0]) { all[i].focus(); return; }
    }

    // ---------- short, calm motion ----------
    function spots() {
      var out = {}, l = host.layout(), all = L.all(l);
      for (var i = 0; i < all.length; i++) if (!L.isHidden(l, all[i])) { var c = host.card(all[i]); out[all[i]] = [c.offsetLeft, c.offsetTop]; }
      return out;
    }
    function shift(id, x, y, glides) {
      var els = [host.card(id), frames[id]];
      for (var i = 0; i < 2; i++) if (els[i]) {
        els[i].style.transition = glides ? 'transform ' + MS + 'ms ease-out' : 'none';
        els[i].style.transform = x || y ? 'translate(' + x + 'px,' + y + 'px)' : 'none';
      }
    }
    function rest(id) {
      var els = [host.card(id), frames[id]];
      for (var i = 0; i < 2; i++) if (els[i]) { els[i].style.transition = els[i].style.transform = ''; els[i].className = els[i].className.replace(/ lifted/g, ''); }
    }
    function glide(before, from) {
      var now = spots(), moved = [], id;
      for (id in now) if (before[id]) {
        var x = before[id][0] - now[id][0], y = before[id][1] - now[id][1];
        if (from && from.id === id) { x += from.x; y += from.y; }
        if (x || y) { shift(id, x, y); moved.push(id); }
      }
      if (!moved.length) return;
      stage.offsetWidth;                              // start from here
      for (var i = 0; i < moved.length; i++) shift(moved[i], 0, 0, true);
      setTimeout(function () { for (var i = 0; i < moved.length; i++) if (!drag || drag.id !== moved[i]) rest(moved[i]); }, MS + 20);
    }

    // ---------- dragging ----------
    // With the mouse a tile can be grabbed anywhere. Fingers use the handle, so the rest still scrolls.
    // On phones the rows of the list are dragged in the same way.
    function targetOf(el) { return upTo(el, function (e) { return e.getAttribute('data-tile'); }); }
    function tileEl(id) { return host.phone() ? rowOf(id) : frames[id]; }
    function rowOf(id) { var all = list.querySelectorAll('[data-tile]'); for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-tile') === id) return all[i]; return null; }
    function down(e) {
      if (busy || drag || e.button || state) return;
      var button = upTo(e.target, function (el) { return el.getAttribute('data-do') || el.getAttribute('role') === 'menu'; }), grip = button && button.getAttribute('data-do') === 'grip';
      var tile = targetOf(e.target), id = tile && tile.getAttribute('data-tile');
      if (!id || !L.groupOf(host.layout(), id) || (!grip && (button || e.pointerType !== 'mouse' || host.phone()))) return;
      drag = { id: id, el: tile, pointer: e.pointerId, x: e.clientX, y: e.clientY, on: false, over: null, scale: tile.getBoundingClientRect().width / tile.offsetWidth || 1, scroll: scrolled() };
      if (!grip) e.preventDefault();                  // no text selection
    }
    function scrolled() { return window.pageYOffset || html.scrollTop || 0; }
    function mark() {
      var l = host.layout(), all = L.all(l);
      for (var i = 0; i < all.length; i++) {
        var el = tileEl(all[i]);
        if (!el) continue;
        el.className = el.className.replace(/ (can|over)(?= |$)/g, '') + (drag && drag.on && L.canSwap(l, drag.id, all[i]) ? ' can' + (drag.over === all[i] ? ' over' : '') : '');
      }
    }
    function moved(e) {
      if (!drag || e.pointerId !== drag.pointer) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y + scrolled() - drag.scroll, l = host.layout(), all = L.all(l);
      if (!drag.on) {
        if (Math.abs(dx) + Math.abs(dy) < 5) return;
        drag.on = true; closeMenu();
        try { drag.el.setPointerCapture(e.pointerId); } catch (err) {}
        if (host.phone()) drag.el.className += ' lifted';
        else { drag.el.className += ' lifted'; host.card(drag.id).className += ' lifted'; }
      }
      drag.dx = dx / drag.scale; drag.dy = dy / drag.scale;
      if (host.phone()) drag.el.style.transform = 'translate(0,' + drag.dy + 'px)'; else shift(drag.id, drag.dx, drag.dy);
      drag.over = null;
      for (var i = 0; i < all.length; i++) {
        var el = L.canSwap(l, drag.id, all[i]) && tileEl(all[i]), r = el && el.getBoundingClientRect();
        if (r && r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) drag.over = all[i];
      }
      mark();
      e.preventDefault();
    }
    function up(e) {
      if (!drag || e.pointerId !== drag.pointer) return;
      if (drag.on) { dropped = new Date().getTime(); drop(e.type === 'pointerup'); } else drag = null;
    }
    var dropped = 0;
    function drop(ok) {
      var d = drag, to = ok && d.over;
      drag = null; mark();
      if (host.phone()) { d.el.style.transform = ''; d.el.className = d.el.className.replace(/ lifted/g, ''); }
      if (to) {
        if (!host.phone() && still()) rest(d.id);
        swapped(d.id, to, { id: d.id, x: d.dx, y: d.dy });
      }
      else {
        say(host.name(d.id) + ' is back in its place.');
        if (host.phone()) return;
        if (still()) { rest(d.id); return; }
        shift(d.id, 0, 0, true);
        setTimeout(function () { if (!drag || drag.id !== d.id) rest(d.id); }, MS + 20);
      }
    }

    // ---------- the menu of a tile ----------
    function item(act, id, text, on, more) {
      return '<button type="button" role="menuitem" tabindex="-1" data-do="' + act + '" data-id="' + esc(id) + '"' + (on ? '' : ' aria-disabled="true"') + (more || '') + '>' + text + '</button>';
    }
    function drawMenu() {
      for (var id in frames) {
        var f = frames[id], box = f.querySelector('.editmenu'), is = !!open && open.id === id, l = host.layout();
        f.querySelector('[data-do="more"]').setAttribute('aria-expanded', is ? 'true' : 'false');
        f.className = f.className.replace(/ open/g, '') + (is ? ' open' : '');
        if (!is) { box.style.display = 'none'; box.innerHTML = ''; continue; }
        var h = '', others = L.choices(l, id);
        if (open.pick) {
          h = '<p class="caption">Replace with</p>';
          for (var i = 0; i < others.length; i++) h += item('pick', id, esc(host.name(others[i])), true, ' data-by="' + esc(others[i]) + '"');
        } else {
          if (L.groupOf(l, id)) h = item('left', id, 'Move left', !!L.neighbour(l, id, -1)) + item('right', id, 'Move right', !!L.neighbour(l, id, 1));
          h += item('replace', id, 'Replace', others.length > 0) + item('hide', id, 'Hide', true);
        }
        box.setAttribute('aria-label', open.pick ? 'Replace ' + host.name(id) + ' with' : host.name(id));
        box.innerHTML = h; box.style.display = 'block';
      }
    }
    function openMenu(id, pick) {
      open = { id: id, pick: !!pick };
      drawMenu();
      frames[id].querySelector('.editmenu button').focus();
    }
    function closeMenu(focus) {
      if (!open) return;
      var id = open.id;
      open = null; drawMenu();
      if (focus) focusOn([id, 'more']);
    }
    function menuKey(e, key) {
      var all = frames[open.id].querySelectorAll('.editmenu button'), at = -1, i;
      for (i = 0; i < all.length; i++) if (all[i] === document.activeElement) at = i;
      if (key === 27) { if (open.pick) openMenu(open.id); else closeMenu(true); return stop(e); }
      if (key === 9) { closeMenu(true); return; }
      if (key === 40) i = (at + 1) % all.length; else if (key === 38) i = (at + all.length - (at < 0 ? 0 : 1)) % all.length;
      else if (key === 36) i = 0; else if (key === 35) i = all.length - 1; else return;
      all[i].focus();
      return stop(e);
    }

    // ---------- drawing ----------
    function drawBar() {
      var a = document.activeElement, had = a && bar.contains(a) && a.getAttribute('data-do'), h;
      function link(act, text, cls) { return '<button type="button" class="caption' + (cls || '') + '" data-do="' + act + '">' + text + '</button>'; }
      if (state === 'reset') h = '<span role="alertdialog" aria-labelledby="editAsk"><span id="editAsk">Reset to the default layout?</span> ' + link('keep', 'Keep mine') + ' \u00b7 ' + link('doreset', 'Reset') + '</span>';
      else h = (problem ? '<span class="editnote" role="alert"><i class="dot down"></i>' + problem + '</span>' : '') +
        (busy ? '<span role="status">Saving</span>' : link('done', 'Done', ' main') + ' \u00b7 ' + link('cancel', 'Cancel') + ' \u00b7 ' + link('reset', 'Reset to default'));
      bar.innerHTML = h;
      if (had) { var again = bar.querySelector('[data-do="' + had + '"]') || bar.querySelector('button'); if (again) again.focus(); }
    }
    function drawFrames() {
      var l = host.layout(), all = L.all(l), on = {}, i, id, f, phone = host.phone();
      for (i = 0; i < all.length && !phone; i++) if (!L.isHidden(l, all[i])) on[all[i]] = 1;
      for (id in frames) if (!on[id]) { stage.removeChild(frames[id]); delete frames[id]; }
      for (i = 0; i < all.length; i++) {
        id = all[i];
        if (!on[id]) continue;
        var card = host.card(id), group = L.groupOf(l, id);
        f = frames[id];
        if (!f) {
          f = frames[id] = add(stage, 'div', 'editframe' + (group ? ' moves' : ''));
          f.setAttribute('data-tile', id); f.setAttribute('role', 'group');
          f.innerHTML = '<div class="edittools">' + (group ? '<button type="button" data-do="grip" data-id="' + esc(id) + '" title="Drag to swap">' + DOTS + '</button>' : '') +
            '<button type="button" data-do="more" data-id="' + esc(id) + '" title="Options" aria-haspopup="menu">' + MORE + '</button></div><div class="editmenu" role="menu"></div>';
        }
        // Tab follows what is on screen.
        stage.insertBefore(f, strip);
        f.setAttribute('aria-label', host.name(id) + (where(id) ? ', ' + where(id) : ''));
        f.querySelector('[data-do="more"]').setAttribute('aria-label', host.name(id) + ' options');
        if (group) f.querySelector('[data-do="grip"]').setAttribute('aria-label', 'Move ' + host.name(id) + ', ' + where(id) + '. Use the arrow keys');
        var s = f.style, from = card.style;
        s.left = from.left; s.top = from.top; s.width = from.width; s.height = from.height;
      }
    }
    function drawStrip() {
      var l = host.layout(), off = L.hiddenTiles(l), h = '<span class="caption">Hidden tiles</span>';
      for (var i = 0; i < off.length; i++) h += '<button type="button" data-do="back" data-id="' + esc(off[i]) + '" aria-label="Add back ' + esc(host.name(off[i])) + '"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>' + esc(host.name(off[i])) + '</button>';
      if (!off.length) h += '<span class="caption none">None</span>';
      strip.innerHTML = h;
    }
    function drawList() {
      var l = host.layout(), h = '', groups = [['Weather', ['weather']], ['Markets', l.markets], ['Bottom row', l.bottom]];
      if (!host.phone()) { list.innerHTML = ''; return; }
      function b(act, id, svg, label, on) { return '<button type="button" data-do="' + act + '" data-id="' + esc(id) + '" aria-label="' + label + '"' + (on ? '' : ' aria-disabled="true"') + '>' + svg + '</button>'; }
      for (var g = 0; g < groups.length; g++) {
        h += '<h2 class="label">' + groups[g][0] + '</h2><ul>';
        for (var i = 0; i < groups[g][1].length; i++) {
          var id = groups[g][1][i], name = esc(host.name(id)), on = !L.isHidden(l, id);
          h += '<li data-tile="' + esc(id) + '"' + (on ? '' : ' class="off"') + '>' + (g ? b('grip', id, DOTS, 'Move ' + name + ', ' + where(id) + '. Use the arrow keys', true) : '') + '<span class="editname">' + name + '</span>' +
            (g ? b('left', id, UP, 'Move ' + name + ' up', i > 0) + b('right', id, DOWN, 'Move ' + name + ' down', i < groups[g][1].length - 1) : '') +
            '<button type="button" class="switch" role="switch" aria-checked="' + on + '" data-do="show" data-id="' + esc(id) + '" aria-label="Show ' + name + '"><i></i></button></li>';
        }
        h += '</ul>';
      }
      list.innerHTML = h;
    }
    // The page was laid out again: new layout, new size, or both. Keeps the focus where it was.
    function sync() {
      if (closed) return;
      if (drag && drag.on && host.phone() !== (drag.el.nodeName === 'LI')) drag = null;   // turned the tablet meanwhile
      if (drag && drag.on) return;
      var a = document.activeElement, at = a && stage.contains(a) && a.getAttribute('data-id') ? [a.getAttribute('data-id'), a.getAttribute('data-do')] : null;
      drawFrames(); drawStrip(); drawList(); drawBar(); drawMenu();
      if (at && document.activeElement !== a) focusOn(at);
    }

    // ---------- done, cancel, reset ----------
    function done() {
      if (busy) return;
      closeMenu(); busy = true; problem = '';
      drawBar();
      html.className += ' saving';
      var over = false, timer = setTimeout(function () { end('slow'); }, 15000);
      function end(err) {
        if (over || closed) return;
        over = true; clearTimeout(timer); busy = false;
        html.className = html.className.replace(/ saving/g, '');
        if (!err) { say('Layout saved.'); close(); return; }
        // Signing in happens in another tab, so the changes here stay.
        problem = err === 'Sign in first' ? 'You\u2019re signed out. <a href="api/auth/login" target="_blank" rel="noopener">Sign in</a>, then <button type="button" class="caption" data-do="retry">Retry</button>' :
          'Couldn\u2019t save your layout. <button type="button" class="caption" data-do="retry">Retry</button>';
        drawBar();
        bar.querySelector('[data-do="retry"]').focus();
      }
      host.save(host.layout(), end);
    }
    function close() {
      closed = true;
      if (drag && drag.on) rest(drag.id);
      drag = null;
      html.className = html.className.replace(/ (editing|saving)(?= |$)/g, '');
      for (var i = 0; i < quiet.length; i++) quiet[i].removeAttribute('inert');
      for (var id in frames) { rest(id); stage.removeChild(frames[id]); }
      stage.removeChild(strip); stage.removeChild(list);
      bar.innerHTML = '';
      document.removeEventListener('pointermove', moved, false);
      document.removeEventListener('pointerup', up, false);
      document.removeEventListener('pointercancel', up, false);
      document.removeEventListener('mousedown', outside, false);
      setTimeout(function () { document.body.removeChild(live); }, 2000);
      host.close();
    }
    function ask(on) { closeMenu(); state = on ? 'reset' : ''; drawBar(); bar.querySelector('[data-do="' + (on ? 'keep' : 'reset') + '"]').focus(); }

    function click(e) {
      var b = upTo(e.target, function (el) { return el.getAttribute('data-do'); });
      if (!b || busy || new Date().getTime() - dropped < 50 || b.getAttribute('aria-disabled') === 'true') return;
      var act = b.getAttribute('data-do'), id = b.getAttribute('data-id');
      if (act === 'done' || act === 'retry') done();
      else if (act === 'cancel') close();
      else if (act === 'reset') ask(true);
      else if (act === 'keep') ask(false);
      else if (act === 'doreset') { state = ''; change(host.base(), function () { return 'Default layout. Choose Done to save it.'; }); bar.querySelector('[data-do="done"]').focus(); }
      else if (act === 'more' || (act === 'grip' && !host.phone())) { if (open && open.id === id) closeMenu(true); else openMenu(id); }
      else if (act === 'left' || act === 'right') { move(id, act === 'left' ? -1 : 1); if (host.phone()) focusOn([id, act]); }
      else if (act === 'replace') openMenu(id, true);
      else if (act === 'pick') replace(id, b.getAttribute('data-by'));
      else if (act === 'hide') hide(id);
      else if (act === 'back') show(id);
      else if (act === 'show') { if (L.isHidden(host.layout(), id)) show(id); else hide(id); }
    }
    function outside(e) { if (open && !upTo(e.target, function (el) { return / editmenu |^editmenu/.test(el.className) || el.getAttribute('data-do'); })) closeMenu(); }

    // Esc closes one thing at a time: a drag, a menu, the question, and then edit mode without saving.
    function key(e, k) {
      if (busy) return;
      if (drag && drag.on) { if (k === 27) { drop(false); return stop(e); } return; }
      if (open) return menuKey(e, k);
      if (k === 27) { if (state) ask(false); else close(); return stop(e); }
      var a = document.activeElement;
      if (k >= 37 && k <= 40 && a && a.getAttribute('data-do') === 'grip') { move(a.getAttribute('data-id'), k < 39 ? -1 : 1); return stop(e); }
    }

    bar.onclick = strip.onclick = list.onclick = click;
    stage.addEventListener('click', function (e) { if (!closed && upTo(e.target, function (el) { return / editframe|^editframe/.test(el.className); })) click(e); }, false);
    stage.addEventListener('pointerdown', function (e) { if (!closed) down(e); }, false);
    document.addEventListener('pointermove', moved, false);
    document.addEventListener('pointerup', up, false);
    document.addEventListener('pointercancel', up, false);
    document.addEventListener('mousedown', outside, false);

    return { sync: sync, key: key, focus: function () { window.scrollTo(0, 0); bar.querySelector('button').focus(); say('Customize mode. Your changes are saved when you choose Done.'); } };
  };
})();
