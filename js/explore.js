/* LAST ZONE - Alpha 3.1: small world events and finds.
   Every few minutes (not constantly) something may happen nearby: wolves howling from one direction (wolves then
   come from there), a deer herd crossing, a strange call in the woods that leads to a torn bag, birds circling over
   a lost backpack, a box washed ashore. Tracks can be examined to learn where animals live. Finds are saved. */
'use strict';
(function(){
  var T = THREE, U = LZ;
  var E = LZ.Explore = { finds: [], t: 200, meshes: [] };
  var FIND = {
    lostpack: { model: 'backpack', label: 'Потерянный рюкзак', loot: [['berries', 1, 3], ['water_c', 0, 1], ['bandage', 0, 1], ['fiber', 1, 2], ['canned', 0, 1]] },
    tornbag:  { model: 'backpack', label: 'Разорванная сумка', loot: [['canned', 1, 1], ['bandage', 1, 2], ['scrap', 1, 2], ['medkit', 0, 1]] },
    washed:   { model: 'crate', label: 'Ящик, выброшенный морем', loot: [['canned', 1, 2], ['water_c', 1, 1], ['scrap', 1, 3], ['flask', 0, 1]] }
  };
  E.reset = function(){ clearMeshes(); E.finds = []; E.t = 180 + Math.random() * 120; };
  E.serialize = function(){ return { t: Math.round(E.t), finds: E.finds.filter(function(f){ return !f.taken; }).map(function(f){ return { id: f.id, k: f.k, x: +f.x.toFixed(2), y: +f.y.toFixed(2), z: +f.z.toFixed(2), r: +f.rot.toFixed(2) }; }) }; };
  E.load = function(d){
    E.reset();
    if (!d) return;
    if (d.t) E.t = d.t;
    (d.finds || []).forEach(function(f){ if (FIND[f.k]) addFind(f.k, f.x, f.z, f.r, f.y, f.id); });
  };
  // ---------- multiplayer: finds are shared (added and taken through the host) ----------
  E.validKind = function(k){ return !!FIND[k]; };
  E.byId = function(id){ for (var i = 0; i < E.finds.length; i++) if (E.finds[i].id === id && !E.finds[i].taken) return E.finds[i]; return null; };
  E.addNet = function(f){ if (!f || !FIND[f.k] || E.byId(f.id)) return; addFind(f.k, f.x, f.z, f.r, f.y, f.id); };
  E.removeNet = function(id){ var f = E.byId(id); if (!f) return; f.taken = true; if (f.mesh){ LZ.world.scene.remove(f.mesh); f.mesh = null; } };
  E.reconcile = function(ex, taken){
    var want = {}; ((ex && ex.finds) || []).forEach(function(f){ if (f.id && !(taken && taken[f.id])) want[f.id] = f; });
    E.finds.slice().forEach(function(f){ if (f.taken) return; if (!want[f.id]) E.removeNet(f.id); else delete want[f.id]; });
    for (var k in want) E.addNet(want[k]);
  };
  // a new find: in multiplayer it is proposed to the host so that every player sees the same object
  function placeFind(k, x, z, rot){
    if (LZ.game.mp && LZ.Net){ LZ.Net.request('find_add', { f: { id: 'f' + LZ.Net.rid(9), k: k, x: +x.toFixed(2), z: +z.toFixed(2), r: +rot.toFixed(2) } }); return; }
    addFind(k, x, z, rot);
  }
  function clearMeshes(){ E.finds.forEach(function(f){ if (f.mesh) LZ.world.scene.remove(f.mesh); }); }
  var fidSeq = 0;
  function addFind(k, x, z, rot, y, id){
    var g = LZ.world.g, def = FIND[k];
    var f = { id: id || ('f' + Date.now().toString(36) + (++fidSeq)), k: k, x: x, z: z, y: y === undefined || y === null ? g.h(x, z) : y, rot: rot || 0, label: def.label, verb: 'Обыскать' };
    f.mesh = new T.Mesh(LZ.models[def.model], LZ.world.mats.metal); f.mesh.position.set(f.x, f.y, f.z); f.mesh.rotation.y = f.rot; LZ.world.scene.add(f.mesh);
    E.finds.push(f);
    while (E.finds.length > 12){ var o = E.finds.shift(); if (o.mesh) LZ.world.scene.remove(o.mesh); }
    return f;
  }
  // free ground spot along a direction (no water, no steep slope, not inside trees/boulders/structures)
  function spot(px, pz, ang, d0, d1){
    var g = LZ.world.g;
    for (var i = 0; i < 20; i++){
      var a = ang + (Math.random() - 0.5) * 0.8, d = d0 + Math.random() * (d1 - d0), x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d, h = g.h(x, z);
      if (h < 0.8 || g.slope(x, z) > 0.6) continue;
      var w = g.water(x, z); if (w.level > -900 && w.level > h - 0.3) continue;
      var t = { x: x, z: z }; if (LZ.Col.resolve(t, 0.6, h, 1)) continue;
      return [x, z];
    }
    return null;
  }
  E.targets = function(pos, consider){
    E.finds.forEach(function(f){ if (!f.taken && Math.abs(f.x - pos.x) < 4 && Math.abs(f.z - pos.z) < 4) consider('find', f, f.x, f.y + 0.3, f.z, 2.4, f.label); });
  };
  E.takeFind = function(f, give, rnd){
    var def = FIND[f.k], any = false;
    def.loot.forEach(function(l){ var n = rnd(l[1], l[2]); if (n > 0){ give(l[0], n); any = true; } });
    if (!any) give('fiber', 1);
    LZ.audio.sfx('loot', f.x, f.y, f.z); f.taken = true; if (f.mesh){ LZ.world.scene.remove(f.mesh); f.mesh = null; }
    LZ.game.dirty = true;
  };
  E.examineTrack = function(tr){
    var p = LZ.game.player.pos, g = LZ.world.g, D = LZ.game.discovered, end;
    if (tr.type === 'creature'){
      end = tr.end; var dir = LZ.dirName(end[0] - p.x, end[1] - p.z);
      LZ.ui.notify(null, 'Огромные трёхпалые следы, глубоко вдавлены в землю. Они ведут на ' + dir + '...', 'warn');
      var a = Math.atan2(end[1] - p.z, end[0] - p.x);
      setTimeout(function(){ LZ.audio.sfx('creature', p.x + Math.cos(a) * 70, p.y + 4, p.z + Math.sin(a) * 70); }, 1500);
      return;
    }
    var zn = g.zones[tr.zone]; if (!zn) return;
    var d2 = LZ.dirName(zn.x - p.x, zn.z - p.z), key = 'zone' + tr.zone, first = !D[key];
    D[key] = 1; LZ.game.dirty = true;
    if (tr.type === 'deer') LZ.ui.notify(null, 'Свежие следы оленей. Они ведут на ' + d2 + ', к месту выпаса' + (first ? ' — отмечено на карте' : ''), 'info');
    else LZ.ui.notify(null, 'Волчьи следы, несколько зверей. Логово где-то на ' + d2 + (first ? ' — отмечено на карте. Ночью туда лучше не ходить' : ''), 'warn');
  };
  // ---------- events ----------
  E.update = function(dt, p){
    var game = LZ.game, g = LZ.world.g;
    E.t -= dt;
    if (E.t > 0 || p.inCave || p.dead) return;
    E.t = 200 + Math.random() * 220;
    var hour = game.T % 24, night = game.night, dens = g.forestDensity(p.pos.x, p.pos.z), b = g.biome(p.pos.x, p.pos.z), list = [];
    if (night) list.push('howl', 'howl');
    if (!night && b !== 'mountain') list.push('herd');
    if ((night || hour > 18 || hour < 6) && dens > 0.35) list.push('strange');
    if (!night) list.push('lostpack');
    if (!night && seaNear(p.pos.x, p.pos.z)) list.push('washed', 'washed');
    if (!list.length) return;
    run(list[Math.floor(Math.random() * list.length)], p);
  };
  function seaNear(x, z){ var g = LZ.world.g; for (var k = 0; k < 8; k++){ var a = k / 8 * 6.283; if (g.h(x + Math.cos(a) * 60, z + Math.sin(a) * 60) < 0.5) return true; } return false; }
  function run(ev, p){
    var px = p.pos.x, pz = p.pos.z, a = Math.random() * 6.283, game = LZ.game, A = LZ.Animals, s;
    if (ev === 'howl'){
      var n = 2 + Math.floor(Math.random() * 2);
      for (var i = 0; i < n; i++) (function(k){ setTimeout(function(){ LZ.audio.sfx('howl', px + Math.cos(a + k * 0.15) * (85 + k * 10), p.pos.y + 6, pz + Math.sin(a + k * 0.15) * (85 + k * 10)); }, 400 + k * 1700); })(i);
      A.bias = { type: 'wolf', ang: a, until: game.T + 3 };
      setTimeout(function(){ LZ.ui.notify(null, 'Вдалеке, на ' + LZ.dirName(Math.cos(a), Math.sin(a)) + ', завыла стая', 'warn'); }, 2600);
    } else if (ev === 'herd'){
      if (A.netMirror) return; // multiplayer: only the host spawns animals
      s = spot(px, pz, a, 55, 75); if (!s) return;
      var herd = A.spawnGroup('deer', s[0], s[1], 2 + Math.floor(Math.random() * 2)), ta = a + Math.PI * 0.5;
      herd.forEach(function(d){ d.state = 'wander'; d.st = 25; d.tx = s[0] + Math.cos(ta) * 60; d.tz = s[1] + Math.sin(ta) * 60; });
    } else if (ev === 'strange'){
      var back = -p.yaw + Math.PI / 2; // somewhere behind the player
      LZ.audio.sfx('snap', px + Math.cos(back) * 14, p.pos.y + 0.5, pz + Math.sin(back) * 14);
      setTimeout(function(){ LZ.audio.sfx('creature', px + Math.cos(a) * 60, p.pos.y + 4, pz + Math.sin(a) * 60); }, 2200);
      s = spot(px, pz, a, 35, 50);
      if (s) placeFind('tornbag', s[0], s[1], Math.random() * 6.28);
      game.dirty = true;
    } else if (ev === 'lostpack'){
      s = spot(px, pz, a, 25, 45); if (!s) return;
      placeFind('lostpack', s[0], s[1], Math.random() * 6.28);
      var f = A.flock; if (f){ f.state = 'fly'; f.x = s[0]; f.z = s[1]; f.t = 60; f.alt = 9; } // birds circle low over it
      setTimeout(function(){ if (A.flock) A.flock.alt = 18; }, 60000);
      game.dirty = true;
    } else if (ev === 'washed'){
      var g = LZ.world.g, best = null;
      for (var k = 0; k < 24 && !best; k++){ var aa = Math.random() * 6.283, r = 20 + Math.random() * 50, x = px + Math.cos(aa) * r, z = pz + Math.sin(aa) * r, h = g.h(x, z); if (h > 0.4 && h < 2.2 && g.water(x, z).level < h - 0.2 && g.biome(x, z, h) === 'beach') best = [x, z]; }
      if (!best) return;
      placeFind('washed', best[0], best[1], Math.random() * 6.28);
      LZ.ui.notify(null, 'Волны вынесли что-то на берег неподалёку', 'info'); game.dirty = true;
    }
  }
})();
