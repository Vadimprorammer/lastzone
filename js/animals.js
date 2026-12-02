/* LAST ZONE - animals: deer, wolves, rabbits, birds, night mutants (Alpha 3.0: doors, walls, dens) */
'use strict';
(function(){
  var T = THREE, U = LZ, G = LZ.geo;
  var A = LZ.Animals = { list: [], birds: [], timer: 0, carcasses: [] };
  var DEF = {
    deer:   { hp: 60, walk: 1.6, run: 8.5, scare: 17, meat: 4, name: 'Олень' },
    wolf:   { hp: 50, walk: 1.8, run: 6.9, aggro: 22, meat: 2, name: 'Волк' },
    rabbit: { hp: 12, walk: 1.2, run: 7.5, scare: 7, meat: 1, name: 'Кролик' },
    mutant: { hp: 90, walk: 1.5, run: 5.3, aggro: 18, meat: 0, name: 'Мутант', hostile: true }
  };
  A.DEF = DEF;
  function legs(col, pts, w, h){ var arr = pts.map(function(p){ return G.box(w, h, w, col, [p[0], -h / 2, p[1]]); }); return G.merge(arr); }
  A.buildModels = function(){
    var M = A.models = {}, P = G.part;
    M.deer = { body: G.merge([G.box(1.3, 0.55, 0.5, 0x8a5a34, [0, 1.05, 0]), G.box(0.25, 0.55, 0.22, 0x8a5a34, [0.65, 1.4, 0], [0, 0, -0.5]), G.box(0.42, 0.24, 0.24, 0x7a4a2a, [0.85, 1.7, 0]), G.box(0.12, 0.12, 0.12, 0x1a1a1a, [1.07, 1.68, 0]),
      G.box(0.04, 0.45, 0.04, 0xd8c8a0, [0.75, 2.0, 0.1], [0.3, 0, 0.2]), G.box(0.04, 0.45, 0.04, 0xd8c8a0, [0.75, 2.0, -0.1], [-0.3, 0, 0.2]), G.box(0.2, 0.08, 0.04, 0xd8c8a0, [0.8, 2.12, 0.18]), G.box(0.2, 0.08, 0.04, 0xd8c8a0, [0.8, 2.12, -0.18]), G.box(0.12, 0.18, 0.2, 0xe8e0d0, [-0.68, 1.15, 0])]),
      legs: legs(0x6a4024, [[0, 0.18], [0, -0.18]], 0.1, 0.8), front: [0.5, 0.8], back: [-0.5, 0.8] };
    M.wolf = { body: G.merge([G.box(1.1, 0.42, 0.38, 0x5e5e5a, [0, 0.72, 0]), G.box(0.38, 0.34, 0.34, 0x6a6a66, [0.65, 0.88, 0]), G.box(0.28, 0.16, 0.18, 0x4a4a46, [0.92, 0.82, 0]), G.box(0.08, 0.14, 0.06, 0x3a3a36, [0.62, 1.1, 0.1]), G.box(0.08, 0.14, 0.06, 0x3a3a36, [0.62, 1.1, -0.1]),
      G.box(0.05, 0.05, 0.05, 0xd0b020, [0.83, 0.92, 0.12], null, 0), G.box(0.05, 0.05, 0.05, 0xd0b020, [0.83, 0.92, -0.12], null, 0), G.box(0.5, 0.1, 0.1, 0x4a4a46, [-0.75, 0.75, 0], [0, 0, 0.4])]),
      legs: legs(0x4a4a46, [[0, 0.13], [0, -0.13]], 0.09, 0.55), front: [0.38, 0.55], back: [-0.38, 0.55] };
    M.rabbit = { body: G.merge([G.box(0.38, 0.24, 0.22, 0x9a8060, [0, 0.22, 0]), G.box(0.18, 0.18, 0.16, 0x9a8060, [0.2, 0.33, 0]), G.box(0.04, 0.2, 0.06, 0x8a7050, [0.18, 0.5, 0.04]), G.box(0.04, 0.2, 0.06, 0x8a7050, [0.18, 0.5, -0.04]), G.box(0.08, 0.08, 0.08, 0xf0f0f0, [-0.2, 0.25, 0])]),
      legs: legs(0x8a7050, [[0, 0.07], [0, -0.07]], 0.05, 0.12), front: [0.12, 0.12], back: [-0.12, 0.12] };
    M.mutant = { body: G.merge([G.box(0.5, 0.75, 0.3, 0x4a5048, [0, 1.35, 0], [0, 0, 0.25]), G.box(0.3, 0.32, 0.3, 0x5a6052, [0.28, 1.85, 0]), G.box(0.05, 0.05, 0.05, 0xe0e060, [0.44, 1.9, 0.08], null, 0), G.box(0.05, 0.05, 0.05, 0xe0e060, [0.44, 1.9, -0.08], null, 0),
      G.box(0.12, 0.8, 0.12, 0x3e443c, [0.15, 1.15, 0.3], [0, 0, 0.5]), G.box(0.12, 0.8, 0.12, 0x3e443c, [0.15, 1.15, -0.3], [0, 0, 0.5]), G.box(0.18, 0.05, 0.14, 0x2a2a24, [0.5, 0.88, 0.32]), G.box(0.18, 0.05, 0.14, 0x2a2a24, [0.5, 0.88, -0.32])]),
      legs: legs(0x3a4038, [[0, 0.14], [0, -0.14]], 0.13, 0.95), front: [0.05, 0.95], back: [-0.05, 0.95], biped: true };
    M.bird = G.merge([G.box(0.25, 0.1, 0.1, 0x2a2a2a, [0, 0, 0]), G.box(0.12, 0.03, 0.5, 0x3a3a3a, [0, 0.02, 0.28], [0.3, 0, 0]), G.box(0.12, 0.03, 0.5, 0x3a3a3a, [0, 0.02, -0.28], [-0.3, 0, 0])]);
    A.mat = LZ.makeMat({ map: LZ.tex.grain });
    ['deer', 'wolf', 'rabbit', 'mutant'].forEach(function(k){ M[k].body._shared = true; M[k].legs._shared = true; }); M.bird._shared = true;
  };
  // ground under an animal: terrain, or a floor/platform it stands on (houses, built floors)
  function groundY(x, z, yRef){ return LZ.world.groundAt ? LZ.world.groundAt(x, z, yRef) : LZ.world.g.h(x, z); }
  // walls (incl. closed doors) between two points
  function blocked(ax, az, bx, bz, y){ return LZ.Col.segBlocked ? LZ.Col.segBlocked(ax, az, bx, bz, y) : false; }
  A.blocked = blocked;
  function canWalk(g, x, z){
    var h = g.h(x, z); if (h < 0.8) return false;
    var w = g.water(x, z); if (w.level > h - 0.2) return false;
    if (g.slope(x, z) > 1.0) return false;
    if (x * x + z * z > 540 * 540) return false;
    return true;
  }
  A.spawn = function(type, x, z){
    var M = A.models[type], grp = new T.Group();
    var body = new T.Mesh(M.body, A.mat), fl = new T.Mesh(M.legs, A.mat), bl = new T.Mesh(M.legs, A.mat);
    fl.position.set(M.front[0], M.front[1], 0); bl.position.set(M.back[0], M.back[1], 0);
    grp.add(body); grp.add(fl); grp.add(bl);
    LZ.world.scene.add(grp);
    var a = { type: type, def: DEF[type], g: grp, fl: fl, bl: bl, x: x, z: z, y: groundY(x, z, LZ.world.g.h(x, z) + 0.5), yaw: Math.random() * 6.28, hp: DEF[type].hp, state: 'wander', t: 0, tx: x, tz: z, speed: 0, ph: 0, atk: 0, snd: 2 + Math.random() * 8, dead: false, hit: 0 };
    A.list.push(a); return a;
  };
  A.remove = function(a){ LZ.world.scene.remove(a.g); var i = A.list.indexOf(a); if (i >= 0) A.list.splice(i, 1); };
  A.clear = function(){ while (A.list.length) A.remove(A.list[0]); A.birds.forEach(function(b){ LZ.world.scene.remove(b.m); }); A.birds = []; };
  A.initBirds = function(){
    for (var i = 0; i < 6; i++){ var m = new T.Mesh(A.models.bird, A.mat); LZ.world.scene.add(m); A.birds.push({ m: m, a: i, r: 6 + i, h: 0, off: Math.random() * 6, flap: Math.random() * 6 }); }
    A.flock = { x: 0, z: 0, state: 'fly', t: 0, alt: 18 };
  };
  A.update = function(dt, player, night, q){
    var g = LZ.world.g, px = player.pos.x, pz = player.pos.z, i;
    A.timer -= dt;
    if (A.timer <= 0){
      A.timer = 2.5;
      var counts = { deer: 0, wolf: 0, rabbit: 0 };
      A.list.forEach(function(a){ if (!a.dead) counts[a.type]++; });
      var counts2 = counts; counts2.mutant = counts2.mutant || 0;
      var caps = { deer: q.animals >= 2 ? 4 : 2, wolf: night ? (q.animals >= 2 ? 4 : 3) : 2, rabbit: q.animals >= 2 ? 4 : 2, mutant: night && (LZ.game && LZ.game.day >= 2) ? 1 : 0 };
      for (var type in caps){
        if (counts[type] < caps[type] && Math.random() < (type === 'mutant' ? 0.04 : 0.5)){
          var ang = Math.random() * 6.28, dist = 55 + Math.random() * 40, sx = px + Math.cos(ang) * dist, sz = pz + Math.sin(ang) * dist;
          // animals prefer their dens (wolf lairs, deer grounds) when one is near
          var den = (type === 'wolf' || type === 'deer') && g.dens ? nearDen(g, type, px, pz) : null;
          if (den && Math.random() < 0.6){ sx = den.x + (Math.random() - 0.5) * 16; sz = den.z + (Math.random() - 0.5) * 16; if (Math.hypot(sx - px, sz - pz) < 40) continue; }
          if (!canWalk(g, sx, sz)) continue;
          var b = g.biome(sx, sz);
          if (type === 'deer' && b === 'beach') continue;
          if (type === 'wolf' && (b === 'beach' || g.inCave(sx, sz))) continue;
          if (Math.hypot(sx - g.camp.x, sz - g.camp.z) < 40 && type !== 'mutant') continue;
          var sp = A.spawn(type, sx, sz); if (type === 'mutant'){ sp.state = 'stalk'; sp.stalkT = 40 + Math.random() * 40; }
        }
      }
      // despawn far ones
      for (i = A.list.length - 1; i >= 0; i--){ var a0 = A.list[i]; if (Math.hypot(a0.x - px, a0.z - pz) > 150 || (a0.dead && a0.t > (a0.type === 'mutant' ? 30 : 400))) A.remove(a0); }
    }
    for (i = 0; i < A.list.length; i++) think(A.list[i], dt, player, night, g);
    for (i = A.list.length - 1; i >= 0; i--) if (A.list[i].gone) A.remove(A.list[i]);
    // birds flock
    var f = A.flock; if (!f) return; f.t -= dt;
    var fd = Math.hypot(f.x - px, f.z - pz);
    if (f.state === 'fly'){
      if (fd > 70){ f.x = px + (Math.random() - 0.5) * 80; f.z = pz + (Math.random() - 0.5) * 80; }
      if (f.t <= 0 && !night){ var lx = px + (Math.random() - 0.5) * 50, lz = pz + (Math.random() - 0.5) * 50; if (canWalk(g, lx, lz) && Math.hypot(lx - px, lz - pz) > 14){ f.state = 'land'; f.x = lx; f.z = lz; f.t = 15 + Math.random() * 20; } else f.t = 3; }
    } else {
      if (fd < (player.crouch ? 5 : 11) || f.t <= 0 || night){ f.state = 'fly'; f.t = 20 + Math.random() * 30; LZ.audio.sfx('flap', f.x, g.h(f.x, f.z) + 1, f.z); }
    }
    var gy = g.h(f.x, f.z);
    for (i = 0; i < A.birds.length; i++){
      var bd = A.birds[i]; bd.flap += dt * (f.state === 'fly' ? 14 : 2);
      var tx, ty, tz;
      if (f.state === 'fly'){ var an = A.time * 0.4 + bd.off; tx = f.x + Math.cos(an) * bd.r; tz = f.z + Math.sin(an) * bd.r; ty = gy + f.alt + Math.sin(an * 2) * 2; }
      else { tx = f.x + Math.cos(bd.off * 3) * 2.5; tz = f.z + Math.sin(bd.off * 3) * 2.5; ty = g.h(tx, tz) + 0.05; }
      var m = bd.m, k = Math.min(1, dt * (f.state === 'fly' ? 1.5 : 2.5));
      var ox = m.position.x, oz = m.position.z;
      m.position.x += (tx - m.position.x) * k; m.position.y += (ty - m.position.y) * k; m.position.z += (tz - m.position.z) * k;
      if (Math.hypot(m.position.x - ox, m.position.z - oz) > 0.001) m.rotation.y = Math.atan2(-(m.position.z - oz), m.position.x - ox);
      m.scale.set(1, 1 + (f.state === 'fly' ? Math.sin(bd.flap) * 0.6 : 0), 1);
      m.visible = Math.hypot(m.position.x - px, m.position.z - pz) < q.view;
    }
    A.time = (A.time || 0) + dt;
  };
  function nearDen(g, type, px, pz){
    var best = null, bd = 130;
    for (var i = 0; i < g.dens.length; i++){ var d = g.dens[i]; if (d.kind !== type) continue; var dd = Math.hypot(d.x - px, d.z - pz); if (dd < bd && dd > 30){ bd = dd; best = d; } }
    return best;
  }
  // door-aware steering: when a wall stands between the creature and its goal, walk to a door and ask it to open.
  // Unbarred doors open for anyone (monsters and animals included); barred doors stay shut.
  function steer(a, gx, gz, dt){
    if (!LZ.Doors || !blocked(a.x, a.z, gx, gz, a.y)){ a.via = null; return { x: gx, z: gz }; }
    var dr = a.via && LZ.Doors.list.indexOf(a.via) >= 0 ? a.via : LZ.Doors.near(a.x, a.z, 16, function(d){ return Math.abs(d.y - a.y) < 1.8; });
    if (!dr) return { x: gx, z: gz };
    a.via = dr;
    var side = LZ.Doors.sideOf(dr, a.x, a.z), goalSide = LZ.Doors.sideOf(dr, gx, gz);
    if (side === goalSide){ a.via = null; return { x: gx, z: gz }; }
    var dd = Math.hypot(dr.cx - a.x, dr.cz - a.z);
    if (dd < 2.2){
      if (!LZ.Doors.request(dr, a.x, a.z)){
        a.bangT = (a.bangT || 0) - dt;
        if (a.bangT <= 0){ a.bangT = 1.6 + Math.random(); a.blockedT = (a.blockedT || 0) + 1;
          LZ.audio.sfx(a.def.hostile ? 'bang' : 'scratch', dr.cx, dr.y + 1, dr.cz);
          if (LZ.Events && LZ.Events.onBarredDoor) LZ.Events.onBarredDoor(dr, a); }
        return { x: dr.cx + dr.nx * side * 1.3, z: dr.cz + dr.nz * side * 1.3, wait: true };
      }
      // walk straight through the opening, out the other side
      return Math.abs(dr.ang) > 0.9 ? { x: dr.cx - dr.nx * side * 1.6, z: dr.cz - dr.nz * side * 1.6 } : { x: dr.cx + dr.nx * side * 1.1, z: dr.cz + dr.nz * side * 1.1, wait: true };
    }
    return { x: dr.cx + dr.nx * side * 1.2, z: dr.cz + dr.nz * side * 1.2 };
  }
  function think(a, dt, player, night, g){
    var px = player.pos.x, pz = player.pos.z, dx = px - a.x, dz = pz - a.z, d = Math.hypot(dx, dz), def = a.def;
    a.t += dt;
    if (a.dead){ return; }
    a.hit = Math.max(0, a.hit - dt);
    var target = 0, ang = a.yaw;
    if (a.type === 'wolf'){
      // Hostile ONLY at night. Daytime wolves wander or flee if hurt.
      if (!night){
        if (a.state === 'chase') a.state = 'wander'; // dawn: stop chasing
        if (a.hp < def.hp * 0.3 || a.hit > 0){ a.state = 'flee'; a.fleeT = 5; }
      } else {
        var aggro = 36 * (player.crouch ? 0.55 : 1);
        if (a.hp < def.hp * 0.3) a.state = 'flee';
        else if (a.state !== 'chase' && d < aggro && !player.dead){ a.state = 'chase'; LZ.audio.sfx('growl', a.x, a.y + 0.8, a.z); }
        else if (a.state === 'chase' && (d > 60 || player.dead)) a.state = 'wander';
      }
      if (a.state === 'chase' && night){
        var st = steer(a, px, pz, dt);
        ang = Math.atan2(st.z - a.z, st.x - a.x); target = st.wait ? 0.6 : (d > 1.6 ? def.run : 0);
        if (a.blockedT > 6){ a.state = 'wander'; a.blockedT = 0; a.via = null; }
        a.atk -= dt;
        if (d < 1.9 && a.atk <= 0 && Math.abs(player.pos.y - a.y) < 1.4 && !blocked(a.x, a.z, px, pz, a.y)){ a.atk = 1.3; player.damage(7 + Math.random() * 6, 'Волк'); LZ.audio.sfx('bite', a.x, a.y + 0.8, a.z); }
      }
    } else if (a.type === 'mutant'){
      // night mutant: stalks, circles, sometimes attacks; tries doors; leaves at dawn
      if (!night && a.state !== 'leave'){ a.state = 'leave'; }
      if (a.hp < def.hp * 0.25 && a.state !== 'leave'){ a.state = 'leave'; LZ.audio.sfx('growl', a.x, a.y + 1.6, a.z); }
      var aggroM = def.aggro * (player.crouch ? 0.55 : 1) * (player.lit ? 1.4 : 1);
      if (a.state === 'stalk'){
        a.stalkT -= dt;
        var sx2 = px + Math.cos(a.t * 0.15 + a.ph * 0) * 14, sz2 = pz + Math.sin(a.t * 0.15) * 14;
        var st2 = steer(a, d > 16 ? px : sx2, d > 16 ? pz : sz2, dt);
        ang = Math.atan2(st2.z - a.z, st2.x - a.x); target = st2.wait ? 0.5 : (d > 20 ? def.walk * 1.6 : def.walk);
        if ((d < aggroM && !blocked(a.x, a.z, px, pz, a.y)) || a.hit > 0){ a.state = 'chase'; LZ.audio.sfx('growl', a.x, a.y + 1.6, a.z); }
        else if (a.stalkT <= 0) a.state = Math.random() < 0.45 ? 'chase' : 'leave';
      }
      if (a.state === 'chase'){
        var st3 = steer(a, px, pz, dt);
        ang = Math.atan2(st3.z - a.z, st3.x - a.x); target = st3.wait ? 0.5 : (d > 1.5 ? def.run : 0);
        if (a.blockedT > 7){ a.state = 'leave'; a.blockedT = 0; }
        if (d > 70 || player.dead) a.state = 'leave';
        a.atk -= dt;
        if (d < 1.8 && a.atk <= 0 && Math.abs(player.pos.y - a.y) < 1.5 && !blocked(a.x, a.z, px, pz, a.y)){ a.atk = 1.6; player.damage(10 + Math.random() * 8, 'Мутант'); LZ.audio.sfx('bite', a.x, a.y + 1.4, a.z); }
      }
      if (a.state === 'leave'){ ang = Math.atan2(-dz, -dx); target = def.run * 0.8; if (d > 90) a.gone = true; }
    } else {
      var scare = def.scare * (player.crouch ? 0.4 : 1) * (player.running ? 1.5 : 1);
      if (d < scare || a.hit > 0){ a.state = 'flee'; a.fleeT = 4; }
    }
    if (a.state === 'flee'){
      ang = Math.atan2(-dz, -dx); target = def.run; a.fleeT = (a.fleeT || 5) - dt;
      if (a.fleeT <= 0 && d > 30) a.state = 'wander';
    }
    if (a.state === 'wander' && a.type !== 'mutant'){
      if (Math.hypot(a.tx - a.x, a.tz - a.z) < 1 || a.t > 12){
        a.t = 0;
        if (Math.random() < 0.4){ a.tx = a.x; a.tz = a.z; a.idle = 3 + Math.random() * 5; }
        else { var ra = Math.random() * 6.28, rr = 8 + Math.random() * 20; a.tx = a.x + Math.cos(ra) * rr; a.tz = a.z + Math.sin(ra) * rr; a.idle = 0; }
      }
      if (a.idle > 0){ a.idle -= dt; target = 0; }
      else { ang = Math.atan2(a.tz - a.z, a.tx - a.x); target = def.walk; }
    }
    // smooth turning and speed
    a.yaw += U.angDiff(a.yaw, ang) * Math.min(1, dt * 5);
    a.speed += (target - a.speed) * Math.min(1, dt * 4);
    var nx = a.x + Math.cos(a.yaw) * a.speed * dt, nz = a.z + Math.sin(a.yaw) * a.speed * dt;
    if (canWalk(g, nx, nz)){ var tp = { x: nx, z: nz }; LZ.Col.resolve(tp, 0.4, a.y, a.type === 'mutant' ? 1.9 : 1); a.x = tp.x; a.z = tp.z; }
    else { a.yaw += 2 + Math.random(); a.tx = a.x; a.tz = a.z; }
    var pdx = a.x - px, pdz = a.z - pz, pd = Math.hypot(pdx, pdz);
    if (pd < 1.1 && pd > 0.001 && !player.dead && Math.abs(player.pos.y - a.y) < 1.5){ a.x = px + pdx / pd * 1.1; a.z = pz + pdz / pd * 1.1; }
    a.y = groundY(a.x, a.z, a.y + 0.45);
    a.ph += dt * a.speed * 3.2;
    var sw = Math.sin(a.ph) * Math.min(0.7, a.speed * 0.15);
    a.fl.rotation.z = sw; a.bl.rotation.z = -sw;
    var hop = a.type === 'rabbit' && a.speed > 0.5 ? Math.abs(Math.sin(a.ph)) * 0.25 : 0;
    a.g.position.set(a.x, a.y + hop, a.z); a.g.rotation.set(0, -a.yaw, 0);
    a.g.visible = d < LZ.game.q.view;
    // sounds
    a.snd -= dt;
    if (a.snd <= 0){
      a.snd = 8 + Math.random() * 14;
      if (a.type === 'wolf' && night && a.state !== 'chase') LZ.audio.sfx('howl', a.x, a.y + 1, a.z);
      else if (a.type === 'mutant' && a.state !== 'leave') LZ.audio.sfx(Math.random() < 0.5 ? 'whisper' : 'growl', a.x, a.y + 1.6, a.z);
      else if (a.type === 'deer' && d < 50) LZ.audio.sfx('deer', a.x, a.y + 1.5, a.z);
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
      if (Math.abs(a.y - (LZ.player ? LZ.player.pos.y : a.y)) > 2) return;
      if (blocked(px, pz, a.x, a.z, a.y)) return; // no damage through walls or closed doors
      best = a; bd = d;
    });
    if (!best) return false;
    best.hp -= dmg; best.hit = 2; LZ.audio.sfx(best.type === 'rabbit' ? 'squeak' : 'animalhit', best.x, best.y + 0.8, best.z);
    if (best.type === 'mutant' && best.hp > 0 && best.state !== 'leave') best.state = 'chase';
    if (best.type === 'wolf' && best.hp > 0){ best.state = (LZ.game && LZ.game.night) ? 'chase' : 'flee'; if (best.state === 'flee') best.fleeT = 6; }
    if (best.hp <= 0){
      best.dead = true; best.t = 0; best.g.rotation.x = Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
      best.g.position.y = best.y + (best.type === 'rabbit' ? 0.05 : 0.35);
      if (best.type === 'mutant'){ LZ.ui.notify(null, 'Мутант повержен', 'good'); if (LZ.Events && LZ.Events.onKill) LZ.Events.onKill(best); }
      else LZ.ui.notify(null, best.def.name + ': добыча. Нажмите E, чтобы разделать', 'info');
    }
    return true;
  };
  A.nearestCarcass = function(x, z, rad){
    var best = null, bd = rad;
    A.list.forEach(function(a){ if (!a.dead || a.type === 'mutant') return; var d = Math.hypot(a.x - x, a.z - z); if (d < bd){ bd = d; best = a; } });
    return best;
  };
})();
