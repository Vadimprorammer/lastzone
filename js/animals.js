/* LAST ZONE - animals: deer, wolves, rabbits, birds.
   Alpha 3.1: rounder low-poly bodies with a moving head and four animated legs, and a behaviour cycle
   (wander, graze, rest, look around, alert, flee; wolves: patrol, warn by day, stalk and attack at night),
   habitat-based spawning (deer on forest edges, rabbits on meadows, wolves in remote conifer woods). */
'use strict';
(function(){
  var T = THREE, U = LZ, G = LZ.geo;
  var A = LZ.Animals = { list: [], birds: [], timer: 0, carcasses: [] };
  var DEF = {
    deer:   { hp: 60, walk: 1.6, run: 8.5, scare: 17, meat: 4, name: 'Олень' },
    wolf:   { hp: 50, walk: 1.8, run: 6.9, aggro: 22, meat: 2, name: 'Волк' },
    rabbit: { hp: 12, walk: 1.2, run: 7.5, scare: 7, meat: 1, name: 'Кролик' }
  };
  A.DEF = DEF;
  // low-poly ellipsoid / limb helpers (6x4 spheres, 5-6 sided cylinders: rounded but still PS1)
  function ell(rx, ry, rz, col, pos, rot, j){ return G.part(new T.SphereGeometry(1, 7, 5), col, pos, rot, [rx, ry, rz], j === undefined ? 0.06 : j); }
  function limb(r0, r1, len, col, pos, rot, seg){ var g = new T.CylinderGeometry(r1, r0, len, seg || 5, 1); g.translate(0, -len / 2, 0); return G.part(g, col, pos, rot, null, 0.05); }
  function cone(r, h, col, pos, rot, s, seg){ return G.part(new T.ConeGeometry(r, h, seg || 5, 1), col, pos, rot, s || null, 0.05); }
  // a leg hangs from its pivot (hip / shoulder) along -y: thigh, shin, hoof or paw
  function leg(len, thick, col, dark, front, hoof){
    var up = len * 0.48, lo = len * 0.52, parts = [limb(thick, thick * 0.7, up, col, [0, 0, 0], [0, 0, front ? 0.05 : -0.12])];
    parts.push(limb(thick * 0.62, thick * 0.45, lo, col, [front ? 0.0 : -0.06, -up + 0.02, 0], [0, 0, front ? -0.04 : 0.16]));
    parts.push(hoof ? G.box(thick * 1.1, thick * 0.9, thick * 1.0, dark, [front ? 0.0 : 0.02, -len + thick * 0.35, 0], null, 0.03) : ell(thick * 0.9, thick * 0.5, thick * 0.75, dark, [thick * 0.35, -len + thick * 0.3, 0]));
    return G.merge(parts);
  }
  A.buildModels = function(){
    var M = A.models = {};
    // ---- deer ----
    var dc = 0x8a5a34, dl = 0xb08a62, dd = 0x3a2a1e;
    var deerBody = [ell(0.72, 0.33, 0.27, dc, [0, 1.04, 0]), ell(0.56, 0.2, 0.22, dl, [0.02, 0.9, 0]), ell(0.32, 0.31, 0.26, dc, [0.42, 1.08, 0]), ell(0.3, 0.3, 0.26, dc, [-0.45, 1.06, 0]),
      ell(0.17, 0.2, 0.2, 0xe8e0d0, [-0.7, 1.1, 0]), cone(0.07, 0.2, 0xe8e0d0, [-0.78, 1.18, 0], [0, 0, 2.2])];
    // neck + head turn together around the neck base (pivot): lowering it makes the deer graze
    M.deer = { body: G.merge(deerBody), neck: [0.48, 1.2], legLen: 0.92, legs: [[0.45, 0.98, 0.15, 1], [0.45, 0.98, -0.15, 1], [-0.48, 1.02, 0.14, 0], [-0.48, 1.02, -0.14, 0]] };
    var hx = 0.43, hy = 0.43; // head position relative to the neck base
    var head = [limb(0.17, 0.11, 0.62, dc, [0, 0, 0], [0, 0, 2.356], 6), ell(0.17, 0.12, 0.11, dc, [hx + 0.1, hy + 0.02, 0]), limb(0.085, 0.06, 0.2, dc, [hx + 0.2, hy, 0], [0, 0, 1.4], 5), ell(0.05, 0.04, 0.05, dd, [hx + 0.39, hy - 0.06, 0]),
      ell(0.022, 0.022, 0.022, 0x111111, [hx + 0.17, hy + 0.06, 0.09], null, 0), ell(0.022, 0.022, 0.022, 0x111111, [hx + 0.17, hy + 0.06, -0.09], null, 0),
      cone(0.06, 0.2, dc, [hx, hy + 0.15, 0.1], [0.5, 0, 0.35], [1, 1, 0.45]), cone(0.06, 0.2, dc, [hx, hy + 0.15, -0.1], [-0.5, 0, 0.35], [1, 1, 0.45])];
    M.deer.head = G.merge(head);
    var ant = head.slice(), ac = 0xd8c8a0;
    [1, -1].forEach(function(s){
      ant.push(limb(0.025, 0.018, 0.42, ac, [hx + 0.02, hy + 0.12, 0.07 * s], [-s * (Math.PI - 0.45), 0, 0]));
      ant.push(limb(0.018, 0.012, 0.2, ac, [hx + 0.02, hy + 0.3, 0.15 * s], [-s * (Math.PI - 0.15), 0, 0]));
      ant.push(limb(0.018, 0.012, 0.18, ac, [hx + 0.06, hy + 0.24, 0.13 * s], [0, 0, Math.PI - 0.6]));
    });
    M.deer.headM = G.merge(ant);
    M.deer.leg = leg(0.92, 0.065, dc, 0x2a2018, 1, true); M.deer.legB = leg(0.95, 0.08, dc, 0x2a2018, 0, true);
    // ---- wolf ----
    var wc = 0x66665f, wl = 0x8a8a80, wd = 0x3e3e3a;
    M.wolf = { body: G.merge([ell(0.52, 0.23, 0.2, wc, [-0.05, 0.72, 0]), ell(0.32, 0.27, 0.23, wl, [0.33, 0.77, 0]), ell(0.42, 0.13, 0.15, 0x9a9a90, [0.0, 0.6, 0]),
      ell(0.22, 0.2, 0.2, wc, [-0.4, 0.74, 0])]), neck: [0.42, 0.84], legLen: 0.66,
      legs: [[0.34, 0.68, 0.12, 1], [0.34, 0.68, -0.12, 1], [-0.38, 0.7, 0.11, 0], [-0.38, 0.7, -0.11, 0]] };
    var wx = 0.26, wy = 0.13;
    M.wolf.head = G.merge([limb(0.16, 0.12, 0.32, wl, [0, 0, 0], [0, 0, 2.0], 6), ell(0.15, 0.13, 0.13, wc, [wx + 0.06, wy + 0.02, 0]), limb(0.075, 0.05, 0.24, wl, [wx + 0.14, wy - 0.03, 0], [0, 0, 1.5], 5), ell(0.035, 0.03, 0.035, 0x161616, [wx + 0.38, wy - 0.05, 0]),
      ell(0.022, 0.018, 0.02, 0xd8b020, [wx + 0.15, wy + 0.06, 0.08], null, 0), ell(0.022, 0.018, 0.02, 0xd8b020, [wx + 0.15, wy + 0.06, -0.08], null, 0),
      cone(0.055, 0.15, wd, [wx, wy + 0.17, 0.07], [0.25, 0, 0.15], [1, 1, 0.5], 4), cone(0.055, 0.15, wd, [wx, wy + 0.17, -0.07], [-0.25, 0, 0.15], [1, 1, 0.5], 4)]);
    M.wolf.tail = G.merge([limb(0.07, 0.05, 0.52, wc, [0, 0, 0], [0, 0, 0.0], 5), ell(0.07, 0.12, 0.07, wd, [0, -0.5, 0])]); M.wolf.tailAt = [-0.6, 0.8];
    M.wolf.leg = leg(0.66, 0.055, wc, wd, 1, false); M.wolf.legB = leg(0.68, 0.068, wc, wd, 0, false);
    // ---- rabbit ----
    var rc = 0x9a8466, rl = 0xc4b494;
    M.rabbit = { body: G.merge([ell(0.18, 0.13, 0.12, rc, [0, 0.19, 0]), ell(0.13, 0.12, 0.13, rc, [-0.1, 0.17, 0]), ell(0.12, 0.07, 0.09, rl, [0.02, 0.12, 0]), ell(0.05, 0.05, 0.05, 0xf2f0ea, [-0.22, 0.2, 0])]),
      neck: [0.12, 0.24], legLen: 0.12, legs: [[0.1, 0.12, 0.06, 1], [0.1, 0.12, -0.06, 1], [-0.1, 0.14, 0.08, 0], [-0.1, 0.14, -0.08, 0]] };
    var rx = 0.07, ry = 0.06;
    M.rabbit.head = G.merge([ell(0.06, 0.07, 0.07, rc, [0.02, 0.02, 0]), ell(0.085, 0.075, 0.07, rc, [rx + 0.04, ry + 0.02, 0]), ell(0.03, 0.025, 0.03, 0xd0a0a0, [rx + 0.12, ry, 0]), ell(0.015, 0.015, 0.015, 0x111111, [rx + 0.08, ry + 0.05, 0.055], null, 0), ell(0.015, 0.015, 0.015, 0x111111, [rx + 0.08, ry + 0.05, -0.055], null, 0),
      ell(0.022, 0.11, 0.035, rc, [rx - 0.01, ry + 0.15, 0.035], [0.15, 0, 0.25]), ell(0.022, 0.11, 0.035, rc, [rx - 0.01, ry + 0.15, -0.035], [-0.15, 0, 0.25])]);
    M.rabbit.leg = leg(0.12, 0.025, rc, rl, 1, false); M.rabbit.legB = G.merge([ell(0.07, 0.06, 0.04, rc, [0, -0.04, 0]), ell(0.09, 0.02, 0.035, rl, [0.03, -0.12, 0])]);
    // ---- bird ----
    M.bird = G.merge([ell(0.13, 0.06, 0.06, 0x2a2a2a, [0, 0, 0]), ell(0.05, 0.045, 0.045, 0x222222, [0.13, 0.03, 0]), cone(0.02, 0.06, 0x8a7a30, [0.19, 0.03, 0], [0, 0, -1.57]),
      G.box(0.12, 0.02, 0.48, 0x3a3a3a, [0, 0.02, 0.26], [0.3, 0, 0]), G.box(0.12, 0.02, 0.48, 0x3a3a3a, [0, 0.02, -0.26], [-0.3, 0, 0]), G.box(0.14, 0.015, 0.08, 0x2a2a2a, [-0.15, 0.01, 0])]);
    // far LOD: the whole animal in one static mesh (one draw call beyond ~45 m)
    ['deer', 'wolf', 'rabbit'].forEach(function(t){
      var m = M[t], list = [m.body];
      var hg = (t === 'deer' ? m.headM : m.head).clone(); hg.translate(m.neck[0], m.neck[1], 0); list.push(hg);
      m.legs.forEach(function(l){ var lg = (l[3] ? m.leg : m.legB).clone(); lg.translate(l[0], l[1], l[2]); list.push(lg); });
      if (m.tail){ var tg = m.tail.clone(); tg.rotateZ(-0.65); tg.translate(m.tailAt[0], m.tailAt[1], 0); list.push(tg); }
      m.far = G.merge(list);
    });
    A.mat = LZ.makeMat({ map: LZ.tex.grain });
    A.shadowMat = LZ.world && LZ.world.mats && LZ.world.mats.shadow;
  };
  var LIMIT = 540;
  function canWalk(g, x, z){
    var h = g.h(x, z); if (h < 0.8) return false;
    var w = g.water(x, z); if (w.level > h - 0.2) return false;
    if (g.slope(x, z) > 1.0) return false;
    var lim = (g.LIMIT || 575) - 35; if (x * x + z * z > lim * lim) return false;
    return true;
  }
  A.spawn = function(type, x, z, home, opts){
    var M = A.models[type], grp = new T.Group(), g = LZ.world.g;
    var body = new T.Mesh(M.body, A.mat); grp.add(body);
    var male = opts && opts.male !== undefined ? !!opts.male : (type === 'deer' && Math.random() < 0.45);
    var hp = new T.Group(); hp.position.set(M.neck[0], M.neck[1], 0); hp.add(new T.Mesh(male ? M.headM : M.head, A.mat)); grp.add(hp);
    var legs = M.legs.map(function(l){ var m = new T.Mesh(l[3] ? M.leg : M.legB, A.mat); m.position.set(l[0], l[1], l[2]); grp.add(m); return m; });
    var tail = null; if (M.tail){ tail = new T.Mesh(M.tail, A.mat); tail.position.set(M.tailAt[0], M.tailAt[1], 0); tail.rotation.z = -0.65; grp.add(tail); }
    var far = new T.Mesh(M.far, A.mat); far.visible = false;
    var sz = opts && opts.size ? opts.size : (type === 'rabbit' ? 0.9 + Math.random() * 0.25 : 0.88 + Math.random() * 0.24);
    grp.scale.setScalar(sz); far.scale.setScalar(sz);
    var sh = new T.Mesh(LZ.models.blob, LZ.world.mats.shadow); sh.renderOrder = 1; sh.scale.set(type === 'deer' ? 2.0 * sz : (type === 'wolf' ? 1.5 * sz : 0.55 * sz), 1, type === 'deer' ? 1.0 * sz : (type === 'wolf' ? 0.8 * sz : 0.4 * sz));
    LZ.world.scene.add(grp); LZ.world.scene.add(far); LZ.world.scene.add(sh);
    var a = { type: type, def: DEF[type], g: grp, far: far, sh: sh, hp: DEF[type].hp, head: hp, legs: legs, tail: tail, male: male, size: sz,
      x: x, z: z, y: g.h(x, z), yaw: Math.random() * 6.28, state: 'wander', st: 2 + Math.random() * 4, t: 0, tx: x, tz: z, speed: 0, ph: Math.random() * 6, atk: 0,
      snd: 6 + Math.random() * 14, dead: false, hit: 0, k: 0.85 + Math.random() * 0.3, calm: 0.8 + Math.random() * 0.45, headDown: 0, headYaw: 0, lie: 0, hopT: 0,
      home: home || null, look: 0 };
    // keep the existing fields used by the rest of the game
    a.fl = legs[0]; a.bl = legs[2];
    // network id (multiplayer): the host names every animal, the other players mirror it by this id
    a.nid = opts && opts.nid ? opts.nid : A.newNid();
    A.list.push(a); return a;
  };
  A.remove = function(a){ var s = LZ.world.scene; s.remove(a.g); if (a.far) s.remove(a.far); if (a.sh) s.remove(a.sh); var i = A.list.indexOf(a); if (i >= 0) A.list.splice(i, 1); };
  A.clear = function(){ while (A.list.length) A.remove(A.list[0]); A.birds.forEach(function(b){ LZ.world.scene.remove(b.m); }); A.birds = []; };
  A.initBirds = function(){
    for (var i = 0; i < 6; i++){ var m = new T.Mesh(A.models.bird, A.mat); LZ.world.scene.add(m); A.birds.push({ m: m, a: i, r: 6 + i, h: 0, off: Math.random() * 6, flap: Math.random() * 6 }); }
    A.flock = { x: 0, z: 0, state: 'fly', t: 0, alt: 18 };
  };
  // ---------- habitats ----------
  function habitat(type, g, x, z, night){
    if (!canWalk(g, x, z)) return -1;
    var b = g.biome(x, z), dn = g.forestDensity(x, z), s = 0;
    if (Math.hypot(x - g.camp.x, z - g.camp.z) < 40) return -1;
    if (type === 'deer'){ if (b === 'beach' || b === 'mountain') return -1; s = 1 - Math.abs(dn - 0.42) * 2.5 + (b === 'deciduous' ? 0.3 : 0); }
    else if (type === 'rabbit'){ if (b === 'mountain') return -1; s = (dn < 0.42 ? 1 : 0.2) + (b === 'deciduous' ? 0.3 : 0) + (b === 'beach' ? -0.2 : 0); }
    else { if (b === 'beach' || g.inCave(x, z)) return -1; s = (b === 'conifer' ? 0.9 : (b === 'mountain' ? 0.7 : 0.25)) + dn * 0.5;
      if (!night && g.roadInfo(x, z, { d: 0, h: 0, kind: null }).d < 30) s -= 0.8;
      for (var i = 0; i < g.houses.length; i++) if (Math.hypot(x - g.houses[i].x, z - g.houses[i].z) < 40) s -= 0.6; }
    (g.zones || []).forEach(function(zn){ if (zn.type === type && Math.hypot(x - zn.x, z - zn.z) < zn.r + 50) s += 1.2; });
    return s;
  }
  function zoneOf(type, g, x, z){ var best = null; (g.zones || []).forEach(function(zn){ if (zn.type === type && Math.hypot(x - zn.x, z - zn.z) < zn.r + 70) best = zn; }); return best; }
  A.spawnGroup = function(type, x, z, n){
    var g = LZ.world.g, home = zoneOf(type, g, x, z) || { x: x, z: z, r: 25 }, out = [];
    for (var i = 0; i < n; i++){ var ox = x + (Math.random() - 0.5) * 6, oz = z + (Math.random() - 0.5) * 6; if (canWalk(g, ox, oz)) out.push(A.spawn(type, ox, oz, home)); }
    return out;
  };
  A.bias = null; // { type, ang, until } set by world events (a howl from one direction brings wolves from there)
  var nidSeq = 0, nidPre = Math.random().toString(36).slice(2, 6);
  A.newNid = function(){ return nidPre + (++nidSeq).toString(36); };
  // multiplayer: netMirror = this client only shows the animals of the host; extraTargets = other players (host only)
  A.netMirror = false; A.extraTargets = null;
  function nearestTarget(a, list){
    var best = null, bd = 1e9;
    for (var i = 0; i < list.length; i++){ var t = list[i]; if (t.afk && list.length > 1) continue; var d = Math.hypot(t.pos.x - a.x, t.pos.z - a.z); if (d < bd){ bd = d; best = t; } }
    return best || list[0];
  }
  A.update = function(dt, player, night, q){
    var g = LZ.world.g, i;
    if (A.netMirror){ mirrorUpdate(dt, player, night, q, g); birds(dt, player, night, q, g); return; }
    var targets = A.extraTargets && A.extraTargets.length ? [player].concat(A.extraTargets) : [player];
    player.afk = !!(LZ.game && LZ.game.mp && LZ.game.state !== 'play');
    var center = targets.length > 1 ? targets[Math.floor(Math.random() * targets.length)] : player;
    if (center.afk && targets.length > 1) center = player;
    var px = center.pos.x, pz = center.pos.z;
    A.timer -= dt;
    if (A.timer <= 0){
      A.timer = 2.5;
      var counts = { deer: 0, wolf: 0, rabbit: 0 };
      A.list.forEach(function(a){ if (!a.dead) counts[a.type]++; });
      var caps = { deer: q.animals >= 2 ? 4 : 2, wolf: night ? (q.animals >= 2 ? 4 : 3) : 2, rabbit: q.animals >= 2 ? 4 : 2 };
      for (var type in caps){
        if (counts[type] < caps[type] && Math.random() < 0.5){
          var best = null, bs = 0.35;
          for (var c = 0; c < 6; c++){
            var ang = Math.random() * 6.28;
            if (A.bias && A.bias.type === type && A.bias.until > LZ.game.T) ang = A.bias.ang + (Math.random() - 0.5) * 0.8;
            var dist = 55 + Math.random() * 40, sx = px + Math.cos(ang) * dist, sz = pz + Math.sin(ang) * dist, sc = habitat(type, g, sx, sz, night) + Math.random() * 0.3;
            if (sc > bs){ bs = sc; best = [sx, sz]; }
          }
          if (!best) continue;
          var room = caps[type] - counts[type], n = 1;
          if (type === 'deer') n = Math.min(room, 1 + Math.floor(Math.random() * 3));
          else if (type === 'wolf' && night) n = Math.min(room, Math.random() < 0.6 ? 2 : 1);
          A.spawnGroup(type, best[0], best[1], n); counts[type] += n;
        }
      }
      for (i = A.list.length - 1; i >= 0; i--){ var a0 = A.list[i], far0 = targets.every(function(t){ return Math.hypot(a0.x - t.pos.x, a0.z - t.pos.z) > 150; }); if (far0 || (a0.dead && a0.t > 400)) A.remove(a0); }
    }
    for (i = 0; i < A.list.length; i++) think(A.list[i], dt, targets.length > 1 ? nearestTarget(A.list[i], targets) : player, night, g, q, player);
    birds(dt, player, night, q, g);
  };
  function birds(dt, player, night, q, g){
    var px = player.pos.x, pz = player.pos.z, i;
    // birds flock (cosmetic, local to each player)
    var f = A.flock; if (!f) return; f.t -= dt;
    var fd = Math.hypot(f.x - px, f.z - pz);
    if (f.state === 'fly'){
      if (fd > 70){ f.x = px + (Math.random() - 0.5) * 80; f.z = pz + (Math.random() - 0.5) * 80; }
      if (f.t <= 0 && !night){ var lx = px + (Math.random() - 0.5) * 50, lz = pz + (Math.random() - 0.5) * 50; if (canWalk(g, lx, lz) && Math.hypot(lx - px, lz - pz) > 14){ f.state = 'land'; f.x = lx; f.z = lz; f.t = 15 + Math.random() * 20; } else f.t = 3; }
    } else {
      if (fd < (player.crouch ? 5 : 11) || f.t <= 0 || night){ f.state = 'fly'; f.t = 20 + Math.random() * 30; LZ.audio.sfx('flap', f.x, g.h(f.x, f.z) + 1, f.z); }
    }
    A.scatter = function(){ if (f.state === 'land'){ f.state = 'fly'; f.t = 20; LZ.audio.sfx('flap', f.x, g.h(f.x, f.z) + 1, f.z); } };
    var gy = g.h(f.x, f.z);
    for (i = 0; i < A.birds.length; i++){
      var bd = A.birds[i]; bd.flap += dt * (f.state === 'fly' ? 14 : 2);
      var tx, ty, tz;
      if (f.state === 'fly'){ var an = A.time * 0.4 + bd.off; tx = f.x + Math.cos(an) * bd.r; tz = f.z + Math.sin(an) * bd.r; ty = gy + f.alt + Math.sin(an * 2) * 2; }
      else { tx = f.x + Math.cos(bd.off * 3) * 2.5; tz = f.z + Math.sin(bd.off * 3) * 2.5; ty = g.h(tx, tz) + 0.06; }
      var m = bd.m, k = Math.min(1, dt * (f.state === 'fly' ? 1.5 : 2.5));
      var ox = m.position.x, oz = m.position.z;
      m.position.x += (tx - m.position.x) * k; m.position.y += (ty - m.position.y) * k; m.position.z += (tz - m.position.z) * k;
      if (Math.hypot(m.position.x - ox, m.position.z - oz) > 0.001) m.rotation.y = Math.atan2(-(m.position.z - oz), m.position.x - ox);
      m.scale.set(1, 1 + (f.state === 'fly' ? Math.sin(bd.flap) * 0.6 : 0), 1);
      m.visible = Math.hypot(m.position.x - px, m.position.z - pz) < q.view;
    }
    A.time = (A.time || 0) + dt;
  }
  function pickWander(a, g, far){
    var hx = a.x, hz = a.z, r = far ? 25 : 14;
    if (a.home && Math.hypot(a.x - a.home.x, a.z - a.home.z) > a.home.r + 10){ hx = a.home.x; hz = a.home.z; r = a.home.r * 0.6; }
    for (var i = 0; i < 4; i++){ var ra = Math.random() * 6.28, rr = 5 + Math.random() * r, tx = hx + Math.cos(ra) * rr, tz = hz + Math.sin(ra) * rr; if (canWalk(g, tx, tz)){ a.tx = tx; a.tz = tz; return; } }
    a.tx = a.x; a.tz = a.z;
  }
  function setState(a, s, dur){ a.state = s; a.st = dur; a.t = 0; }
  // next calm activity, different per species (so animals never all do the same thing)
  function nextCalm(a, g, night){
    var r = Math.random(), hour = LZ.game.T % 24;
    if (a.type === 'deer'){
      if (r < 0.45) setState(a, 'graze', 6 + Math.random() * 12);
      else if (r < 0.65) setState(a, 'idle', 2.5 + Math.random() * 4);
      else if (r < 0.75 && (night || (hour > 11 && hour < 15))) setState(a, 'rest', 15 + Math.random() * 25);
      else { setState(a, 'wander', 12); pickWander(a, g, false); }
    } else if (a.type === 'rabbit'){
      if (r < 0.45) setState(a, 'graze', 3 + Math.random() * 6);
      else if (r < 0.7) setState(a, 'idle', 1.5 + Math.random() * 3);
      else { setState(a, 'wander', 8); pickWander(a, g, false); }
    } else {
      if (!night && r < 0.3) setState(a, 'rest', 18 + Math.random() * 30);
      else if (r < 0.5) setState(a, 'sniff', 4 + Math.random() * 6);
      else if (r < 0.62) setState(a, 'idle', 2 + Math.random() * 4);
      else { setState(a, 'wander', 14); pickWander(a, g, true); }
    }
  }
  function think(a, dt, player, night, g, q, viewer){
    var px = player.pos.x, pz = player.pos.z, dx = px - a.x, dz = pz - a.z, d = Math.hypot(dx, dz), def = a.def;
    a.t += dt;
    viewer = viewer || player;
    var vd = viewer === player ? d : Math.hypot(viewer.pos.x - a.x, viewer.pos.z - a.z); // what this screen shows
    var showFar = vd > 45;
    a.far.visible = showFar && vd < LZ.game.q.view; a.g.visible = !showFar && vd < LZ.game.q.view;
    a.sh.visible = !a.dead && (q.shadow || 0) > 0 && vd < 40;
    if (a.dead) return;
    a.hit = Math.max(0, a.hit - dt); a.st -= dt;
    var target = 0, ang = a.yaw, toP = Math.atan2(dz, dx), lookP = false, headDown = 0, lie = 0, sprint = false;
    if (a.type === 'wolf'){
      // hostile only at night (as before); by day a wolf keeps its distance and warns
      if (!night){
        if (a.state === 'chase' || a.state === 'stalk') setState(a, 'wander', 10);
        if (a.hp < def.hp * 0.3 || a.hit > 0){ if (a.state !== 'flee') setState(a, 'flee', 5); }
        else if (a.state !== 'flee'){
          var warnR = player.crouch ? 8 : 14;
          if (d < 6) setState(a, 'flee', 4);
          else if (d < warnR && a.state !== 'warn'){ setState(a, 'warn', 3 + Math.random() * 2); LZ.audio.sfx('growl', a.x, a.y + 0.8, a.z); }
        }
      } else {
        var aggro = 36 * (player.crouch ? 0.55 : 1);
        if (a.hp < def.hp * 0.3){ if (a.state !== 'flee') setState(a, 'flee', 6); }
        else if (a.state !== 'chase' && d < aggro && !player.dead){ setState(a, 'chase', 99); LZ.audio.sfx('growl', a.x, a.y + 0.8, a.z);
          A.list.forEach(function(o){ if (o !== a && o.type === 'wolf' && !o.dead && o.state !== 'chase' && Math.hypot(o.x - a.x, o.z - a.z) < 30) setState(o, 'chase', 99); }); }
        else if (a.state === 'chase' && (d > 60 || player.dead)) setState(a, 'wander', 10);
        else if (a.state !== 'chase' && a.state !== 'stalk' && d < aggro * 1.6 && !player.dead) setState(a, 'stalk', 20);
      }
      if (a.state === 'chase' && night){
        ang = toP; target = d > 1.6 ? def.run : 0; sprint = true;
        a.atk -= dt;
        if (d < 1.9 && a.atk <= 0){ a.atk = 1.3; player.damage(7 + Math.random() * 6, 'Волк'); LZ.audio.sfx('bite', a.x, a.y + 0.8, a.z); }
      } else if (a.state === 'stalk'){
        ang = toP + Math.sin(a.t * 0.7) * 0.5; target = d > 8 ? def.walk * 1.25 : 0; headDown = 0.35; lookP = d < 25;
        if (a.st <= 0) setState(a, 'wander', 10);
      } else if (a.state === 'warn'){
        lookP = true; ang = toP; target = d < 10 ? -0.8 : 0; headDown = 0.25;
        if (a.st <= 0){ setState(a, 'wander', 12); a.tx = a.x - dx / (d || 1) * 25; a.tz = a.z - dz / (d || 1) * 25; }
      }
    } else {
      var scare = def.scare * (player.crouch ? 0.4 : 1) * (player.running ? 1.5 : 1) * a.calm, alertR = scare * 1.9;
      if (a.state !== 'flee'){
        if (d < scare || a.hit > 0){ setState(a, 'flee', 4 + Math.random() * 2); if (a.type === 'deer') LZ.audio.sfx('deer', a.x, a.y + 1.4, a.z);
          A.list.forEach(function(o){ if (o !== a && o.type === a.type && !o.dead && o.state !== 'flee' && Math.hypot(o.x - a.x, o.z - a.z) < 25) setState(o, 'flee', 4 + Math.random() * 2); }); }
        else if (d < alertR && a.state !== 'alert' && !player.dead){ setState(a, 'alert', 2 + Math.random() * 3); }
      }
    }
    switch (a.state){
      case 'flee':
        ang = Math.atan2(-dz, -dx); if (a.type === 'rabbit') ang += Math.sin(a.t * 5 + a.k * 9) * 0.7; else ang += Math.sin(a.t * 1.3) * 0.25;
        target = def.run * (0.92 + a.k * 0.1); sprint = true;
        if (a.st <= 0 && d > 30){ setState(a, 'alert', 2 + Math.random() * 2); }
        break;
      case 'alert':
        lookP = true; target = 0;
        if (a.st <= 0){ if (d < (a.def.scare || 15) * 2.2) setState(a, 'alert', 1.5); else nextCalm(a, g, night); }
        break;
      case 'graze':
        headDown = a.type === 'rabbit' ? 0.6 : 1; target = 0;
        if (Math.sin(a.t * 0.9 + a.k * 5) > 0.75){ headDown = 0.15; lookP = d < 40; }       // looks up from time to time
        else if (a.type === 'deer' && Math.sin(a.t * 0.37 + a.k) > 0.6){ target = 0.35; }  // takes a slow step while grazing
        if (a.st <= 0) nextCalm(a, g, night);
        break;
      case 'sniff':
        headDown = 0.8; target = def.walk * 0.45; ang = a.yaw + Math.sin(a.t * 0.8) * 0.6;
        if (a.st <= 0) nextCalm(a, g, night);
        break;
      case 'idle':
        target = 0; a.look = Math.sin(a.t * 0.8 + a.k * 3) * 0.7;
        if (a.st <= 0) nextCalm(a, g, night);
        break;
      case 'rest':
        target = 0; lie = 1; a.look = Math.sin(a.t * 0.3) * 0.4;
        if (a.st <= 0) nextCalm(a, g, night);
        break;
      case 'wander':
        if (Math.hypot(a.tx - a.x, a.tz - a.z) < 1.2 || a.st <= 0) nextCalm(a, g, night);
        else {
          ang = Math.atan2(a.tz - a.z, a.tx - a.x); target = def.walk * a.k;
          if (a.type === 'rabbit'){ a.hopT += dt; target = (a.hopT % 1.0) < 0.45 ? def.walk * 2.2 : 0; }
        }
        break;
    }
    if (lookP && a.state !== 'chase'){ if (target <= 0.01) ang = toP; }
    // smooth turning and speed
    a.yaw += U.angDiff(a.yaw, ang) * Math.min(1, dt * (sprint ? 5 : 3));
    a.speed += (target - a.speed) * Math.min(1, dt * (target > a.speed ? 3 : 5));
    var nx = a.x + Math.cos(a.yaw) * a.speed * dt, nz = a.z + Math.sin(a.yaw) * a.speed * dt;
    if (canWalk(g, nx, nz)){ var tp = { x: nx, z: nz }; LZ.Col.resolve(tp, 0.4, a.y, 1); a.x = tp.x; a.z = tp.z; }
    else { a.yaw += 2 + Math.random(); a.tx = a.x; a.tz = a.z; if (a.state === 'wander') nextCalm(a, g, night); }
    var pdx = a.x - px, pdz = a.z - pz, pd = Math.hypot(pdx, pdz);
    if (pd < 1.1 && pd > 0.001 && !player.dead){ a.x = px + pdx / pd * 1.1; a.z = pz + pdz / pd * 1.1; }
    a.y = g.h(a.x, a.z);
    animate(a, dt, g, vd, night, lie, headDown, lookP, toP);
  }
  // animation and sounds (shared by the AI on the host and by the mirrored animals of the other players)
  function animate(a, dt, g, d, night, lie, headDown, lookP, toP){
    var def = a.def;
    var M = A.models[a.type], spd = Math.abs(a.speed);
    a.lie += (lie - a.lie) * Math.min(1, dt * 1.5);
    a.headDown += (headDown - a.headDown) * Math.min(1, dt * 3);
    var wantYaw = lookP ? U.clamp(U.angDiff(a.yaw, toP), -0.9, 0.9) : (a.state === 'idle' || a.state === 'rest' ? a.look : 0);
    a.headYaw += (wantYaw - a.headYaw) * Math.min(1, dt * 4);
    a.ph += dt * spd * (a.type === 'rabbit' ? 4.5 : 2.6) / a.size;
    var gallop = spd > def.walk * 2.2, amp = Math.min(0.75, spd * (a.type === 'rabbit' ? 0.4 : 0.2));
    for (var li = 0; li < 4; li++){
      var L = a.legs[li], front = li < 2, sideP = li % 2 === 0 ? 0 : Math.PI, phase;
      if (a.type === 'rabbit') phase = a.ph + (front ? 0 : Math.PI);
      else if (gallop) phase = a.ph + (front ? 0 : 2.2) + (li % 2) * 0.35;
      else phase = a.ph + (front ? sideP : sideP + Math.PI);             // trot / walk: diagonal pairs
      var sw = Math.sin(phase) * amp;
      L.rotation.z = sw * (1 - a.lie) + a.lie * (front ? -1.45 : 1.45); // lying: legs folded under the belly
      L.position.y = M.legs[li][1];
    }
    var bob = spd > 0.2 ? Math.abs(Math.sin(a.ph * (gallop ? 1 : 2))) * (gallop ? 0.07 : 0.025) : 0;
    var breath = Math.sin(A.time * 2.2 + a.k * 7) * 0.006;
    a.head.rotation.z = -a.headDown * (a.type === 'deer' ? 1.5 : (a.type === 'wolf' ? 1.15 : 0.7)) - (spd > def.walk * 2 ? 0.3 : 0);
    a.head.rotation.y = -a.headYaw;
    if (a.tail){ a.tail.rotation.z = -0.65 - (a.state === 'chase' || a.state === 'warn' || a.state === 'stalk' ? 0.55 : 0) + Math.sin(A.time * (a.state === 'idle' ? 6 : 2) + a.k) * 0.1; a.tail.rotation.x = Math.sin(A.time * 3 + a.k) * 0.15; }
    var hop = a.type === 'rabbit' && spd > 0.5 ? Math.abs(Math.sin(a.ph)) * 0.22 : 0;
    var drop = a.lie * M.legLen * 0.7 * a.size;
    a.g.position.set(a.x, a.y + hop + bob + breath - drop, a.z); a.g.rotation.set(0, -a.yaw, 0);
    // body pitch follows the slope a little
    var e = 0.8, slopeP = (g.h(a.x + Math.cos(a.yaw) * e, a.z + Math.sin(a.yaw) * e) - g.h(a.x - Math.cos(a.yaw) * e, a.z - Math.sin(a.yaw) * e)) / (2 * e);
    a.g.rotation.z = U.clamp(Math.atan(slopeP) * 0.8, -0.35, 0.35) - (a.type === 'deer' ? a.headDown * 0.1 : 0);
    if (a.far.visible){ a.far.position.set(a.x, a.y - drop, a.z); a.far.rotation.set(0, -a.yaw, a.g.rotation.z); }
    if (a.sh.visible){ a.sh.position.set(a.x + Math.cos(a.yaw) * 0.1, a.y + 0.06, a.z + Math.sin(a.yaw) * 0.1); a.sh.rotation.y = -a.yaw; }
    // sounds
    a.snd -= dt;
    if (a.snd <= 0){
      a.snd = 10 + Math.random() * 18;
      if (a.type === 'wolf' && night && a.state !== 'chase'){ if (Math.random() < 0.45) LZ.audio.sfx('howl', a.x, a.y + 1, a.z); else a.snd *= 0.5; }
      else if (a.type === 'deer' && d < 50 && (a.state === 'alert' || Math.random() < 0.3)) LZ.audio.sfx('deer', a.x, a.y + 1.5, a.z);
      else if (a.type === 'wolf' && !night && a.state === 'warn') LZ.audio.sfx('growl', a.x, a.y + 0.8, a.z);
    }
  }
  // attack from player, returns true if hit something
  A.hitFrom = function(px, pz, dirx, dirz, reach, dmg){
    var best = null, bd = reach;
    A.list.forEach(function(a){
      if (a.dead) return;
      var dx = a.x - px, dz = a.z - pz, d = Math.hypot(dx, dz) - 0.4;
      if (d > bd) return;
      var dot = (dx * dirx + dz * dirz) / (Math.hypot(dx, dz) || 1);
      if (dot < 0.75) return;
      best = a; bd = d;
    });
    if (!best) return false;
    if (A.netMirror && LZ.Net){
      // multiplayer (not the host): the host owns the animal; the hit is sent to it and the result comes back
      LZ.audio.sfx(best.type === 'rabbit' ? 'squeak' : 'animalhit', best.x, best.y + 0.8, best.z); best.hit = 2;
      LZ.Net.request('an_hit', { nid: best.nid, dmg: dmg }, function(){});
      return true;
    }
    LZ.audio.sfx(best.type === 'rabbit' ? 'squeak' : 'animalhit', best.x, best.y + 0.8, best.z);
    if (A.applyHit(best, dmg)) LZ.ui.notify(null, best.def.name + ': добыча. Нажмите E, чтобы освежевать', 'info');
    return true;
  };
  // damage to one animal; returns true when it dies (used by the local hit and, in multiplayer, by the host for other players' hits)
  A.applyHit = function(best, dmg){
    if (best.dead) return false;
    best.hp -= dmg; best.hit = 2;
    if (best.type === 'wolf' && best.hp > 0){ if (LZ.game && LZ.game.night) setState(best, 'chase', 99); else setState(best, 'flee', 6); }
    if (best.hp <= 0){ A.killPose(best); return true; }
    return false;
  };
  A.killPose = function(best){
    best.dead = true; best.t = 0; best.state = 'dead';
    best.far.visible = false; best.g.visible = true;
    var side = Math.random() < 0.5 ? 1 : -1;
    best.g.rotation.set(Math.PI / 2 * side, -best.yaw, 0);
    best.g.position.y = best.y + (best.type === 'rabbit' ? 0.12 : (best.type === 'wolf' ? 0.2 : 0.28)) * best.size;
    best.legs.forEach(function(l, i){ l.rotation.z = (i < 2 ? 0.3 : -0.3); });
    best.head.rotation.set(0, 0, 0.2); best.sh.visible = false;
  };
  // ---------- multiplayer: compact snapshot from the host (about 4 per second) and its mirror on the other clients ----------
  var TYPES = ['deer', 'wolf', 'rabbit'], STATES = ['wander', 'graze', 'idle', 'rest', 'sniff', 'flee', 'alert', 'chase', 'stalk', 'warn', 'dead'];
  A.netSnapshot = function(){
    return A.list.map(function(a){
      return [a.nid, TYPES.indexOf(a.type), Math.round(a.x * 10) / 10, Math.round(a.z * 10) / 10, Math.round(a.yaw * 100) / 100, Math.round(a.speed * 100) / 100,
        Math.max(0, STATES.indexOf(a.state)), a.dead ? 1 : 0, Math.round(a.size * 100) / 100, a.male ? 1 : 0, Math.round(a.hp)];
    });
  };
  A.netApply = function(list){
    var seen = {}, byId = {}, i;
    for (i = 0; i < A.list.length; i++) byId[A.list[i].nid] = A.list[i];
    for (i = 0; i < list.length && i < 60; i++){
      var e = list[i]; if (!e || typeof e[0] !== 'string') continue;
      var type = TYPES[e[1]]; if (!type || typeof e[2] !== 'number' || typeof e[3] !== 'number') continue;
      seen[e[0]] = 1;
      var a = byId[e[0]];
      if (!a){ a = A.spawn(type, e[2], e[3], null, { nid: e[0], size: e[8] || 1, male: !!e[9] }); a.yaw = e[4]; }
      a.nx = e[2]; a.nz = e[3]; a.nyaw = e[4]; a.nspeed = e[5]; a.state = STATES[e[6]] || 'idle'; a.hp = e[10];
      if (e[7] && !a.dead){ a.x = e[2]; a.z = e[3]; a.y = LZ.world.g.h(a.x, a.z); a.yaw = e[4]; A.killPose(a); }
      a.netT = 0;
    }
    for (i = A.list.length - 1; i >= 0; i--) if (!seen[A.list[i].nid]) A.remove(A.list[i]);
  };
  function mirrorUpdate(dt, viewer, night, q, g){
    for (var i = 0; i < A.list.length; i++){
      var a = A.list[i], vd = Math.hypot(viewer.pos.x - a.x, viewer.pos.z - a.z), showFar = vd > 45;
      a.far.visible = showFar && vd < LZ.game.q.view; a.g.visible = !showFar && vd < LZ.game.q.view;
      a.sh.visible = !a.dead && (q.shadow || 0) > 0 && vd < 40;
      a.t += dt; a.hit = Math.max(0, (a.hit || 0) - dt);
      if (a.dead || a.nx === undefined) continue;
      // smooth towards the host's position and keep moving a little between snapshots
      a.netT = (a.netT || 0) + dt;
      var lead = Math.min(a.netT, 0.3) * (a.nspeed || 0), tx = a.nx + Math.cos(a.nyaw) * lead, tz = a.nz + Math.sin(a.nyaw) * lead;
      if (Math.hypot(tx - a.x, tz - a.z) > 12){ a.x = tx; a.z = tz; } else { var k = Math.min(1, dt * 6); a.x += (tx - a.x) * k; a.z += (tz - a.z) * k; }
      a.yaw += U.angDiff(a.yaw, a.nyaw) * Math.min(1, dt * 6);
      a.speed += ((a.nspeed || 0) - a.speed) * Math.min(1, dt * 5);
      a.y = g.h(a.x, a.z);
      var st = a.state, hd = st === 'graze' ? (a.type === 'rabbit' ? 0.6 : 1) : (st === 'sniff' ? 0.8 : (st === 'stalk' ? 0.35 : (st === 'warn' ? 0.25 : 0)));
      animate(a, dt, g, vd, night, st === 'rest' ? 1 : 0, hd, false, 0);
    }
  }
  A.nearestCarcass = function(x, z, rad){
    var best = null, bd = rad;
    A.list.forEach(function(a){ if (!a.dead) return; var d = Math.hypot(a.x - x, a.z - z); if (d < bd){ bd = d; best = a; } });
    return best;
  };
})();
