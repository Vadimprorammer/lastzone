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

  // ---------- world ----------
  var W = LZ.world = { statics: [], vchunks: [], tchunks: [], waters: [] };
  var VCH = 75, NV = 1200 / VCH, HALF = 600; // set per world in buildVegetation (v1: 1200 m, v2: 1600 m island map)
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
    var mats = W.mats = {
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
      shadow: LZ.makeShadowMat()
    };
    W.buildTerrain(g, scene);
    W.buildWater(g, scene);
    W.buildRoads(g, scene);
    W.buildVegetation(g, scene);
    W.buildStructures(g, scene);
    if (LZ.buildPlaces) LZ.buildPlaces(g, scene);
    W.buildSky(scene);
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
      scene.add(mesh);
      W.tchunks.push({ mesh: mesh, x: geo.boundingSphere.center.x, z: geo.boundingSphere.center.z, r: geo.boundingSphere.radius });
    }
  };

  W.buildWater = function(g, scene){
    // sea: follows the player
    var sg = new T.PlaneGeometry(1, 1, 24, 24); sg.rotateX(-Math.PI / 2);
    sg = U.geo.colorize(sg, 0x2c5466, 0.0);
    var sea = W.sea = new T.Mesh(sg, W.mats.sea); sea.frustumCulled = false; sea.renderOrder = 2; scene.add(sea);
    // lakes
    g.lakes.forEach(function(lk){
      var cg = new T.CircleGeometry(lk.r * 1.08, 18); cg.rotateX(-Math.PI / 2);
      var uv = cg.attributes.uv.array, p = cg.attributes.position.array;
      for (var i = 0; i < cg.attributes.position.count; i++){ uv[i * 2] = p[i * 3] / 4; uv[i * 2 + 1] = p[i * 3 + 2] / 4; }
      cg = U.geo.colorize(cg, 0x30585c, 0);
      var m = new T.Mesh(cg, W.mats.water); m.position.set(lk.x, lk.level, lk.z); m.renderOrder = 2; scene.add(m);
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
    W.mats.water.side = T.DoubleSide; scene.add(rm);
  };

  W.buildRoads = function(g, scene){
    // Every road starts at the camp centre, so inside the base all ribbons used to lie on top of each other at the
    // same height and flickered (z-fighting). Ribbons now start at the camp yard edge and each road gets its own
    // small height step, so crossings never share a depth value.
    g.roads.forEach(function(rd, roadIdx){
      var pos = [], uvs = [], idx = [], P = [], wid = rd.kind === 'asphalt' ? 4 : 3.2, across = 4, lift = 0.06 + roadIdx * 0.014;
      for (var i = 0; i < rd.pts.length - 1; i++){ P.push(rd.pts[i]); P.push([(rd.pts[i][0] + rd.pts[i + 1][0]) / 2, (rd.pts[i][1] + rd.pts[i + 1][1]) / 2]); }
      P.push(rd.pts[rd.pts.length - 1]);
      var cpR = g.camp.r * 0.62; while (P.length > 3 && Math.hypot(P[1][0] - g.camp.x, P[1][1] - g.camp.z) < cpR) P.shift();
      var n = P.length, row = across + 1, dist = 0;
      for (i = 0; i < n; i++){
        var a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        var nx = -dz / l, nz = dx / l;
        if (i > 0) dist += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        for (var k = 0; k <= across; k++){
          var t = k / across * 2 - 1, x = P[i][0] + nx * wid * t, z = P[i][1] + nz * wid * t;
          pos.push(x, g.h(x, z) + lift, z); uvs.push(t * wid / 4, dist / 4);
        }
        if (i < n - 1) for (k = 0; k < across; k++){ var A = i * row + k; idx.push(A, A + row, A + 1, A + 1, A + row, A + row + 1); }
      }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); geo.setIndex(idx);
      geo.computeVertexNormals();
      var nn = geo.attributes.normal.array; for (i = 0; i < nn.length; i += 3){ if (nn[i + 1] < 0){ nn[i] *= -1; nn[i + 1] *= -1; nn[i + 2] *= -1; } }
      geo = U.geo.colorize(geo, rd.kind === 'asphalt' ? 0x5c5b56 : 0x7a6a52, 0.05);
      var m = new T.Mesh(geo, W.mats.road); m.material.side = T.DoubleSide; scene.add(m);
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
    birch: { hi: 'birchHi', lo: 'birchLo', mat: 'tree', far: true },
    spruce: { hi: 'spruceHi', lo: 'spruceLo', mat: 'tree', far: true },
    driftwood: { hi: 'driftwood', mat: 'nature', small: true }
  };
  var SHADOW = { pine: 2.6, oak: 3.2, deadtree: 1.4, birch: 2.4, spruce: 2.6, boulder: 2.0, bush: 1.5, berry: 1.5 };
  var DECO2 = { fern: { m: 'fern', mat: 'nature' }, flowers: { m: 'flowers', mat: 'nature' }, reeds: { m: 'reeds', mat: 'nature' }, beachgrass: { m: 'grass', mat: 'grass', tint: 0xd8cc88 }, rockflat: { m: 'rockflat', mat: 'rock' } };
  W.TYPES = TYPES;
  // note: three r147 keeps one shader program per material, so every instanced mesh that shares a material must carry
  // instance colours (stumps without them were drawn black once another mesh of the same material had them)
  W.buildVegetation = function(g, scene){
    VCH = W.VCH = g.v >= 2 ? 80 : 75; HALF = g.HALF; NV = W.NV = Math.round(g.SIZE / VCH);
    var chunks = W.vchunks = [];
    for (var i = 0; i < NV * NV; i++){ var cx = i % NV, cz = Math.floor(i / NV); chunks.push({ x: -HALF + (cx + 0.5) * VCH, z: -HALF + (cz + 0.5) * VCH, y: 0, lists: {}, meshes: [], hi: [], lo: [], small: [], res: [], deco: [], shadows: [] }); }
    g.res.forEach(function(r){
      var ci = U.clamp(Math.floor((r.x + HALF) / VCH), 0, NV - 1), cj = U.clamp(Math.floor((r.z + HALF) / VCH), 0, NV - 1), ch = chunks[cj * NV + ci];
      (ch.lists[r.type] || (ch.lists[r.type] = [])).push(r); ch.res.push(r); r.chunk = ch;
      if (r.blocked) return; // cleared for a place of interest: never shown, never collides
      // colliders
      if (LZ.isTree(r.type)) r.col = Col.add({ t: 'c', x: r.x, z: r.z, r: 0.32 * r.s + 0.05, y0: r.y - 1, y1: r.y + 8 });
      if (r.type === 'boulder') r.col = Col.add({ t: 'c', x: r.x, z: r.z, r: 1.15 * r.s, y0: r.y - 1, y1: r.y + 1.3 * r.s * (r.sy || 1) });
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
          for (var k = 0; k < list.length; k++){ W.setInst(im, list[k], list[k].alive !== false); _c.setScalar(list[k].tint); im.setColorAt(k, _c); }
          im.instanceMatrix.needsUpdate = true;
          scene.add(im); ch.meshes.push(im);
          if (def.small) ch.small.push(im); else if (isLo) ch.lo.push(im); else ch.hi.push(im);
          return im;
        };
        var entry = { hi: mk(def.hi, false) };
        if (LZ.isTree(type)){ var sm = new T.InstancedMesh(LZ.models.stump, W.mats.nature, list.length); sm.frustumCulled = false; for (var k2 = 0; k2 < list.length; k2++){ W.setStump(sm, list[k2], false); _c.setScalar(0.9 + (list[k2].tint || 1) * 0.1); sm.setColorAt(k2, _c); } scene.add(sm); ch.meshes.push(sm); ch.small.push(sm); entry.stump = sm; }
        if (def.lo) entry.lo = mk(def.lo, true);
        if (def.extra){ entry.extra = mk(def.extra, false); }
        ch[type] = entry;
      }
      ch.y = yn ? ysum / yn : g.h(ch.x, ch.z);
      // soft contact shadows under trees, boulders and bushes (one instanced draw per chunk)
      var sl = ch.res.filter(function(r){ return SHADOW[r.type]; });
      if (sl.length){
        var shm = new T.InstancedMesh(LZ.models.blob, W.mats.shadow, sl.length); shm.frustumCulled = false; shm.renderOrder = 1;
        sl.forEach(function(r, k){ r.si = k; W.setShadow(shm, r, r.alive !== false); });
        scene.add(shm); ch.shadow = shm; ch.meshes.push(shm);
      }
    });
    // Alpha 3.1 ground cover (ferns, flowers, reeds, beach grass, rock slabs): decoration only, thinned by the vegetation density setting
    var dl = {};
    (g.deco2 || []).forEach(function(d){
      var ci = U.clamp(Math.floor((d.x + HALF) / VCH), 0, NV - 1), cj = U.clamp(Math.floor((d.z + HALF) / VCH), 0, NV - 1), key = (cj * NV + ci) + ':' + d.k;
      (dl[key] || (dl[key] = [])).push(d);
    });
    for (var dk in dl){
      var arr2 = dl[dk], ch2 = chunks[+dk.split(':')[0]], dd = DECO2[arr2[0].k];
      arr2.sort(function(a, b){ return a.sq - b.sq; }); // the density setting keeps the first part of the list
      var dm = new T.InstancedMesh(LZ.models[dd.m], W.mats[dd.mat], arr2.length); dm.frustumCulled = false;
      arr2.forEach(function(d, k){ _q.setFromAxisAngle(_up, d.rot); _p.set(d.x, d.y - 0.03, d.z); var s = d.s * (d.k === 'beachgrass' ? 1.3 : 1); _s.set(s, s * (d.k === 'reeds' ? 1 + d.sq * 0.4 : 1), s); _m.compose(_p, _q, _s); dm.setMatrixAt(k, _m);
        if (dd.tint){ _c.setHex(dd.tint).multiplyScalar(0.85 + d.sq * 0.3); } else _c.setScalar(0.85 + d.sq * 0.3); dm.setColorAt(k, _c); });
      dm.userData.total = arr2.length; dm.userData.rock = d2rock(arr2[0].k);
      scene.add(dm); ch2.deco.push(dm); ch2.meshes.push(dm);
    }
    function d2rock(k){ return k === 'rockflat'; }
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
          _c.setRGB(0.88 + rnd() * 0.2, 0.9 + rnd() * 0.15, 0.82 + rnd() * 0.15); if (rnd() < 0.18) _c.setRGB(1.12, 1.02, 0.72); // some dry tufts
          _m.compose(_p, _q, _s); im.setColorAt(n, _c); im.setMatrixAt(n++, _m);
        }
      });
      im.userData.total = arr.length * per; scene.add(im); ch.small.push(im); ch.meshes.push(im);
    }
  };
  W.setShadow = function(im, r, vis){
    var s = vis ? (SHADOW[r.type] || 1.5) * r.s : 0, n = r.si;
    if (n === undefined) return;
    var e = 1.2, g = W.g, hx = g.h(r.x + e, r.z) - g.h(r.x - e, r.z), hz = g.h(r.x, r.z + e) - g.h(r.x, r.z - e);
    _p.set(-hx / (2 * e), 1, -hz / (2 * e)).normalize(); _q.setFromUnitVectors(_up, _p);
    _p.set(r.x, g.h(r.x, r.z) + 0.05, r.z); _s.set(s, 1, s); _m.compose(_p, _q, _s); im.setMatrixAt(n, _m); im.instanceMatrix.needsUpdate = true;
  };
  var _ax = new T.Vector3(), _q2 = new T.Quaternion();
  W.setStump = function(im, r, vis){
    var s = vis ? r.s : 0; _q.setFromAxisAngle(_up, r.rot); _p.set(r.x, r.y - 0.05, r.z); _s.set(s, s, s); _m.compose(_p, _q, _s); im.setMatrixAt(r.ci, _m); im.instanceMatrix.needsUpdate = true;
  };
  W.setInst = function(im, r, vis){
    var def = TYPES[r.type], s = vis ? r.s : 0;
    _q.setFromAxisAngle(_up, r.rot); _p.set(r.x, r.y - (r.type === 'boulder' ? 0.3 * r.s * (r.sy || 1) : 0.05), r.z); _s.set(s, s * (r.sy || 1), s);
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
    if (r.chunk.shadow && r.si !== undefined) W.setShadow(r.chunk.shadow, r, r.alive && r.fallT === undefined);
    if (e.stump) W.setStump(e.stump, r, !r.alive && r.fallT === undefined);
    if (e.lo){ W.setInst(e.lo, r, r.alive); e.lo.instanceMatrix.needsUpdate = true; }
  };
  W.setResAlive = function(r, alive){
    if (r.blocked) alive = false;
    r.alive = alive;
    if (r.col && !alive) Col.remove(r.col);
    if (r.col && alive && r.col.dead) r.col = Col.add(r.col);
    W.refreshRes(r);
  };
  W.resNear = function(x, z, rad, out){
    out.length = 0;
    var i0 = Math.floor((x - rad + HALF) / VCH), i1 = Math.floor((x + rad + HALF) / VCH), j0 = Math.floor((z - rad + HALF) / VCH), j1 = Math.floor((z + rad + HALF) / VCH);
    for (var j = Math.max(0, j0); j <= Math.min(NV - 1, j1); j++) for (var i = Math.max(0, i0); i <= Math.min(NV - 1, i1); i++){
      var res = W.vchunks[j * NV + i].res;
      for (var k = 0; k < res.length; k++){ var r = res[k]; if (Math.abs(r.x - x) < rad && Math.abs(r.z - z) < rad) out.push(r); }
    }
    return out;
  };

  // ---------- structures ----------
  function addStatic(geo, mat, x, y, z, rot, r){
    var m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = rot || 0; m.updateMatrix(); m.matrixAutoUpdate = false;
    W.scene.add(m); W.statics.push({ obj: m, x: x, z: z, r: r || 10 }); return m;
  }
  W.addStatic = addStatic;
  function obbWorld(x, z, rot, lx, lz, hx, hz, y0, y1){
    // local offset rotated by rot (three.js rotation.y convention)
    var c = Math.cos(rot), s = Math.sin(rot);
    return Col.add({ t: 'b', x: x + lx * c + lz * s, z: z - lx * s + lz * c, hx: hx, hz: hz, rot: -rot, y0: y0, y1: y1 });
  }
  W.obbWorld = obbWorld;
  W.buildStructures = function(g, scene){
    var rnd = U.rng(31);
    // houses
    g.houses.forEach(function(h){
      var hb = LZ.buildHouse(rnd);
      // face the house door toward the camp road
      addStatic(hb.geo, W.mats.plank, h.x, h.h - 0.05, h.z, h.rot, 12);
      hb.cols.forEach(function(c){ obbWorld(h.x, h.z, h.rot, c[0], c[1], c[2], c[3], h.h - 1, h.h + 4); });
      h.W = hb.W; h.D = hb.D;
    });
    // cars
    g.cars.forEach(function(c){
      addStatic(LZ.buildCar(c.col), W.mats.metal, c.x, c.y - 0.15, c.z, c.rot, 5);
      obbWorld(c.x, c.z, c.rot, 0, 0, 2.15, 0.95, c.y - 1, c.y + 1.9);
    });
    // military camp
    var cp = g.camp, parts = [], cparts = [], P = U.geo.part;
    var exits = g.roads.map(function(rd){ var p = rd.pts[3]; return Math.atan2(p[1] - cp.z, p[0] - cp.x); });
    var NSEG = 20, FR = cp.r - 2;
    // footprints already taken inside the base (tents, tower, truck): barrels, crates and scrap are kept out of them
    var occ = [];
    for (var ti0 = 0; ti0 < 4; ti0++){ var ta0 = cp.rot + ti0 * 1.57 + 0.8; occ.push([cp.x + Math.cos(ta0) * 13, cp.z + Math.sin(ta0) * 13, 2.6]); }
    var towA = cp.rot + 2.4; occ.push([cp.x + Math.cos(towA) * 20, cp.z + Math.sin(towA) * 20, 2.4]);
    var trA0 = cp.rot + 4, trc = [cp.x + Math.cos(trA0) * 9, cp.z + Math.sin(trA0) * 9];
    for (var tk = -1; tk <= 3; tk++) occ.push([trc[0] + Math.cos(-0.7) * tk * 1.3, trc[1] + Math.sin(-0.7) * tk * 1.3, 1.9]);
    function freeAt(x, z, r){ for (var k = 0; k < occ.length; k++) if (Math.hypot(x - occ[k][0], z - occ[k][1]) < occ[k][2] + r) return false; return Math.hypot(x - cp.x, z - cp.z) < FR - 1.5; }
    // military crates come from the generator; move the ones that ended up inside a tent, the tower or the truck
    g.crates.forEach(function(c){
      if (c.kind !== 'military') return;
      var a = Math.atan2(c.z - cp.z, c.x - cp.x), d = Math.hypot(c.x - cp.x, c.z - cp.z), tries = 0;
      while (!freeAt(c.x, c.z, 0.9) && tries < 40){ tries++; var dd = d + (tries % 2 ? 1 : -1) * Math.ceil(tries / 2) * 0.8, aa = a + (tries > 20 ? 0.25 : 0); c.x = cp.x + Math.cos(aa) * dd; c.z = cp.z + Math.sin(aa) * dd; }
      c.y = g.h(c.x, c.z); occ.push([c.x, c.z, 0.9]);
    });
    g.res.forEach(function(r){
      if (Math.hypot(r.x - cp.x, r.z - cp.z) > cp.r) return;
      for (var k = 0, n = 0; k < occ.length && n < 30; k++){ var o = occ[k], dx = r.x - o[0], dz = r.z - o[1], dd = Math.hypot(dx, dz); if (dd < o[2] + 0.4){ var f = (o[2] + 0.5) / (dd || 0.01); r.x = o[0] + dx * f; r.z = o[1] + dz * f; r.y = g.h(r.x, r.z); k = -1; n++; } }
    });
    for (var i = 0; i < NSEG; i++){
      var a0 = i / NSEG * Math.PI * 2, a1 = (i + 1) / NSEG * Math.PI * 2, am = (a0 + a1) / 2, gate = false;
      exits.forEach(function(e){ if (Math.abs(U.angDiff(am, e)) < 0.22) gate = true; });
      var x0 = cp.x + Math.cos(a0) * FR, z0 = cp.z + Math.sin(a0) * FR, x1 = cp.x + Math.cos(a1) * FR, z1 = cp.z + Math.sin(a1) * FR;
      var hy0 = g.h(x0, z0);
      parts.push(U.geo.box(0.2, 2.4, 0.2, 0x4a4030, [x0 - cp.x, hy0 - cp.h + 1.2, z0 - cp.z]));
      if (gate) continue;
      var mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0), hy = g.h(mx, mz);
      for (var w = 0; w < 3; w++) parts.push(U.geo.box(len, 0.05, 0.05, 0x707068, [mx - cp.x, hy - cp.h + 0.6 + w * 0.7, mz - cp.z], [0, -ang, 0], 0.05));
      cparts.push(U.geo.box(len - 0.02, 1.0, 0.25, 0x8a7a58, [mx - cp.x, hy - cp.h + 0.5, mz - cp.z], [0, -ang, 0])); // sandbag wall
      // the corners of neighbouring sandbag sections used to overlap with coplanar tops (flicker): a sandbag pillar now covers each joint
      cparts.push(P(new T.CylinderGeometry(0.2, 0.22, 1.08, 7), 0x7e6e50, [x0 - cp.x, hy0 - cp.h + 0.54, z0 - cp.z]));
      Col.add({ t: 'b', x: mx, z: mz, hx: len / 2, hz: 0.2, rot: ang, y0: hy - 1, y1: hy + 2.4 });
    }
    // tower
    var tg = LZ.buildTower(), ta = cp.rot + 2.4, tx = cp.x + Math.cos(ta) * 20, tz = cp.z + Math.sin(ta) * 20;
    addStatic(tg, W.mats.plank, tx, g.h(tx, tz), tz, 0, 10);
    [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]].forEach(function(p){ Col.add({ t: 'c', x: tx + p[0], z: tz + p[1], r: 0.2 }); });
    // military tents — open entrance (player can walk in); colliders only on side/back walls
    for (i = 0; i < 4; i++){
      var aa = cp.rot + i * 1.57 + 0.8, rr = 13, ex = cp.x + Math.cos(aa) * rr, ez = cp.z + Math.sin(aa) * rr, rot = -aa;
      var hy = g.h(ex, ez);
      addStatic(LZ.buildMilTent(), W.mats.nature, ex, hy, ez, rot, 6);
      // left wall, right wall, back wall (local space → world via obbWorld)
      obbWorld(ex, ez, rot, -1.1, 0, 0.12, 1.7, hy - 1, hy + 2.2);
      obbWorld(ex, ez, rot, 1.1, 0, 0.12, 1.7, hy - 1, hy + 2.2);
      obbWorld(ex, ez, rot, 0, -1.85, 1.0, 0.12, hy - 1, hy + 2.0);
    }
    // barrels
    for (i = 0; i < 8; i++){
      var ba = rnd() * 6.28, br = 6 + rnd() * 20, bx = Math.cos(ba) * br, bz = Math.sin(ba) * br;
      for (var bt = 0; bt < 30 && !freeAt(cp.x + bx, cp.z + bz, 0.45); bt++){ ba += 0.37; br = 6 + ((br + 3.1) % 20); bx = Math.cos(ba) * br; bz = Math.sin(ba) * br; }
      occ.push([cp.x + bx, cp.z + bz, 0.45]);
      var by = g.h(cp.x + bx, cp.z + bz) - cp.h;
      cparts.push(P(new T.CylinderGeometry(0.35, 0.35, 1.0, 8), i % 2 ? 0x3a5a3a : 0x6a3a2a, [bx, by + 0.5, bz]));
      Col.add({ t: 'c', x: cp.x + bx, z: cp.z + bz, r: 0.38, y0: cp.h + by - 1, y1: cp.h + by + 1 });
    }
    // army truck
    var trA = cp.rot + 4, trx = Math.cos(trA) * 9, trz = Math.sin(trA) * 9, try_ = g.h(cp.x + trx, cp.z + trz) - cp.h;
    cparts.push(U.geo.box(6, 1.6, 2.3, 0x3d4a2c, [trx, try_ + 1.2, trz], [0, 0.7, 0])); cparts.push(U.geo.box(2, 1.4, 2.2, 0x35422a, [trx + Math.cos(-0.7) * 3.6, try_ + 1.5, trz + Math.sin(-0.7) * 3.6], [0, 0.7, 0]));
    obbWorld(cp.x + trx, cp.z + trz, 0.7, 0, 0, 3.2, 1.2, cp.h + try_ - 1, cp.h + try_ + 3);
    obbWorld(cp.x + trx + Math.cos(-0.7) * 3.6, cp.z + trz + Math.sin(-0.7) * 3.6, 0.7, 0, 0, 1.0, 1.1, cp.h + try_ - 1, cp.h + try_ + 3);
    addStatic(U.geo.merge(parts, 0.8), W.mats.plank, cp.x, cp.h, cp.z, 0, cp.r + 5);
    addStatic(U.geo.merge(cparts, 0.8), W.mats.metal, cp.x, cp.h, cp.z, 0, cp.r + 5);
    // caves
    g.caves.forEach(function(cv){
      var rot = Math.atan2(cv.dx, cv.dz);
      addStatic(LZ.buildCaveTunnel(cv.len), W.mats.cave, cv.x, cv.floor - 0.1, cv.z, rot, cv.len + 4);
      obbWorld(cv.x, cv.z, rot, -3.8, cv.len / 2, 0.4, cv.len / 2 + 1, cv.floor - 2, cv.floor + 6);
      obbWorld(cv.x, cv.z, rot, 3.8, cv.len / 2, 0.4, cv.len / 2 + 1, cv.floor - 2, cv.floor + 6);
      obbWorld(cv.x, cv.z, rot, 0, cv.len + 0.6, 3.8, 0.5, cv.floor - 2, cv.floor + 6);
    });
    // loot crates
    W.crateMeshes = [];
    var CM = { stash: 'stash', backpack: 'backpack', campsite: 'backpack', creature: 'backpack', note: 'note', cabin: 'chest', tourist: 'chest', hunter: 'chest', research: 'labcase' };
    g.crates.forEach(function(c){
      var geo = LZ.models[CM[c.kind]] || LZ.models.crate, small = c.kind === 'note' || c.kind === 'backpack' || c.kind === 'campsite' || c.kind === 'creature';
      if (c.kind === 'house') c.y += 0.15;
      c.mesh = addStatic(geo, W.mats.metal, c.x, c.y, c.z, c.rot, 2);
      if (c.kind !== 'note') c.col = small ? Col.add({ t: 'c', x: c.x, z: c.z, r: 0.25, y0: c.y - 1, y1: c.y + 0.5 }) : obbWorld(c.x, c.z, c.rot, 0, 0, 0.5, 0.35, c.y - 1, c.y + 0.7);
    });
  };
  W.setCrateLooted = function(c){
    c.looted = true;
    if (c.mesh){
      if (c.kind === 'note'){ c.mesh.visible = false; c.mesh.scale.set(0, 0, 0); } // the note is taken
      else c.mesh.scale.set(1, 0.5, 1);
      c.mesh.updateMatrix();
    }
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
      for (k = 0; k < ch.small.length; k++){
        var smk = ch.small[k], isG = smk.geometry === LZ.models.grass;
        smk.visible = sm && (!isG || (grass && d < small + 30 && q.veg > 0));
        if (isG && smk.userData.total) smk.count = Math.max(1, Math.round(smk.userData.total * (q.veg === undefined ? 1 : q.veg)));
      }
      var dv = inView && d < small + 35;
      for (k = 0; k < ch.deco.length; k++){ var dm = ch.deco[k]; dm.visible = (dv || (dm.userData.rock && inView && d < lod + 60)) && q.veg > 0; dm.count = Math.max(1, Math.round(dm.userData.total * (q.veg === undefined ? 1 : q.veg))); }
      if (ch.shadow) ch.shadow.visible = inView && q.shadow > 0 && d < (q.shadow > 1 ? lod + 45 : small + 25);
      // types without lo model must still show at distance (bush/berry)
      for (var type in TYPES){ var e = ch[type]; if (e && !TYPES[type].lo && !TYPES[type].small){ e.hi.visible = inView && d < view * 0.8 + 30; if (e.extra) e.extra.visible = e.hi.visible && d < lod + 60; } }
    }
    for (i = 0; i < W.statics.length; i++){ var st = W.statics[i]; st.obj.visible = Math.hypot(st.x - cx, st.z - cz) - st.r < (st.near ? Math.min(st.near, view) : view); }
  };
})();
