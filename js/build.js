/* LAST ZONE - building: structure models, ghost preview, placement, campfires */
'use strict';
(function(){
  var T = THREE, U = LZ, G = LZ.geo;
  var B = LZ.Build = { list: [], placing: null, rot: 0, ghost: null, valid: false };
  B.DEFS = {
    campfire:  { n: 'Вогнище', kit: 'kit_campfire', rad: 0.7, mat: 'nature' },
    shelter:   { n: 'Укриття', kit: 'kit_shelter', rad: 1.4, mat: 'tree', sleep: 70, warm: 5 },
    tent:      { n: 'Намет', kit: 'kit_tent', rad: 1.5, mat: 'nature', sleep: 100, warm: 9 },
    bed:       { n: 'Ліжко', kit: 'kit_bed', rad: 1.1, mat: 'plank', sleep: 100, warm: 6 },
    wall:      { n: 'Деревʼяна стіна', kit: 'kit_wall', rad: 0.5, mat: 'plank' },
    storage:   { n: 'Скриня', kit: 'kit_storage', rad: 0.7, mat: 'plank' },
    workbench: { n: 'Верстак', kit: 'kit_workbench', rad: 1.0, mat: 'plank' }
  };
  function cyl(rt, rb, h, s){ return new T.CylinderGeometry(rt, rb, h, s || 6, 1); }
  B.buildModels = function(){
    var P = G.part, M = B.models = {};
    var fire = [];
    for (var i = 0; i < 8; i++){ var a = i / 8 * 6.28; fire.push(P(new T.DodecahedronGeometry(0.16, 0), 0x7a7a74, [Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55])); }
    fire.push(P(cyl(0.07, 0.08, 1.0), 0x5a3a20, [0, 0.12, 0], [0, 0.4, Math.PI / 2])); fire.push(P(cyl(0.07, 0.08, 1.0), 0x4a2a18, [0, 0.16, 0], [0, -0.9, Math.PI / 2]));
    fire.push(P(cyl(0.02, 0.4, 0.05, 8), 0x1a1612, [0, 0.03, 0]));
    M.campfire = G.merge(fire, 1);
    M.flame = G.merge([P(new T.ConeGeometry(0.28, 0.7, 5), 0xff8020, [0, 0.45, 0]), P(new T.ConeGeometry(0.16, 0.5, 5), 0xffe060, [0.05, 0.4, 0.03])]);
    M.shelter = G.merge([
      P(cyl(0.06, 0.07, 2.0, 5), 0x6a4a28, [-1.3, 1.0, 0.9]), P(cyl(0.06, 0.07, 2.0, 5), 0x6a4a28, [1.3, 1.0, 0.9]),
      P(cyl(0.05, 0.05, 2.8, 5), 0x6a4a28, [0, 1.95, 0.9], [0, 0, Math.PI / 2]),
      G.box(2.9, 0.12, 2.4, 0x4a7a2c, [0, 1.05, -0.05], [-0.72, 0, 0]),
      G.box(2.0, 0.12, 1.1, 0x7a6a30, [0, 0.06, 0.2])], 1);
    var tent = new T.CylinderGeometry(1.25, 1.25, 3, 3, 1);
    M.tent = G.merge([P(tent, 0x8a7a50, [0, 0.62, 0], [-Math.PI / 2, 0, 0], null, 0.08), P(new T.ConeGeometry(0.6, 1.0, 3), 0x2a2418, [0, 0.5, 1.48], [Math.PI / 2 * 0, 0, 0], [1, 1, 0.05]), G.box(0.06, 1.9, 0.06, 0x5a3a20, [0, 0.95, 1.55])], 0.8);
    var wall = [];
    for (i = 0; i < 7; i++) wall.push(P(cyl(0.2, 0.22, 2.6, 6), i % 2 ? 0x7a5a34 : 0x8a6a40, [-1.35 + i * 0.45, 1.3, 0]));
    for (i = 0; i < 7; i++) wall.push(P(new T.ConeGeometry(0.21, 0.4, 6), 0x8a6a40, [-1.35 + i * 0.45, 2.8, 0]));
    wall.push(G.box(3.1, 0.15, 0.12, 0x5a4020, [0, 0.9, 0.22])); wall.push(G.box(3.1, 0.15, 0.12, 0x5a4020, [0, 1.9, 0.22]));
    M.wall = G.merge(wall, 1);
    M.storage = G.merge([G.box(1.2, 0.65, 0.7, 0x7a5a34, [0, 0.33, 0]), G.box(1.24, 0.12, 0.74, 0x5a3a20, [0, 0.68, 0]), G.box(0.16, 0.16, 0.05, 0xc0a040, [0, 0.55, 0.37])], 1);
    M.workbench = G.merge([G.box(1.8, 0.12, 0.9, 0x8a6a40, [0, 0.9, 0]), G.box(0.12, 0.85, 0.12, 0x6a4a28, [-0.8, 0.43, -0.35]), G.box(0.12, 0.85, 0.12, 0x6a4a28, [0.8, 0.43, -0.35]),
      G.box(0.12, 0.85, 0.12, 0x6a4a28, [-0.8, 0.43, 0.35]), G.box(0.12, 0.85, 0.12, 0x6a4a28, [0.8, 0.43, 0.35]), G.box(1.6, 0.08, 0.7, 0x6a4a28, [0, 0.3, 0]),
      P(new T.DodecahedronGeometry(0.15, 0), 0x8a8a84, [0.5, 1.02, 0.1]), G.box(0.5, 0.06, 0.12, 0x5a3a20, [-0.3, 0.99, 0.1], [0, 0.4, 0])], 1);
    // bed: frame + mattress + pillow
    M.bed = G.merge([
      G.box(2.0, 0.18, 1.1, 0x6a4a28, [0, 0.18, 0]),
      G.box(2.05, 0.08, 1.15, 0x4a3020, [0, 0.09, 0]),
      G.box(1.85, 0.12, 0.95, 0xc8b890, [0, 0.32, 0]),
      G.box(0.45, 0.14, 0.7, 0xa08060, [-0.7, 0.42, 0]),
      G.box(0.12, 0.35, 0.12, 0x5a3a20, [-0.9, 0.18, -0.45]),
      G.box(0.12, 0.35, 0.12, 0x5a3a20, [0.9, 0.18, -0.45]),
      G.box(0.12, 0.35, 0.12, 0x5a3a20, [-0.9, 0.18, 0.45]),
      G.box(0.12, 0.35, 0.12, 0x5a3a20, [0.9, 0.18, 0.45])
    ], 1);
    B.ghostMat = new T.MeshBasicMaterial({ color: 0x40ff60, transparent: true, opacity: 0.4, depthWrite: false, fog: false });
  };
  B.colliders = function(s){
    var cols = [], y = s.y, W = LZ.world;
    if (s.type === 'campfire') cols.push(LZ.Col.add({ t: 'c', x: s.x, z: s.z, r: 0.55, y0: y - 1, y1: y + 0.6 }));
    if (s.type === 'shelter'){ [[-1.3, 0.9], [1.3, 0.9]].forEach(function(p){ cols.push(W.obbWorld(s.x, s.z, s.rot, p[0], p[1], 0.1, 0.1, y - 1, y + 2)); }); }
    if (s.type === 'tent') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 1.15, 1.5, y - 1, y + 1.4));
    if (s.type === 'wall') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 1.55, 0.25, y - 1, y + 3));
    if (s.type === 'storage') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 0.6, 0.35, y - 1, y + 0.7));
    if (s.type === 'workbench') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 0.9, 0.45, y - 1, y + 1));
    if (s.type === 'bed') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 1.0, 0.55, y - 1, y + 0.5));
    return cols;
  };
  B.create = function(type, x, z, rot, data){
    var g = LZ.world.g, y = g.h(x, z), def = B.DEFS[type];
    var mesh = new T.Mesh(B.models[type], LZ.world.mats[def.mat]);
    mesh.position.set(x, y, z); mesh.rotation.y = rot; LZ.world.scene.add(mesh);
    var s = { type: type, x: x, y: y, z: z, rot: rot, mesh: mesh };
    s.cols = B.colliders(s);
    if (type === 'campfire'){
      s.fuel = data && data.fuel !== undefined ? data.fuel : 240;
      s.flame = new T.Mesh(B.models.flame, LZ.makeMat({ emis: 1 })); s.flame.position.set(x, y, z); LZ.world.scene.add(s.flame);
    }
    if (type === 'storage'){ s.inv = new LZ.Inv(20); if (data && data.inv) s.inv.load(data.inv); }
    B.list.push(s);
    return s;
  };
  B.remove = function(s){
    LZ.world.scene.remove(s.mesh); if (s.flame) LZ.world.scene.remove(s.flame);
    s.cols.forEach(function(c){ LZ.Col.remove(c); });
    var i = B.list.indexOf(s); if (i >= 0) B.list.splice(i, 1);
  };
  B.serialize = function(){
    return B.list.map(function(s){ return { type: s.type, x: +s.x.toFixed(2), z: +s.z.toFixed(2), rot: +s.rot.toFixed(3), fuel: s.fuel, inv: s.inv ? s.inv.slots : undefined }; });
  };
  B.load = function(arr){
    while (B.list.length) B.remove(B.list[0]);
    (arr || []).forEach(function(d){ if (B.DEFS[d.type]) B.create(d.type, d.x, d.z, d.rot, d); });
  };
  B.nearest = function(x, z, type, maxD, needLit){
    var best = null, bd = maxD;
    B.list.forEach(function(s){ if (type && s.type !== type) return; if (needLit && !(s.fuel > 0)) return; var d = Math.hypot(s.x - x, s.z - z); if (d < bd){ bd = d; best = s; } });
    return best;
  };
  // ---------- placement ----------
  B.start = function(slotIdx){
    var slot = LZ.game.inv.slots[slotIdx]; if (!slot || !LZ.ITEMS[slot.id].build) return;
    var type = LZ.ITEMS[slot.id].build;
    B.cancel();
    B.placing = { type: type, slot: slotIdx, kit: slot.id };
    B.ghost = new T.Mesh(B.models[type], B.ghostMat); B.ghost.renderOrder = 5; LZ.world.scene.add(B.ghost);
    if (type === 'campfire'){ B.ghostFlame = null; }
    LZ.ui.buildMode(true, B.DEFS[type].n);
  };
  B.cancel = function(){
    if (B.ghost) LZ.world.scene.remove(B.ghost);
    B.ghost = null; B.placing = null;
    if (LZ.ui) LZ.ui.buildMode(false);
  };
  B.rotate = function(){ B.rot += Math.PI / 12; };
  var _dir = new T.Vector3();
  B.update = function(cam){
    if (!B.placing) return;
    var g = LZ.world.g, p = LZ.game.player; cam.getWorldDirection(_dir);
    var hit = null;
    for (var t = 1.2; t < 7; t += 0.15){
      var x = cam.position.x + _dir.x * t, y = cam.position.y + _dir.y * t, z = cam.position.z + _dir.z * t;
      if (y <= g.h(x, z)){ hit = [x, z]; break; }
    }
    if (!hit) hit = [cam.position.x + _dir.x * 4, cam.position.z + _dir.z * 4];
    var gx = hit[0], gz = hit[1], gy = g.h(gx, gz), def = B.DEFS[B.placing.type];
    var rot = p.yaw + B.rot;
    // wall snapping to nearby wall ends
    if (B.placing.type === 'wall'){
      B.list.forEach(function(s){
        if (s.type !== 'wall') return;
        [1, -1].forEach(function(sd){
          var ex = s.x + Math.cos(s.rot) * 3.1 * sd, ez = s.z - Math.sin(s.rot) * 3.1 * sd;
          if (Math.hypot(ex - gx, ez - gz) < 1.3){ gx = ex; gz = ez; gy = g.h(gx, gz); rot = s.rot; }
        });
      });
    }
    B.ghost.position.set(gx, gy, gz); B.ghost.rotation.y = rot;
    var ok = g.slope(gx, gz) < 0.65;
    var w = g.water(gx, gz); if (w.level > gy - 0.1) ok = false;
    if (Math.hypot(gx - p.pos.x, gz - p.pos.z) < def.rad + 0.5) ok = false;
    if (ok && B.placing.type !== 'wall'){ var tp = { x: gx, z: gz }; if (LZ.Col.resolve(tp, def.rad, gy, 1.5)) ok = false; }
    if (ok && B.placing.type === 'wall'){ var c = Math.cos(rot), sn = Math.sin(rot); for (var k = -1; k <= 1; k++){ var tp2 = { x: gx + c * k * 1.2, z: gz - sn * k * 1.2 }; if (LZ.Col.resolve(tp2, 0.25, gy, 1.5)) ok = false; } }
    if (gx * gx + gz * gz > 560 * 560) ok = false;
    B.valid = ok; B.gx = gx; B.gz = gz; B.grot = rot;
    B.ghostMat.color.setHex(ok ? 0x40ff60 : 0xff4030);
  };
  B.place = function(){
    if (!B.placing) return false;
    if (!B.valid){ LZ.ui.notify(null, 'Тут не можна будувати', 'warn'); return false; }
    var inv = LZ.game.inv, slot = inv.slots[B.placing.slot];
    if (!slot || slot.id !== B.placing.kit){ if (!inv.remove(B.placing.kit, 1)){ B.cancel(); return false; } }
    else { slot.n--; if (slot.n <= 0) inv.slots[B.placing.slot] = null; }
    var s = B.create(B.placing.type, B.gx, B.gz, B.grot);
    LZ.audio.sfx('build', s.x, s.y, s.z);
    LZ.ui.notify(B.placing.kit, 'Збудовано: ' + B.DEFS[s.type].n);
    if (inv.count(B.placing.kit) === 0) B.cancel();
    else { var idx = inv.slots.findIndex(function(q){ return q && q.id === B.placing.kit; }); B.placing.slot = idx; }
    LZ.ui.refreshInv(); LZ.game.dirty = true;
    return true;
  };
  // per-frame: fires burn, flicker
  B.tick = function(dt, time){
    for (var i = 0; i < B.list.length; i++){
      var s = B.list[i]; if (s.type !== 'campfire') continue;
      if (s.fuel > 0){ s.fuel -= dt; var f = 0.85 + Math.sin(time * 17 + i) * 0.1 + Math.sin(time * 7.3) * 0.08; s.flame.visible = true; s.flame.scale.set(f, f * (0.9 + Math.sin(time * 11) * 0.15), f); s.flame.rotation.y += dt * 2; }
      else { s.fuel = 0; s.flame.visible = false; }
    }
  };
})();
