/* LAST ZONE - DOM user interface: HUD, inventory, crafting, building, storage, map, menus */
'use strict';
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var UI = LZ.ui = { open: null, sel: null, filter: 'all', tab: 'inv', crafting: false };
  var I = LZ.ITEMS;
  function el(tag, cls, html){ var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  UI.show = function(id, on){ $(id).classList.toggle('hidden', !on); };
  UI.anyPanel = function(){ return !!UI.open; };

  UI.init = function(){
    // stats
    var stats = [['hp', '❤', 'Здоровʼя'], ['food', '🍖', 'Голод'], ['water', '💧', 'Спрага'], ['stam', '⚡', 'Выносливость'], ['energy', '☾', 'Энергия'], ['temp', '🌡', 'Температура']];
    var sc = $('stats');
    stats.forEach(function(s){
      var row = el('div', 'stat s-' + s[0]); row.title = s[2];
      row.innerHTML = '<span class="si">' + s[1] + '</span><div class="bar"><div class="fill"></div></div><span class="sv"></span>';
      sc.appendChild(row); UI['st_' + s[0]] = { fill: row.querySelector('.fill'), val: row.querySelector('.sv'), row: row };
    });
    // hotbar — slots are static buttons in HTML (Alpha 3.0); only fill + select styling
    UI.hot = [];
    for (var i = 0; i < 6; i++){
      var s = document.getElementById('hb' + i);
      if (!s){
        // fallback if HTML missing
        s = slotEl('p', i); s.classList.add('hslot'); s.id = 'hb' + i;
        s.insertAdjacentHTML('beforeend', '<span class="key">' + (i + 1) + '</span>');
        $('hotbar').appendChild(s);
      }
      s.dataset.c = 'p'; s.dataset.i = String(i);
      UI.hot.push(s);
    }
    // compass
    var cs = $('compassStrip'), dirs = ['Пн', '·', 'ПнСх', '·', 'Сх', '·', 'ПдСх', '·', 'Пд', '·', 'ПдЗх', '·', 'Зх', '·', 'ПнЗх', '·'];
    var html = ''; for (var r = 0; r < 3; r++) dirs.forEach(function(d){ html += '<span>' + d + '</span>'; });
    cs.innerHTML = html;
    // inventory panel
    $('invTabs').addEventListener('click', function(e){ var t = e.target.closest('[data-tab]'); if (t){ LZ.audio.sfx('click'); UI.setTab(t.dataset.tab); } });
    var chips = $('invChips');
    Object.keys(LZ.CATS).forEach(function(k){ var c = el('button', 'chip' + (k === 'all' ? ' on' : ''), LZ.CATS[k]); c.dataset.cat = k; chips.appendChild(c); });
    chips.addEventListener('click', function(e){ var c = e.target.closest('.chip'); if (!c) return; UI.filter = c.dataset.cat; chips.querySelectorAll('.chip').forEach(function(x){ x.classList.toggle('on', x === c); }); UI.refreshInv(); });
    var grid = $('invGrid'); UI.invSlots = [];
    for (i = 0; i < 30; i++){ var se = slotEl('p', i); if (i < 6) se.classList.add('hb'); grid.appendChild(se); UI.invSlots.push(se); }
    var sgrid = $('stGrid'), pgrid = $('stPGrid'); UI.stSlots = []; UI.stPSlots = [];
    for (i = 0; i < 20; i++){ var a = slotEl('s', i); sgrid.appendChild(a); UI.stSlots.push(a); }
    for (i = 0; i < 30; i++){ var b = slotEl('p', i); pgrid.appendChild(b); UI.stPSlots.push(b); }
    document.querySelectorAll('[data-close]').forEach(function(b){ b.addEventListener('click', function(){ LZ.audio.sfx('click'); UI.closeAll(); }); });
    initDrag();
  };
  function slotEl(c, i){
    var s = el('div', 'slot'); s.dataset.c = c; s.dataset.i = i;
    s.innerHTML = '<img draggable="false" alt=""><span class="cnt"></span><div class="dur"><div></div></div>';
    return s;
  }
  function fillSlot(s, item){
    var img = s.firstChild, cnt = s.children[1], dur = s.children[2];
    if (!item){ img.style.visibility = 'hidden'; cnt.textContent = ''; dur.style.display = 'none'; s.title = ''; s.classList.remove('filled'); return; }
    var def = I[item.id]; img.src = LZ.icon(item.id); img.style.visibility = 'visible'; s.classList.add('filled');
    cnt.textContent = item.n > 1 ? item.n : ''; s.title = def.n;
    if (def.tool && def.tool.dur){ dur.style.display = 'block'; dur.firstChild.style.width = Math.max(0, item.d / def.tool.dur * 100) + '%'; } else dur.style.display = 'none';
  }
  // ---------- drag & drop / tap-to-move ----------
  function container(c){ return c === 's' ? (UI.storage && UI.storage.inv) : LZ.game.inv; }
  function initDrag(){
    var drag = null, ghost = $('dragIcon');
    document.addEventListener('pointerdown', function(e){
      var s = e.target.closest && e.target.closest('.slot'); if (!s || s.classList.contains('hslot')) return;
      var inv = container(s.dataset.c); if (!inv || !inv.slots[+s.dataset.i]) { if (UI.sel) tapSlot(s); return; }
      drag = { s: s, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
    });
    document.addEventListener('pointermove', function(e){
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8){
        drag.moved = true; var it = container(drag.s.dataset.c).slots[+drag.s.dataset.i];
        ghost.src = LZ.icon(it.id); ghost.style.display = 'block'; drag.s.classList.add('dragging');
      }
      if (drag.moved){ ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; }
    });
    document.addEventListener('pointerup', function(e){
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag; drag = null; ghost.style.display = 'none'; d.s.classList.remove('dragging');
      if (!d.moved){ tapSlot(d.s); return; }
      var t = document.elementFromPoint(e.clientX, e.clientY), ts = t && t.closest && t.closest('.slot');
      if (ts && !ts.classList.contains('hslot')) moveItem(d.s.dataset.c, +d.s.dataset.i, ts.dataset.c, +ts.dataset.i);
    });
  }
  function moveItem(c1, i1, c2, i2){
    var a = container(c1), b = container(c2); if (!a || !b) return;
    a.move(i1, i2, b); UI.sel = null; LZ.audio.sfx('click'); UI.refreshInv(); LZ.game.dirty = true;
    if (UI.open === 'storage' && UI.storage && (c1 === 's' || c2 === 's') && LZ.game.mpChestChanged) LZ.game.mpChestChanged(UI.storage);
  }
  function tapSlot(s){
    var c = s.dataset.c, i = +s.dataset.i, inv = container(c);
    if (UI.open === 'storage'){ // quick transfer
      var it = inv.slots[i]; if (!it) return;
      var other = c === 's' ? LZ.game.inv : UI.storage.inv;
      var left = other.add(it.id, it.n, it.d);
      if (left > 0) { it.n = left; UI.notify(null, 'Нет места', 'warn'); } else inv.slots[i] = null;
      LZ.audio.sfx('click'); UI.refreshInv(); LZ.game.dirty = true;
      if (LZ.game.mpChestChanged) LZ.game.mpChestChanged(UI.storage); // multiplayer: the chest is shared
      return;
    }
    if (UI.sel && (UI.sel.c !== c || UI.sel.i !== i)){ moveItem(UI.sel.c, UI.sel.i, c, i); return; }
    if (UI.sel && UI.sel.c === c && UI.sel.i === i){ UI.sel = null; UI.refreshInv(); return; }
    if (!inv.slots[i]) return;
    UI.sel = { c: c, i: i }; LZ.audio.sfx('click'); UI.refreshInv();
  }
  UI.refreshInv = function(){
    var inv = LZ.game.inv, sel = LZ.game.sel;
    for (var i = 0; i < 6; i++){ fillSlot(UI.hot[i], inv.slots[i]); UI.hot[i].classList.toggle('sel', i === sel); }
    if (UI.open === 'inv'){
      UI.invSlots.forEach(function(s, k){
        var it = inv.slots[k]; fillSlot(s, it);
        s.classList.toggle('dim', !!(it && UI.filter !== 'all' && I[it.id].cat !== UI.filter));
        s.classList.toggle('picked', !!(UI.sel && UI.sel.c === 'p' && UI.sel.i === k));
      });
      UI.details();
      if (UI.tab === 'craft') UI.renderCraft();
      if (UI.tab === 'build') UI.renderBuild();
    }
    if (UI.open === 'storage'){
      UI.stSlots.forEach(function(s, k){ fillSlot(s, UI.storage.inv.slots[k]); });
      UI.stPSlots.forEach(function(s, k){ fillSlot(s, inv.slots[k]); });
    }
  };
  UI.details = function(){
    var box = $('invDetails'), inv = LZ.game.inv;
    if (!UI.sel || UI.sel.c !== 'p' || !inv.slots[UI.sel.i]){ box.innerHTML = '<div class="muted">Выберите предмет. Перетащите или коснитесь двух ячеек, чтобы переместить. Ячейки 1–6 — панель быстрого доступа.</div>'; return; }
    var it = inv.slots[UI.sel.i], def = I[it.id];
    var h = '<div class="dt"><img src="' + LZ.icon(it.id) + '"><div><b>' + def.n + '</b><div class="muted">' + LZ.CATS[def.cat] + (it.n > 1 ? ' · ' + it.n + ' шт.' : '') + (it.d !== undefined ? ' · прочность ' + Math.ceil(it.d) + '/' + def.tool.dur : '') + '</div></div></div><p>' + def.d + '</p>';
    if (LZ.SOURCES[it.id]) h += '<div class="src">Де взяти: ' + LZ.SOURCES[it.id] + '</div>';
    if (def.use){ var u = def.use, eff = []; if (u.hunger) eff.push('+' + u.hunger + ' сытость'); if (u.thirst) eff.push('+' + u.thirst + ' вода'); if (u.hp) eff.push('+' + u.hp + ' здоровʼя'); if (u.risk) eff.push('риск отравления'); h += '<div class="muted">' + eff.join(', ') + '</div>'; }
    h += '<div class="btns">';
    if (def.use) h += '<button data-a="use">' + (def.cat === 'med' ? 'Застосувати' : (def.use.thirst > def.use.hunger || (def.use.thirst && !def.use.hunger) ? 'Випити' : 'Зʼїсти')) + '</button>';
    if (def.build) h += '<button data-a="place">Разместить</button>';
    if (UI.sel.i >= 6) h += '<button data-a="tohot">На панель</button>';
    else h += '<button data-a="equip">Взяти в руки</button>';
    if (it.n > 1) h += '<button data-a="split">Разделить</button>';
    h += '<button data-a="drop" class="danger">Викинути</button></div>';
    box.innerHTML = h;
    box.querySelectorAll('button').forEach(function(b){ b.addEventListener('click', function(){ UI.itemAction(b.dataset.a); }); });
  };
  UI.itemAction = function(a){
    var inv = LZ.game.inv, i = UI.sel.i, it = inv.slots[i]; if (!it) return;
    LZ.audio.sfx('click');
    if (a === 'use'){ LZ.game.consume(i); }
    if (a === 'place'){ UI.closeAll(); LZ.Build.start(i); }
    if (a === 'equip'){ LZ.game.sel = i; UI.closeAll(); }
    if (a === 'tohot'){ var t = LZ.game.sel; inv.move(i, t); UI.sel = { c: 'p', i: t }; }
    if (a === 'split'){ var f = inv.firstFree(); if (f >= 0){ var h = Math.floor(it.n / 2); it.n -= h; inv.slots[f] = { id: it.id, n: h }; } }
    if (a === 'drop'){ inv.slots[i] = null; UI.sel = null; UI.notify(null, 'Викинуто: ' + I[it.id].n); }
    LZ.game.dirty = true; UI.refreshInv();
  };
  // ---------- crafting ----------
  UI.renderCraft = function(){
    var list = $('craftList'), inv = LZ.game.inv, st = LZ.game.stations(), h = '';
    LZ.RECIPES.forEach(function(r, idx){
      if (UI.craftFilter && r.st !== UI.craftFilter) return;
      var def = I[r.out], can = inv.has(r.req), stOk = !r.st || st[r.st];
      var req = Object.keys(r.req).map(function(k){ var have = inv.count(k); return '<span class="req ' + (have >= r.req[k] ? 'ok' : 'no') + '" title="' + (LZ.SOURCES[k] || '') + '"><img src="' + LZ.icon(k) + '">' + I[k].n + ' ' + have + '/' + r.req[k] + '</span>'; }).join('');
      var miss = Object.keys(r.req).filter(function(k){ return inv.count(k) < r.req[k]; }).map(function(k){ return '<div class="src">' + I[k].n + ': ' + (LZ.SOURCES[k] || '') + '</div>'; }).join('');
      h += '<div class="recipe' + (can && stOk ? '' : ' off') + '"><img class="ri" src="' + LZ.icon(r.out) + '"><div class="rb"><b>' + def.n + '</b><div class="use">' + def.d + '</div><div class="rq">' + req + '</div>' + (can ? '' : miss) + (r.st ? '<div class="stn ' + (stOk ? 'ok' : 'no') + '">' + (r.st === 'fire' ? '🔥 Костёр' : '🔨 Верстак') + (stOk ? '' : ' - ' + LZ.STATION_NAMES[r.st]) + '</div>' : '') + '</div><button data-r="' + idx + '"' + (can && stOk && !UI.crafting ? '' : ' disabled') + '>Створити</button></div>';
    });
    list.innerHTML = h;
    list.querySelectorAll('button[data-r]').forEach(function(b){ b.addEventListener('click', function(){ UI.craft(+b.dataset.r); }); });
  };
  UI.craft = function(idx){
    var r = LZ.RECIPES[idx], inv = LZ.game.inv; if (UI.crafting || !inv.has(r.req)) return;
    var st = LZ.game.stations(); if (r.st && !st[r.st]) return;
    UI.crafting = true; LZ.audio.sfx('craft');
    var bar = $('craftProg'); bar.style.display = 'block'; bar.firstChild.style.transition = 'none'; bar.firstChild.style.width = '0%';
    setTimeout(function(){ bar.firstChild.style.transition = 'width 0.9s linear'; bar.firstChild.style.width = '100%'; }, 20);
    setTimeout(function(){
      UI.crafting = false; bar.style.display = 'none';
      if (!inv.has(r.req)) { UI.refreshInv(); return; }
      inv.spend(r.req); var left = inv.add(r.out, 1);
      UI.notify(r.out, 'Створено: ' + I[r.out].n); LZ.audio.sfx('craft');
      if (left > 0) UI.notify(null, 'Инвентарь повний - предмет втрачено', 'warn');
      LZ.game.stats.crafted++; LZ.game.dirty = true; UI.refreshInv();
    }, 950);
    UI.renderCraft();
  };
  // ---------- building tab ----------
  UI.renderBuild = function(){
    var list = $('buildList'), inv = LZ.game.inv, st = LZ.game.stations(), h = '';
    Object.keys(LZ.Build.DEFS).forEach(function(type){
      var d = LZ.Build.DEFS[type], kit = d.kit, have = inv.count(kit), rec = LZ.RECIPES.filter(function(r){ return r.out === kit; })[0];
      if ((type === 'doorframe' || type === 'window') && !have) return; // openings are made in a built wall (wall menu)
      var can = rec && inv.has(rec.req) && (!rec.st || st[rec.st]);
      var req = rec ? Object.keys(rec.req).map(function(k){ var hv = inv.count(k); return '<span class="req ' + (hv >= rec.req[k] ? 'ok' : 'no') + '"><img src="' + LZ.icon(k) + '">' + hv + '/' + rec.req[k] + '</span>'; }).join('') : '';
      h += '<div class="recipe' + (have || can ? '' : ' off') + '"><img class="ri" src="' + LZ.icon(kit) + '"><div class="rb"><b>' + d.n + '</b> <span class="muted">в наличии: ' + have + '</span><div class="muted">' + I[kit].d + '</div><div class="rq">' + req + '</div>' + (rec && rec.st ? '<div class="stn ' + (st[rec.st] ? 'ok' : 'no') + '">🔨 Верстак</div>' : '') + '</div>' +
        '<button data-b="' + type + '"' + (have || can ? '' : ' disabled') + '>' + (have ? 'Разместить' : 'Создать и разместить') + '</button></div>';
    });
    list.innerHTML = h;
    list.querySelectorAll('button[data-b]').forEach(function(b){ b.addEventListener('click', function(){ UI.buildPick(b.dataset.b); }); });
  };
  UI.buildPick = function(type){
    var inv = LZ.game.inv, kit = LZ.Build.DEFS[type].kit;
    if (!inv.count(kit)){
      var rec = LZ.RECIPES.filter(function(r){ return r.out === kit; })[0], st = LZ.game.stations();
      if (!rec || !inv.has(rec.req) || (rec.st && !st[rec.st])) return;
      inv.spend(rec.req); if (inv.add(kit, 1) > 0) { UI.notify(null, 'Инвентарь повний', 'warn'); return; }
    }
    var idx = inv.slots.findIndex(function(s){ return s && s.id === kit; });
    UI.closeAll(); LZ.Build.start(idx);
  };
  UI.setTab = function(t){
    UI.tab = t; UI.craftFilter = null;
    document.querySelectorAll('#invTabs [data-tab]').forEach(function(b){ b.classList.toggle('on', b.dataset.tab === t); });
    ['inv', 'craft', 'build'].forEach(function(k){ UI.show('tab_' + k, k === t); });
    UI.refreshInv();
  };
  UI.openInv = function(tab, craftFilter){
    UI.closeAll(true); UI.open = 'inv'; UI.sel = null; UI.show('invPanel', true); UI.setTab(tab || 'inv'); UI.craftFilter = craftFilter || null; UI.refreshInv(); LZ.input.unlock();
  };
  UI.openStorage = function(s, granted){
    // multiplayer: one player at a time uses a chest; the host gives the lock first
    if (LZ.game.mp && !granted && LZ.game.mpOpenStorage){ LZ.game.mpOpenStorage(s); return; }
    UI.closeAll(true); UI.open = 'storage'; UI.storage = s; UI.show('storagePanel', true); UI.refreshInv(); LZ.input.unlock(); };
  UI.closeAll = function(keepLock){
    ['invPanel', 'storagePanel', 'structPanel', 'mapPanel'].forEach(function(p){ UI.show(p, false); });
    if (UI.open === 'storage' && UI.storage && LZ.game.mp && LZ.game.mpCloseStorage) LZ.game.mpCloseStorage(UI.storage);
    var was = UI.open; UI.open = null; UI.sel = null; UI.storage = null;
    if (was && !keepLock && LZ.game.state === 'play') LZ.input.lock();
    UI.refreshInv();
  };
  // ---------- structure panel ----------
  UI.openStruct = function(s){
    UI.closeAll(true); UI.open = 'struct'; UI.structRef = s; LZ.input.unlock();
    UI.renderStruct(); UI.show('structPanel', true);
  };
  UI.renderStruct = function(){
    var s = UI.structRef, d = LZ.Build.DEFS[s.type], h = '<h2>' + d.n + '</h2>', btn = [];
    if (s.type === 'campfire'){
      h += '<p>' + (s.fuel > 0 ? '🔥 Горит. Топливо: ' + Math.ceil(s.fuel) + ' с' : 'Потух. Добавьте топливо, чтобы разжечь.') + '</p><div class="bar big"><div class="fill fire" style="width:' + Math.min(100, s.fuel / 6) + '%"></div></div>';
      btn.push(['stick', 'Подбросить ветки (+60 с)']); btn.push(['wood', 'Подбросить деревину (+150 с)']);
      if (s.fuel > 0) btn.push(['cook', 'Готувати / кипʼятити']);
    }
    if (s.type === 'tent' || s.type === 'shelter' || s.type === 'bed'){ h += '<p>Здесь можно отдохнуть. Сон восстанавливает энергию и устанавливает точку возрождения.</p>'; btn.push(['sleep', 'Спать до утра']); btn.push(['rest', 'Отдохнуть 2 часа']); }
    if (s.type === 'door'){
      h += '<p>Дверь' + (s.latch ? (s.latched ? ' (засов закрыт)' : ' (засов открыт)') : '') + '.</p>';
      if (!s.latch && LZ.game.inv.count('stick')) btn.push(['install_latch', 'Установить засов (палка)']);
      if (s.latch) btn.push(['toggle_latch', s.latched ? 'Открыть засов' : 'Закрыть засов']);
      if (!s.latched) h += '<p class="muted">Чтобы открыть дверь, просто идите на неё - она откроется от толчка и закроется сама.</p>';
    }
    if (s.type === 'workbench'){ h += '<p>Верстак открывает сложные рецепты: стены, палатку, сундук, металлические инструменты.</p>'; btn.push(['bench', 'Відкрити крафт']); }
    if (s.type === 'storage'){ btn.push(['open', 'Відкрити скриню']); }
    if (s.type === 'wall'){ h += '<p>Секция частокола. В ней можно сделать проём:</p>'; btn.push(['make_doorway', 'Создать дверной проём']); btn.push(['make_window', 'Создать оконный проём']); }
    if (s.type === 'doorframe'){
      if (LZ.Build.doorIn(s)) h += '<p>Дверной проём с дверью.</p>';
      else { h += '<p>Пустой дверной проём. В него можно установить деревянную дверь.</p>'; btn.push(['insert_door', 'Установить дверь (' + LZ.game.inv.count('kit_door') + ' в наличии)']); }
    }
    if (s.type === 'window'){ h += '<p>Оконный проём: через него видно, но пройти нельзя.</p>'; }
    if (s.type === 'ceiling'){ h += s.legacy ? '<p>Навес старого образца. Разберите его и поставьте потолок сверху на стены комнаты.</p>' : '<p>Потолочная секция ' + s.w.toFixed(1) + ' × ' + s.d.toFixed(1) + ' м лежит на стенах. Соседние секции ставятся вплотную к ней.</p>'; }
    btn.push(['take', 'Разобрать']);
    h += '<div class="btns">' + btn.map(function(b){ return '<button data-s="' + b[0] + '"' + (b[0] === 'take' ? ' class="danger"' : '') + '>' + b[1] + '</button>'; }).join('') + '<button data-x="1">Закрыть</button></div>';
    var box = $('structBox'); box.innerHTML = h;
    box.querySelector('[data-x]').addEventListener('click', function(){ UI.closeAll(); });
    box.querySelectorAll('[data-s]').forEach(function(b){ b.addEventListener('click', function(){ LZ.audio.sfx('click'); LZ.game.structAction(UI.structRef, b.dataset.s); }); });
  };
  // notes found in the world (text only, no struct)
  UI.openNote = function(title, html){
    UI.closeAll(true); UI.open = 'struct'; UI.structRef = null; LZ.input.unlock();
    var box = $('structBox'); box.innerHTML = '<h2>' + title + '</h2><div class="notetext">' + html + '</div><div class="btns"><button data-x="1">Закрыть</button></div>';
    box.querySelector('[data-x]').addEventListener('click', function(){ UI.closeAll(); });
    UI.show('structPanel', true);
  };
  // ---------- map ----------
  UI.drawMapBase = function(){
    var g = LZ.world.g, N = g.N, cv = document.createElement('canvas'); cv.width = cv.height = N;
    var ctx = cv.getContext('2d'), img = ctx.createImageData(N, N), cols = LZ.world.terrainColors;
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++){
      var k = j * N + i, x = -g.HALF + i * g.CELL, z = -g.HALF + j * g.CELL, h = g.hm[k], w = g.water(x, z), o = k * 4;
      if (w.level > h){ var dp = Math.min(1, (w.level - h) / 10); img.data[o] = 30 - dp * 15; img.data[o + 1] = 70 - dp * 30; img.data[o + 2] = 90 - dp * 20; }
      else { var sh = 0.85 + Math.max(-0.25, Math.min(0.25, (h - g.hm[Math.max(0, k - 1)]) * 0.15)); img.data[o] = cols[k * 3] * 255 * sh; img.data[o + 1] = cols[k * 3 + 1] * 255 * sh; img.data[o + 2] = cols[k * 3 + 2] * 255 * sh; }
      img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    UI.mapBase = cv;
  };
  UI.drawMap = function(){
    var cv = $('mapCv'), ctx = cv.getContext('2d'), g = LZ.world.g, S = cv.width, sc = S / g.SIZE;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(UI.mapBase, 0, 0, S, S);
    var P = function(x, z){ return [(x + g.HALF) * sc, (z + g.HALF) * sc]; };
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
    var disc = LZ.game.discovered;
    function mark(key, x, z, label, col){ if (!disc[key]) return; var p = P(x, z); ctx.fillStyle = col; ctx.fillRect(p[0] - 4, p[1] - 4, 8, 8); ctx.fillStyle = '#eee'; ctx.fillText(label, p[0], p[1] - 8); }
    mark('camp', g.camp.x, g.camp.z, 'Военный лагерь', '#c84');
    g.houses.forEach(function(h, i){ mark('house' + i, h.x, h.z, 'Будинок', '#a86'); });
    g.caves.forEach(function(c, i){ mark('cave' + i, c.x, c.z, 'Печера', '#888'); });
    g.lakes.forEach(function(l, i){ mark('lake' + i, l.x, l.z, 'Озеро', '#4ac'); });
    (g.pois || []).forEach(function(q, i){ if (!q.hidden) mark('poi' + i, q.x, q.z, LZ.POI[q.type] ? LZ.POI[q.type].map : q.n, '#b8a070'); });
    (g.zones || []).forEach(function(zn, i){ mark('zone' + i, zn.x, zn.z, zn.type === 'wolf' ? 'Логово волков' : (zn.type === 'deer' ? 'Олени' : 'Кролики'), zn.type === 'wolf' ? '#c44' : '#8b6'); });
    g.crates.forEach(function(c){ if (c.kind === 'stash' && !LZ.game.looted[c.id]) mark('stash' + c.id, c.x, c.z, 'Тайник', '#dc4'); });
    LZ.Build.list.forEach(function(s){ var p = P(s.x, s.z); ctx.fillStyle = s.type === 'campfire' ? '#f80' : '#dc8'; ctx.fillRect(p[0] - 2, p[1] - 2, 4, 4); });
    var sp = LZ.game.spawn; if (sp.bed){ var bp = P(sp.x, sp.z); ctx.fillStyle = '#6f6'; ctx.fillText('⌂', bp[0], bp[1] + 4); }
    if (LZ.game.mp && LZ.Avatars){ for (var au in LZ.Avatars.map){ var av = LZ.Avatars.map[au]; if (!av.init) continue; var ap = P(av.x, av.z); ctx.fillStyle = '#6cf'; ctx.fillRect(ap[0] - 3, ap[1] - 3, 6, 6); ctx.fillText(av.name, ap[0] + 6, ap[1] + 4); } } // other players
    var pl = LZ.game.player, pp = P(pl.pos.x, pl.pos.z);
    ctx.save(); ctx.translate(pp[0], pp[1]); ctx.rotate(-pl.yaw); ctx.fillStyle = '#ff3'; ctx.strokeStyle = '#000';
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  };
  UI.toggleMap = function(){
    if (UI.open === 'map'){ UI.closeAll(); return; }
    UI.closeAll(true); UI.open = 'map'; UI.show('mapPanel', true); LZ.input.unlock(); UI.drawMap();
  };
  // ---------- HUD ----------
  var hudT = 0;
  UI.hud = function(dt, force){
    hudT -= dt; if (hudT > 0 && !force) return; hudT = 0.12;
    var st = LZ.game.player.stats;
    function set(k, v, txt, low){ var s = UI['st_' + k]; s.fill.style.width = Math.max(0, Math.min(100, v)) + '%'; s.val.textContent = txt; s.row.classList.toggle('low', !!low); }
    set('hp', st.hp, Math.ceil(st.hp), st.hp < 25); set('food', st.food, Math.ceil(st.food), st.food < 20); set('water', st.water, Math.ceil(st.water), st.water < 20);
    set('stam', st.stam, Math.ceil(st.stam), st.stam < 15); set('energy', st.energy, Math.ceil(st.energy), st.energy < 20);
    set('temp', (st.temp - 33) / 6 * 100, st.temp.toFixed(1) + '°', st.temp < 35.2 || st.temp > 38.3);
    UI.st_temp.fill.style.background = st.temp < 35.5 ? '#5aa0d8' : (st.temp > 38 ? '#e05a2a' : '#d8b04a');
    $('clock').textContent = 'День ' + LZ.game.day() + ' · ' + LZ.fmtTime(LZ.game.T % 24);
    var deg = ((-LZ.game.player.yaw * 180 / Math.PI) % 360 + 360) % 360; // 0 = north (-z)
    var strip = $('compassStrip'), unit = 30; // 16 entries per 360deg, each 30px wide -> 480px
    strip.style.transform = 'translateX(' + (-(480 + deg / 360 * 480) + 120 - 15) + 'px)';
    var cold = st.temp < 35.6 ? Math.min(1, (35.6 - st.temp) / 2) : 0;
    $('coldV').style.opacity = cold;
    $('lowV').style.opacity = st.hp < 30 ? (0.35 + 0.25 * Math.sin(Date.now() / 200)) * (1 - st.hp / 30) + 0.2 : 0;
  };
  UI.flash = function(kind){ var v = $('hurtV'); v.style.transition = 'none'; v.style.opacity = 0.7; setTimeout(function(){ v.style.transition = 'opacity 0.6s'; v.style.opacity = 0; }, 30); };
  UI.prompt = function(txt){ var p = $('prompt'); if (UI._pt !== txt){ UI._pt = txt; p.innerHTML = txt || ''; p.style.display = txt ? 'block' : 'none'; } };
  UI.progress = function(v){ var p = $('progress'); if (v === null){ p.style.display = 'none'; return; } p.style.display = 'block'; p.firstChild.style.width = (v * 100) + '%'; };
  UI.notify = function(itemId, text, kind){
    var box = $('notes'), n = el('div', 'note ' + (kind || ''));
    n.innerHTML = (itemId ? '<img src="' + LZ.icon(itemId) + '">' : '') + '<span>' + text + '</span>';
    box.appendChild(n);
    while (box.children.length > (LZ.input.touch ? 3 : 5)) box.removeChild(box.firstChild);
    setTimeout(function(){ n.classList.add('out'); }, 3200);
    setTimeout(function(){ if (n.parentNode) n.parentNode.removeChild(n); }, 3800);
  };
  // pickup animation: the icon flies from the crosshair to its hotbar slot / backpack button
  var flying = 0;
  UI.flyIcon = function(id){
    if (flying > 4 || UI.open) return;
    var inv = LZ.game.inv, idx = -1;
    for (var i = 0; i < 6; i++) if (inv.slots[i] && inv.slots[i].id === id){ idx = i; break; }
    var dest = idx >= 0 ? UI.hot[idx] : (LZ.input.touch ? $('tInv') : UI.hot[LZ.game.sel]);
    if (!dest) return;
    var r = dest.getBoundingClientRect(), img = document.createElement('img');
    img.src = LZ.icon(id); img.className = 'fly'; img.style.left = (window.innerWidth / 2) + 'px'; img.style.top = (window.innerHeight / 2) + 'px';
    document.body.appendChild(img); flying++;
    setTimeout(function(){ img.style.left = (r.left + r.width / 2) + 'px'; img.style.top = (r.top + r.height / 2) + 'px'; img.style.transform = 'scale(0.6)'; img.style.opacity = '0.4'; }, 20);
    setTimeout(function(){ if (img.parentNode) img.parentNode.removeChild(img); flying--; if (idx >= 0){ UI.hot[idx].classList.remove('pulse'); void UI.hot[idx].offsetWidth; UI.hot[idx].classList.add('pulse'); } }, 520);
  };
  UI.buildMode = function(on, name){
    var h = $('buildHint'); h.style.display = on ? 'block' : 'none';
    if (on) h.innerHTML = 'Строительство: <b>' + name + '</b><br>' + (LZ.input.touch ? '⟳ поворот · ✕ скасувати · удар - поставити' : 'ЛКМ - поставити · R - поворот · Q/ПКМ - скасувати');
    document.body.classList.toggle('building', !!on);
  };
  UI.fade = function(text, cb){
    var f = $('fade'); f.innerHTML = '<div>' + (text || '') + '</div>'; f.classList.add('on');
    setTimeout(function(){ if (cb) cb(); setTimeout(function(){ f.classList.remove('on'); }, 600); }, 900);
  };
})();
