/* LAST ZONE - Alpha 3.1: places to explore (abandoned camps, hunting stands, cabins, a hamlet, warehouses,
   a research station, an old tourist base), animal habitats with their tracks, notes, backpacks and ground cover.
   Generation is deterministic per seed and uses its own random streams: it only appends to res/crates. */
'use strict';
(function(){
  var T = THREE, U = LZ;
  var DIRS = ['север', 'северо-восток', 'восток', 'юго-восток', 'юг', 'юго-запад', 'запад', 'северо-запад'];
  LZ.dirName = function(dx, dz){ var a = Math.atan2(dx, -dz); var i = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8; return DIRS[i]; };
  // name, radius, count in world v1 / v2
  var POI = {
    campsite:  { n: 'заброшенная стоянка', map: 'Стоянка', r: 7, c: [3, 5] },
    hunter:    { n: 'охотничья вышка', map: 'Охотничья вышка', r: 7, c: [3, 4] },
    cabin:     { n: 'лесной домик', map: 'Лесной домик', r: 8, c: [3, 4] },
    hamlet:    { n: 'заброшенный посёлок', map: 'Посёлок', r: 19, c: [1, 2] },
    warehouse: { n: 'старый склад', map: 'Склад', r: 11, c: [1, 2] },
    research:  { n: 'исследовательская станция', map: 'Станция', r: 12, c: [1, 1] },
    tourist:   { n: 'старая турбаза', map: 'Турбаза', r: 15, c: [1, 2] }
  };
  LZ.POI = POI;
  // footprint of each building kind: half sizes (x, z) for flattening checks, and whether it has a floor
  var FOOT = { cabin: [2.6, 2.4, 1], warehouse: [5.1, 3.6, 1], container: [3.1, 1.3, 1], ahut: [1.75, 2.2, 1], camptent: [1.0, 1.3, 0], huntstand: [1.2, 1.2, 0],
    firepit: [0.8, 0.8, 0], logseat: [1.0, 0.3, 0], dryrack: [1.2, 0.3, 0], woodpile: [1.0, 0.5, 0], well: [0.9, 0.9, 0], mast: [1.0, 1.0, 0], solar: [1.2, 0.8, 0],
    picnic: [1.0, 0.9, 0], sign: [0.5, 0.2, 0], pallets: [0.8, 0.6, 0], bones: [0.8, 0.6, 0] };
  LZ.POI_FOOT = FOOT;
  var LAYOUT = {
    campsite: function(){ return { items: [['camptent', -2.2, -1.2, 0.35], ['firepit', 0.4, 1.4, 0], ['logseat', 2.0, 1.6, 1.4], ['logseat', -1.0, 3.0, 0.2]], crates: [['campsite', 1.9, -1.0, 0]] }; },
    hunter: function(){ return { items: [['huntstand', 0, 0, 0], ['dryrack', 3.2, 1.8, 0.4], ['firepit', -2.6, 2.4, 0]], crates: [['hunter', 0.5, 0.4, 0.3]] }; },
    cabin: function(){ return { items: [['cabin', 0, 0, 0], ['woodpile', 3.4, -0.5, 1.57]], crates: [['cabin', -1.4, -1.2, 0, 'cabin'], ['note', 1.3, -1.4, 0.5, 'cabin']] }; },
    hamlet: function(){ return { items: [['cabin', -8, -4, 0.35], ['cabin', 7, -5, -0.3], ['cabin', 0.5, 9, Math.PI], ['well', 0, 0, 0], ['woodpile', -4.5, 4.5, 0.8], ['sign', 3.5, 3.5, -0.6]],
      crates: [['cabin', -9.3, -5.0, 0.35, 0], ['cabin', 5.8, -6.4, -0.3, 1], ['note', 0.5, 9, Math.PI, 2]] }; },
    warehouse: function(){ return { items: [['warehouse', 0, 0, 0], ['pallets', 4.2, 5.2, 0.2]], crates: [['warehouse', -3.2, -2.2, 0, 0], ['warehouse', 2.8, -2.4, 0.1, 0], ['note', 0.2, -2.6, 0, 0]] }; },
    research: function(){ return { items: [['container', -3.4, 0, 0], ['container', 3.6, 0.6, 0.15], ['mast', 0, -6, 0], ['solar', 0.2, 4.6, 0]], crates: [['research', -4.6, -0.3, 0, 0], ['note', 2.6, 0.5, 0.15, 1]] }; },
    tourist: function(){ return { items: [['ahut', -6, -3, 0.25], ['ahut', 0, -5, 0], ['ahut', 6, -3, -0.25], ['picnic', -2, 4, 0.1], ['picnic', 3, 5, -0.2], ['firepit', 0.5, 1.2, 0], ['sign', -8.5, 6.5, 0.6]],
      crates: [['tourist', 0, -5.4, 0, 1], ['note', -6.1, -3.3, 0.25, 0]] }; }
  };
  var NOTES = [
    'Мы ушли к побережью. Часть припасов оставили в месте, которое называли «{name}» — это на {dir} отсюда. Если найдёшь — бери, нам уже не вернуться.',
    'Ночью вокруг лагеря снова ходило что-то большое. Следы трёхпалые, глубокие. Вещи спрятали: {name}, на {dir}. Огонь не гасить.',
    'Связь с материком потеряна на 12-й день. Запасной комплект медикаментов перенесли в «{name}» ({dir}).',
    'Волки держатся у старых ельников. Днём они осторожны, но после заката лучше сидеть у костра. Охотники ночевали в «{name}», на {dir}.',
    'Тот, кто прочтёт: в «{name}» на {dir} есть еда и инструменты. Олени пасутся на опушках — там проще охотиться.',
    'Журнал станции, запись 47. Датчики на {dir} снова фиксируют движение крупного животного. Резервный склад: «{name}».'
  ];
  LZ.genExtras = function(g){
    var K = g.k, rng = U.rng(g.seed * 31 + 11), self = g, ri = { d: 0, h: 0, kind: null }, rv = { d: 0, cl: 0, w: 0 };
    var vi = g.v >= 2 ? 1 : 0;
    function nearBase(x, z, r){ for (var i = 0; i < g.avoid.length; i++) if (Math.abs(g.avoid[i][0] - x) < r && Math.abs(g.avoid[i][1] - z) < r) return true; return false; }
    function inWater(x, z){ var w = g.water(x, z); return w.level > -900 && w.level > g.h(x, z) - 0.4; }
    function clear(x, z, r, pois){
      if (x * x + z * z > Math.pow(g.R * 0.9, 2)) return false;
      if (g.h(x, z) < 3.2 || inWater(x, z)) return false;
      if (Math.hypot(x - g.camp.x, z - g.camp.z) < g.camp.r + r + 12) return false;
      for (var i = 0; i < g.houses.length; i++) if (Math.hypot(x - g.houses[i].x, z - g.houses[i].z) < 16 + r) return false;
      for (i = 0; i < g.caves.length; i++){ var cv = g.caves[i]; if (Math.hypot(x - cv.x - cv.dx * 10, z - cv.z - cv.dz * 10) < 26 + r) return false; }
      for (i = 0; i < g.lakes.length; i++) if (Math.hypot(x - g.lakes[i].x, z - g.lakes[i].z) < g.lakes[i].r * 1.25 + r) return false;
      g.riverInfo(x, z, rv); if (rv.d < rv.w * 2.4 + r) return false;
      if (g.roadInfo(x, z, ri).d < r + 6) return false;
      if (Math.hypot(x - g.spawn.x, z - g.spawn.z) < 30 + r) return false;
      if (nearBase(x, z, r + 15)) return false;
      for (i = 0; i < pois.length; i++) if (Math.hypot(x - pois[i].x, z - pois[i].z) < pois[i].r + r + 25) return false;
      return true;
    }
    function flat(x, z, r){
      var lo = 1e9, hi = -1e9;
      for (var k = 0; k < 9; k++){ var a = k / 8 * 6.283, rr = k === 8 ? 0 : r; var h = g.h(x + Math.cos(a) * rr, z + Math.sin(a) * rr); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      return hi - lo < 0.35 + r * 0.07 && g.slope(x, z) < 0.3;
    }
    // ---------- places ----------
    var pois = g.pois, order = ['research', 'hamlet', 'warehouse', 'tourist', 'cabin', 'hunter', 'campsite'];
    order.forEach(function(type){
      var def = POI[type], n = def.c[vi];
      for (var c = 0; c < n; c++){
        for (var t = 0; t < 900; t++){
          var a = rng() * 6.283, rr = (90 + rng() * 380) * K, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
          if (!clear(x, z, def.r, pois) || !flat(x, z, def.r * 0.8)) continue;
          var b = g.biome(x, z);
          if (b === 'mountain' && type !== 'research' && type !== 'hunter') continue;
          if ((type === 'hunter' || type === 'cabin') && g.forestDensity(x, z) < 0.36) continue;
          if ((type === 'hamlet' || type === 'warehouse') && g.roadInfo(x, z, ri).d > 60) continue;
          pois.push({ type: type, x: x, z: z, r: def.r, rot: rng() * 6.283, n: def.n, items: [] });
          break;
        }
      }
    });
    function world(p, lx, lz){ var c = Math.cos(p.rot), s = Math.sin(p.rot); return [p.x + lx * c + lz * s, p.z - lx * s + lz * c]; }
    pois.forEach(function(p, pi){
      var L = LAYOUT[p.type]();
      L.items.forEach(function(it){
        var wp = world(p, it[1], it[2]), rot = p.rot + it[3], f = FOOT[it[0]], lo = 1e9, hi = -1e9, c = Math.cos(rot), s = Math.sin(rot);
        [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].forEach(function(q){ var lx = q[0] * f[0], lz = q[1] * f[1], h = g.h(wp[0] + lx * c + lz * s, wp[1] - lx * s + lz * c); lo = Math.min(lo, h); hi = Math.max(hi, h); });
        var y = f[2] ? hi + 0.03 : lo - 0.02;
        p.items.push({ kind: it[0], x: wp[0], z: wp[1], rot: rot, y: y, lo: lo });
        if (it[0] === 'cabin' || it[0] === 'warehouse' || it[0] === 'container' || it[0] === 'ahut') g.shelters.push({ x: wp[0], z: wp[1], r: Math.min(f[0], f[1]) + 0.2, y: y });
        if (f[2]) (g.floors || (g.floors = [])).push({ x: wp[0], z: wp[1], c: c, s: s, hx: f[0], hz: f[1], top: y + (it[0] === 'ahut' ? 0.08 : 0.1) });
      });
      L.crates.forEach(function(cr){
        var wp = world(p, cr[1], cr[2]), host = cr[4] !== undefined ? p.items[typeof cr[4] === 'number' ? cr[4] : 0] : null;
        var y = host && FOOT[host.kind][2] ? host.y + 0.1 : g.h(wp[0], wp[1]);
        g.crates.push({ id: g.crates.length, x: wp[0], z: wp[1], y: y, rot: p.rot + cr[3], kind: cr[0], poi: pi, placed: true });
      });
      // keep the place clear: trees, bushes and stones inside it are left out for good (ids stay untouched)
      g.res.forEach(function(r){ if (Math.abs(r.x - p.x) < p.r + 2 && Math.abs(r.z - p.z) < p.r + 2 && Math.hypot(r.x - p.x, r.z - p.z) < p.r + 1.5){ r.alive = false; r.blocked = true; } });
      g.deco = g.deco.filter(function(d){ return Math.hypot(d[0] - p.x, d[1] - p.z) > p.r - 1; });
    });
    // notes point to another place (or a stash) and reveal it on the map when read
    var targets = pois.map(function(p, i){ return { key: 'poi' + i, x: p.x, z: p.z, name: p.n }; });
    g.crates.forEach(function(c){ if (c.kind === 'stash') targets.push({ key: 'stash' + c.id, x: c.x, z: c.z, name: 'тайник' }); });
    var nt = 0;
    g.crates.forEach(function(c){
      if (c.kind !== 'note' || !targets.length) return;
      var best = null, bd = -1;
      targets.forEach(function(tg){ var d = Math.hypot(tg.x - c.x, tg.z - c.z); if (d > 60 && (best === null || Math.abs(d - 250 * K) < bd)){ best = tg; bd = Math.abs(d - 250 * K); } });
      if (!best) best = targets[0];
      c.note = { key: best.key, x: best.x, z: best.z, text: NOTES[nt++ % NOTES.length].replace('{name}', best.name).replace('{dir}', LZ.dirName(best.x - c.x, best.z - c.z)) };
    });
    // ---------- animal habitats ----------
    function zonePick(type, test, n){
      for (var c = 0; c < n; c++) for (var t = 0; t < 600; t++){
        var a = rng() * 6.283, rr = (60 + rng() * 400) * K, x = Math.cos(a) * rr, z = Math.sin(a) * rr, h = g.h(x, z);
        if (h < 3 || inWater(x, z) || g.slope(x, z) > 0.6 || !test(x, z, h)) continue;
        var ok = true;
        g.zones.forEach(function(zz){ if (Math.hypot(zz.x - x, zz.z - z) < 110) ok = false; });
        pois.forEach(function(p){ if (Math.hypot(p.x - x, p.z - z) < p.r + 30) ok = false; });
        if (!ok) continue;
        g.zones.push({ type: type, x: x, z: z, r: type === 'wolf' ? 30 : 40 }); break;
      }
    }
    var spawnD = function(x, z){ return Math.hypot(x - g.spawn.x, z - g.spawn.z); };
    zonePick('deer', function(x, z, h){ var b = g.biome(x, z, h), d = g.forestDensity(x, z); return (b === 'deciduous' || b === 'conifer') && d > 0.28 && d < 0.5 && spawnD(x, z) > 70; }, Math.round(5 * K * K));
    zonePick('rabbit', function(x, z, h){ var b = g.biome(x, z, h); return b === 'deciduous' && g.forestDensity(x, z) < 0.4; }, Math.round(4 * K * K));
    zonePick('wolf', function(x, z, h){ var b = g.biome(x, z, h); return (b === 'conifer' || b === 'mountain') && h < 60 && g.roadInfo(x, z, ri).d > 55 && spawnD(x, z) > 170 && Math.hypot(x - g.camp.x, z - g.camp.z) > 110; }, Math.round(3 * K * K));
    // ---------- tracks: deer and wolf trails lead into their habitat; huge three-toed prints lead to a torn camp ----------
    function trail(type, x0, z0, ang, len, step){
      var pts = [], x = x0, z = z0, a = ang, side = 1;
      for (var d = 0; d < len; d += step){
        a += (rng() - 0.5) * 0.25; x += Math.cos(a) * step; z += Math.sin(a) * step; side = -side;
        if (inWater(x, z) || g.slope(x, z) > 0.9 || g.roadInfo(x, z, ri).d < 3 || nearBase(x, z, 6)) continue;
        var ox = -Math.sin(a) * 0.14 * side, oz = Math.cos(a) * 0.14 * side;
        pts.push([x + ox, z + oz, a]);
      }
      return pts;
    }
    g.zones.forEach(function(zn, zi){
      if (zn.type === 'rabbit') return;
      var a = rng() * 6.283, sx = zn.x + Math.cos(a) * (zn.r + 40), sz = zn.z + Math.sin(a) * (zn.r + 40);
      var pts = trail(zn.type, sx, sz, a + Math.PI, 40, zn.type === 'deer' ? 0.9 : 0.8);
      if (pts.length > 6) g.tracks.push({ type: zn.type, pts: pts, zone: zi });
    });
    var nc = g.v >= 2 ? 3 : 2;
    for (var ci = 0; ci < nc; ci++){
      for (var t2 = 0; t2 < 600; t2++){
        var a2 = rng() * 6.283, r2 = (150 + rng() * 300) * K, ex = Math.cos(a2) * r2, ez = Math.sin(a2) * r2;
        if (g.h(ex, ez) < 4 || inWater(ex, ez) || g.biome(ex, ez) === 'beach' || g.forestDensity(ex, ez) < 0.42 || g.slope(ex, ez) > 0.5 || !clear(ex, ez, 4, pois)) continue;
        var ta = rng() * 6.283, pts2 = trail('creature', ex + Math.cos(ta) * 45, ez + Math.sin(ta) * 45, ta + Math.PI, 44, 1.5);
        if (pts2.length < 10) continue;
        var cy = g.h(ex, ez);
        g.crates.push({ id: g.crates.length, x: ex, z: ez, y: cy, rot: rng() * 6.283, kind: 'creature', placed: true });
        pois.push({ type: 'torn', x: ex, z: ez, r: 4, rot: rng() * 6.283, n: 'разорённая стоянка', hidden: true, items: [{ kind: 'bones', x: ex + 1.2, z: ez + 0.6, rot: ta, y: cy - 0.02, lo: cy }] });
        g.res.forEach(function(r){ if (Math.abs(r.x - ex) < 4 && Math.abs(r.z - ez) < 4){ r.alive = false; r.blocked = true; } });
        g.tracks.push({ type: 'creature', pts: pts2, end: [ex, ez] });
        break;
      }
    }
    // ---------- backpacks lost in the woods and along the roads ----------
    var nb = Math.round(6 * K * K);
    for (var bi = 0, bt = 0; bi < nb && bt < 800; bt++){
      var a3 = rng() * 6.283, r3 = (60 + rng() * 420) * K, bx = Math.cos(a3) * r3, bz = Math.sin(a3) * r3, bh = g.h(bx, bz);
      if (bh < 2.5 || inWater(bx, bz) || g.slope(bx, bz) > 0.5 || g.biome(bx, bz, bh) === 'mountain' || nearBase(bx, bz, 10)) continue;
      var near = g.crates.some(function(c){ return Math.hypot(c.x - bx, c.z - bz) < 40; }); if (near) continue;
      var blocked = false; g.res.forEach(function(r){ if (r.alive && Math.abs(r.x - bx) < 1.2 && Math.abs(r.z - bz) < 1.2 && (r.type === 'boulder' || LZ.isTree(r.type))) blocked = true; });
      if (blocked || Math.hypot(bx - g.camp.x, bz - g.camp.z) < g.camp.r + 4) continue;
      g.crates.push({ id: g.crates.length, x: bx, z: bz, y: bh, rot: rng() * 6.283, kind: 'backpack', placed: true }); bi++;
    }
    // ---------- ground cover: ferns in the woods, flowers on meadows, reeds on banks, rock slabs in the mountains ----------
    var drng = U.rng(g.seed * 7 + 41), st = 8.5, H = g.HALF;
    for (var gz = -H + 4; gz < H; gz += st) for (var gx = -H + 4; gx < H; gx += st){
      var x = gx + (drng() - 0.5) * st, z = gz + (drng() - 0.5) * st, q1 = drng(), q2 = drng();
      if (x * x + z * z > Math.pow(g.R + 20, 2)) continue;
      var h = g.h(x, z); if (h < 0.4) continue;
      var w = g.water(x, z); if (w.level > -900 && w.level > h - 0.15) continue;
      if (g.roadInfo(x, z, ri).d < 5 || Math.hypot(x - g.camp.x, z - g.camp.z) < g.camp.r + 4) continue;
      var bad = nearBase(x, z, 5);
      for (var hi2 = 0; hi2 < g.houses.length; hi2++) if (Math.hypot(x - g.houses[hi2].x, z - g.houses[hi2].z) < 10) bad = true;
      for (var pi2 = 0; pi2 < pois.length && !bad; pi2++) if (Math.hypot(x - pois[pi2].x, z - pois[pi2].z) < pois[pi2].r) bad = true;
      if (bad) continue;
      var b2 = g.biome(x, z, h), dn = g.forestDensity(x, z), kind = null;
      g.riverInfo(x, z, rv);
      var bank = rv.d < rv.w * 2.6 && rv.d > rv.w * 1.05;
      for (var li = 0; li < g.lakes.length && !bank; li++){ var tl = Math.hypot(x - g.lakes[li].x, z - g.lakes[li].z) / g.lakes[li].r; if (tl > 1.02 && tl < 1.4) bank = true; }
      if (bank && q1 < 0.75) kind = 'reeds';
      else if (b2 === 'beach'){ if (q1 < 0.35) kind = 'beachgrass'; else if (q1 < 0.42) kind = 'rockflat'; }
      else if (b2 === 'mountain'){ if (q1 < 0.22 && g.slope(x, z) < 1.2) kind = 'rockflat'; }
      else if (dn > 0.42){ if (q1 < 0.55) kind = 'fern'; }
      else if (q1 < 0.28) kind = 'flowers';
      else if (q1 < 0.34 && dn > 0.3) kind = 'fern';
      if (kind) g.deco2.push({ k: kind, x: x, z: z, y: g.h(x, z), s: 0.7 + q2 * 0.6, rot: q2 * 37.7, sq: q1 });
    }
  };
  // floor height of a building at (x, z), when the feet are close enough to step onto it
  LZ.floorAt = function(x, z, y){
    var g = LZ.world && LZ.world.g, fl = g && g.floors; if (!fl) return null;
    var best = null;
    for (var i = 0; i < fl.length; i++){
      var f = fl[i]; if (Math.abs(x - f.x) > 7 || Math.abs(z - f.z) > 7) continue;
      var dx = x - f.x, dz = z - f.z, lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c;
      if (Math.abs(lx) <= f.hx && Math.abs(lz) <= f.hz && f.top <= y + 0.6 && (best === null || f.top > best)) best = f.top;
    }
    return best;
  };
  LZ.isTree = function(t){ return t === 'pine' || t === 'oak' || t === 'deadtree' || t === 'birch' || t === 'spruce'; };

  // ---------- rendering ----------
  // each builder returns { wood: [], metal: [], cloth: [], stone: [], cols: [[cx, cz, hx, hz, top]], circ: [[cx, cz, r, top]] } in local space
  function bag(){ return { wood: [], metal: [], cloth: [], stone: [], cols: [], circ: [] }; }
  function shell(o, W, D, H, t, wc, rc, doorW, roofRise, mat, found){
    var G = LZ.geo, M = o[mat], R2 = o[mat === 'metal' ? 'metal' : 'wood'];
    M.push(G.box(W, H, t, wc, [0, H / 2, -D / 2 + t / 2]));
    M.push(G.box(t, H, D - 2 * t, wc, [-W / 2 + t / 2, H / 2, 0]));
    M.push(G.box(t, H, D - 2 * t, wc, [W / 2 - t / 2, H / 2, 0]));
    var pw = (W - doorW) / 2;
    M.push(G.box(pw, H, t, wc, [-(doorW / 2 + pw / 2), H / 2, D / 2 - t / 2]));
    M.push(G.box(pw, H, t, wc, [doorW / 2 + pw / 2, H / 2, D / 2 - t / 2]));
    if (H > 2.25) M.push(G.box(doorW, H - 2.15, t, wc, [0, 2.15 + (H - 2.15) / 2, D / 2 - t / 2]));
    o.wood.push(G.box(W - 2 * t, 0.1, D - 2 * t, 0x6a5038, [0, 0.05, 0]));
    if (found > 0.04) o.stone.push(G.box(W + 0.12, found + 0.3, D + 0.12, 0x6a665e, [0, -0.01 - (found + 0.3) / 2, 0]));
    if (roofRise > 0){
      var ov = 0.3, run = D / 2 + ov, ang = Math.atan2(roofRise, D / 2), dy = run * Math.tan(ang), rl = Math.sqrt(run * run + dy * dy), lift = 0.065 / Math.cos(ang), drop = ov * Math.tan(ang);
      R2.push(G.box(W + 0.5, 0.12, rl, rc, [0, H - drop + dy / 2 + lift, -run / 2], [-ang, 0, 0]));
      R2.push(G.box(W + 0.5, 0.12, rl, rc, [0, H - drop + dy / 2 + lift, run / 2], [ang, 0, 0]));
      var sh = new T.Shape(); sh.moveTo(-D / 2, H); sh.lineTo(D / 2, H); sh.lineTo(0, H + roofRise); sh.lineTo(-D / 2, H);
      [[W / 2, Math.PI / 2], [-W / 2, -Math.PI / 2], [W / 2 - t, -Math.PI / 2], [-W / 2 + t, Math.PI / 2]].forEach(function(q){ M.push(G.part(new T.ShapeGeometry(sh), wc, [q[0], 0, 0], [0, q[1], 0], null, 0.05)); });
    } else R2.push(G.box(W + 0.4, 0.16, D + 0.4, rc, [0, H + 0.08, 0]));
    o.cols.push([0, -D / 2 + t / 2, W / 2, t / 2 + 0.06, H], [-W / 2 + t / 2, 0, t / 2 + 0.06, D / 2], [W / 2 - t / 2, 0, t / 2 + 0.06, D / 2],
      [-(doorW / 2 + pw / 2), D / 2 - t / 2, pw / 2, t / 2 + 0.06], [doorW / 2 + pw / 2, D / 2 - t / 2, pw / 2, t / 2 + 0.06]);
  }
  var B = {
    cabin: function(o, it){ shell(o, 5.2, 4.8, 2.5, 0.2, 0x7a5a3a, 0x4a3a2c, 1.2, 1.5, 'wood', it.y - it.lo); var G = LZ.geo;
      o.wood.push(G.box(1.6, 0.4, 0.8, 0x5a4636, [-1.4, 0.3, -1.7])); o.stone.push(G.box(0.6, 1.4, 0.6, 0x6e6a62, [1.6, 3.8, -0.9])); },
    warehouse: function(o, it){ shell(o, 10.2, 7.2, 3.6, 0.15, 0x6a6e66, 0x585a54, 3.2, 0.9, 'metal', it.y - it.lo); var G = LZ.geo;
      o.wood.push(G.box(2.4, 1.2, 1.0, 0x6a5a40, [-3.4, 0.7, -2.8])); o.wood.push(G.box(1.2, 1.2, 1.2, 0x5e5038, [3.8, 0.7, -2.6])); },
    container: function(o, it){ shell(o, 6.2, 2.6, 2.5, 0.08, it.rot % 2 > 1 ? 0x5a6a7a : 0x7a5a3a, 0x5a5a56, 1.1, 0, 'metal', it.y - it.lo); var G = LZ.geo;
      o.wood.push(G.box(1.8, 0.75, 0.7, 0x6a6a60, [-1.6, 0.47, -0.8])); },
    ahut: function(o, it){
      var G = LZ.geo, HW = 1.75, D = 4.4, H = 3.1, sl = Math.sqrt(HW * HW + H * H), a = Math.atan2(H, HW), c = 0x6a4a30, dk = 0x5a3e28;
      o.wood.push(G.box(sl + 0.15, 0.1, D + 0.3, 0x4a3a2a, [-HW / 2, H / 2, 0], [0, 0, a])); o.wood.push(G.box(sl + 0.15, 0.1, D + 0.3, 0x4a3a2a, [HW / 2, H / 2, 0], [0, 0, -a]));
      var bk = new T.Shape(); bk.moveTo(-HW, 0); bk.lineTo(HW, 0); bk.lineTo(0, H); bk.lineTo(-HW, 0);
      o.wood.push(G.part(new T.ShapeGeometry(bk), dk, [0, 0, -D / 2 + 0.03], null, null, 0.05)); o.wood.push(G.part(new T.ShapeGeometry(bk), dk, [0, 0, -D / 2 - 0.03], [0, Math.PI, 0], null, 0.05));
      var fr = new T.Shape(); fr.moveTo(-HW, 0); fr.lineTo(-0.5, 0); fr.lineTo(-0.5, 1.95); fr.lineTo(0.5, 1.95); fr.lineTo(0.5, 0); fr.lineTo(HW, 0); fr.lineTo(0, H); fr.lineTo(-HW, 0);
      o.wood.push(G.part(new T.ShapeGeometry(fr), c, [0, 0, D / 2 + 0.03], null, null, 0.05)); o.wood.push(G.part(new T.ShapeGeometry(fr), c, [0, 0, D / 2 - 0.03], [0, Math.PI, 0], null, 0.05));
      o.wood.push(G.box(HW * 2 - 0.4, 0.08, D - 0.1, 0x6a5038, [0, 0.04, 0]));
      if (it.y - it.lo > 0.04) o.stone.push(G.box(HW * 2 + 0.1, it.y - it.lo + 0.3, D + 0.1, 0x6a665e, [0, -0.01 - (it.y - it.lo + 0.3) / 2, 0]));
      o.cols.push([-HW + 0.35, 0, 0.35, D / 2, 1.4], [HW - 0.35, 0, 0.35, D / 2, 1.4], [0, -D / 2, HW, 0.12, H], [-(0.5 + (HW - 0.5) / 2), D / 2, (HW - 0.5) / 2, 0.12, 1.5], [0.5 + (HW - 0.5) / 2, D / 2, (HW - 0.5) / 2, 0.12, 1.5]);
    },
    camptent: function(o){
      var G = LZ.geo, HW = 1.0, L = 2.4, H = 1.35, sl = Math.sqrt(HW * HW + H * H), a = Math.atan2(H, HW), c = 0x8a5e3a;
      o.cloth.push(G.box(sl + 0.08, 0.04, L, c, [-HW / 2, H / 2, 0], [0, 0, a])); o.cloth.push(G.box(sl + 0.08, 0.04, L, 0x7e5434, [HW / 2, H / 2, 0], [0, 0, -a]));
      var bk = new T.Shape(); bk.moveTo(-HW, 0); bk.lineTo(HW, 0); bk.lineTo(0, H); bk.lineTo(-HW, 0);
      o.cloth.push(G.part(new T.ShapeGeometry(bk), 0x6e4a2e, [0, 0, -L / 2 + 0.02], null, null, 0.05)); o.cloth.push(G.part(new T.ShapeGeometry(bk), 0x6e4a2e, [0, 0, -L / 2 - 0.02], [0, Math.PI, 0], null, 0.05));
      o.cols.push([-HW + 0.25, 0, 0.25, L / 2, 0.9], [HW - 0.25, 0, 0.25, L / 2, 0.9], [0, -L / 2, HW, 0.1, H]);
    },
    firepit: function(o){
      var G = LZ.geo; for (var i = 0; i < 9; i++){ var a = i / 9 * 6.283; o.stone.push(G.part(new T.DodecahedronGeometry(0.17, 0), 0x6e6a64, [Math.cos(a) * 0.6, 0.06, Math.sin(a) * 0.6])); }
      o.wood.push(G.part(new T.CylinderGeometry(0.06, 0.07, 0.9, 5), 0x2a2420, [0, 0.07, 0], [0, 0.6, Math.PI / 2])); o.wood.push(G.part(new T.CylinderGeometry(0.4, 0.45, 0.04, 8), 0x2a2622, [0, 0.02, 0]));
      o.circ.push([0, 0, 0.65, 0.3]);
    },
    logseat: function(o){ var G = LZ.geo; o.wood.push(G.part(new T.CylinderGeometry(0.2, 0.22, 1.9, 7), 0x5e4630, [0, 0.18, 0], [0, 0, Math.PI / 2])); o.cols.push([0, 0, 0.95, 0.22, 0.4]); },
    huntstand: function(o){
      var G = LZ.geo, c = 0x5a4632, hgt = 3.0;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function(p){ o.wood.push(G.part(new T.CylinderGeometry(0.08, 0.1, hgt + 0.1, 5), c, [p[0] * 1.0, (hgt + 0.1) / 2, p[1] * 1.0], [p[1] * 0.06, 0, -p[0] * 0.06])); o.circ.push([p[0], p[1], 0.14, hgt]); });
      o.wood.push(G.box(2.4, 0.12, 2.4, 0x6a5440, [0, hgt, 0]));
      o.wood.push(G.box(2.4, 0.9, 0.08, 0x5e4a36, [0, hgt + 0.5, -1.16])); o.wood.push(G.box(0.08, 0.9, 2.24, 0x5e4a36, [-1.16, hgt + 0.5, 0])); o.wood.push(G.box(0.08, 0.9, 2.24, 0x5e4a36, [1.16, hgt + 0.5, 0]));
      o.wood.push(G.box(2.6, 0.08, 2.6, 0x3e4a30, [0, hgt + 1.9, 0], [0.12, 0, 0]));
      [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]].forEach(function(p){ o.wood.push(G.box(0.07, 1.85, 0.07, c, [p[0], hgt + 0.95, p[1]])); });
      for (var i = 0; i < 6; i++) o.wood.push(G.box(0.7, 0.06, 0.06, c, [0, 0.4 + i * 0.5, 1.45 - i * 0.05]));
      o.wood.push(G.box(0.06, hgt + 0.1, 0.06, c, [-0.35, (hgt + 0.1) / 2, 1.3], [-0.12, 0, 0])); o.wood.push(G.box(0.06, hgt + 0.1, 0.06, c, [0.35, (hgt + 0.1) / 2, 1.3], [-0.12, 0, 0]));
    },
    dryrack: function(o){ var G = LZ.geo; o.wood.push(G.box(0.08, 1.8, 0.08, 0x5a4632, [-1.1, 0.9, 0])); o.wood.push(G.box(0.08, 1.8, 0.08, 0x5a4632, [1.1, 0.9, 0])); o.wood.push(G.part(new T.CylinderGeometry(0.035, 0.035, 2.4, 5), 0x5a4632, [0, 1.75, 0], [0, 0, Math.PI / 2]));
      o.cloth.push(G.box(0.6, 0.8, 0.03, 0x8a6a4a, [-0.5, 1.3, 0], [0, 0, 0.05])); o.cloth.push(G.box(0.5, 0.7, 0.03, 0x7a5a3e, [0.45, 1.35, 0.02], [0, 0, -0.04])); o.circ.push([-1.1, 0, 0.1, 1.8], [1.1, 0, 0.1, 1.8]); },
    woodpile: function(o){ var G = LZ.geo; for (var r = 0; r < 3; r++) for (var i = 0; i < 4 - r; i++) o.wood.push(G.part(new T.CylinderGeometry(0.15, 0.15, 1.8, 6), i % 2 ? 0x6a4e34 : 0x7a5a3c, [0, 0.15 + r * 0.27, (i - (3 - r) / 2) * 0.31], [0, 0, Math.PI / 2], null, 0.1)); o.cols.push([0, 0, 0.95, 0.65, 0.9]); },
    well: function(o){ var G = LZ.geo; o.stone.push(G.part(new T.CylinderGeometry(0.85, 0.9, 0.85, 9, 1, true), 0x6e6a62, [0, 0.42, 0])); o.stone.push(G.part(new T.CylinderGeometry(0.62, 0.62, 0.84, 9, 1, true), 0x5a5650, [0, 0.42, 0], [0, 0, Math.PI])); o.stone.push(G.part(new T.CylinderGeometry(0.9, 0.9, 0.06, 9), 0x111418, [0, 0.12, 0]));
      o.wood.push(G.box(0.1, 2.0, 0.1, 0x5a4632, [-0.8, 1.0, 0])); o.wood.push(G.box(0.1, 2.0, 0.1, 0x5a4632, [0.8, 1.0, 0])); o.wood.push(G.part(new T.ConeGeometry(1.2, 0.7, 4), 0x4a3a2c, [0, 2.3, 0], [0, Math.PI / 4, 0])); o.circ.push([0, 0, 0.95, 1.0]); },
    mast: function(o){ var G = LZ.geo, h = 9; [[0, 0.8], [0.7, -0.4], [-0.7, -0.4]].forEach(function(p){ o.metal.push(G.box(0.08, h, 0.08, 0x8a8a84, [p[0] * 0.6, h / 2, p[1] * 0.6], [p[1] * 0.04, 0, -p[0] * 0.04])); });
      for (var i = 1; i < 6; i++) o.metal.push(G.part(new T.TorusGeometry(0.55 - i * 0.05, 0.025, 3, 6), 0x7a7a74, [0, i * 1.5, 0], [Math.PI / 2, 0, 0]));
      o.metal.push(G.part(new T.CylinderGeometry(0.02, 0.02, 2, 4), 0x9a9a94, [0, h + 1, 0])); o.metal.push(G.part(new T.SphereGeometry(0.45, 6, 3, 0, 6.283, 0, 1.2), 0xb0b0a8, [0.2, h - 1.2, 0.3], [1.2, 0, 0])); o.circ.push([0, 0, 0.6, h]); },
    solar: function(o){ var G = LZ.geo; o.metal.push(G.box(0.08, 1.0, 0.08, 0x6a6a64, [-0.9, 0.5, 0])); o.metal.push(G.box(0.08, 1.0, 0.08, 0x6a6a64, [0.9, 0.5, 0])); o.metal.push(G.box(2.2, 0.05, 1.3, 0x1e2a3e, [0, 1.05, 0], [0.5, 0, 0])); o.cols.push([0, 0, 1.1, 0.4, 1.2]); },
    picnic: function(o){ var G = LZ.geo, c = 0x6a5038; o.wood.push(G.box(1.8, 0.06, 0.8, c, [0, 0.75, 0])); o.wood.push(G.box(1.8, 0.05, 0.3, c, [0, 0.45, 0.7])); o.wood.push(G.box(1.8, 0.05, 0.3, c, [0, 0.45, -0.7]));
      [-0.75, 0.75].forEach(function(x){ o.wood.push(G.box(0.08, 0.72, 1.7, 0x5a4430, [x, 0.36, 0], [0.0, 0, 0])); }); o.cols.push([0, 0, 0.95, 0.9, 0.8]); },
    sign: function(o){ var G = LZ.geo; o.wood.push(G.box(0.1, 1.9, 0.1, 0x5a4632, [0, 0.95, 0])); o.wood.push(G.box(1.2, 0.45, 0.05, 0x7a6448, [0.3, 1.6, 0.05], [0, 0, -0.08])); o.circ.push([0, 0, 0.12, 1.9]); },
    pallets: function(o){ var G = LZ.geo; o.wood.push(G.box(1.2, 0.14, 1.0, 0x7a6a50, [0, 0.07, 0])); o.wood.push(G.box(1.2, 0.14, 1.0, 0x6e5e46, [0.05, 0.21, 0.02], [0, 0.1, 0])); o.metal.push(G.box(0.9, 0.7, 0.8, 0x4e5a3a, [0, 0.63, 0])); o.cols.push([0, 0, 0.65, 0.55, 1.0]); },
    bones: function(o){ var G = LZ.geo; for (var i = 0; i < 6; i++) o.stone.push(G.part(new T.CylinderGeometry(0.03, 0.035, 0.7, 4), 0xd8d2c0, [-0.4 + i * 0.16, 0.18, 0], [0, 0, 0.5 + (i % 2) * 0.2], [1, 1, 1], 0.05));
      o.stone.push(G.part(new T.CylinderGeometry(0.04, 0.04, 1.1, 4), 0xd0c8b4, [0, 0.05, 0], [0, 0, Math.PI / 2])); o.cloth.push(G.box(0.9, 0.04, 0.6, 0x4a3e30, [0.4, 0.03, 0.6], [0, 0.6, 0])); }
  };
  LZ.buildPlaces = function(g, scene){
    var W = LZ.world, mats = W.mats, Gm = LZ.geo;
    (g.pois || []).forEach(function(p){
      p.items.forEach(function(it){
        var o = bag(); if (!B[it.kind]) return; B[it.kind](o, it);
        var r = Math.max(FOOT[it.kind][0], FOOT[it.kind][1]) + 8;
        if (o.wood.length) W.addStatic(Gm.merge(o.wood, 0.7), mats.plank, it.x, it.y, it.z, it.rot, r);
        if (o.metal.length) W.addStatic(Gm.merge(o.metal, 0.7), mats.metal, it.x, it.y, it.z, it.rot, r);
        if (o.cloth.length) W.addStatic(Gm.merge(o.cloth, 0.6), mats.nature, it.x, it.y, it.z, it.rot, r);
        if (o.stone.length) W.addStatic(Gm.merge(o.stone, 0.6), mats.rock, it.x, it.y, it.z, it.rot, r);
        o.cols.forEach(function(c){ W.obbWorld(it.x, it.z, it.rot, c[0], c[1], c[2], c[3], it.y - 1, it.y + (c[4] || 3)); });
        var cs = Math.cos(it.rot), sn = Math.sin(it.rot);
        o.circ.forEach(function(c){ LZ.Col.add({ t: 'c', x: it.x + c[0] * cs + c[1] * sn, z: it.z - c[0] * sn + c[1] * cs, r: c[2], y0: it.y - 1, y1: it.y + c[3] }); });
      });
    });
    // footprints
    W.trackMeshes = [];
    var tmat = W.mats.tracks = LZ.makeMat({ map: LZ.tex.tracks, polyOffset: true, affine: 0 });
    var _m = new T.Matrix4(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3(1, 1, 1), _n = new T.Vector3(), up = new T.Vector3(0, 1, 0);
    (g.tracks || []).forEach(function(tr, ti){
      var row = { deer: 0, wolf: 1, creature: 2 }[tr.type] || 0, sc = tr.type === 'creature' ? 1.6 : (tr.type === 'wolf' ? 0.75 : 0.65);
      var im = new T.InstancedMesh(LZ.models.track[row], tmat, tr.pts.length), cx = 0, cz = 0;
      tr.pts.forEach(function(pt, k){
        var e = 0.6, hx = g.h(pt[0] + e, pt[1]) - g.h(pt[0] - e, pt[1]), hz = g.h(pt[0], pt[1] + e) - g.h(pt[0], pt[1] - e);
        _n.set(-hx / (2 * e), 1, -hz / (2 * e)).normalize(); _q2.setFromUnitVectors(up, _n);
        _q.setFromAxisAngle(up, Math.atan2(-Math.cos(pt[2]), -Math.sin(pt[2]))); _q.premultiply(_q2);
        _p.set(pt[0], g.h(pt[0], pt[1]) + 0.035, pt[1]); _s.set(sc, 1, sc); _m.compose(_p, _q, _s); im.setMatrixAt(k, _m); cx += pt[0]; cz += pt[1];
      });
      im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; scene.add(im);
      W.statics.push({ obj: im, x: cx / tr.pts.length, z: cz / tr.pts.length, r: 30, near: 70 });
      tr.cx = cx / tr.pts.length; tr.cz = cz / tr.pts.length;
    });
    // loot props for the new crate kinds
    var Mo = LZ.models, P = Gm.part;
    if (!Mo.backpack){
      Mo.backpack = Gm.merge([Gm.box(0.45, 0.55, 0.28, 0x4a5a3a, [0, 0.27, 0], [0.25, 0, 0]), Gm.box(0.4, 0.18, 0.2, 0x3e4c30, [0, 0.08, 0.2], [0.25, 0, 0]), P(new T.CylinderGeometry(0.1, 0.1, 0.42, 6), 0x6a5a3a, [0, 0.58, -0.05], [0, 0, Math.PI / 2])], 1);
      Mo.note = Gm.merge([Gm.box(0.24, 0.015, 0.32, 0xe0d8c0, [0, 0.012, 0], [0, 0.2, 0], 0.03), Gm.box(0.12, 0.06, 0.06, 0x6a6a64, [0.05, 0.04, -0.08])], 1);
      Mo.chest = Gm.merge([Gm.box(0.9, 0.5, 0.55, 0x5e4630, [0, 0.25, 0]), Gm.box(0.94, 0.08, 0.59, 0x3e2e20, [0, 0.52, 0]), Gm.box(0.12, 0.12, 0.04, 0xa08a40, [0, 0.4, 0.29])], 1);
      Mo.labcase = Gm.merge([Gm.box(0.9, 0.45, 0.55, 0xb8b8b0, [0, 0.23, 0]), Gm.box(0.92, 0.05, 0.57, 0x8a8a84, [0, 0.47, 0]), Gm.box(0.3, 0.05, 0.02, 0xc84a3a, [0, 0.3, 0.28])], 1);
    }
  };
})();
