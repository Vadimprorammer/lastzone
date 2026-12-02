/* LAST ZONE - Alpha 3.0 events: weather, random finds, animal and night events.
   Everything here changes gameplay (temperature, wetness, fire burn rate, visibility, loot, map hints, creatures),
   nothing is purely decorative. Cheap by design: one rain mesh, no extra lights, a handful of meshes for finds. */
'use strict';
(function(){
  var T = THREE, U = LZ;
  var E = LZ.Events = { s: null, flash: 0 }, _grey = new T.Color(0.42, 0.45, 0.48);
  // weather kinds: rain/fog/wind modify the survival environment
  var WX = {
    clear: { n: 'Ясно', rain: 0, fog: 1, wind: 0, dark: 1 },
    cloudy: { n: 'Пасмурно', rain: 0, fog: 0.85, wind: 0.2, dark: 0.9 },
    rain: { n: 'Дождь', rain: 0.55, fog: 0.7, wind: 0.2, dark: 0.8 },
    heavy: { n: 'Сильный дождь', rain: 1, fog: 0.5, wind: 0.4, dark: 0.68 },
    storm: { n: 'Гроза', rain: 1, fog: 0.45, wind: 0.8, dark: 0.55 },
    fog: { n: 'Туман', rain: 0, fog: 0.22, wind: 0, dark: 0.85 },
    wind: { n: 'Сильный ветер', rain: 0, fog: 0.9, wind: 1, dark: 0.92 }
  };
  E.WX = WX;
  var NEXT = { clear: [['clear', 3], ['cloudy', 3], ['fog', 1], ['wind', 1]], cloudy: [['clear', 2], ['rain', 3], ['wind', 1], ['fog', 1]], rain: [['cloudy', 2], ['heavy', 2], ['clear', 1]],
    heavy: [['storm', 2], ['rain', 2]], storm: [['heavy', 2], ['rain', 1]], fog: [['clear', 2], ['cloudy', 2]], wind: [['clear', 2], ['cloudy', 2], ['storm', 1]] };
  var MSG = { rain: 'Начинается дождь. Укройтесь под крышей, костёр под открытым небом горит быстрее', heavy: 'Сильный ливень! Одежда промокает, становится холодно', storm: 'Гроза! Молнии и ливень, держитесь под крышей',
    fog: 'Опускается густой туман. Видимость резко упала', wind: 'Поднялся сильный ветер: костры прогорают быстрее, на открытом месте холоднее', clear: 'Небо проясняется' };
  function pick(list){ var t = 0, i; for (i = 0; i < list.length; i++) t += list[i][1]; var r = Math.random() * t; for (i = 0; i < list.length; i++){ r -= list[i][1]; if (r <= 0) return list[i][0]; } return list[0][0]; }
  function fresh(){ return { w: 'clear', prev: 'clear', k: 1, wT: 240 + Math.random() * 180, coldDay: 0, cold: false, finds: [], fid: 1, findT: 150 + Math.random() * 120, animT: 120 + Math.random() * 120, nightT: 60 + Math.random() * 60, hints: {}, notes: 0, wet: 0, bangT: 0, lastNight: -1 }; }
  E.reset = function(){ removeFindMeshes(); E.s = fresh(); E.flash = 0; };
  E.save = function(){
    var s = E.s; if (!s) return null;
    return { w: s.w, wT: Math.round(s.wT), coldDay: s.coldDay, cold: s.cold, fid: s.fid, findT: Math.round(s.findT), animT: Math.round(s.animT), nightT: Math.round(s.nightT), hints: s.hints, notes: s.notes, wet: +s.wet.toFixed(2),
      finds: s.finds.filter(function(f){ return !f.taken; }).map(function(f){ return { id: f.id, kind: f.kind, x: +f.x.toFixed(2), y: +f.y.toFixed(2), z: +f.z.toFixed(2), rot: +f.rot.toFixed(2), den: f.den, dir: f.dir }; }) };
  };
  E.load = function(o){
    E.reset(); if (!o) return;
    var s = E.s;
    ['w', 'wT', 'coldDay', 'cold', 'fid', 'findT', 'animT', 'nightT', 'notes', 'wet'].forEach(function(k){ if (o[k] !== undefined) s[k] = o[k]; });
    if (!WX[s.w]) s.w = 'clear'; s.prev = s.w; s.k = 1; s.hints = o.hints || {};
    (o.finds || []).forEach(function(f){ addFind(f.kind, f.x, f.y, f.z, f.rot, { id: f.id, den: f.den, dir: f.dir }); });
  };
  // ---------- weather ----------
  function mix(key){ var s = E.s, a = WX[s.prev][key], b = WX[s.w][key]; return a + (b - a) * s.k; }
  E.weather = function(){ return E.s ? E.s.w : 'clear'; };
  E.rainK = function(){ return E.s ? mix('rain') : 0; };
  E.windK = function(){ return E.s ? mix('wind') : 0; };
  // fires and torches: rain under open sky and strong wind make them burn faster
  E.burnMul = function(st){
    if (!E.s) return 1;
    var m = 1, rn = mix('rain'), wd = mix('wind');
    var covered = st && LZ.world.roofAt && LZ.world.roofAt(st.x, st.z, st.y || 0);
    if (!covered){ m += rn * 2.5; m += wd * 0.8; }
    return m;
  };
  function setWeather(w, quiet){
    var s = E.s; if (s.w === w) return;
    s.prev = s.w; s.w = w; s.k = 0; s.wT = (w === 'storm' ? 120 : 200) + Math.random() * 240;
    if (!quiet && MSG[w] && LZ.game.state === 'play') LZ.ui.notify(null, MSG[w], w === 'clear' ? 'info' : 'warn');
    LZ.game.dirty = true;
  }
  E.setWeather = setWeather;
  // modifies the survival/sky environment each frame (called from the game loop after the sky is computed)
  E.apply = function(dt, env, p){
    var s = E.s; if (!s) return;
    s.k = Math.min(1, s.k + dt / 25);
    s.wT -= dt; if (s.wT <= 0) setWeather(pick(NEXT[s.w] || NEXT.clear));
    var night = LZ.game.night, day = LZ.game.day();
    // cold nights: decided once per night
    if (night && s.lastNight !== day){ s.lastNight = day; s.cold = Math.random() < (day >= 3 ? 0.35 : 0.2); if (s.cold && LZ.game.state === 'play') LZ.ui.notify(null, 'Холодная ночь. Без огня и укрытия можно замёрзнуть', 'warn'); }
    if (!night) s.cold = false;
    var rn = mix('rain'), wd = mix('wind'), covered = p.inHouse || p.inCave;
    // wetness: soaks under open sky, dries under a roof and fast near a fire
    if (rn > 0.05 && !covered) s.wet = Math.min(1, s.wet + dt * rn * 0.012);
    else s.wet = Math.max(0, s.wet - dt * (env.fire > 2 ? 0.02 : (covered ? 0.006 : 0.003)));
    if (p.swim) s.wet = 1;
    env.wet = s.wet; env.wind = covered ? 0 : wd; env.rain = rn;
    if (s.cold) env.ambient -= 7;
    if (rn > 0) env.ambient -= rn * 3;
    // lightning
    if (s.w === 'storm' && s.k > 0.5 && Math.random() < dt * 0.06){ E.flash = 1; var delay = 300 + Math.random() * 2200; setTimeout(function(){ LZ.audio.sfx('thunder'); }, delay); }
    E.flash = Math.max(0, E.flash - dt * 2.8);
    updateRain(dt, rn, wd, p);
  };
  // sky/fog/ambient tweak (after updateSky)
  E.sky = function(U2, fogRange){
    if (!E.s) return;
    var dk = mix('dark'), fg = mix('fog');
    U2.uAmb.value.multiplyScalar(dk); U2.uSunCol.value.multiplyScalar(dk);
    U2.uFogCol.value.lerp(_grey, (1 - dk) * 0.5 * LZ.game.dayF);
    fogRange[0] *= fg; fogRange[1] *= Math.max(0.25, fg);
    if (E.flash > 0){ var f = E.flash * E.flash; U2.uAmb.value.r += f * 0.9; U2.uAmb.value.g += f * 0.92; U2.uAmb.value.b += f * 1.0; }
  };
  // ---------- rain particles (one LineSegments, drops hidden under roofs) ----------
  var rain = null, RN = 0;
  function makeRain(){
    var q = LZ.game.q || {}; RN = q.view < 100 ? 260 : (q.view < 150 ? 420 : 600);
    var pos = new Float32Array(RN * 6), geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    var m = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0x9aa8b8, transparent: true, opacity: 0.45, fog: true, depthWrite: false }));
    m.frustumCulled = false; m.visible = false; LZ.world.scene.add(m);
    rain = { m: m, pos: pos, y: new Float32Array(RN), x: new Float32Array(RN), z: new Float32Array(RN), hid: new Uint8Array(RN), init: false };
  }
  function respawnDrop(i, cx, cy, cz){
    var x = cx + (Math.random() - 0.5) * 30, z = cz + (Math.random() - 0.5) * 30;
    rain.x[i] = x; rain.z[i] = z; rain.y[i] = cy + 4 + Math.random() * 10;
    var gy = LZ.world.g.h(x, z), rf = LZ.world.roofAt(x, z, gy);
    rain.hid[i] = rf ? 1 : 0; rain.floor = gy;
  }
  function updateRain(dt, rn, wd, p){
    if (rn < 0.03 || p.inCave){ if (rain) rain.m.visible = false; return; }
    if (!rain) makeRain();
    var cam = LZ.cam, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, n = Math.floor(RN * Math.min(1, rn)), pos = rain.pos, len = 0.55, sx = wd * 0.25;
    if (!rain.init){ for (var j = 0; j < RN; j++){ respawnDrop(j, cx, cy, cz); rain.y[j] = cy - 4 + Math.random() * 16; } rain.init = true; }
    for (var i = 0; i < RN; i++){
      var o = i * 6;
      if (i >= n){ pos[o] = pos[o + 3] = cx; pos[o + 1] = pos[o + 4] = -999; pos[o + 2] = pos[o + 5] = cz; continue; }
      rain.y[i] -= dt * 19; rain.x[i] += sx * dt * 19;
      if (rain.y[i] < cy - 5 || Math.abs(rain.x[i] - cx) > 16 || Math.abs(rain.z[i] - cz) > 16) respawnDrop(i, cx, cy, cz);
      if (rain.hid[i]){ pos[o + 1] = pos[o + 4] = -999; continue; }
      pos[o] = rain.x[i]; pos[o + 1] = rain.y[i]; pos[o + 2] = rain.z[i];
      pos[o + 3] = rain.x[i] - sx * len; pos[o + 4] = rain.y[i] + len; pos[o + 5] = rain.z[i];
    }
    rain.m.geometry.attributes.position.needsUpdate = true; rain.m.visible = true;
    rain.m.material.opacity = 0.25 + 0.3 * rn;
  }
  // ---------- finds (backpacks, stashes, broken crates, survivor traces, odd items, notes, animal tracks) ----------
  var FIND = {
    backpack: { n: 'Брошенный рюкзак', geo: 'backpack', act: 'Обыскать' },
    stash: { n: 'Спрятанный запас', geo: 'stash', act: 'Вскрыть тайник' },
    broken: { n: 'Разбитый ящик', geo: 'brokenCrate', act: 'Обыскать' },
    traces: { n: 'Следы выживших', geo: 'traces', act: 'Осмотреть' },
    odd: { n: 'Необычный предмет', geo: 'oddItem', act: 'Подобрать' },
    note: { n: 'Записка', geo: 'note', act: 'Прочитать' },
    tracks: { n: 'Следы животных', geo: 'footprint', act: 'Изучить следы' }
  };
  E.FIND = FIND;
  function findMesh(f){
    var W = LZ.world, geo = LZ.models[FIND[f.kind].geo] || LZ.models.crate, meshes = [];
    if (f.kind === 'tracks'){
      // a short trail of prints pointing towards the den
      for (var k = 0; k < 6; k++){ var x = f.x + Math.cos(f.dir) * k * 1.1 + (k % 2 ? 0.18 : -0.18) * Math.sin(f.dir), z = f.z + Math.sin(f.dir) * k * 1.1 - (k % 2 ? 0.18 : -0.18) * Math.cos(f.dir);
        meshes.push(W.addStatic(geo, W.mats.nature, x, W.groundAt(x, z, f.y + 0.5) + 0.02, z, -f.dir, 2)); }
    } else meshes.push(W.addStatic(geo, f.kind === 'note' || f.kind === 'traces' ? W.mats.nature : W.mats.metal, f.x, f.y, f.z, f.rot, 2));
    return meshes;
  }
  function dropMeshes(f){
    var W = LZ.world; (f.meshes || []).forEach(function(m){ if (W.root) W.root.remove(m); for (var i = W.statics.length - 1; i >= 0; i--) if (W.statics[i].obj === m) W.statics.splice(i, 1); });
    f.meshes = [];
  }
  function removeFindMeshes(){ if (E.s) E.s.finds.forEach(dropMeshes); }
  function addFind(kind, x, y, z, rot, extra){
    var s = E.s, f = { id: (extra && extra.id) || s.fid++, kind: kind, x: x, y: y, z: z, rot: rot || 0, taken: false };
    if (extra){ f.den = extra.den; f.dir = extra.dir; }
    if (f.id >= s.fid) s.fid = f.id + 1;
    f.meshes = findMesh(f); s.finds.push(f); return f;
  }
  // a free, reachable spot on dry land
  function spotNear(px, pz, dmin, dmax, tries){
    var g = LZ.world.g, W = LZ.world;
    for (var t = 0; t < (tries || 12); t++){
      var a = Math.random() * 6.28, d = dmin + Math.random() * (dmax - dmin), x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d;
      if (x * x + z * z > 520 * 520) continue;
      var h = g.h(x, z); if (h < 1.2) continue;
      if (g.water(x, z).level > h - 0.2) continue;
      if (g.slope(x, z) > 0.55 || g.inCave(x, z)) continue;
      var y = W.groundAt(x, z, h + 0.3);
      if (LZ.Col.overlapBox(x, z, 0.6, 0.6, 0, y - 0.2, y + 1.6, null, 0.02)) continue;
      if (W.roofAt(x, z, y)) continue;
      if (LZ.Build.nearest(x, z, null, 6)) continue;
      return { x: x, y: y, z: z };
    }
    return null;
  }
  E.spotNear = spotNear;
  E.near = function(x, z, r){ var best = null, bd = r; if (!E.s) return null; E.s.finds.forEach(function(f){ if (f.taken) return; var d = Math.hypot(f.x - x, f.z - z); if (d < bd){ bd = d; best = f; } }); return best; };
  E.list = function(){ return E.s ? E.s.finds : []; };
  var LOOT = {
    backpack: [['canned', 0, 1], ['bandage', 1, 2], ['cloth', 1, 2], ['rope', 0, 1], ['water_c', 0, 1], ['torch', 0, 1]],
    stash: [['canned', 1, 2], ['nails', 2, 5], ['medkit', 0, 1], ['water_c', 1, 1], ['jerky', 0, 2]],
    broken: [['plank', 1, 3], ['nails', 1, 3], ['scrap', 1, 2], ['stick', 1, 2]],
    traces: [['cloth', 0, 1], ['stick', 1, 2], ['jerky', 0, 1]],
    odd: [['flint', 0, 1], ['herb', 0, 1], ['scrap', 1, 2]]
  };
  function rnd(a, b){ return a + Math.floor(Math.random() * (b - a + 1)); }
  // a note or a survivor's trace points at an unknown place: it gets marked on the map
  function revealPlace(){
    var g = LZ.world.g, D = LZ.game.discovered, s = E.s, cand = [];
    (g.pois || []).forEach(function(p){ if (!D['poi' + p.id] && !s.hints['poi' + p.id]) cand.push({ key: 'poi' + p.id, x: p.x, z: p.z, name: g.poiName(p.kind) }); });
    g.caves.forEach(function(c, i){ if (!D['cave' + i] && !s.hints['cave' + i]) cand.push({ key: 'cave' + i, x: c.x, z: c.z, name: 'пещера' }); });
    if (!D.camp && !s.hints.camp) cand.push({ key: 'camp', x: g.camp.x, z: g.camp.z, name: g.camp.kind === 'station' ? 'исследовательская станция' : 'военный лагерь' });
    if (!cand.length) return null;
    var c = cand[Math.floor(Math.random() * cand.length)]; s.hints[c.key] = { x: c.x, z: c.z, n: c.name }; LZ.game.dirty = true; return c;
  }
  E.revealPlace = revealPlace;
  var NOTES = [
    '«Если найдёте это - идите к месту, что я отметил. Там остались припасы.»',
    '«Ночью они приходят к дверям. Подоприте дверь палкой-засовом, иначе войдут.»',
    '«Мы ушли. Ищите нас там, где отмечено. Не ходите в лес после заката.»',
    '«Кремень лучше всего искать у скал и в пещерах. Из него выйдут хорошие инструменты.»',
    '«Костёр под дождём прогорает вдвое быстрее. Ставьте его под навес.»'
  ];
  // the game calls this when the player interacts with a find; returns text for a notification
  E.take = function(f, give){
    if (!f || f.taken) return;
    var ui = LZ.ui, game = LZ.game;
    if (f.kind === 'tracks'){
      var g = LZ.world.g, den = (g.dens || []).filter(function(d){ return d.id === f.den; })[0];
      if (den){ E.s.hints['den' + den.id] = { x: den.x, z: den.z, n: den.kind === 'wolf' ? 'волчье логово' : 'оленьи угодья' };
        ui.notify(null, (den.kind === 'wolf' ? 'Волчьи следы. Логово где-то рядом - оно отмечено на карте' : 'Оленьи следы ведут к пастбищу - место отмечено на карте'), 'info'); }
      else ui.notify(null, 'Следы уже размыты дождём', 'info');
    } else if (f.kind === 'note'){
      var c = revealPlace(); E.s.notes++;
      ui.notify('note', 'Записка: ' + NOTES[E.s.notes % NOTES.length] + (c ? ' Отмечено на карте: ' + c.name : ''), 'info');
      if (Math.random() < 0.5) give('note', 1);
    } else {
      var any = false;
      (LOOT[f.kind] || []).forEach(function(l){ var n = rnd(l[1], l[2]); if (n > 0 && LZ.ITEMS[l[0]]){ give(l[0], n); any = true; } });
      if (!any) give('stick', 1);
      if (f.kind === 'traces'){ var c2 = Math.random() < 0.7 ? revealPlace() : null; ui.notify(null, 'Здесь кто-то ночевал. ' + (c2 ? 'Рядом нацарапана стрелка - отмечено: ' + c2.name : 'Следы обрываются у воды.'), 'info'); }
      if (f.kind === 'odd' && Math.random() < 0.35 && LZ.ITEMS.old_map){ give('old_map', 1); }
      LZ.audio.sfx('loot', f.x, f.y, f.z);
    }
    f.taken = true; dropMeshes(f); E.s.finds.splice(E.s.finds.indexOf(f), 1); game.dirty = true;
  };
  // ---------- periodic events (every few seconds, from the game loop) ----------
  E.tick = function(step, p){
    var s = E.s, game = LZ.game, A = LZ.Animals, g = LZ.world.g; if (!s || game.state !== 'play') return;
    var px = p.pos.x, pz = p.pos.z, night = game.night;
    s.findT -= step; s.animT -= step; s.nightT -= step; s.bangT -= step;
    // finds: up to 6 in the world, spawned out of sight
    if (s.findT <= 0){
      s.findT = 180 + Math.random() * 240;
      var active = s.finds.filter(function(f){ return f.kind !== 'tracks'; }).length;
      if (active < 6){
        var sp = spotNear(px, pz, 45, 110, 14);
        if (sp){ var kinds = [['backpack', 3], ['broken', 3], ['stash', 2], ['traces', 2], ['note', 2], ['odd', 1]], kind = pick(kinds);
          addFind(kind, sp.x, sp.y + (kind === 'note' ? 0.02 : 0), sp.z, Math.random() * 6.28); game.dirty = true; }
      }
    }
    // far finds disappear only when there are too many
    if (s.finds.length > 10){ var far = s.finds.filter(function(f){ return Math.hypot(f.x - px, f.z - pz) > 150; })[0]; if (far){ dropMeshes(far); s.finds.splice(s.finds.indexOf(far), 1); } }
    // animal events: tracks to a den, sounds, sudden animals
    if (s.animT <= 0){
      s.animT = 150 + Math.random() * 200;
      var r = Math.random();
      if (r < 0.4 && g.dens && g.dens.length){
        var den = g.dens[Math.floor(Math.random() * g.dens.length)], dd = Math.hypot(den.x - px, den.z - pz);
        if (dd > 40 && dd < 260 && !s.hints['den' + den.id]){
          var sp2 = spotNear(px, pz, 14, 30, 10);
          if (sp2 && s.finds.filter(function(f){ return f.kind === 'tracks'; }).length < 2) addFind('tracks', sp2.x, sp2.y, sp2.z, 0, { den: den.id, dir: Math.atan2(den.z - sp2.z, den.x - sp2.x) });
        }
      } else if (r < 0.7){
        var a = Math.random() * 6.28, d = 25 + Math.random() * 30;
        LZ.audio.sfx(night ? 'howl' : (Math.random() < 0.5 ? 'deer' : 'branch'), px + Math.cos(a) * d, p.pos.y + 1, pz + Math.sin(a) * d);
      } else if (A){
        var t2 = night ? 'wolf' : (Math.random() < 0.6 ? 'deer' : 'rabbit'), sp3 = spotNear(px, pz, 40, 60, 8);
        if (sp3){ var n = t2 === 'wolf' ? 2 : (t2 === 'deer' ? 2 + rnd(0, 1) : 1); for (var k = 0; k < n; k++) A.spawn(t2, sp3.x + k * 1.5, sp3.z + k); if (t2 === 'wolf') LZ.ui.notify(null, 'Вдалеке слышен вой. Стая где-то рядом', 'warn'); }
      }
    }
    // night: sounds and unknown, sometimes a real threat
    if (night && s.nightT <= 0){
      s.nightT = 70 + Math.random() * 110;
      var day = game.day(), roll = Math.random(), inside = p.inHouse;
      var dr = LZ.Doors ? LZ.Doors.near(px, pz, 14) : null;
      if (roll < 0.35){
        var a2 = Math.random() * 6.28, d2 = 15 + Math.random() * 25;
        LZ.audio.sfx(pick([['whisper', 1], ['branch', 2], ['rustle', 2], ['owl', 1]]), px + Math.cos(a2) * d2, p.pos.y + 1, pz + Math.sin(a2) * d2);
      } else if (roll < 0.6 && inside && dr){
        // rustling / scratching right behind the door; nobody is there (yet)
        LZ.audio.sfx(Math.random() < 0.5 ? 'scratch' : 'knock', dr.cx + dr.nx * 1.4, dr.y + 1, dr.cz + dr.nz * 1.4);
        LZ.ui.notify(null, 'Снаружи что-то шуршит у двери...', 'warn');
      } else if (roll < 0.85 && day >= 2 && A){
        // a mutant comes for the player; if the player hides behind a door it tries to get in
        var spot = inside && dr ? { x: dr.cx + dr.nx * LZ.Doors.sideOf(dr, px, pz) * -14, z: dr.cz + dr.nz * LZ.Doors.sideOf(dr, px, pz) * -14 } : spotNear(px, pz, 45, 60, 8);
        if (spot){ var m = A.spawn('mutant', spot.x, spot.z); m.state = inside ? 'chase' : 'stalk'; m.stalkT = 30 + Math.random() * 30; LZ.ui.notify(null, inside ? 'Кто-то приближается к убежищу...' : 'Вы чувствуете, что за вами наблюдают', 'warn'); }
      } else if (A && day >= 2){
        var sp4 = spotNear(px, pz, 40, 55, 8);
        if (sp4){ for (var w = 0; w < 2 + rnd(0, 1); w++){ var wf = A.spawn('wolf', sp4.x + w, sp4.z - w); wf.state = 'chase'; } LZ.audio.sfx('howl', sp4.x, p.pos.y + 1, sp4.z); LZ.ui.notify(null, 'Волчья стая вышла на охоту!', 'warn'); }
      }
    }
    // dens are discovered when the player comes close
    (g.dens || []).forEach(function(d){ var key = 'den' + d.id; if (!game.discovered[key] && Math.hypot(d.x - px, d.z - pz) < 22){ game.discovered[key] = 1; LZ.ui.notify(null, 'Обнаружено: ' + (d.kind === 'wolf' ? 'волчье логово' : 'оленьи угодья'), 'info'); game.dirty = true; } });
  };
  E.onBarredDoor = function(d, a){
    var s = E.s; if (!s || s.bangT > 0) return; s.bangT = 25;
    LZ.ui.notify(null, a.def.hostile ? 'Кто-то ломится в дверь! Засов держит' : 'Зверь скребётся у запертой двери', 'warn');
  };
  E.onKill = function(a){ if (LZ.game.give){ LZ.game.give('scrap', rnd(1, 2)); if (Math.random() < 0.5) LZ.game.give('cloth', 1); if (Math.random() < 0.25) LZ.game.give('flint', 1); } LZ.game.stats.kills++; };
})();
