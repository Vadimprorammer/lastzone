/* LAST ZONE - deterministic seed-based island generator (pure logic, no rendering)
   Alpha 3.0: every new game gets its own seed; points of interest are picked from a pool.
   legacy mode reproduces the Alpha 2.x island (seed 1337) object-for-object so old saves keep their ids. */
'use strict';
(function(){
  var U = LZ;
  var SIZE = 1200, HALF = 600, R = 500, N = 193; // heightmap resolution
  var CELL = SIZE / (N - 1);
  var CH = 100, NCH = SIZE / CH; // chunk size for culling

  var POI_NAMES = {
    military: 'Военный лагерь', station: 'Заброшенная заправка', forester: 'Домик лесника', hunter: 'Охотничья стоянка',
    tourist: 'Заброшенный турлагерь', survivors: 'Разбитый лагерь выживших', warehouse: 'Заброшенный склад',
    sawmill: 'Старая лесопилка', research: 'Исследовательская станция', village: 'Разрушенная деревня',
    outpost: 'Военный пост', cave_deep: 'Глубокая пещера', den_wolf: 'Волчье логово', den_deer: 'Оленье пастбище'
  };
  var POI_R = { forester: 14, hunter: 9, tourist: 12, survivors: 11, warehouse: 15, sawmill: 14, research: 12, village: 22, outpost: 12 };
  LZ.POI_NAMES = POI_NAMES;
  function Gen(seed, opts){
    seed = seed >>> 0;
    this.seed = seed; this.legacy = !!(opts && opts.legacy);
    this.pois = []; this.dens = []; this.tents = [];
    // world variety (separate rng so the main sequence stays stable)
    var vr = U.rng(seed * 31 + 7);
    if (this.legacy){ this.nHouses = 6; this.nLakes = 4; this.nCaves = 4; this.campKind = 'military'; }
    else {
      this.nHouses = 2 + Math.floor(vr() * 5); this.nLakes = 2 + Math.floor(vr() * 4); this.nCaves = 1 + Math.floor(vr() * 3);
      this.campKind = vr() < 0.45 ? 'military' : 'station';
    }
    // pool of points of interest: a random subset per world
    var pool = ['forester', 'hunter', 'tourist', 'survivors', 'warehouse', 'sawmill', 'research', 'village', 'cave_deep'];
    if (this.campKind !== 'military') pool.push('outpost');
    for (var pi = pool.length - 1; pi > 0; pi--){ var pj = Math.floor(vr() * (pi + 1)), tmp = pool[pi]; pool[pi] = pool[pj]; pool[pj] = tmp; }
    this.poiWant = pool.slice(0, this.legacy ? 3 : 3 + Math.floor(vr() * 3));
    this.N = N; this.SIZE = SIZE; this.HALF = HALF; this.R = R; this.CELL = CELL; this.CH = CH; this.NCH = NCH;
    this.rng = U.rng(seed);
    this.roads = []; this.lakes = []; this.houses = []; this.caves = []; this.cars = []; this.crates = [];
    this.river = null; this.camp = null;
    this._sd = { d: 0, t: 0 };
    this.plan();
    this.planPOIs();
    this.buildHeightmap();
    this.placeObjects();
    this.placeExtras();
  }
  var P = Gen.prototype;

  P.mountainMask = function(x, z){
    var v = U.fbm(x * 0.0022 + 3.1, z * 0.0022 + 7.7, 3, this.seed + 5) + (-z / 600) * 0.16;
    return U.smooth(0.6, 0.78, v);
  };
  P.coast = function(x, z){
    var d = Math.sqrt(x * x + z * z);
    var rr = R * (0.82 + 0.32 * U.fbm(x * 0.0035 + 9, z * 0.0035 + 4, 3, this.seed + 1));
    return 1 - U.smooth(0.7, 1.0, d / rr);
  };
  P.baseH = function(x, z){
    var c = this.coast(x, z);
    var hills = U.fbm(x * 0.006, z * 0.006, 4, this.seed + 2);
    var h = -14 + c * (16 + 22 * hills);
    var m = this.mountainMask(x, z);
    if (m > 0) h += m * c * (25 + 70 * U.ridge(x * 0.008, z * 0.008, 4, this.seed + 3));
    h += (U.noise(x * 0.08, z * 0.08, this.seed + 4) - 0.5) * 0.6 * c;
    return h;
  };
  P.slopeBase = function(x, z){
    var e = 3, hx = this.baseH(x + e, z) - this.baseH(x - e, z), hz = this.baseH(x, z + e) - this.baseH(x, z - e);
    return Math.sqrt(hx * hx + hz * hz) / (2 * e);
  };

  // ---------- feature planning ----------
  P.pick = function(tries, test){
    for (var i = 0; i < tries; i++){
      var a = this.rng() * Math.PI * 2, r = this.rng();
      var p = test(a, r);
      if (p) return p;
    }
    return null;
  };
  P.distToRiver = function(x, z){
    if (!this.river) return 1e9;
    var pts = this.river.pts, best = 1e9;
    for (var i = 0; i < pts.length - 1; i++){
      U.segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], this._sd);
      if (this._sd.d < best) best = this._sd.d;
    }
    return best;
  };
  P.plan = function(){
    var self = this, rng = this.rng;
    // river: from the mountains to the sea
    var src = this.pick(400, function(a, r){
      var rr = 120 + r * 220, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      return (self.mountainMask(x, z) > 0.55 && self.baseH(x, z) > 40) ? [x, z] : null;
    }) || [0, -200];
    var dirA = Math.PI / 2 + (rng() < 0.5 ? -1 : 1) * (0.45 + rng() * 0.35);
    var end = [Math.cos(dirA) * (R + 60), Math.sin(dirA) * (R + 60)];
    var pts = [], n = 70, ph = rng() * 6.28;
    var px = -(end[1] - src[1]), pz = end[0] - src[0], pl = Math.sqrt(px * px + pz * pz); px /= pl; pz /= pl;
    for (var i = 0; i <= n; i++){
      var t = i / n, w = Math.sin(t * Math.PI * 3 + ph) * 38 * Math.sin(t * Math.PI);
      pts.push([U.lerp(src[0], end[0], t) + px * w, U.lerp(src[1], end[1], t) + pz * w]);
    }
    var cl = [], wd = [];
    for (i = 0; i <= n; i++){ cl.push(this.baseH(pts[i][0], pts[i][1])); }
    for (i = 1; i <= n; i++) cl[i] = Math.min(cl[i], cl[i - 1] - 0.05);
    for (var k = 0; k < 3; k++) for (i = 1; i < n; i++) cl[i] = Math.min(cl[i], (cl[i - 1] + cl[i] + cl[i + 1]) / 3);
    for (i = 0; i <= n; i++){ cl[i] = Math.max(cl[i], -2); wd.push(5 + 6 * (i / n)); }
    this.river = { pts: pts, cl: cl, w: wd };

    // military camp
    this.camp = this.pick(600, function(a, r){
      var rr = 120 + r * 200, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      var h = self.baseH(x, z);
      if (h < 6 || h > 26 || self.mountainMask(x, z) > 0.05 || self.slopeBase(x, z) > 0.25) return null;
      if (self.distToRiver(x, z) < 70) return null;
      return { x: x, z: z, r: 34, h: h, rot: rng() * Math.PI * 2 };
    }) || { x: 150, z: 100, r: 34, h: 10, rot: 0 };
    this.camp.kind = this.campKind;
    // houses
    for (var hn = 0; hn < this.nHouses; hn++){
      var hs = this.pick(500, function(a, r){
        var rr = 70 + r * 330, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        var h = self.baseH(x, z);
        if (h < 4 || h > 32 || self.mountainMask(x, z) > 0.15 || self.slopeBase(x, z) > 0.3) return null;
        if (self.distToRiver(x, z) < 25) return null;
        if (Math.hypot(x - self.camp.x, z - self.camp.z) < 110) return null;
        for (var j = 0; j < self.houses.length; j++) if (Math.hypot(x - self.houses[j].x, z - self.houses[j].z) < 90) return null;
        return { x: x, z: z, h: h, rot: rng() * Math.PI * 2 };
      });
      if (hs) this.houses.push(hs);
    }
    // spawn on the southern beach
    var sx = 0, sz = R + 40;
    for (var s = R + 60; s > 0; s -= 2){ if (this.baseH(0, s) > 1.4){ sz = s - 8; break; } }
    this.spawn = { x: sx, z: sz, yaw: 0 };
    // roads: camp -> each house, camp -> spawn beach
    // doors face the camp; roads end in front of the door
    this.houses.forEach(function(h){ h.rot = Math.atan2(self.camp.x - h.x, self.camp.z - h.z); });
    var targets = this.houses.map(function(h){ return [h.x + Math.sin(h.rot) * 9, h.z + Math.cos(h.rot) * 9, 'dirt']; });
    targets.unshift([sx, sz - 30, 'asphalt']);
    for (var ti = 0; ti < targets.length; ti++){
      var tx = targets[ti][0], tz = targets[ti][1];
      var len = Math.hypot(tx - this.camp.x, tz - this.camp.z), seg = Math.max(4, Math.round(len / 8));
      var rp = [], ph2 = rng() * 6.28, qx = -(tz - this.camp.z) / len, qz = (tx - this.camp.x) / len;
      for (i = 0; i <= seg; i++){
        var tt = i / seg, ww = Math.sin(tt * Math.PI * 2 + ph2) * Math.sin(tt * Math.PI) * len * 0.08;
        rp.push([U.lerp(this.camp.x, tx, tt) + qx * ww, U.lerp(this.camp.z, tz, tt) + qz * ww]);
      }
      var rh = rp.map(function(p){ return Math.max(1.0, self.baseH(p[0], p[1])); });
      for (k = 0; k < 6; k++){ var nh = rh.slice(); for (i = 1; i < rh.length - 1; i++) nh[i] = (rh[i - 1] + rh[i] * 2 + rh[i + 1]) / 4; rh = nh; }
      var minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
      rp.forEach(function(p){ minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); minz = Math.min(minz, p[1]); maxz = Math.max(maxz, p[1]); });
      this.roads.push({ pts: rp, h: rh, kind: targets[ti][2], bb: [minx - 12, maxx + 12, minz - 12, maxz + 12] });
    }
    // lakes
    for (var ln = 0; ln < this.nLakes; ln++){
      var lk = this.pick(500, function(a, r){
        var rr = 60 + r * 330, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        var h = self.baseH(x, z);
        if (h < 5 || h > 36 || self.mountainMask(x, z) > 0.2) return null;
        if (Math.hypot(x - self.camp.x, z - self.camp.z) < 90) return null;
        if (self.distToRiver(x, z) < 60) return null;
        if (self.distToRoad(x, z) < 50) return null;
        for (var j = 0; j < self.houses.length; j++) if (Math.hypot(x - self.houses[j].x, z - self.houses[j].z) < 60) return null;
        for (j = 0; j < self.lakes.length; j++) if (Math.hypot(x - self.lakes[j].x, z - self.lakes[j].z) < 140) return null;
        var lr = 22 + rng() * 18;
        return { x: x, z: z, r: lr, level: h - 1.0 };
      });
      if (lk) this.lakes.push(lk);
    }
    // caves at the foot of the mountains
    for (var cn = 0; cn < this.nCaves; cn++){
      var cv = this.pick(1500, function(a, r){
        var rr = 80 + r * 400, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        var m = self.mountainMask(x, z), h = self.baseH(x, z);
        if (m < 0.12 || m > 0.8 || h < 8 || h > 60) return null;
        if (Math.hypot(x - self.camp.x, z - self.camp.z) < 80) return null;
        if (self.distToRiver(x, z) < 40) return null;
        for (var j = 0; j < self.caves.length; j++) if (Math.hypot(x - self.caves[j].x, z - self.caves[j].z) < 120) return null;
        var e = 4, gx = self.baseH(x + e, z) - self.baseH(x - e, z), gz = self.baseH(x, z + e) - self.baseH(x, z - e);
        var g = Math.hypot(gx, gz); if (g < 0.5) return null;
        var dx = gx / g, dz = gz / g; // uphill
        if (self.baseH(x + dx * 16, z + dz * 16) < h + 3) return null;
        return { x: x, z: z, dx: dx, dz: dz, floor: h, len: 22 };
      });
      if (cv) this.caves.push(cv);
    }
  };
  // ---------- Alpha 3.0: points of interest, dens, camp tents ----------
  P.planPOIs = function(){
    var self = this, rng = U.rng(this.seed * 53 + 11), cp = this.camp;
    // military tents of the camp (open front faces the camp centre)
    if (cp.kind === 'military'){
      for (var i = 0; i < 4; i++){
        var aa = cp.rot + i * 1.57 + 0.8, tx = cp.x + Math.cos(aa) * 13, tz = cp.z + Math.sin(aa) * 13;
        this.tents.push({ x: tx, z: tz, rot: Math.atan2(-Math.cos(aa), -Math.sin(aa)), poi: -1 });
      }
    }
    function clear(x, z, r){
      var h = self.baseH(x, z);
      if (h < 3.5 || h > 30 || self.mountainMask(x, z) > 0.12 || self.slopeBase(x, z) > 0.22) return false;
      if (self.slopeBase(x + r * 0.6, z) > 0.3 || self.slopeBase(x - r * 0.6, z) > 0.3 || self.slopeBase(x, z + r * 0.6) > 0.3 || self.slopeBase(x, z - r * 0.6) > 0.3) return false;
      if (Math.hypot(x - cp.x, z - cp.z) < cp.r + r + 50) return false;
      if (self.distToRiver(x, z) < r + 28) return false;
      if (self.distToRoad(x, z) < r + 14) return false;
      if (Math.hypot(x - self.spawn.x, z - self.spawn.z) < r + 60) return false;
      for (var j = 0; j < self.houses.length; j++) if (Math.hypot(x - self.houses[j].x, z - self.houses[j].z) < r + 30) return false;
      for (j = 0; j < self.lakes.length; j++) if (Math.hypot(x - self.lakes[j].x, z - self.lakes[j].z) < self.lakes[j].r * 1.8 + r + 8) return false;
      for (j = 0; j < self.caves.length; j++) if (Math.hypot(x - self.caves[j].x, z - self.caves[j].z) < r + 45) return false;
      for (j = 0; j < self.pois.length; j++) if (Math.hypot(x - self.pois[j].x, z - self.pois[j].z) < r + self.pois[j].r + 70) return false;
      return true;
    }
    this.poiWant.forEach(function(kind){
      if (kind === 'cave_deep'){
        for (var t = 0; t < 2500; t++){
          var a = rng() * 6.28, rr = 90 + rng() * 380, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
          var m = self.mountainMask(x, z), h = self.baseH(x, z);
          if (m < 0.12 || m > 0.8 || h < 8 || h > 60) continue;
          if (Math.hypot(x - cp.x, z - cp.z) < 90 || self.distToRiver(x, z) < 45 || self.distToRoad(x, z) < 30) continue;
          var bad = false;
          for (var j = 0; j < self.caves.length; j++) if (Math.hypot(x - self.caves[j].x, z - self.caves[j].z) < 140) bad = true;
          for (j = 0; j < self.pois.length; j++) if (Math.hypot(x - self.pois[j].x, z - self.pois[j].z) < 90) bad = true;
          if (bad) continue;
          var e = 4, gx = self.baseH(x + e, z) - self.baseH(x - e, z), gz = self.baseH(x, z + e) - self.baseH(x, z - e), g = Math.hypot(gx, gz);
          if (g < 0.5) continue;
          var dx = gx / g, dz = gz / g;
          if (self.baseH(x + dx * 30, z + dz * 30) < h + 6) continue;
          var cv = { x: x, z: z, dx: dx, dz: dz, floor: h, len: 34, deep: true };
          self.caves.push(cv);
          self.pois.push({ kind: 'cave_deep', x: x + dx * 17, z: z + dz * 17, h: h, r: 0, rot: 0, cave: cv, id: self.pois.length });
          return;
        }
        return;
      }
      var R0 = POI_R[kind] || 12;
      for (var k = 0; k < 1500; k++){
        var a2 = rng() * 6.28, r2 = 80 + rng() * 360, px = Math.cos(a2) * r2, pz = Math.sin(a2) * r2;
        if (!clear(px, pz, R0)) continue;
        self.pois.push({ kind: kind, x: px, z: pz, h: self.baseH(px, pz), r: R0, rot: rng() * 6.283, id: self.pois.length });
        return;
      }
    });
    // military tents at a small outpost
    this.pois.forEach(function(p){
      if (p.kind !== 'outpost') return;
      for (var i = 0; i < 2; i++){
        var c = Math.cos(p.rot), s = Math.sin(p.rot), lx = i ? 3.6 : -3.6, lz = -2;
        self.tents.push({ x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c, rot: p.rot, poi: p.id });
      }
    });
    // animal habitats
    var dr = U.rng(this.seed * 61 + 3);
    for (var dn = 0; dn < 400 && this.dens.length < 4; dn++){
      var da = dr() * 6.28, rr2 = 90 + dr() * 380, dx2 = Math.cos(da) * rr2, dz2 = Math.sin(da) * rr2, hh = this.baseH(dx2, dz2);
      if (hh < 5 || hh > 45 || this.mountainMask(dx2, dz2) > 0.3 || this.slopeBase(dx2, dz2) > 0.5) continue;
      if (this.distToRoad(dx2, dz2) < 40 || this.distToRiver(dx2, dz2) < 20 || Math.hypot(dx2 - cp.x, dz2 - cp.z) < 110) continue;
      var bad2 = false;
      for (var j2 = 0; j2 < this.pois.length; j2++) if (Math.hypot(dx2 - this.pois[j2].x, dz2 - this.pois[j2].z) < 60) bad2 = true;
      for (j2 = 0; j2 < this.dens.length; j2++) if (Math.hypot(dx2 - this.dens[j2].x, dz2 - this.dens[j2].z) < 150) bad2 = true;
      for (j2 = 0; j2 < this.lakes.length; j2++) if (Math.hypot(dx2 - this.lakes[j2].x, dz2 - this.lakes[j2].z) < this.lakes[j2].r * 1.8 + 6) bad2 = true;
      if (bad2) continue;
      this.dens.push({ kind: this.dens.length % 2 ? 'deer' : 'wolf', x: dx2, z: dz2, id: this.dens.length });
    }
  };
  P.poiAt = function(x, z, pad){
    for (var i = 0; i < this.pois.length; i++){ var p = this.pois[i]; if (p.r && Math.hypot(x - p.x, z - p.z) < p.r + (pad || 0)) return p; }
    for (i = 0; i < this.tents.length; i++){ var t = this.tents[i]; if (Math.hypot(x - t.x, z - t.z) < 3.4 + (pad || 0)) return t; }
    return null;
  };
  P.poiName = function(kind){ return POI_NAMES[kind] || kind; };
  P.distToRoad = function(x, z){
    var best = 1e9;
    for (var r = 0; r < this.roads.length; r++){
      var rd = this.roads[r], bb = rd.bb;
      if (x < bb[0] - 60 || x > bb[1] + 60 || z < bb[2] - 60 || z > bb[3] + 60) continue;
      for (var i = 0; i < rd.pts.length - 1; i++){
        U.segDist(x, z, rd.pts[i][0], rd.pts[i][1], rd.pts[i + 1][0], rd.pts[i + 1][1], this._sd);
        if (this._sd.d < best) best = this._sd.d;
      }
    }
    return best;
  };
  // nearest road info {d, h, kind}
  P.roadInfo = function(x, z, out){
    out.d = 1e9; out.h = 0; out.kind = null;
    for (var r = 0; r < this.roads.length; r++){
      var rd = this.roads[r], bb = rd.bb;
      if (x < bb[0] || x > bb[1] || z < bb[2] || z > bb[3]) continue;
      for (var i = 0; i < rd.pts.length - 1; i++){
        U.segDist(x, z, rd.pts[i][0], rd.pts[i][1], rd.pts[i + 1][0], rd.pts[i + 1][1], this._sd);
        if (this._sd.d < out.d){ out.d = this._sd.d; out.h = U.lerp(rd.h[i], rd.h[i + 1], this._sd.t); out.kind = rd.kind; }
      }
    }
    return out;
  };
  P.riverInfo = function(x, z, out){
    out.d = 1e9; out.cl = 0; out.w = 0;
    var rv = this.river, pts = rv.pts;
    for (var i = 0; i < pts.length - 1; i++){
      var ax = pts[i][0], az = pts[i][1];
      if (Math.abs(ax - x) > 60 || Math.abs(az - z) > 60) continue;
      U.segDist(x, z, ax, az, pts[i + 1][0], pts[i + 1][1], this._sd);
      if (this._sd.d < out.d){ out.d = this._sd.d; out.cl = U.lerp(rv.cl[i], rv.cl[i + 1], this._sd.t); out.w = U.lerp(rv.w[i], rv.w[i + 1], this._sd.t); }
    }
    return out;
  };
  P.caveLocal = function(c, x, z, out){
    var rx = x - c.x, rz = z - c.z;
    out.u = rx * c.dx + rz * c.dz; out.v = -rx * c.dz + rz * c.dx; return out;
  };

  // full analytic height (all carving applied)
  var _ri = { d: 0, h: 0, kind: null }, _rv = { d: 0, cl: 0, w: 0 }, _cl = { u: 0, v: 0 };
  P.heightAt = function(x, z){
    var h = this.baseH(x, z);
    // roads
    var ri = this.roadInfo(x, z, _ri);
    if (ri.d < 12){ var s = U.smooth(4, 12, ri.d); h = ri.h + (h - ri.h) * s; }
    // camp
    var c = this.camp, dc = Math.hypot(x - c.x, z - c.z);
    if (dc < c.r + 25){ h = c.h + (h - c.h) * U.smooth(c.r, c.r + 25, dc); }
    for (var i = 0; i < this.houses.length; i++){
      var hs = this.houses[i], dh = Math.hypot(x - hs.x, z - hs.z);
      if (dh < 22) h = hs.h + (h - hs.h) * U.smooth(9, 22, dh);
    }
    for (i = 0; i < this.pois.length; i++){
      var po = this.pois[i]; if (!po.r) continue;
      var dpo = Math.hypot(x - po.x, z - po.z);
      if (dpo < po.r + 14) h = po.h + (h - po.h) * U.smooth(po.r, po.r + 14, dpo);
    }
    for (i = 0; i < this.lakes.length; i++){
      var lk = this.lakes[i], t = Math.hypot(x - lk.x, z - lk.z) / lk.r;
      if (t < 1.8){
        if (t < 1) h = lk.level - 0.4 - 3.2 * (1 - t * t);
        else { var rim = lk.level + 0.4; h = rim + (h - rim) * U.smooth(1, 1.8, t); }
      }
    }
    var rv = this.riverInfo(x, z, _rv);
    if (rv.d < rv.w * 3){
      var lvl = rv.cl - 0.3;
      if (rv.d < rv.w){ var q = rv.d / rv.w; h = Math.min(h, lvl - 0.5 - 1.6 * (1 - q * q)); }
      else { var bank = lvl + 0.5; h = bank + (h - bank) * U.smooth(rv.w, rv.w * 3, rv.d); }
    }
    for (i = 0; i < this.caves.length; i++){
      var cv = this.caves[i];
      if (Math.abs(x - cv.x) > 40 || Math.abs(z - cv.z) > 40) continue;
      var L = this.caveLocal(cv, x, z, _cl);
      if (L.u > -10 && L.u < cv.len + 2 && Math.abs(L.v) < 7){
        var k2 = (1 - U.smooth(3.2, 7, Math.abs(L.v))) * (1 - U.smooth(cv.len, cv.len + 2, L.u)) * U.smooth(-10, -2, L.u);
        if (L.u >= -2 && L.u <= cv.len && Math.abs(L.v) <= 3.2) h = cv.floor; else h = h + (Math.min(h, cv.floor) - h) * k2;
      }
    }
    return h;
  };

  P.buildHeightmap = function(){
    var hm = new Float32Array(N * N);
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++){
      hm[j * N + i] = this.heightAt(-HALF + i * CELL, -HALF + j * CELL);
    }
    this.hm = hm;
  };
  // height matching the rendered triangles
  P.h = function(x, z){
    var gx = (x + HALF) / CELL, gz = (z + HALF) / CELL;
    if (gx < 0) gx = 0; if (gz < 0) gz = 0; if (gx > N - 1.001) gx = N - 1.001; if (gz > N - 1.001) gz = N - 1.001;
    var i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, hm = this.hm;
    var a = hm[j * N + i], b = hm[j * N + i + 1], c = hm[(j + 1) * N + i], d = hm[(j + 1) * N + i + 1];
    if (fx + fz <= 1) return a + (b - a) * fx + (c - a) * fz;
    return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };
  P.normalY = function(x, z){
    var e = 1.5, hx = this.h(x + e, z) - this.h(x - e, z), hz = this.h(x, z + e) - this.h(x, z - e);
    return 1 / Math.sqrt(1 + (hx * hx + hz * hz) / (4 * e * e));
  };
  P.slope = function(x, z){
    var e = 1.5, hx = this.h(x + e, z) - this.h(x - e, z), hz = this.h(x, z + e) - this.h(x, z - e);
    return Math.sqrt(hx * hx + hz * hz) / (2 * e);
  };
  // water surface level at a point, or -999 if none. fresh = lake/river
  var _wo = { level: -999, fresh: false };
  P.water = function(x, z){
    _wo.level = 0; _wo.fresh = false;
    if (x * x + z * z < 380 * 380 && this.h(x, z) > 1) _wo.level = -999;
    for (var i = 0; i < this.lakes.length; i++){
      var lk = this.lakes[i]; if (Math.hypot(x - lk.x, z - lk.z) < lk.r * 1.05){ _wo.level = lk.level; _wo.fresh = true; return _wo; }
    }
    var rv = this.riverInfo(x, z, _rv);
    if (rv.d < rv.w * 1.05 && rv.cl - 0.3 > 0.2){ _wo.level = rv.cl - 0.3; _wo.fresh = true; return _wo; }
    if (this.h(x, z) > 2) _wo.level = -999;
    return _wo;
  };
  P.biome = function(x, z, h){
    if (h === undefined) h = this.h(x, z);
    if (h < 2.4) return 'beach';
    var m = this.mountainMask(x, z);
    if (h > 48 || m > 0.55) return 'mountain';
    var f = U.fbm(x * 0.006 + 11, z * 0.006 + 3, 3, this.seed + 7);
    if (f > 0.52 || h > 30) return 'conifer';
    return 'deciduous';
  };
  P.forestDensity = function(x, z){ return U.fbm(x * 0.012 + 50, z * 0.012 + 20, 3, this.seed + 8); };
  P.inCave = function(x, z){
    for (var i = 0; i < this.caves.length; i++){
      var cv = this.caves[i]; var L = this.caveLocal(cv, x, z, _cl);
      if (L.u > 1 && L.u < cv.len && Math.abs(L.v) < 3.3) return cv;
    }
    return null;
  };

  // ---------- object placement ----------
  // resource kinds
  P.placeObjects = function(){
    var rng = U.rng(this.seed * 7 + 3), self = this;
    var res = []; this.res = res;
    var deco = []; this.deco = deco; // grass tufts (non interactive)
    var goneNow = false;
    function add(type, x, z, s, r, extra){
      var o = { id: res.length, type: type, x: x, y: self.h(x, z), z: z, s: s, rot: r, alive: true };
      if (goneNow){ o.alive = false; o.gone = true; } // legacy id slot inside a new point of interest
      if (extra) for (var k in extra) o[k] = extra[k];
      res.push(o); return o;
    }
    var step = 6, ri = { d: 0, h: 0, kind: null };
    for (var gz = -HALF + 3; gz < HALF; gz += step){
      for (var gx = -HALF + 3; gx < HALF; gx += step){
        var x = gx + (rng() - 0.5) * step * 0.9, z = gz + (rng() - 0.5) * step * 0.9;
        var r1 = rng(), r2 = rng(), r3 = rng();
        if (x * x + z * z > (R + 20) * (R + 20)) continue;
        var h = this.h(x, z);
        if (h < 0.6) continue;
        var w = this.water(x, z); if (w.level > -900 && w.level > h - 0.3) continue;
        if (this.roadInfo(x, z, ri).d < 6) { if (r1 < 0.02) add('sticks', x, z, 1, r2 * 6.28); continue; }
        var dc = Math.hypot(x - this.camp.x, z - this.camp.z); if (dc < this.camp.r + 6) continue;
        var near = false;
        for (var i = 0; i < this.houses.length; i++) if (Math.hypot(x - this.houses[i].x, z - this.houses[i].z) < 11) near = true;
        for (i = 0; i < this.caves.length; i++){ var cv = this.caves[i]; if (Math.hypot(x - cv.x - cv.dx * cv.len * 0.5, z - cv.z - cv.dz * cv.len * 0.5) < cv.len * 0.75) near = true; }
        if (Math.hypot(x - this.spawn.x, z - this.spawn.z) < 9) near = true;
        if (near) continue;
        goneNow = false;
        if (this.poiAt(x, z, 3)){ if (!this.legacy) continue; goneNow = true; }
        var sl = this.slope(x, z), b = this.biome(x, z, h), dens = this.forestDensity(x, z);
        var rot = r2 * 6.283, sc = 0.75 + r3 * 0.6;
        if (b === 'beach'){
          if (r1 < 0.025) add('rock', x, z, 0.8 + r3 * 0.5, rot);
          else if (r1 < 0.05) add('sticks', x, z, 1, rot);
          else if (r1 < 0.06) add('boulder', x, z, 0.6 + r3, rot);
          else if (r1 < 0.08) add('fiber', x, z, sc, rot);
          continue;
        }
        if (b === 'mountain'){
          if (sl > 1.4){ if (r1 < 0.05) add('boulder', x, z, 0.8 + r3 * 1.4, rot); continue; }
          if (r1 < 0.07) add('boulder', x, z, 0.7 + r3 * 1.6, rot);
          else if (r1 < 0.14) add('rock', x, z, 0.8 + r3 * 0.5, rot);
          else if (r1 < 0.20 && h < 70) add('pine', x, z, sc * 0.9, rot, { hp: 5 });
          else if (r1 < 0.23) add('deadtree', x, z, sc, rot, { hp: 3 });
          else if (r1 < 0.245) add('scrap', x, z, 1, rot);
          continue;
        }
        if (sl > 1.1){ if (r1 < 0.05) add('boulder', x, z, 0.8 + r3, rot); continue; }
        var dense = dens > 0.45;
        var tree = b === 'conifer' ? 'pine' : 'oak';
        var pt = dense ? 0.55 : 0.07;
        if (r1 < pt) add(r3 < 0.08 ? (tree === 'pine' ? 'oak' : 'pine') : tree, x, z, sc, rot, { hp: 5 });
        else if (r1 < pt + 0.07) add('bush', x, z, sc, rot);
        else if (r1 < pt + 0.10) add('berry', x, z, sc, rot);
        else if (r1 < pt + (dense ? 0.14 : 0.11)) add('mushroom', x, z, 0.8 + r3 * 0.5, rot);
        else if (r1 < pt + (dense ? 0.18 : 0.19)) add('fiber', x, z, sc, rot);
        else if (r1 < pt + (dense ? 0.23 : 0.23)) add('sticks', x, z, 1, rot);
        else if (r1 < pt + (dense ? 0.26 : 0.27)) add('rock', x, z, 0.8 + r3 * 0.5, rot);
        else if (r1 < pt + (dense ? 0.275 : 0.29)) add('boulder', x, z, 0.6 + r3, rot);
        else if (r1 < pt + 0.30 && !dense) add('deadtree', x, z, sc, rot, { hp: 3 });
        if (goneNow) continue;
        // more ground cover for atmosphere (still sparse for old GPUs)
        if (!dense && r2 < 0.72 && b !== 'conifer') deco.push([x + (r3 - 0.5) * 3, z + (r2 - 0.5) * 3, r3]);
        else if (r2 < 0.22) deco.push([x + 1.5, z - 1, r3]);
        if (r3 < 0.04 && !dense) deco.push([x - 2.2, z + 1.4, r2]);
      }
    }
    // scrap and cars along roads
    var crng = U.rng(this.seed * 13 + 1);
    for (var r = 0; r < this.roads.length; r++){
      var rd = this.roads[r];
      for (i = 3; i < rd.pts.length - 3; i += 6){
        if (crng() < 0.45){
          var p = rd.pts[i], q = rd.pts[i + 1], ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
          var side = crng() < 0.5 ? -1 : 1, off = 4.5 + crng() * 2;
          var cx = p[0] - Math.sin(ang) * off * side, cz = p[1] + Math.cos(ang) * off * side;
          this.cars.push({ x: cx, z: cz, y: this.h(cx, cz), rot: -ang + (crng() - 0.5) * 0.8, col: crng() });
        } else if (crng() < 0.3){
          var p2 = rd.pts[i]; goneNow = !!this.poiAt(p2[0] + 6, p2[1] + 2, 2); add('scrap', p2[0] + 6, p2[1] + 2, 1, crng() * 6); goneNow = false;
        }
      }
    }
    // loot crates: camp, houses, caves, hidden stashes
    var lrng = U.rng(this.seed * 17 + 5), cp = this.camp;
    for (i = 0; i < 6; i++){
      var a = cp.rot + i * 1.05 + 0.3, rr = 10 + lrng() * 14;
      var mc = { x: cp.x + Math.cos(a) * rr, z: cp.z + Math.sin(a) * rr, kind: cp.kind === 'military' ? 'military' : 'station' };
      for (var ti = 0; ti < this.tents.length; ti++){ var te = this.tents[ti]; if (Math.hypot(mc.x - te.x, mc.z - te.z) < 4.2){ mc.x = cp.x + Math.cos(a) * 19.5; mc.z = cp.z + Math.sin(a) * 19.5; } }
      this.crates.push(mc);
    }
    for (i = 0; i < 4; i++){ var a2 = lrng() * 6.28; add('scrap', cp.x + Math.cos(a2) * (8 + lrng() * 20), cp.z + Math.sin(a2) * (8 + lrng() * 20), 1, lrng() * 6); }
    for (i = 0; i < this.houses.length; i++){
      var hs = this.houses[i], ca = Math.cos(hs.rot), sa = Math.sin(hs.rot), lx = -2.6, lz = 1.3;
      this.crates.push({ x: hs.x + lx * ca + lz * sa, z: hs.z - lx * sa + lz * ca, kind: 'house', rot0: hs.rot });
    }
    for (i = 0; i < this.caves.length; i++){
      var cv2 = this.caves[i];
      this.crates.push({ x: cv2.x + cv2.dx * (cv2.len - 2.5), z: cv2.z + cv2.dz * (cv2.len - 2.5), kind: 'cave' });
    }
    var stash = 0;
    for (var tries = 0; tries < 400 && stash < 6; tries++){
      var sa2 = lrng() * 6.28, sr = 80 + lrng() * 360, sx = Math.cos(sa2) * sr, sz = Math.sin(sa2) * sr;
      var sh = this.h(sx, sz);
      if (sh < 4 || this.biome(sx, sz, sh) === 'mountain' || this.slope(sx, sz) > 0.5) continue;
      if (this.water(sx, sz).level > sh - 0.5) continue;
      if (this.poiAt(sx, sz, 4)){ sx = sx * 0.9; sz = sz * 0.9; }
      this.crates.push({ x: sx, z: sz, kind: 'stash' }); stash++;
    }
    // Alpha 3.0 crates are appended so Alpha 2.x crate ids stay valid
    var prng = U.rng(this.seed * 19 + 23), C3 = this.crates;
    function local(p, lx, lz, kind, fl){ var c = Math.cos(p.rot), s = Math.sin(p.rot); C3.push({ x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c, kind: kind, rot0: p.rot, fl: fl ? 0.15 : 0 }); }
    this.tents.forEach(function(t){ local(t, 0.9, -1.55, 'tent'); });
    this.pois.forEach(function(p){
      switch (p.kind){
        case 'forester': local(p, -2.6, 1.3, 'forester', 1); local(p, 7.2, -2.4, 'tools'); break;
        case 'hunter': local(p, 1.6, -1.0, 'hunter'); break;
        case 'tourist': local(p, -4.2, 2.2, 'backpack'); local(p, 4.4, -1.6, 'backpack'); break;
        case 'survivors': local(p, 0.5, -2.4, 'survivor'); break;
        case 'warehouse': local(p, -3.2, -2.4, 'warehouse'); local(p, 3.0, -2.4, 'warehouse'); local(p, 0, -2.6, 'tools'); break;
        case 'sawmill': local(p, -2.5, -1.8, 'sawmill'); local(p, 5.6, 3.2, 'tools'); break;
        case 'research': local(p, -1.6, 0, 'research'); local(p, 5.2, 1.6, 'research'); break;
        case 'village': local(p, -9.6, 1.3, 'village', 1); local(p, 9.4, 3.2, 'village'); local(p, 1.2, -10.0, 'village'); break;
        case 'outpost': local(p, 0, 3.2, 'military'); break;
        case 'cave_deep': var cv = p.cave; C3.push({ x: cv.x + cv.dx * (cv.len - 2.5), z: cv.z + cv.dz * (cv.len - 2.5), kind: 'cave_rare' }); C3.push({ x: cv.x + cv.dx * 14 - cv.dz * 2.2, z: cv.z + cv.dz * 14 + cv.dx * 2.2, kind: 'cave' }); break;
      }
    });
    this.crates.forEach(function(c, idx){ c.id = idx; c.y = self.h(c.x, c.z); var rr = lrng() * 6.28; c.rot = c.rot0 !== undefined ? c.rot0 : rr; });
    this.cars.forEach(function(c, idx){ c.id = idx; });
  };

  // rare natural resources (appended after every Alpha 2.x id)
  P.placeExtras = function(){
    var rng = U.rng(this.seed * 71 + 9), self = this, res = this.res, ri = { d: 0, h: 0, kind: null };
    function ok(x, z){
      var h = self.h(x, z); if (h < 1.2) return false;
      var w = self.water(x, z); if (w.level > -900 && w.level > h - 0.3) return false;
      if (self.roadInfo(x, z, ri).d < 6 || self.poiAt(x, z, 4)) return false;
      if (Math.hypot(x - self.camp.x, z - self.camp.z) < self.camp.r + 6) return false;
      for (var i = 0; i < self.houses.length; i++) if (Math.hypot(x - self.houses[i].x, z - self.houses[i].z) < 11) return false;
      if (self.inCave(x, z)) return false;
      return self.slope(x, z) < 1.0;
    }
    function add(type, x, z, s){ var o = { id: res.length, type: type, x: x, y: self.h(x, z), z: z, s: s, rot: rng() * 6.28, alive: true, rare: true }; res.push(o); return o; }
    var flint = 0, herb = 0;
    for (var t = 0; t < 6000 && (flint < 26 || herb < 32); t++){
      var a = rng() * 6.28, r = 40 + rng() * 470, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!ok(x, z)) continue;
      var b = this.biome(x, z), nearRiver = this.distToRiver(x, z) < 22;
      if (flint < 26 && (b === 'mountain' || nearRiver || b === 'beach') && rng() < 0.5){ add('flint', x, z, 0.8 + rng() * 0.4); flint++; }
      else if (herb < 32 && b === 'deciduous' && this.forestDensity(x, z) > 0.4 && rng() < 0.35){ add('herb', x, z, 0.8 + rng() * 0.4); herb++; }
    }
    // a few resources around new points of interest (tools, scrap)
    this.pois.forEach(function(p){
      if (!p.r) return;
      for (var k = 0; k < 3; k++){ var a2 = rng() * 6.28, d = p.r + 3 + rng() * 6, x2 = p.x + Math.cos(a2) * d, z2 = p.z + Math.sin(a2) * d; if (ok(x2, z2)) add(k ? 'sticks' : 'scrap', x2, z2, 1); }
    });
  };
  LZ.WorldGen = Gen;
})();
