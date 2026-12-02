/* LAST ZONE - world rendering: terrain, water, vegetation chunks, structures, colliders, sky */
'use strict';
(function(){
  var T = THREE, U = LZ;

  // ---------- collision grid ----------
  var Col = LZ.Col = { cell: 16, grid: {}, list: [] };
  Col.key = function(i, j){ return i * 1000 + j; };
  Col.add = function(c){
    // c: {t:'c', x, z, r, y0, y1} or {t:'b', x, z, hx, hz, rot, y0, y1}
    if (c.t === 'b'){ c.cs = Math.cos(c.rot || 0); c.sn = Math.sin(c.rot || 0); c.br = Math.sqrt(c.hx * c.hx + c.hz * c.hz); } else c.br = c.r;
    if (c.y0 === undefined) c.y0 = -100; if (c.y1 === undefined) c.y1 = 100;
    var i0 = Math.floor((c.x - c.br) / Col.cell), i1 = Math.floor((c.x + c.br) / Col.cell), j0 = Math.floor((c.z - c.br) / Col.cell), j1 = Math.floor((c.z + c.br) / Col.cell);
    c.cells = [];
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++){ var k = Col.key(i, j); (Col.grid[k] || (Col.grid[k] = [])).push(c); c.cells.push(k); }
    c.dead = false; return c;
  };
  Col.remove = function(c){
    if (!c) return; c.dead = true;
    for (var n = 0; n < c.cells.length; n++){ var arr = Col.grid[c.cells[n]]; if (arr){ var ix = arr.indexOf(c); if (ix >= 0) arr.splice(ix, 1); } }
  };
  // push a circle (x,z,rad) at feet height y out of colliders; returns {x,z}
  Col.resolve = function(p, rad, y, height){
    var i0 = Math.floor((p.x - 2) / Col.cell), i1 = Math.floor((p.x + 2) / Col.cell), j0 = Math.floor((p.z - 2) / Col.cell), j1 = Math.floor((p.z + 2) / Col.cell);
    var hit = false;
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++){
      var arr = Col.grid[Col.key(i, j)]; if (!arr) continue;
      for (var n = 0; n < arr.length; n++){
        var c = arr[n];
        if (y + height < c.y0 || y + 0.45 > c.y1) continue;
        if (c.t === 'c'){
          var dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz, rr = c.r + rad;
          if (d2 < rr * rr){ var d = Math.sqrt(d2) || 0.0001; p.x = c.x + dx / d * rr; p.z = c.z + dz / d * rr; hit = true; }
        } else {
          var lx = (p.x - c.x) * c.cs + (p.z - c.z) * c.sn, lz = -(p.x - c.x) * c.sn + (p.z - c.z) * c.cs;
          var cx = U.clamp(lx, -c.hx, c.hx), cz = U.clamp(lz, -c.hz, c.hz);
          var ex = lx - cx, ez = lz - cz, e2 = ex * ex + ez * ez;
          if (e2 < rad * rad){
            if (e2 > 1e-8){ var e = Math.sqrt(e2); lx = cx + ex / e * rad; lz = cz + ez / e * rad; }
            else { // inside: push along smallest axis
              var px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
              if (px < pz) lx = (lx < 0 ? -1 : 1) * (c.hx + rad); else lz = (lz < 0 ? -1 : 1) * (c.hz + rad);
            }
            p.x = c.x + lx * c.cs - lz * c.sn; p.z = c.z + lx * c.sn + lz * c.cs; hit = true;
          }
        }
      }
    }
    return hit;
  };
  Col.blocked = function(x, z, rad){
    var p = { x: x, z: z }; return Col.resolve(p, rad, 0, 2) ;
  };
  Col.reset = function(){ Col.grid = {}; };
  function cellsFor(x, z, r, fn){
    var i0 = Math.floor((x - r) / Col.cell), i1 = Math.floor((x + r) / Col.cell), j0 = Math.floor((z - r) / Col.cell), j1 = Math.floor((z + r) / Col.cell);
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++){ var arr = Col.grid[Col.key(i, j)]; if (arr) fn(arr); }
  }
  // Alpha 3.0: exact footprint test (oriented box vs all colliders). rot uses the mesh rotation.y convention.
  // Returns the first collider that really overlaps, or null. eps lets objects touch walls without false refusals.
  Col.overlapBox = function(x, z, hx, hz, rot, y0, y1, skip, eps){
    eps = eps === undefined ? 0.015 : eps;
    var ax = Math.cos(rot), az = -Math.sin(rot), bx = Math.sin(rot), bz = Math.cos(rot), found = null, seen = [];
    cellsFor(x, z, Math.sqrt(hx * hx + hz * hz) + 0.1, function(arr){
      for (var n = 0; n < arr.length && !found; n++){
        var c = arr[n]; if (seen.indexOf(c) >= 0) continue; seen.push(c);
        if (c.noBuild === false || (skip && skip(c))) continue;
        if (y1 <= c.y0 + 0.001 || y0 >= c.y1 - 0.001) continue;
        if (c.t === 'c'){
          var dx = c.x - x, dz = c.z - z, lx = dx * ax + dz * az, lz = dx * bx + dz * bz;
          var qx = U.clamp(lx, -hx, hx), qz = U.clamp(lz, -hz, hz);
          if ((lx - qx) * (lx - qx) + (lz - qz) * (lz - qz) < (c.r - eps) * (c.r - eps)) found = c;
        } else {
          var cax = c.cs, caz = c.sn, cbx = -c.sn, cbz = c.cs, tx = c.x - x, tz = c.z - z, sep = false;
          var axes = [[ax, az], [bx, bz], [cax, caz], [cbx, cbz]];
          for (var k = 0; k < 4 && !sep; k++){
            var u = axes[k][0], v = axes[k][1];
            var ra = hx * Math.abs(ax * u + az * v) + hz * Math.abs(bx * u + bz * v);
            var rb = c.hx * Math.abs(cax * u + caz * v) + c.hz * Math.abs(cbx * u + cbz * v);
            if (Math.abs(tx * u + tz * v) >= ra + rb - eps) sep = true;
          }
          if (!sep) found = c;
        }
      }
    });
    return found;
  };
  // true if a solid wall/closed door stands between two points (used for melee through walls, targeting)
  Col.segBlocked = function(ax, az, bx, bz, y, ignore){
    var mx = (ax + bx) / 2, mz = (az + bz) / 2, r = Math.hypot(bx - ax, bz - az) / 2 + 0.5, hit = false, seen = [];
    cellsFor(mx, mz, r, function(arr){
      for (var n = 0; n < arr.length && !hit; n++){
        var c = arr[n]; if (!c.wall || c.t !== 'b' || seen.indexOf(c) >= 0) continue; seen.push(c);
        if (ignore && (ignore === c || (ignore.indexOf && ignore.indexOf(c) >= 0))) continue;
        if (y + 1.4 < c.y0 || y + 0.4 > c.y1) continue;
        var px = (ax - c.x) * c.cs + (az - c.z) * c.sn, pz = -(ax - c.x) * c.sn + (az - c.z) * c.cs;
        var qx = (bx - c.x) * c.cs + (bz - c.z) * c.sn, qz = -(bx - c.x) * c.sn + (bz - c.z) * c.cs;
        var t0 = 0, t1 = 1, dx = qx - px, dz = qz - pz, ok = true;
        [[px, dx, c.hx], [pz, dz, c.hz]].forEach(function(s){
          if (!ok) return;
          if (Math.abs(s[1]) < 1e-9){ if (Math.abs(s[0]) > s[2]) ok = false; return; }
          var ta = (-s[2] - s[0]) / s[1], tb = (s[2] - s[0]) / s[1]; if (ta > tb){ var tt = ta; ta = tb; tb = tt; }
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) ok = false;
        });
        if (ok && t1 > 0.02 && t0 < 0.98) hit = true;
      }
    });
    return hit;
  };
  // nearest wall face to a point: {c, x, z, nx, nz, d} (for wall torches and furniture flush to walls)
  Col.nearestWall = function(x, z, y, maxD){
    var best = null;
    cellsFor(x, z, maxD + 2, function(arr){
      for (var n = 0; n < arr.length; n++){
        var c = arr[n]; if (!c.wall || c.t !== 'b' || c.door) continue;
        if (y < c.y0 - 0.2 || y > c.y1 + 0.2) continue;
        var lx = (x - c.x) * c.cs + (z - c.z) * c.sn, lz = -(x - c.x) * c.sn + (z - c.z) * c.cs;
        var qx = U.clamp(lx, -c.hx, c.hx), qz = U.clamp(lz, -c.hz, c.hz), d = Math.hypot(lx - qx, lz - qz);
        if (d > maxD || (best && d >= best.d)) continue;
        var nlx = 0, nlz = 0;
        if (Math.abs(lz) - c.hz >= Math.abs(lx) - c.hx){ nlz = lz >= 0 ? 1 : -1; qz = nlz * c.hz; } else { nlx = lx >= 0 ? 1 : -1; qx = nlx * c.hx; }
        best = { c: c, d: d, x: c.x + qx * c.cs - qz * c.sn, z: c.z + qx * c.sn + qz * c.cs, nx: nlx * c.cs - nlz * c.sn, nz: nlx * c.sn + nlz * c.cs };
      }
    });
    return best;
  };

  // ---------- Alpha 3.0: walkable platforms (floors, ceilings, stairs) ----------
  var Plat = LZ.Plat = { cell: 8, grid: {} };
  Plat.add = function(p){
    p.cs = Math.cos(p.rot || 0); p.sn = Math.sin(p.rot || 0); p.cells = [];
    var r = Math.sqrt(p.hx * p.hx + p.hz * p.hz), i0 = Math.floor((p.x - r) / Plat.cell), i1 = Math.floor((p.x + r) / Plat.cell), j0 = Math.floor((p.z - r) / Plat.cell), j1 = Math.floor((p.z + r) / Plat.cell);
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++){ var k = i * 1000 + j; (Plat.grid[k] || (Plat.grid[k] = [])).push(p); p.cells.push(k); }
    return p;
  };
  Plat.remove = function(p){ if (!p || !p.cells) return; p.cells.forEach(function(k){ var a = Plat.grid[k]; if (a){ var ix = a.indexOf(p); if (ix >= 0) a.splice(ix, 1); } }); p.cells = []; };
  Plat.reset = function(){ Plat.grid = {}; };
  // top of a platform at (x,z) or -1e9 (rot follows mesh rotation.y; ramps rise along local +z)
  Plat.topAt = function(p, x, z){
    var dx = x - p.x, dz = z - p.z, lx = dx * p.cs - dz * p.sn, lz = dx * p.sn + dz * p.cs;
    if (Math.abs(lx) > p.hx || Math.abs(lz) > p.hz) return -1e9;
    if (p.ramp) return p.ramp[0] + (lz + p.hz) / (2 * p.hz) * (p.ramp[1] - p.ramp[0]);
    return p.top;
  };
  W_groundAt = function(x, z, yRef){
    var h = W.g.h(x, z), arr = Plat.grid[Math.floor(x / Plat.cell) * 1000 + Math.floor(z / Plat.cell)];
    if (!arr) return h;
    if (yRef === undefined) yRef = 1e9;
    for (var n = 0; n < arr.length; n++){ var t = Plat.topAt(arr[n], x, z); if (t > h && t <= yRef + 0.6) h = t; }
    return h;
  };
  var W_groundAt;

  // ---------- world ----------
  var W = LZ.world = { statics: [], vchunks: [], tchunks: [], waters: [], roofs: [] };
  W.groundAt = function(x, z, yRef){ return W_groundAt(x, z, yRef); };
  // roof over a point: shelter from rain (houses, tents, built ceilings, sheds)
  W.roofAt = function(x, z, y){
    for (var i = 0; i < W.roofs.length; i++){
      var r = W.roofs[i]; if (Math.abs(x - r.x) > r.br || Math.abs(z - r.z) > r.br || r.y < y + 1.0) continue;
      var dx = x - r.x, dz = z - r.z, c = Math.cos(r.rot), s = Math.sin(r.rot), lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) <= r.hx && Math.abs(lz) <= r.hz) return r;
    }
    return null;
  };
  W.addRoof = function(r){ r.br = Math.sqrt(r.hx * r.hx + r.hz * r.hz); W.roofs.push(r); return r; };
  W.removeRoof = function(r){ var i = W.roofs.indexOf(r); if (i >= 0) W.roofs.splice(i, 1); };
  // free every GPU object and collider of the current island (new game / loading another seed)
  W.dispose = function(){
    if (!W.root) return;
    W.scene.remove(W.root);
    W.root.traverse(function(o){ if (o.geometry && !o.geometry._shared) o.geometry.dispose(); if (o.isInstancedMesh && o.dispose) o.dispose(); });
    W.root = null; W.statics = []; W.vchunks = []; W.tchunks = []; W.roofs = []; W.grass = [];
    Col.reset(); Plat.reset(); if (LZ.Doors) LZ.Doors.clear();
  };
  var VCH = 75, NV = 1200 / VCH;
  W.VCH = VCH; W.NV = NV;
  var _m = new T.Matrix4(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3(), _up = new T.Vector3(0, 1, 0), _c = new T.Color();

  var _ca = new T.Color(), _cb = new T.Color();
  function mixHex(out, hex, k){ if (k <= 0) return; _cb.setHex(hex); out.lerp(_cb, Math.min(1, k)); }
  function terrainColor(g, x, z, h, out, rnd){
    var sl = g.slope(x, z), S = U.smooth;
    var ri = g.roadInfo(x, z, { d: 0, h: 0, kind: null });
    var dens = g.forestDensity(x, z), m = g.mountainMask(x, z);
    var con = S(0.46, 0.58, U.fbm(x * 0.006 + 11, z * 0.006 + 3, 3, g.seed + 7)) + S(24, 34, h);
    // base grass: meadow -> forest floor
    out.setHex(0x6b7d45); mixHex(out, 0x4f6337, S(0.38, 0.55, dens));
    mixHex(out, 0x495a3a, Math.min(1, con) * 0.8);
    mixHex(out, 0x6f6a55, S(0.15, 0.55, m) * 0.85); mixHex(out, 0x7d7a72, S(48, 62, h));
    mixHex(out, 0x6a675e, S(0.75, 1.05, sl));
    mixHex(out, 0xdcdde2, S(68, 80, h));
    // beach and wet sand
    mixHex(out, 0xc2b088, 1 - S(1.6, 3.4, h)); mixHex(out, 0x958a68, 1 - S(-0.2, 0.8, h));
    var rv = g.riverInfo(x, z, { d: 0, cl: 0, w: 0 });
    if (rv.d < rv.w * 2.2) mixHex(out, 0x6b6552, 1 - S(rv.w * 1.2, rv.w * 2.2, rv.d));
    for (var i = 0; i < g.lakes.length; i++){ var lk = g.lakes[i], t = Math.hypot(x - lk.x, z - lk.z) / lk.r; if (t < 1.5) mixHex(out, 0x6b6552, 1 - S(1.05, 1.5, t)); }
    var dc = Math.hypot(x - g.camp.x, z - g.camp.z); mixHex(out, 0x726a55, 1 - S(g.camp.r - 6, g.camp.r + 2, dc));
    for (var ci = 0; ci < g.caves.length; ci++){ var cv = g.caves[ci], rx = x - cv.x, rz = z - cv.z, cu = rx * cv.dx + rz * cv.dz, cvv = -rx * cv.dz + rz * cv.dx; if (cu > -3 && cu < cv.len + 1 && Math.abs(cvv) < 4.5) out.setHex(0x4a4640); }
    if (ri.d < 7) mixHex(out, ri.kind === 'asphalt' ? 0x5a5953 : 0x7a6a50, 1 - S(4, 7, ri.d));
    var j = 1 + (rnd() - 0.5) * 0.05; out.r *= j; out.g *= j; out.b *= j;
    // forest floor shade (fake canopy occlusion)
    var ao = 1 - S(0.42, 0.6, dens) * 0.16 * (h > 2.5 ? 1 : 0); out.multiplyScalar(ao);
    return out;
  }

  W.build = function(g, scene, onProgress){
    W.g = g; W.scene = scene;
    W.root = new T.Group(); scene.add(W.root);
    if (!W.mats) W.mats = {
      terrain: LZ.makeMat({ map: LZ.tex.terrain, affine: 0 }),
      tree: LZ.makeMat({ map: LZ.tex.leaf, sway: 1, ao: 1 }),
      nature: LZ.makeMat({ map: LZ.tex.grain, ao: 0.5 }),
      rock: LZ.makeMat({ map: LZ.tex.rock }),
      grass: LZ.makeMat({ map: LZ.tex.grass, side: T.DoubleSide, sway: 0.4, affine: 0 }),
      plank: LZ.makeMat({ map: LZ.tex.plank }),
      metal: LZ.makeMat({ map: LZ.tex.metal }),
      road: LZ.makeMat({ map: LZ.tex.road, polyOffset: true, affine: 0 }),
      water: LZ.makeMat({ map: LZ.tex.water, transparent: true, opacity: 0.84, affine: 0, depthWrite: false }),
      sea: LZ.makeMat({ map: LZ.tex.water, transparent: true, opacity: 0.9, affine: 0, wave: 1, depthWrite: false }),
      cave: LZ.makeMat({ map: LZ.tex.rock, side: T.FrontSide }),
      canvas: LZ.makeMat({ map: LZ.tex.grain, side: T.FrontSide })
    };
    W.buildTerrain(g, scene);
    W.buildWater(g, scene);
    W.buildRoads(g, scene);
    W.buildVegetation(g, scene);
    W.buildStructures(g, scene);
    if (!W.sky) W.buildSky(scene);
  };

  W.buildTerrain = function(g, scene){
    var N = g.N, hm = g.hm, CELL = g.CELL, CHN = 8, cells = (N - 1) / CHN;
    var rnd = U.rng(5), col = new T.Color();
    // global normals & colors
    var nrm = new Float32Array(N * N * 3), cols = new Float32Array(N * N * 3);
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++){
      var hl = hm[j * N + Math.max(0, i - 1)], hr = hm[j * N + Math.min(N - 1, i + 1)], hd = hm[Math.max(0, j - 1) * N + i], hu = hm[Math.min(N - 1, j + 1) * N + i];
      var nx = hl - hr, nz = hd - hu, ny = 2 * CELL, l = Math.sqrt(nx * nx + ny * ny + nz * nz), k = (j * N + i) * 3;
      nrm[k] = nx / l; nrm[k + 1] = ny / l; nrm[k + 2] = nz / l;
      var x = -g.HALF + i * CELL, z = -g.HALF + j * CELL;
      terrainColor(g, x, z, hm[j * N + i], col, rnd);
      cols[k] = col.r; cols[k + 1] = col.g; cols[k + 2] = col.b;
    }
    W.terrainColors = cols;
    for (var cj = 0; cj < CHN; cj++) for (var ci = 0; ci < CHN; ci++){
      var vn = cells + 1, pos = new Float32Array(vn * vn * 3), no = new Float32Array(vn * vn * 3), co = new Float32Array(vn * vn * 3), uv = new Float32Array(vn * vn * 2);
      for (var b = 0; b < vn; b++) for (var a = 0; a < vn; a++){
        var gi = ci * cells + a, gj = cj * cells + b, src = (gj * N + gi) * 3, dst = (b * vn + a) * 3;
        var px = -g.HALF + gi * CELL, pz = -g.HALF + gj * CELL;
        pos[dst] = px; pos[dst + 1] = hm[gj * N + gi]; pos[dst + 2] = pz;
        no[dst] = nrm[src]; no[dst + 1] = nrm[src + 1]; no[dst + 2] = nrm[src + 2];
        co[dst] = cols[src]; co[dst + 1] = cols[src + 1]; co[dst + 2] = cols[src + 2];
        uv[(b * vn + a) * 2] = px / 5; uv[(b * vn + a) * 2 + 1] = pz / 5;
      }
      var idx = [];
      for (b = 0; b < cells; b++) for (a = 0; a < cells; a++){
        var A = b * vn + a, B = A + 1, C = A + vn, D = C + 1;
        idx.push(A, C, B, B, C, D);
      }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(no, 3));
      geo.setAttribute('color', new T.BufferAttribute(co, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeBoundingSphere();
      var mesh = new T.Mesh(geo, W.mats.terrain); mesh.matrixAutoUpdate = false;
      W.root.add(mesh);
      W.tchunks.push({ mesh: mesh, x: geo.boundingSphere.center.x, z: geo.boundingSphere.center.z, r: geo.boundingSphere.radius });
    }
  };

  W.buildWater = function(g, scene){
    // sea: follows the player
    var sg = new T.PlaneGeometry(1, 1, 24, 24); sg.rotateX(-Math.PI / 2);
    sg = U.geo.colorize(sg, 0x2c5466, 0.0);
    var sea = W.sea = new T.Mesh(sg, W.mats.sea); sea.frustumCulled = false; sea.renderOrder = 2; W.root.add(sea);
    // lakes
    g.lakes.forEach(function(lk){
      var cg = new T.CircleGeometry(lk.r * 1.08, 18); cg.rotateX(-Math.PI / 2);
      var uv = cg.attributes.uv.array, p = cg.attributes.position.array;
      for (var i = 0; i < cg.attributes.position.count; i++){ uv[i * 2] = p[i * 3] / 4; uv[i * 2 + 1] = p[i * 3 + 2] / 4; }
      cg = U.geo.colorize(cg, 0x30585c, 0);
      var m = new T.Mesh(cg, W.mats.water); m.position.set(lk.x, lk.level, lk.z); m.renderOrder = 2; W.root.add(m);
      W.statics.push({ obj: m, x: lk.x, z: lk.z, r: lk.r });
    });
    // river ribbon
    var rv = g.river, pts = rv.pts, pos = [], uvs = [], idx = [], n = pts.length;
    for (var i = 0; i < n; i++){
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      var nx = -dz / l, nz = dx / l, w = rv.w[i] * 1.1, y = rv.cl[i] - 0.3;
      if (y < 0.05) y = 0.05;
      pos.push(pts[i][0] + nx * w, y, pts[i][1] + nz * w, pts[i][0] - nx * w, y, pts[i][1] - nz * w);
      uvs.push(0, i * 2.5, 3, i * 2.5);
      if (i < n - 1){ var k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    var rg = new T.BufferGeometry();
    rg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); rg.setIndex(idx);
    rg.computeVertexNormals();
    var ng = rg.attributes.normal.array; for (i = 0; i < ng.length; i += 3){ if (ng[i + 1] < 0){ ng[i] *= -1; ng[i + 1] *= -1; ng[i + 2] *= -1; } }
    rg = U.geo.colorize(rg, 0x365e66, 0);
    var rm = W.riverMesh = new T.Mesh(rg, W.mats.water); rm.renderOrder = 2; rm.material = W.mats.water;
    W.mats.water.side = T.DoubleSide; W.root.add(rm);
  };

  W.buildRoads = function(g, scene){
    g.roads.forEach(function(rd){
      var pos = [], uvs = [], idx = [], P = [], wid = rd.kind === 'asphalt' ? 4 : 3.2, across = 4;
      for (var i = 0; i < rd.pts.length - 1; i++){ P.push(rd.pts[i]); P.push([(rd.pts[i][0] + rd.pts[i + 1][0]) / 2, (rd.pts[i][1] + rd.pts[i + 1][1]) / 2]); }
      P.push(rd.pts[rd.pts.length - 1]);
      var n = P.length, row = across + 1, dist = 0;
      for (i = 0; i < n; i++){
        var a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        var nx = -dz / l, nz = dx / l;
        if (i > 0) dist += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        for (var k = 0; k <= across; k++){
          var t = k / across * 2 - 1, x = P[i][0] + nx * wid * t, z = P[i][1] + nz * wid * t;
          pos.push(x, g.h(x, z) + 0.06, z); uvs.push(t * wid / 4, dist / 4);
        }
        if (i < n - 1) for (k = 0; k < across; k++){ var A = i * row + k; idx.push(A, A + row, A + 1, A + 1, A + row, A + row + 1); }
      }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); geo.setIndex(idx);
      geo.computeVertexNormals();
      var nn = geo.attributes.normal.array; for (i = 0; i < nn.length; i += 3){ if (nn[i + 1] < 0){ nn[i] *= -1; nn[i + 1] *= -1; nn[i + 2] *= -1; } }
      geo = U.geo.colorize(geo, rd.kind === 'asphalt' ? 0x5c5b56 : 0x7a6a52, 0.05);
      var m = new T.Mesh(geo, W.mats.road); m.material.side = T.DoubleSide; W.root.add(m);
    });
  };

  // ---------- vegetation / resource chunks ----------
  var TYPES = {
    pine: { hi: 'pineHi', lo: 'pineLo', mat: 'tree', far: true },
    oak: { hi: 'oakHi', lo: 'oakLo', mat: 'tree', far: true },
    deadtree: { hi: 'dead', lo: 'dead', mat: 'nature', far: true },
    bush: { hi: 'bush', mat: 'tree' },
    berry: { hi: 'bush', mat: 'tree', extra: 'berries' },
    rock: { hi: 'rock', mat: 'rock', small: true },
    boulder: { hi: 'boulder', lo: 'boulder', mat: 'rock', far: true },
    mushroom: { hi: 'mushroom', mat: 'nature', small: true },
    fiber: { hi: 'fiber', mat: 'nature', small: true },
    sticks: { hi: 'sticks', mat: 'nature', small: true },
    scrap: { hi: 'scrap', mat: 'metal', small: true },
    flint: { hi: 'flint', mat: 'rock', small: true },
    herb: { hi: 'herb', mat: 'nature', small: true }
  };
  W.TYPES = TYPES;
  W.buildVegetation = function(g, scene){
    var chunks = W.vchunks = [];
    for (var i = 0; i < NV * NV; i++){ var cx = i % NV, cz = Math.floor(i / NV); chunks.push({ x: -600 + (cx + 0.5) * VCH, z: -600 + (cz + 0.5) * VCH, y: 0, lists: {}, meshes: [], hi: [], lo: [], small: [], res: [] }); }
    g.res.forEach(function(r){
      var ci = U.clamp(Math.floor((r.x + 600) / VCH), 0, NV - 1), cj = U.clamp(Math.floor((r.z + 600) / VCH), 0, NV - 1), ch = chunks[cj * NV + ci];
      (ch.lists[r.type] || (ch.lists[r.type] = [])).push(r); ch.res.push(r); r.chunk = ch;
      // colliders
      if (r.gone) return;
      if (r.type === 'pine' || r.type === 'oak' || r.type === 'deadtree') r.col = Col.add({ t: 'c', x: r.x, z: r.z, r: 0.32 * r.s + 0.05, y0: r.y - 1, y1: r.y + 8 });
      if (r.type === 'boulder') r.col = Col.add({ t: 'c', x: r.x, z: r.z, r: 1.15 * r.s, y0: r.y - 1, y1: r.y + 1.3 * r.s });
    });
    var rnd = U.rng(77);
    chunks.forEach(function(ch){
      var ysum = 0, yn = 0;
      for (var type in ch.lists){
        var list = ch.lists[type], def = TYPES[type];
        list.forEach(function(r, k){ r.ci = k; ysum += r.y; yn++; r.tint = 0.85 + rnd() * 0.3; });
        var mk = function(modelName, isLo){
          var im = new T.InstancedMesh(LZ.models[modelName], W.mats[def.mat], list.length);
          im.frustumCulled = false; im.matrixAutoUpdate = false;
          for (var k = 0; k < list.length; k++){ W.setInst(im, list[k], list[k].alive); _c.setScalar(list[k].tint); im.setColorAt(k, _c); }
          im.instanceMatrix.needsUpdate = true;
          W.root.add(im); ch.meshes.push(im);
          if (def.small) ch.small.push(im); else if (isLo) ch.lo.push(im); else ch.hi.push(im);
          return im;
        };
        var entry = { hi: mk(def.hi, false) };
        if (type === 'pine' || type === 'oak' || type === 'deadtree'){ var sm = new T.InstancedMesh(LZ.models.stump, W.mats.nature, list.length); sm.frustumCulled = false; for (var k2 = 0; k2 < list.length; k2++){ W.setStump(sm, list[k2], false); } W.root.add(sm); ch.meshes.push(sm); ch.small.push(sm); entry.stump = sm; }
        if (def.lo) entry.lo = mk(def.lo, true);
        if (def.extra){ entry.extra = mk(def.extra, false); }
        ch[type] = entry;
      }
      ch.y = yn ? ysum / yn : g.h(ch.x, ch.z);
    });
    // grass tufts (decoration)
    W.grass = [];
    var gl = {};
    g.deco.forEach(function(d){
      var ci = U.clamp(Math.floor((d[0] + 600) / VCH), 0, NV - 1), cj = U.clamp(Math.floor((d[1] + 600) / VCH), 0, NV - 1), k = cj * NV + ci;
      (gl[k] || (gl[k] = [])).push(d);
    });
    for (var k in gl){
      var arr = gl[k], ch = chunks[k], per = 4, im = new T.InstancedMesh(LZ.models.grass, W.mats.grass, arr.length * per);
      im.frustumCulled = false; var n = 0;
      arr.forEach(function(d){
        for (var q = 0; q < per; q++){
          var x = d[0] + (rnd() - 0.5) * 4, z = d[1] + (rnd() - 0.5) * 4, y = g.h(x, z);
          _q.setFromAxisAngle(_up, rnd() * 6.28); var s = 0.7 + rnd() * 0.7; _p.set(x, y, z); _s.set(s, s, s);
          _m.compose(_p, _q, _s); im.setMatrixAt(n++, _m);
        }
      });
      W.root.add(im); ch.small.push(im); ch.meshes.push(im);
    }
  };
  var _ax = new T.Vector3(), _q2 = new T.Quaternion();
  W.wallCol = function(c){ if (c) c.wall = true; return c; };
  W.setStump = function(im, r, vis){
    var s = vis ? r.s : 0; _q.setFromAxisAngle(_up, r.rot); _p.set(r.x, r.y - 0.05, r.z); _s.set(s, s, s); _m.compose(_p, _q, _s); im.setMatrixAt(r.ci, _m); im.instanceMatrix.needsUpdate = true;
  };
  W.setInst = function(im, r, vis){
    var def = TYPES[r.type], s = vis ? r.s : 0;
    _q.setFromAxisAngle(_up, r.rot); _p.set(r.x, r.y - (r.type === 'boulder' ? 0.3 * r.s : 0.05), r.z); _s.set(s, s, s);
    var ang = r.fallT !== undefined ? r.fallT : (r.tilt || 0);
    if (ang && vis){ // falling or shaking tree
      _ax.set(Math.cos(r.fallDir || 0), 0, Math.sin(r.fallDir || 0)); _q2.setFromAxisAngle(_ax, ang);
      _q.premultiply(_q2);
    }
    _m.compose(_p, _q, _s); im.setMatrixAt(r.ci, _m);
  };
  // update the instance(s) of a resource; berries: only the fruit
  W.refreshRes = function(r){
    var e = r.chunk[r.type]; if (!e) return;
    if (r.type === 'berry'){ W.setInst(e.extra, r, r.alive); e.extra.instanceMatrix.needsUpdate = true; return; }
    W.setInst(e.hi, r, r.alive); e.hi.instanceMatrix.needsUpdate = true;
    if (e.stump) W.setStump(e.stump, r, !r.alive && r.fallT === undefined);
    if (e.lo){ W.setInst(e.lo, r, r.alive); e.lo.instanceMatrix.needsUpdate = true; }
  };
  W.setResAlive = function(r, alive){
    r.alive = alive;
    if (r.col && !alive) Col.remove(r.col);
    if (r.col && alive && r.col.dead) r.col = Col.add(r.col);
    W.refreshRes(r);
  };
  W.resNear = function(x, z, rad, out){
    out.length = 0;
    var i0 = Math.floor((x - rad + 600) / VCH), i1 = Math.floor((x + rad + 600) / VCH), j0 = Math.floor((z - rad + 600) / VCH), j1 = Math.floor((z + rad + 600) / VCH);
    for (var j = Math.max(0, j0); j <= Math.min(NV - 1, j1); j++) for (var i = Math.max(0, i0); i <= Math.min(NV - 1, i1); i++){
      var res = W.vchunks[j * NV + i].res;
      for (var k = 0; k < res.length; k++){ var r = res[k]; if (Math.abs(r.x - x) < rad && Math.abs(r.z - z) < rad) out.push(r); }
    }
    return out;
  };

  // ---------- structures ----------
  function addStatic(geo, mat, x, y, z, rot, r){
    var m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = rot || 0; m.updateMatrix(); m.matrixAutoUpdate = false;
    W.root.add(m); W.statics.push({ obj: m, x: x, z: z, r: r || 10 }); return m;
  }
  W.addStatic = addStatic;
  function obbWorld(x, z, rot, lx, lz, hx, hz, y0, y1){
    // local offset rotated by rot (three.js rotation.y convention)
    var c = Math.cos(rot), s = Math.sin(rot);
    return Col.add({ t: 'b', x: x + lx * c + lz * s, z: z - lx * s + lz * c, hx: hx, hz: hz, rot: -rot, y0: y0, y1: y1 });
  }
  W.obbWorld = obbWorld;
  // a house with a real door (Alpha 2.x abandoned houses, forester cabin, intact village house)
  function placeHouse(x, z, y, rot, key, rnd){
    var hb = LZ.buildHouse(rnd);
    addStatic(hb.geo, W.mats.plank, x, y - 0.05, z, rot, 12);
    hb.cols.forEach(function(c){ W.wallCol(obbWorld(x, z, rot, c[0], c[1], c[2], c[3], y - 1, y + 4)); });
    W.addRoof({ x: x, z: z, hx: hb.W / 2, hz: hb.D / 2, rot: rot, y: y + 2.8 });
    if (LZ.Doors){
      var c = Math.cos(rot), s = Math.sin(rot), lx = -0.6, lz = hb.D / 2;
      LZ.Doors.add({ key: key, kind: 'house', x: x + lx * c + lz * s, z: z - lx * s + lz * c, y: y + 0.15, rot: rot, w: 1.2, h: 2.15 });
    }
    return hb;
  }
  W.placeHouse = placeHouse;
  // walk-in tent (no interior scene, no loading)
  function placeTent(t){
    var y = W.g.h(t.x, t.z);
    if (!W.tentGeo){ W.tentGeo = LZ.buildMilTent(); }
    addStatic(W.tentGeo, W.mats.canvas, t.x, y, t.z, t.rot, 6);
    LZ.tentColliders().forEach(function(c){ W.wallCol(obbWorld(t.x, t.z, t.rot, c[0], c[1], c[2], c[3], y - 1, y + 2.6)); });
    var c0 = Math.cos(t.rot), s0 = Math.sin(t.rot), clx = -1.1, clz = -0.4;
    addStatic(LZ.models.cot, W.mats.nature, t.x + clx * c0 + clz * s0, y, t.z - clx * s0 + clz * c0, t.rot, 3);
    obbWorld(t.x, t.z, t.rot, clx, clz, 0.42, 0.97, y - 1, y + 0.55);
    W.addRoof({ x: t.x, z: t.z, hx: LZ.TENT.hw, hz: LZ.TENT.hl, rot: t.rot, y: y + 2.4 });
  }
  // generic point-of-interest builder: boxes in local space, colliders, roofs
  function buildPOI(g, p, rnd){
    var parts = [], cols = [], roofs = [], P = U.geo.part, bx = U.geo.box;
    function box(w, h, d, col, x, y, z, rx, ry, rz){ parts.push(bx(w, h, d, col, [x, y, z], (rx || ry || rz) ? [rx || 0, ry || 0, rz || 0] : null)); }
    function cyl(r, h, col, x, y, z, rx, rz){ parts.push(P(new T.CylinderGeometry(r, r, h, 6), col, [x, y, z], [rx || 0, 0, rz || 0])); }
    function col(x, z, hx, hz, y1, wall){ cols.push([x, z, hx, hz, y1, !!wall]); }
    function roof(x, z, hx, hz, y){ roofs.push([x, z, hx, hz, y]); }
    function fireRing(x, z){ for (var i = 0; i < 7; i++){ var a = i / 7 * 6.28; parts.push(P(new T.DodecahedronGeometry(0.15, 0), 0x6a6a64, [x + Math.cos(a) * 0.5, 0.08, z + Math.sin(a) * 0.5])); } box(0.8, 0.04, 0.8, 0x1a1612, x, 0.02, z); }
    function logPile(x, z, n, rot){ for (var i = 0; i < n; i++) parts.push(P(new T.CylinderGeometry(0.18, 0.18, 2.2, 6), 0x6b4a30, [x + (i % 3) * 0.38 - 0.38, 0.18 + Math.floor(i / 3) * 0.33, z], [Math.PI / 2, rot || 0, 0])); col(x, z, 0.65, 1.1, 1.0); }
    function container(x, z, col0, ry){ box(6, 2.6, 2.4, col0, x, 1.3, z, 0, ry || 0); for (var i = -2; i <= 2; i++) box(0.05, 2.5, 2.42, 0x000000 + col0 - 0x101010, x + i * 1.2, 1.3, z, 0, ry || 0); col(x, z, 3.0, 1.2, 2.6, true); }
    switch (p.kind){
      case 'forester':
        box(3.2, 2.3, 0.15, 0x6a5038, 7.5, 1.15, -4.1); box(0.12, 2.3, 0.12, 0x5a4028, 6.0, 1.15, -1.9); box(0.12, 2.3, 0.12, 0x5a4028, 9.0, 1.15, -1.9);
        box(3.5, 0.12, 2.6, 0x4a3a2a, 7.5, 2.35, -3.0, 0.12); col(7.5, -4.1, 1.6, 0.1, 2.3, true); roof(7.5, -3.0, 1.6, 1.2, 2.3);
        logPile(8.6, -3.2, 6, 0); box(0.5, 0.5, 0.5, 0x7a5a3a, 4.6, 0.25, -1.0); box(0.06, 0.5, 0.06, 0x6a4a28, 4.6, 0.7, -1.0, 0, 0, 0.5); col(4.6, -1.0, 0.27, 0.27, 0.5);
        box(0.08, 1.2, 0.08, 0x5a4028, -4.5, 0.6, 4.5); box(1.2, 0.5, 0.05, 0x8a7a5a, -4.5, 1.25, 4.5);
        break;
      case 'hunter':
        box(3.2, 0.1, 2.8, 0x5a6a3a, 0, 1.25, -0.6, -0.55); box(0.1, 1.9, 0.1, 0x5a4028, -1.5, 0.95, 0.5); box(0.1, 1.9, 0.1, 0x5a4028, 1.5, 0.95, 0.5); box(3.1, 0.08, 0.08, 0x5a4028, 0, 1.9, 0.5);
        col(-1.5, 0.5, 0.08, 0.08, 1.9); col(1.5, 0.5, 0.08, 0.08, 1.9); roof(0, -0.6, 1.5, 1.2, 1.6);
        box(0.08, 1.8, 0.08, 0x5a4028, 2.6, 0.9, 1.6); box(0.08, 1.8, 0.08, 0x5a4028, 4.4, 0.9, 1.6); box(1.9, 0.06, 0.06, 0x5a4028, 3.5, 1.75, 1.6);
        for (var hi = 0; hi < 3; hi++) box(0.15, 0.4, 0.08, 0x7a3a2a, 3.0 + hi * 0.5, 1.45, 1.6);
        col(2.6, 1.6, 0.08, 0.08, 1.8); col(4.4, 1.6, 0.08, 0.08, 1.8);
        fireRing(0, 2.4); box(1.6, 0.3, 0.35, 0x6b4a30, -2.2, 0.15, 2.6); col(-2.2, 2.6, 0.8, 0.18, 0.3);
        break;
      case 'tourist':
        [[-4, 0, 0.4], [0, -4.2, -0.2], [4.2, 1.2, 2.6]].forEach(function(t, i){
          var gg = new T.SphereGeometry(1.4, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2);
          parts.push(P(gg, [0x3a6a8a, 0xa05a2a, 0x5a7a3a][i], [t[0], 0, t[1]], null, [1, 0.85, 1.2]));
          box(0.7, 0.9, 0.05, 0x202020, t[0] + Math.sin(t[2]) * 1.6, 0.45, t[1] + Math.cos(t[2]) * 1.6, 0, t[2]);
          col(t[0], t[1], 1.3, 1.5, 1.2);
        });
        fireRing(0, 1.4); box(1.8, 0.35, 0.35, 0x6b4a30, -1.6, 0.17, 2.8, 0, 0.5); col(-1.6, 2.8, 0.9, 0.2, 0.35);
        box(0.08, 1.4, 0.08, 0x7a6a50, 2.0, 0.7, 4.0); box(1.0, 0.6, 0.04, 0xa08a5a, 2.0, 1.4, 4.0);
        break;
      case 'survivors':
        box(3.0, 0.06, 2.6, 0x7a6a50, -3, 1.2, -1, -0.5, 0, 0.12); box(0.1, 1.8, 0.1, 0x5a4028, -4.4, 0.9, 0); box(0.1, 1.8, 0.1, 0x5a4028, -1.6, 0.9, 0);
        col(-4.4, 0, 0.08, 0.08, 1.8); col(-1.6, 0, 0.08, 0.08, 1.8); roof(-3, -1, 1.4, 1.2, 1.5);
        for (var bi = -4; bi <= 4; bi += 2){ if (bi === 0) continue; box(1.9, 1.1, 0.12, 0x6a5a40, bi, 0.55, 3.2, 0, (bi % 4 ? 0.08 : -0.06)); col(bi, 3.2, 0.95, 0.12, 1.1, true); }
        fireRing(1.5, 0.5); box(0.6, 0.6, 0.6, 0x5a5a3a, 3.2, 0.3, -1.6); col(3.2, -1.6, 0.3, 0.3, 0.6);
        box(0.06, 1.6, 0.06, 0x5a4028, 0, 0.8, -4.2); box(0.8, 0.5, 0.03, 0xb03020, 0.4, 1.4, -4.2);
        break;
      case 'warehouse':
        box(12.2, 4, 0.2, 0x6a6a62, 0, 2, -4); box(0.2, 4, 8, 0x6a6a62, -6, 2, 0); box(0.2, 4, 8, 0x6a6a62, 6, 2, 0);
        box(4, 4, 0.2, 0x6a6a62, -4, 2, 4); box(4, 4, 0.2, 0x6a6a62, 4, 2, 4); box(4, 0.8, 0.2, 0x6a6a62, 0, 3.6, 4);
        box(12.6, 0.2, 8.6, 0x4a4a44, 0, 4.1, 0); box(12, 0.06, 8, 0x5a5850, 0, 0.03, 0);
        box(2.0, 3.0, 0.08, 0x5a5a50, -2.9, 1.6, 4.6, 0, 0.5); // broken gate leaf
        col(0, -4, 6.1, 0.12, 4, true); col(-6, 0, 0.12, 4, 4, true); col(6, 0, 0.12, 4, 4, true); col(-4, 4, 2, 0.12, 4, true); col(4, 4, 2, 0.12, 4, true);
        roof(0, 0, 6, 4, 4.0);
        for (var si = 0; si < 3; si++){ box(1.8, 0.06, 0.6, 0x6a5038, -4.6 + si * 0.0, 0.6 + si * 0.7, -3.4); }
        box(0.06, 2.0, 0.6, 0x5a4028, -5.5, 1.0, -3.4); box(0.06, 2.0, 0.6, 0x5a4028, -3.7, 1.0, -3.4); col(-4.6, -3.4, 0.95, 0.32, 2.0);
        container(-9.2, 2, 0x7a3a2a, 0); container(9.2, -1, 0x2a5a7a, 0);
        break;
      case 'sawmill':
        [[-4, -3], [0, -3], [4, -3], [-4, 3], [0, 3], [4, 3]].forEach(function(q){ box(0.2, 3.2, 0.2, 0x5a4028, q[0], 1.6, q[1]); col(q[0], q[1], 0.12, 0.12, 3.2); });
        box(8.8, 0.15, 6.8, 0x4a3a2a, 0, 3.3, 0); roof(0, 0, 4.2, 3.2, 3.2);
        box(4.0, 0.9, 1.0, 0x6a5038, 0.6, 0.45, 0); parts.push(P(new T.CylinderGeometry(0.55, 0.55, 0.04, 12), 0xa0a8b0, [0.6, 1.0, 0], [Math.PI / 2, 0, 0])); col(0.6, 0, 2.0, 0.5, 1.0);
        logPile(6.6, -1.0, 9, 0); logPile(-6.4, -2.0, 6, 0);
        for (var pk = 0; pk < 5; pk++) box(2.4, 0.08, 0.9, 0x9a7a50, -6, 0.06 + pk * 0.09, 2.2); col(-6, 2.2, 1.2, 0.45, 0.5);
        break;
      case 'research':
        box(6, 0.1, 2.6, 0x8a9090, 0, 2.55, 0); box(6, 0.1, 2.6, 0x707878, 0, 0.05, 0);
        box(6, 2.5, 0.1, 0xa0a8a8, 0, 1.3, -1.3); box(0.1, 2.5, 2.6, 0xa0a8a8, -3, 1.3, 0); box(0.1, 2.5, 2.6, 0xa0a8a8, 3, 1.3, 0);
        box(3.9, 2.5, 0.1, 0xa0a8a8, -1.05, 1.3, 1.3); box(0.9, 2.5, 0.1, 0xa0a8a8, 2.55, 1.3, 1.3); box(1.2, 0.35, 0.1, 0xa0a8a8, 1.5, 2.33, 1.3);
        box(1.6, 0.75, 0.7, 0x5a5a5a, -1.9, 0.4, -0.85); box(0.5, 0.35, 0.05, 0x203040, -1.9, 1.0, -1.1);
        col(0, -1.3, 3.05, 0.08, 2.6, true); col(-3, 0, 0.08, 1.3, 2.6, true); col(3, 0, 0.08, 1.3, 2.6, true); col(-1.05, 1.3, 1.95, 0.08, 2.6, true); col(2.55, 1.3, 0.45, 0.08, 2.6, true); col(-1.9, -0.85, 0.8, 0.35, 0.8);
        roof(0, 0, 3, 1.3, 2.5);
        box(0.12, 8, 0.12, 0x9a9a9a, 4.2, 4, -2.2); for (var ai = 0; ai < 4; ai++) box(1.2 - ai * 0.2, 0.04, 0.04, 0x9a9a9a, 4.2, 2 + ai * 1.8, -2.2); col(4.2, -2.2, 0.15, 0.15, 8);
        box(2.0, 0.06, 1.2, 0x203050, 5.2, 1.0, -0.2, -0.5); box(0.08, 1.0, 0.08, 0x5a5a5a, 5.2, 0.5, -0.2); col(5.2, -0.2, 1.0, 0.6, 1.2);
        break;
      case 'village':
        [[7, 2, 0.3], [0, -9, -0.2]].forEach(function(r){
          var x0 = r[0], z0 = r[1];
          box(7, 0.2, 6, 0x5a4a38, x0, 0.1, z0);
          box(7, 1.6 + r[2], 0.2, 0x7a6a50, x0, 0.8, z0 - 3); col(x0, z0 - 3, 3.5, 0.12, 1.6, true);
          box(0.2, 2.2, 6, 0x7a6a50, x0 - 3.5, 1.1, z0); col(x0 - 3.5, z0, 0.12, 3, 2.2, true);
          box(0.2, 0.9, 3, 0x7a6a50, x0 + 3.5, 0.45, z0 - 1.5); col(x0 + 3.5, z0 - 1.5, 0.12, 1.5, 0.9, true);
          box(2.4, 1.2, 0.2, 0x7a6a50, x0 - 2.3, 0.6, z0 + 3); col(x0 - 2.3, z0 + 3, 1.2, 0.12, 1.2, true);
          for (var k = 0; k < 4; k++) parts.push(P(new T.DodecahedronGeometry(0.3 + rnd() * 0.2, 0), 0x6a6460, [x0 + (rnd() - 0.5) * 5, 0.25, z0 + (rnd() - 0.5) * 4]));
        });
        parts.push(P(new T.CylinderGeometry(0.8, 0.85, 0.9, 8, 1, true), 0x7a7770, [2.5, 0.45, 6.5])); parts.push(P(new T.CylinderGeometry(0.75, 0.75, 0.02, 8), 0x203040, [2.5, 0.3, 6.5]));
        box(0.1, 1.8, 0.1, 0x5a4028, 1.8, 0.9, 6.5); box(0.1, 1.8, 0.1, 0x5a4028, 3.2, 0.9, 6.5); box(1.6, 0.1, 0.1, 0x5a4028, 2.5, 1.8, 6.5); col(2.5, 6.5, 0.85, 0.85, 0.9);
        break;
      case 'outpost':
        container(-6.5, 6.5, 0x3d4a2c, 0);
        for (var sb = -1; sb <= 1; sb++){ box(2.4, 0.9, 0.6, 0x8a7a58, sb * 2.6 + 0.5, 0.45, 8.6); col(sb * 2.6 + 0.5, 8.6, 1.2, 0.3, 0.9); }
        box(0.08, 5, 0.08, 0x8a8a8a, 6, 2.5, 6); box(1.0, 0.6, 0.02, 0x4a5a34, 6.5, 4.6, 6); col(6, 6, 0.1, 0.1, 5);
        break;
    }
    if (parts.length) addStatic(U.geo.merge(parts, 0.7), W.mats.plank, p.x, p.h - 0.02, p.z, p.rot, p.r + 6);
    cols.forEach(function(c){ var o = obbWorld(p.x, p.z, p.rot, c[0], c[1], c[2], c[3], p.h - 1, p.h + c[4]); if (c[5]) o.wall = true; });
    var cs = Math.cos(p.rot), sn = Math.sin(p.rot);
    roofs.forEach(function(r){ W.addRoof({ x: p.x + r[0] * cs + r[1] * sn, z: p.z - r[0] * sn + r[1] * cs, hx: r[2], hz: r[3], rot: p.rot, y: p.h + r[4] }); });
    // buildings with real doors
    if (p.kind === 'forester') placeHouse(p.x, p.z, p.h, p.rot, 'p' + p.id + 'h', rnd);
    if (p.kind === 'village'){ var hx = p.x - 7 * cs, hz = p.z + 7 * sn; placeHouse(hx, hz, p.h, p.rot, 'p' + p.id + 'h', rnd); }
    if (p.kind === 'research' && LZ.Doors){ var lx = 0.9, lz = 1.3; LZ.Doors.add({ key: 'p' + p.id + 'd', kind: 'house', x: p.x + lx * cs + lz * sn, z: p.z - lx * sn + lz * cs, y: p.h + 0.1, rot: p.rot, w: 1.2, h: 2.15 }); }
  }
  W.buildStructures = function(g, scene){
    var rnd = U.rng(31);
    // houses
    g.houses.forEach(function(h, i){
      var hb = placeHouse(h.x, h.z, h.h, h.rot, 'h' + i, rnd);
      h.W = hb.W; h.D = hb.D;
    });
    // cars
    g.cars.forEach(function(c){
      addStatic(LZ.buildCar(c.col), W.mats.metal, c.x, c.y - 0.15, c.z, c.rot, 5);
      obbWorld(c.x, c.z, c.rot, 0, 0, 2.15, 0.95, c.y - 1, c.y + 1.9);
    });
    var cp = g.camp, parts = [], cparts = [], P = U.geo.part, i;
    if (cp.kind === 'military'){
      var exits = g.roads.map(function(rd){ var p = rd.pts[3]; return Math.atan2(p[1] - cp.z, p[0] - cp.x); });
      var NSEG = 20, FR = cp.r - 2;
      for (i = 0; i < NSEG; i++){
        var a0 = i / NSEG * Math.PI * 2, a1 = (i + 1) / NSEG * Math.PI * 2, am = (a0 + a1) / 2, gate = false;
        exits.forEach(function(e){ if (Math.abs(U.angDiff(am, e)) < 0.22) gate = true; });
        var x0 = cp.x + Math.cos(a0) * FR, z0 = cp.z + Math.sin(a0) * FR, x1 = cp.x + Math.cos(a1) * FR, z1 = cp.z + Math.sin(a1) * FR;
        var hy0 = g.h(x0, z0);
        parts.push(U.geo.box(0.2, 2.4, 0.2, 0x4a4030, [x0 - cp.x, hy0 - cp.h + 1.2, z0 - cp.z]));
        if (gate) continue;
        var mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0), hy = g.h(mx, mz);
        for (var w = 0; w < 3; w++) parts.push(U.geo.box(len, 0.05, 0.05, 0x707068, [mx - cp.x, hy - cp.h + 0.6 + w * 0.7, mz - cp.z], [0, -ang, 0], 0.05));
        cparts.push(U.geo.box(len, 1.0, 0.25, 0x8a7a58, [mx - cp.x, hy - cp.h + 0.5, mz - cp.z], [0, -ang, 0])); // sandbag wall
        Col.add({ t: 'b', x: mx, z: mz, hx: len / 2, hz: 0.2, rot: ang, y0: hy - 1, y1: hy + 2.4 });
      }
      // tower
      var tg = LZ.buildTower(), ta = cp.rot + 2.4, tx = cp.x + Math.cos(ta) * 20, tz = cp.z + Math.sin(ta) * 20;
      addStatic(tg, W.mats.plank, tx, g.h(tx, tz), tz, 0, 10);
      [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]].forEach(function(p){ Col.add({ t: 'c', x: tx + p[0], z: tz + p[1], r: 0.2 }); });
      // barrels (kept clear of the walk-in tents)
      for (i = 0; i < 8; i++){
        var ba = rnd() * 6.28, br = 6 + rnd() * 20, bx = Math.cos(ba) * br, bz = Math.sin(ba) * br, by = g.h(cp.x + bx, cp.z + bz) - cp.h;
        if (g.poiAt(cp.x + bx, cp.z + bz, 0.8)) continue;
        cparts.push(P(new T.CylinderGeometry(0.35, 0.35, 1.0, 8), i % 2 ? 0x3a5a3a : 0x6a3a2a, [bx, by + 0.5, bz]));
        Col.add({ t: 'c', x: cp.x + bx, z: cp.z + bz, r: 0.38, y0: cp.h + by - 1, y1: cp.h + by + 1 });
      }
      // army truck (between two tents)
      var trA = cp.rot + 4.72, trx = Math.cos(trA) * 6, trz = Math.sin(trA) * 6, try_ = g.h(cp.x + trx, cp.z + trz) - cp.h;
      cparts.push(U.geo.box(6, 1.6, 2.3, 0x3d4a2c, [trx, try_ + 1.2, trz], [0, 0.7, 0])); cparts.push(U.geo.box(2, 1.4, 2.2, 0x35422a, [trx + Math.cos(-0.7) * 3.6, try_ + 1.5, trz + Math.sin(-0.7) * 3.6], [0, 0.7, 0]));
      obbWorld(cp.x + trx, cp.z + trz, 0.7, 0, 0, 3.2, 1.2, cp.h + try_ - 1, cp.h + try_ + 3);
      obbWorld(cp.x + trx + Math.cos(-0.7) * 3.6, cp.z + trz + Math.sin(-0.7) * 3.6, 0.7, 0, 0, 1.0, 1.1, cp.h + try_ - 1, cp.h + try_ + 3);
    } else {
      // abandoned filling station at the road hub
      var sr = cp.rot, sc = Math.cos(sr), ss = Math.sin(sr);
      [[-3.5, -2.5], [3.5, -2.5], [-3.5, 2.5], [3.5, 2.5]].forEach(function(q){ parts.push(U.geo.box(0.3, 4, 0.3, 0x8a8a80, [q[0] * sc + q[1] * ss, 2, -q[0] * ss + q[1] * sc])); Col.add({ t: 'c', x: cp.x + q[0] * sc + q[1] * ss, z: cp.z - q[0] * ss + q[1] * sc, r: 0.22 }); });
      parts.push(U.geo.box(8.6, 0.4, 6.6, 0xb05030, [0, 4.1, 0], [0, sr, 0]));
      W.addRoof({ x: cp.x, z: cp.z, hx: 4.3, hz: 3.3, rot: sr, y: cp.h + 3.9 });
      [[-1.2, 0], [1.2, 0]].forEach(function(q){ cparts.push(U.geo.box(0.6, 1.5, 0.4, 0xc0c0b8, [q[0] * sc, 0.75, -q[0] * ss], [0, sr, 0])); obbWorld(cp.x + q[0] * sc, cp.z - q[0] * ss, sr, 0, 0, 0.3, 0.2, cp.h - 1, cp.h + 1.5); });
      // kiosk with an empty door frame
      var kx = -9, kz = -6, K = function(lx, lz){ return [kx + lx, kz + lz]; };
      var kparts = [[0, -2, 3, 0.1], [-3, 0, 0.1, 2], [3, 0, 0.1, 2], [-1.75, 2, 1.25, 0.1], [1.75, 2, 1.25, 0.1]];
      kparts.forEach(function(k){ var c = K(k[0], k[1]); parts.push(U.geo.box(k[2] * 2, 2.8, k[3] * 2, 0x9a9488, [c[0] * sc + c[1] * ss, 1.4, -c[0] * ss + c[1] * sc], [0, sr, 0])); W.wallCol(obbWorld(cp.x, cp.z, sr, c[0], c[1], k[2], k[3], cp.h - 1, cp.h + 2.8)); });
      var kc = K(0, 0); parts.push(U.geo.box(6.4, 0.2, 4.4, 0x6a6a62, [kc[0] * sc + kc[1] * ss, 2.9, -kc[0] * ss + kc[1] * sc], [0, sr, 0]));
      W.addRoof({ x: cp.x + kc[0] * sc + kc[1] * ss, z: cp.z - kc[0] * ss + kc[1] * sc, hx: 3, hz: 2, rot: sr, y: cp.h + 2.8 });
      for (i = 0; i < 6; i++){ var ba2 = rnd() * 6.28, br2 = 8 + rnd() * 16, bx2 = Math.cos(ba2) * br2, bz2 = Math.sin(ba2) * br2, by2 = g.h(cp.x + bx2, cp.z + bz2) - cp.h; if (Math.abs(bx2 - kx) < 5 && Math.abs(bz2 - kz) < 4) continue; cparts.push(P(new T.CylinderGeometry(0.35, 0.35, 1.0, 8), i % 2 ? 0x8a3a2a : 0x3a3a5a, [bx2, by2 + 0.5, bz2])); Col.add({ t: 'c', x: cp.x + bx2, z: cp.z + bz2, r: 0.38, y0: cp.h + by2 - 1, y1: cp.h + by2 + 1 }); }
    }
    if (parts.length) addStatic(U.geo.merge(parts, 0.8), W.mats.plank, cp.x, cp.h, cp.z, 0, cp.r + 5);
    if (cparts.length) addStatic(U.geo.merge(cparts, 0.8), W.mats.metal, cp.x, cp.h, cp.z, 0, cp.r + 5);
    // walk-in military tents (camp and outposts)
    g.tents.forEach(placeTent);
    // points of interest
    g.pois.forEach(function(p){ if (p.r) buildPOI(g, p, rnd); });
    // animal habitats: bones and trampled ground
    g.dens.forEach(function(d){
      var dp = [], dy = g.h(d.x, d.z);
      if (d.kind === 'wolf'){ for (var k = 0; k < 5; k++) dp.push(P(new T.DodecahedronGeometry(0.6 + k * 0.15, 0), 0x6a665e, [Math.cos(k * 1.3) * 2, 0.3, Math.sin(k * 1.3) * 2])); for (k = 0; k < 4; k++) dp.push(U.geo.box(0.5, 0.06, 0.06, 0xe0d8c0, [k * 0.3 - 0.4, 0.04, 0.6 - k * 0.2], [0, k, 0])); }
      else { dp.push(P(new T.DodecahedronGeometry(0.4, 0), 0xc8c0b0, [0, 0.2, 0])); for (k = 0; k < 6; k++) dp.push(U.geo.box(0.1, 0.02, 0.15, 0x3a3020, [Math.cos(k) * 1.5, 0.02, Math.sin(k) * 1.5], [0, k, 0])); }
      addStatic(U.geo.merge(dp, 0.8), W.mats.rock, d.x, dy, d.z, 0, 4);
      if (d.kind === 'wolf') for (k = 0; k < 5; k++) Col.add({ t: 'c', x: d.x + Math.cos(k * 1.3) * 2, z: d.z + Math.sin(k * 1.3) * 2, r: 0.5 + k * 0.1 });
    });
    // caves
    g.caves.forEach(function(cv){
      var rot = Math.atan2(cv.dx, cv.dz);
      addStatic(LZ.buildCaveTunnel(cv.len), W.mats.cave, cv.x, cv.floor - 0.1, cv.z, rot, cv.len + 4);
      W.wallCol(obbWorld(cv.x, cv.z, rot, -3.8, cv.len / 2, 0.4, cv.len / 2 + 1, cv.floor - 2, cv.floor + 6));
      W.wallCol(obbWorld(cv.x, cv.z, rot, 3.8, cv.len / 2, 0.4, cv.len / 2 + 1, cv.floor - 2, cv.floor + 6));
      W.wallCol(obbWorld(cv.x, cv.z, rot, 0, cv.len + 0.6, 3.8, 0.5, cv.floor - 2, cv.floor + 6));
    });
    // loot crates
    W.crateMeshes = [];
    g.crates.forEach(function(c){
      var geo = c.kind === 'stash' ? LZ.models.stash : (c.kind === 'backpack' ? LZ.models.backpack : LZ.models.crate);
      if (c.kind === 'house') c.y += 0.15;
      if (c.fl) c.y += c.fl;
      c.mesh = addStatic(geo, W.mats.metal, c.x, c.y, c.z, c.rot, 2);
      c.col = c.kind === 'backpack' ? obbWorld(c.x, c.z, c.rot, 0, 0, 0.3, 0.2, c.y - 1, c.y + 0.7) : obbWorld(c.x, c.z, c.rot, 0, 0, 0.5, 0.35, c.y - 1, c.y + 0.7);
    });
  };
  W.setCrateLooted = function(c){
    c.looted = true;
    if (c.mesh){ c.mesh.scale.set(1, 0.5, 1); c.mesh.updateMatrix(); }
  };

  // ---------- sky ----------
  W.buildSky = function(scene){
    var su = W.skyU = { uTop: { value: new T.Color(0x4a78b8) }, uHor: { value: new T.Color(0xa8c0d0) }, uSun: { value: new T.Vector3(0, 1, 0) }, uGlow: { value: new T.Color(1, 0.8, 0.5) } };
    var sm = new T.ShaderMaterial({
      uniforms: su, depthWrite: false, side: T.BackSide,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uGlow; varying vec3 vDir; void main(){ float h = clamp(vDir.y, 0.0, 1.0); vec3 c = mix(uHor, uTop, pow(h, 0.6)); float s = max(dot(vDir, uSun), 0.0); c += uGlow * (pow(s, 8.0) * 0.45 + pow(s, 2.0) * 0.08); if (vDir.y < 0.0) c = uHor; vec2 fc = floor(mod(gl_FragCoord.xy, 2.0)); c += (mod(fc.x * 2.0 + fc.y * 3.0, 4.0) * 0.25 - 0.375) / 48.0; c = floor(c * 48.0 + 0.5) / 48.0; gl_FragColor = vec4(c, 1.0); }'
    });
    var sky = W.sky = new T.Mesh(new T.SphereGeometry(100, 12, 8), sm); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
    var sunM = new T.MeshBasicMaterial({ color: 0xfff2c0, fog: false, depthWrite: false });
    W.sun = new T.Mesh(new T.CircleGeometry(4.2, 16), sunM);
    W.sunGlow = new T.Mesh(new T.CircleGeometry(9, 16), new T.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.18, fog: false, depthWrite: false })); W.sunGlow.renderOrder = -9.5; W.sunGlow.frustumCulled = false; scene.add(W.sunGlow); W.sun.renderOrder = -9; W.sun.frustumCulled = false; scene.add(W.sun);
    W.moon = new T.Mesh(new T.CircleGeometry(3.4, 8), new T.MeshBasicMaterial({ color: 0xdfe6f0, fog: false, depthWrite: false })); W.moon.renderOrder = -9; W.moon.frustumCulled = false; scene.add(W.moon);
    var sp = [], r = U.rng(4);
    for (var i = 0; i < 300; i++){ var th = r() * 6.28, ph = Math.acos(r() * 0.95); sp.push(Math.sin(ph) * Math.cos(th) * 90, Math.cos(ph) * 90, Math.sin(ph) * Math.sin(th) * 90); }
    var stg = new T.BufferGeometry(); stg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
    W.stars = new T.Points(stg, new T.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    W.stars.renderOrder = -9; W.stars.frustumCulled = false; scene.add(W.stars);
  };

  // ---------- per-frame culling ----------
  var _sph = new T.Sphere();
  W.update = function(cam, frustum, q){
    var cx = cam.position.x, cz = cam.position.z, view = q.view, lod = q.lod, small = q.small, grass = q.grass;
    W.sky.position.copy(cam.position); W.stars.position.copy(cam.position);
    var sg = Math.max(300, view * 2.2), snap = 30;
    W.sea.scale.set(sg * 2, 1, sg * 2); W.sea.position.set(Math.round(cx / snap) * snap, 0, Math.round(cz / snap) * snap);
    var i, ch, d;
    for (i = 0; i < W.tchunks.length; i++){
      ch = W.tchunks[i]; d = Math.hypot(ch.x - cx, ch.z - cz) - ch.r;
      _sph.center.copy(ch.mesh.geometry.boundingSphere.center); _sph.radius = ch.r;
      ch.mesh.visible = d < view && frustum.intersectsSphere(_sph);
    }
    for (i = 0; i < W.vchunks.length; i++){
      ch = W.vchunks[i]; d = Math.hypot(ch.x - cx, ch.z - cz);
      var inView = d - 54 < view;
      if (inView){ _sph.center.set(ch.x, ch.y + 4, ch.z); _sph.radius = 58; inView = frustum.intersectsSphere(_sph); }
      var near = d < lod + 40, k;
      for (k = 0; k < ch.hi.length; k++) ch.hi[k].visible = inView && near;
      for (k = 0; k < ch.lo.length; k++) ch.lo[k].visible = inView && !near;
      var sm = inView && d < small + 40;
      for (k = 0; k < ch.small.length; k++) ch.small[k].visible = sm && (ch.small[k].geometry !== LZ.models.grass || (grass && d < small + 30));
      // types without lo model must still show at distance (bush/berry)
      for (var type in TYPES){ var e = ch[type]; if (e && !TYPES[type].lo && !TYPES[type].small){ e.hi.visible = inView && d < view * 0.8 + 30; if (e.extra) e.extra.visible = e.hi.visible && d < lod + 60; } }
    }
    for (i = 0; i < W.statics.length; i++){ var st = W.statics[i]; st.obj.visible = Math.hypot(st.x - cx, st.z - cz) - st.r < view; }
  };
})();
