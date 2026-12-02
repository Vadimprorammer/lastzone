/* LAST ZONE - Alpha 3.0 hotbar.
   Rebuilt from scratch: six separate cells, each a fixed DOM element with its own index (data-slot).
   One input path: Pointer Events on each cell (touch/mouse/pen). Older browsers without Pointer Events
   fall back to touchstart + mousedown. The slot is never computed from coordinates over the whole bar.
   The cell elements are created once and never replaced, so a tap can never land on a stale element.
   Selection state lives in one place (LZ.game.sel); highlight, held item and item use read it. */
'use strict';
(function(){
  var H = LZ.Hotbar = { cells: [], slots: [], N: 6, diag: false, last: { pressed: -1, type: '-', target: '-' } };
  function $(id){ return document.getElementById(id); }
  H.init = function(){
    var bar = $('hotbar'); if (!bar || H.cells.length) return;
    bar.innerHTML = '';
    for (var i = 0; i < H.N; i++){
      var cell = document.createElement('div');
      cell.className = 'hcell'; cell.setAttribute('data-slot', String(i)); cell.setAttribute('role', 'button'); cell.setAttribute('aria-label', 'Ячейка ' + (i + 1));
      // the visual slot sits inside the hit area: taps on the cell's edges still count
      var s = document.createElement('div'); s.className = 'slot hslot'; s.dataset.c = 'p'; s.dataset.i = i;
      s.innerHTML = '<img draggable="false" alt=""><span class="cnt"></span><div class="dur"><div></div></div><span class="key">' + (i + 1) + '</span>';
      cell.appendChild(s); bar.appendChild(cell);
      H.cells.push(cell); H.slots.push(s);
      bind(cell, i);
    }
    var dev = /[?&]dev=1/.test(location.search) || (LZ.game && LZ.game.settings && LZ.game.settings.dev);
    H.setDiag(!!dev);
  };
  function bind(cell, idx){
    var handler = function(e){
      // one tap = one selection; stop the event before the camera/look zone can see it
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      H.select(idx, e.type + (e.pointerType ? ':' + e.pointerType : ''), e);
    };
    if (window.PointerEvent){
      cell.addEventListener('pointerdown', handler, { passive: false });
      // swallow the follow-up events of the same tap so nothing else reacts to it
      ['pointerup', 'pointercancel', 'click', 'contextmenu'].forEach(function(t){ cell.addEventListener(t, function(e){ e.stopPropagation(); if (t !== 'pointerup' && e.cancelable) e.preventDefault(); }); });
    } else {
      cell.addEventListener('touchstart', handler, { passive: false });
      cell.addEventListener('mousedown', handler);
    }
  }
  // the single entry point for every way of choosing a slot (tap, click, keys 1-6, mouse wheel)
  H.select = function(i, type, e){
    var game = LZ.game; if (!game || !game.inv) return;
    i = Math.max(0, Math.min(H.N - 1, i | 0));
    H.last.pressed = i; H.last.type = type || '-';
    if (e && e.clientX !== undefined && document.elementFromPoint){ var t = document.elementFromPoint(e.clientX, e.clientY); H.last.target = t ? (t.className && typeof t.className === 'string' ? t.tagName.toLowerCase() + '.' + t.className.split(' ')[0] : t.tagName.toLowerCase() + (t.id ? '#' + t.id : '')) : '-'; }
    else if (e && e.touches && e.touches[0]){ H.last.target = 'touch'; }
    if (game.state !== 'play'){ H.updateDiag(); return; }
    var changed = game.sel !== i;
    game.sel = i;                             // 1) single selection state
    if (LZ.Build && LZ.Build.placing) LZ.Build.cancel();
    H.highlight();                            // 2) highlight right now
    if (LZ.ui && LZ.ui.refreshInv) LZ.ui.refreshInv(); // 3) inventory views + held item (view model reads game.sel)
    if (changed && LZ.audio) LZ.audio.sfx('click');
    H.cells[i].classList.remove('tap'); void H.cells[i].offsetWidth; H.cells[i].classList.add('tap');
    game.dirty = true;
    H.updateDiag();
  };
  H.highlight = function(){ var sel = LZ.game ? LZ.game.sel : 0; for (var k = 0; k < H.slots.length; k++) H.slots[k].classList.toggle('sel', k === sel); };
  // fills the six cells from the player's inventory (slots 0-5)
  H.render = function(fill){
    if (!H.cells.length) H.init();
    var inv = LZ.game && LZ.game.inv; if (!inv) return;
    for (var k = 0; k < H.N; k++) fill(H.slots[k], inv.slots[k]);
    H.highlight(); if (H.diag) H.updateDiag();
  };
  // ---------- diagnostics (developer mode only) ----------
  H.setDiag = function(on){
    H.diag = !!on; var d = $('hbDiag');
    if (!d && on){ d = document.createElement('div'); d.id = 'hbDiag'; document.body.appendChild(d); }
    if (d) d.style.display = on ? 'block' : 'none';
    document.body.classList.toggle('hbdiag', H.diag);
    H.updateDiag();
  };
  H.updateDiag = function(){
    if (!H.diag) return; var d = $('hbDiag'); if (!d) return;
    var sel = LZ.game ? LZ.game.sel : '-', it = LZ.game && LZ.game.inv ? LZ.game.inv.slots[sel] : null;
    d.textContent = 'HOTBAR · нажата: ' + (H.last.pressed >= 0 ? H.last.pressed + 1 : '-') + ' · выбрана: ' + (sel + 1) + ' · событие: ' + H.last.type + ' · элемент: ' + H.last.target + ' · предмет: ' + (it ? LZ.ITEMS[it.id].n : 'пусто');
  };
})();
