/* LAST ZONE - building: structure models, ghost preview, placement, campfires */
'use strict';
(function(){
  var T = THREE, U = LZ, G = LZ.geo;
  var B = LZ.Build = { list: [], placing: null, rot: 0, ghost: null, valid: false };
  // door leaf size: matches the doorway cut into a wall (opening between the 2nd and 6th logs)
  B.DOOR_W = 1.36; B.DOOR_H = 2.15;
  B.DEFS = {
    campfire:  { n: 'Костёр', kit: 'kit_campfire', rad: 0.55, placeR: 0.55, mat: 'nature' },
    shelter:   { n: 'Укрытие', kit: 'kit_shelter', rad: 1.4, placeR: 1.2, mat: 'tree', sleep: 70, warm: 5 },
    tent:      { n: 'Палатка', kit: 'kit_tent', rad: 1.5, placeR: 1.3, mat: 'nature', sleep: 100, warm: 9 },
    bed:       { n: 'Кровать', kit: 'kit_bed', rad: 0.85, placeR: 0.75, mat: 'plank', sleep: 100, warm: 6 },
    wall:      { n: 'Деревянная стена', kit: 'kit_wall', rad: 0.5, placeR: 0.35, mat: 'plank', snap: 'wall' },
    floor:     { n: 'Деревянный пол', kit: 'kit_floor', rad: 0.4, placeR: 0.3, mat: 'plank', snap: 'floor' },
    ceiling:   { n: 'Деревянный потолок', kit: 'kit_ceiling', rad: 0.4, placeR: 0.3, mat: 'plank', snap: 'ceiling' },
    doorframe: { n: 'Дверной проём', kit: 'kit_doorframe', rad: 0.5, placeR: 0.35, mat: 'plank', snap: 'wall' },
    door:      { n: 'Деревянная дверь', kit: 'kit_door', rad: 0.4, placeR: 0.25, mat: 'plank', snap: 'door' },
    window:    { n: 'Оконный проём', kit: 'kit_window', rad: 0.5, placeR: 0.35, mat: 'plank', snap: 'wall' },
    storage:   { n: 'Сундук', kit: 'kit_storage', rad: 0.45, placeR: 0.4, mat: 'plank' },
    workbench: { n: 'Верстак', kit: 'kit_workbench', rad: 0.55, placeR: 0.5, mat: 'plank' },
    shelf:     { n: 'Полка', kit: 'kit_shelf', rad: 0.4, placeR: 0.35, mat: 'plank' },
    torch_wall:{ n: 'Настенный факел', kit: 'kit_torch_wall', rad: 0.2, placeR: 0.15, mat: 'nature', light: 1 },
    torch_ground:{ n: 'Напольный факел', kit: 'kit_torch_ground', rad: 0.25, placeR: 0.2, mat: 'nature', light: 1 },
    house:     { n: 'Каркас дома', kit: 'kit_house', rad: 2.8, placeR: 2.5, mat: 'plank', warm: 4 }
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

    // --- modular building (Alpha 3.0) ---
    M.floor = G.merge([G.box(3.0, 0.12, 3.0, 0x8a6a40, [0, 0.06, 0]), G.box(3.05, 0.04, 3.05, 0x5a4020, [0, 0.01, 0])], 1);
    // old free-standing canopy (kept only so ceilings from Alpha 3.0 saves still load)
    M.ceilingLegacy = G.merge([G.box(3.1, 0.1, 3.1, 0x7a5a34, [0, 2.55, 0]), G.box(0.12, 2.5, 0.12, 0x6a4a28, [-1.4, 1.25, -1.4]), G.box(0.12, 2.5, 0.12, 0x6a4a28, [1.4, 1.25, -1.4]), G.box(0.12, 2.5, 0.12, 0x6a4a28, [-1.4, 1.25, 1.4]), G.box(0.12, 2.5, 0.12, 0x6a4a28, [1.4, 1.25, 1.4])], 1);
    // ceiling section: plank deck that rests on the wall tops (sized to the room, see B.ceilGeo)
    M.ceiling = B.ceilGeo(3.1, 3.1);
    // doorframe: the palisade wall with its three middle logs cut out (opening 1.4 m wide, 2.15 m high)
    // and a lintel; short log stubs above the lintel keep the wall line continuous.
    var DW = B.DOOR_W, DH = B.DOOR_H, df = [];
    for (i = 0; i < 7; i++){
      var lx = -1.35 + i * 0.45;
      if (i < 2 || i > 4) df.push(P(cyl(0.2, 0.22, 2.6, 6), i % 2 ? 0x7a5a34 : 0x8a6a40, [lx, 1.3, 0]));
      else df.push(P(cyl(0.2, 0.22, 2.6 - DH - 0.2, 6), i % 2 ? 0x7a5a34 : 0x8a6a40, [lx, DH + 0.2 + (2.6 - DH - 0.2) / 2, 0]));
      df.push(P(new T.ConeGeometry(0.21, 0.4, 6), 0x8a6a40, [lx, 2.8, 0]));
    }
    df.push(G.box(DW + 0.5, 0.2, 0.3, 0x5a4020, [0, DH + 0.1, 0])); // lintel
    df.push(G.box(0.12, DH, 0.12, 0x5a4020, [-DW / 2 - 0.06, DH / 2, 0])); // jambs that close the gap to the logs
    df.push(G.box(0.12, DH, 0.12, 0x5a4020, [DW / 2 + 0.06, DH / 2, 0]));
    df.push(G.box(1.55 - DW / 2 - 0.12, 0.15, 0.12, 0x5a4020, [-(DW / 2 + 0.12 + 1.55) / 2, 0.9, 0.22])); // rails stop at the opening
    df.push(G.box(1.55 - DW / 2 - 0.12, 0.15, 0.12, 0x5a4020, [(DW / 2 + 0.12 + 1.55) / 2, 0.9, 0.22]));
    df.push(G.box(1.55 - DW / 2 - 0.12, 0.15, 0.12, 0x5a4020, [(DW / 2 + 0.12 + 1.55) / 2, 1.9, 0.22]));
    df.push(G.box(1.55 - DW / 2 - 0.12, 0.15, 0.12, 0x5a4020, [-(DW / 2 + 0.12 + 1.55) / 2, 1.9, 0.22]));
    M.doorframe = G.merge(df, 1);
    // door leaf: hinge edge at local x = -DW/2 (two hinges), handle near the free edge
    M.door = G.merge([G.box(DW - 0.02, DH - 0.04, 0.1, 0x8a6a40, [0, DH / 2, 0]),
      G.box(DW - 0.06, 0.12, 0.13, 0x5a3a20, [0, 0.35, 0]), G.box(DW - 0.06, 0.12, 0.13, 0x5a3a20, [0, DH - 0.35, 0]),
      G.box(0.08, 0.16, 0.14, 0x2a2a28, [-DW / 2 + 0.05, 0.45, 0]), G.box(0.08, 0.16, 0.14, 0x2a2a28, [-DW / 2 + 0.05, DH - 0.45, 0]),
      G.box(0.1, 0.1, 0.18, 0xc0a040, [DW / 2 - 0.16, 1.0, 0])], 1);
    // window wall: lower and upper log stubs around a framed opening (0.9 m - 1.9 m)
    var ww = [];
    for (i = 0; i < 7; i++){
      var wx = -1.35 + i * 0.45, wc = i % 2 ? 0x7a5a34 : 0x8a6a40;
      if (i < 2 || i > 4) ww.push(P(cyl(0.18, 0.2, 2.6, 6), wc, [wx, 1.3, 0]));
      else { ww.push(P(cyl(0.18, 0.2, 0.84, 6), wc, [wx, 0.42, 0])); ww.push(P(cyl(0.18, 0.2, 0.64, 6), wc, [wx, 2.28, 0])); }
      ww.push(P(new T.ConeGeometry(0.21, 0.4, 6), 0x8a6a40, [wx, 2.8, 0]));
    }
    ww.push(G.box(1.5, 0.12, 0.34, 0x5a4020, [0, 1.94, 0])); // head
    ww.push(G.box(1.5, 0.12, 0.34, 0x5a4020, [0, 0.86, 0])); // sill
    ww.push(G.box(0.1, 1.0, 0.3, 0x5a4020, [-0.7, 1.4, 0]));
    ww.push(G.box(0.1, 1.0, 0.3, 0x5a4020, [0.7, 1.4, 0]));
    M.window = G.merge(ww, 1);
    M.shelf = G.merge([G.box(1.6, 0.08, 0.4, 0x8a6a40, [0, 1.2, 0]), G.box(0.08, 0.5, 0.08, 0x6a4a28, [-0.7, 0.95, 0]), G.box(0.08, 0.5, 0.08, 0x6a4a28, [0.7, 0.95, 0])], 1);
    M.torch_ground = G.merge([P(cyl(0.04, 0.05, 1.2, 5), 0x5a3a20, [0, 0.6, 0]), P(new T.ConeGeometry(0.1, 0.28, 5), 0xf09030, [0, 1.35, 0]), P(new T.ConeGeometry(0.05, 0.14, 5), 0xffe0a0, [0, 1.4, 0])], 1);
    M.torch_wall = G.merge([G.box(0.12, 0.12, 0.25, 0x5a3a20, [0, 1.4, 0.05]), P(cyl(0.035, 0.04, 0.45, 5), 0x6a4626, [0, 1.55, 0.2], [0.6, 0, 0]), P(new T.ConeGeometry(0.09, 0.22, 5), 0xf09030, [0, 1.85, 0.32]), P(new T.ConeGeometry(0.04, 0.1, 5), 0xffe0a0, [0, 1.9, 0.34])], 1);
    // empty house shell: walls + roof, open door gap on +Z
    var hs = [];
    hs.push(G.box(6.2, 0.15, 6.2, 0x6a4a28, [0, 0.08, 0])); // floor
    hs.push(G.box(6.2, 2.8, 0.2, 0x8a6a40, [0, 1.5, -3.0])); // back
    hs.push(G.box(0.2, 2.8, 6.0, 0x8a6a40, [-3.0, 1.5, 0])); // left
    hs.push(G.box(0.2, 2.8, 6.0, 0x8a6a40, [3.0, 1.5, 0])); // right
    // front with door gap
    hs.push(G.box(2.2, 2.8, 0.2, 0x8a6a40, [-2.0, 1.5, 3.0]));
    hs.push(G.box(2.2, 2.8, 0.2, 0x8a6a40, [2.0, 1.5, 3.0]));
    hs.push(G.box(6.4, 0.2, 6.4, 0x5a4a30, [0, 3.0, 0])); // roof
    hs.push(G.box(1.2, 0.15, 0.2, 0x5a4020, [0, 2.7, 3.0])); // lintel
    M.house = G.merge(hs, 0.9);

    // door bar (засов): a beam held by two staples on the leaf; the keeper is a bracket on the jamb
    M.latchBar = G.merge([G.box(0.5, 0.07, 0.05, 0x7a5a34, [0, 0, 0]), G.box(0.05, 0.05, 0.05, 0x5a3a20, [-0.12, 0.06, 0])], 1);
    M.latchStaples = G.merge([
      G.box(0.04, 0.03, 0.08, 0x2a2a28, [-0.15, 0.05, -0.015]), G.box(0.04, 0.03, 0.08, 0x2a2a28, [-0.15, -0.05, -0.015]), G.box(0.04, 0.13, 0.02, 0x2a2a28, [-0.15, 0, 0.035]),
      G.box(0.04, 0.03, 0.08, 0x2a2a28, [0.15, 0.05, -0.015]), G.box(0.04, 0.03, 0.08, 0x2a2a28, [0.15, -0.05, -0.015]), G.box(0.04, 0.13, 0.02, 0x2a2a28, [0.15, 0, 0.035])], 1);
    M.latchKeeper = G.merge([G.box(0.06, 0.03, 0.09, 0x2a2a28, [0, 0.05, 0]), G.box(0.06, 0.03, 0.09, 0x2a2a28, [0, -0.05, 0]), G.box(0.06, 0.13, 0.02, 0x2a2a28, [0, 0, 0.045])], 1);
    B.ghostMat = new T.MeshBasicMaterial({ color: 0x40ff60, transparent: true, opacity: 0.4, depthWrite: false, fog: false });
  };
  // ---------- ceilings: sections laid on top of the walls ----------
  B.WALL_TOP = 2.6;       // top of the wall logs above the wall base
  B.CEIL_T = 0.12;        // deck thickness
  var _cg = {};
  B.ceilGeo = function(w, d){
    var key = w.toFixed(2) + 'x' + d.toFixed(2); if (_cg[key]) return _cg[key];
    var parts = [G.box(w, B.CEIL_T, d, 0x7a5a34, [0, B.CEIL_T / 2 + 0.005, 0], null, 0.08)];
    // joists under the deck run between the supporting walls (hidden inside the wall logs at their ends)
    [-0.3, 0.3].forEach(function(f){ parts.push(G.box(0.12, 0.12, d - 0.04, 0x5a4020, [w * f, -0.055, 0], null, 0.05)); });
    for (var i = -1; i <= 1; i++) parts.push(G.box(w - 0.02, 0.02, 0.06, 0x4a3018, [0, B.CEIL_T + 0.015, i * d / 3.2], null, 0.03)); // plank seams on top
    return (_cg[key] = G.merge(parts, 1));
  };
  function wallLike(t){ return t === 'wall' || t === 'doorframe' || t === 'window'; }
  function parallel(a, b, tol){ var d = Math.abs(U.angDiff(a, b)) % Math.PI; return d < tol || Math.PI - d < tol; }
  // how a candidate section (centre cx,cz, height y, rotation rot, size w x d) is held: walls under its edges, sections next to it
  B.ceilSupport = function(cx, cz, y, rot, w, d, skip){
    var c = Math.cos(rot), sn = Math.sin(rot), walls = 0, ceils = 0, overlap = false, edges = [0, 0, 0, 0];
    B.list.forEach(function(s){
      if (s === skip) return;
      var dx = s.x - cx, dz = s.z - cz, lx = dx * c - dz * sn, lz = dx * sn + dz * c; // local: x along the wall that defines the section, z across
      if (wallLike(s.type)){
        if (Math.abs(s.y + B.WALL_TOP - y) > 0.45) return;
        if (parallel(s.rot, rot, 0.3)){ if (Math.abs(Math.abs(lz) - d / 2) < 0.45 && Math.abs(lx) < w / 2 + 0.2){ edges[lz > 0 ? 0 : 1] = 1; } }
        else if (parallel(s.rot, rot + Math.PI / 2, 0.3)){ if (Math.abs(Math.abs(lx) - w / 2) < 0.45 && Math.abs(lz) < d / 2 + 0.2){ edges[lx > 0 ? 2 : 3] = 1; } }
      } else if (s.type === 'ceiling' && !s.legacy){
        if (Math.abs(s.y - y) > 0.3) return;
        var ax = Math.abs(lx), az = Math.abs(lz), sx2 = (w + s.w) / 2, sz2 = (d + s.d) / 2;
        if (ax < sx2 - 0.3 && az < sz2 - 0.3) overlap = true;
        else if ((ax < sx2 - 0.5 && Math.abs(az - sz2) < 0.3) || (az < sz2 - 0.5 && Math.abs(ax - sx2) < 0.3)) ceils++; // shares a whole edge
      }
    });
    walls = edges[0] + edges[1] + edges[2] + edges[3];
    // held by two walls (a room), by one wall and two neighbouring sections, or (middle of a big room) by three sections; never a lone canopy
    return { walls: walls, ceils: ceils, overlap: overlap, ok: !overlap && (walls >= 2 || (walls === 1 && ceils >= 2) || ceils >= 3) };
  };
  // ceiling section candidates around the aim point: next to a wall (sized to the room), or next to an existing section
  B.ceilSpot = function(cam){
    var p = LZ.game.player, list = [], tops = [];
    B.list.forEach(function(s){ if (wallLike(s.type) && Math.abs(s.x - p.pos.x) < 12 && Math.abs(s.z - p.pos.z) < 12){ list.push(s); tops.push(s.y + B.WALL_TOP); } });
    var ceils = B.list.filter(function(s){ return s.type === 'ceiling' && !s.legacy && Math.abs(s.x - p.pos.x) < 14 && Math.abs(s.z - p.pos.z) < 14; });
    ceils.forEach(function(s){ tops.push(s.y); });
    if (!tops.length) return { ok: false, why: 'Потолок кладётся сверху на стены: сначала постройте стены комнаты' };
    cam.getWorldDirection(_dir);
    var aim = null, bestT = 1e9;
    tops.forEach(function(H){ if (Math.abs(_dir.y) < 0.02) return; var t = (H - cam.position.y) / _dir.y; if (t > 0.3 && t < 10 && t < bestT){ bestT = t; aim = [cam.position.x + _dir.x * t, cam.position.z + _dir.z * t]; } });
    if (!aim) aim = [cam.position.x + _dir.x * 4, cam.position.z + _dir.z * 4];
    var cands = [];
    list.forEach(function(wl){
      var H = wl.y + B.WALL_TOP, c = Math.cos(wl.rot), sn = Math.sin(wl.rot), nx = Math.sin(wl.rot), nz = Math.cos(wl.rot);
      [1, -1].forEach(function(side){
        // the room depth is the distance to the opposite parallel wall on this side
        var depth = 3.1, bestD = 1e9;
        list.forEach(function(o){
          if (o === wl || !parallel(o.rot, wl.rot, 0.3) || Math.abs(o.y + B.WALL_TOP - H) > 0.45) return;
          var dx = o.x - wl.x, dz = o.z - wl.z, across = (dx * nx + dz * nz) * side, along = dx * c - dz * sn;
          if (across > 1.8 && across < 4.6 && Math.abs(along) < 1.2 && across < bestD){ bestD = across; depth = across; }
        });
        cands.push({ x: wl.x + nx * side * depth / 2, z: wl.z + nz * side * depth / 2, y: H, rot: wl.rot, w: 3.1, d: depth });
      });
    });
    ceils.forEach(function(s){
      var c = Math.cos(s.rot), sn = Math.sin(s.rot), nx = Math.sin(s.rot), nz = Math.cos(s.rot);
      [1, -1].forEach(function(k){
        cands.push({ x: s.x + c * k * s.w, z: s.z - sn * k * s.w, y: s.y, rot: s.rot, w: s.w, d: s.d });
        cands.push({ x: s.x + nx * k * (s.d / 2 + 1.55), z: s.z + nz * k * (s.d / 2 + 1.55), y: s.y, rot: s.rot, w: s.w, d: 3.1 });
      });
    });
    var best = null, bd = 2.6, why = 'Наведите на верх стен: потолок ложится на стены';
    cands.forEach(function(cd){
      var dd = Math.hypot(cd.x - aim[0], cd.z - aim[1]); if (dd > bd + 1.2) return;
      var sup = B.ceilSupport(cd.x, cd.z, cd.y, cd.rot, cd.w, cd.d);
      cd.sup = sup;
      var score = dd - (sup.ok ? 1.2 : 0) - sup.walls * 0.05;
      if (score < bd){ bd = score; best = cd; }
    });
    if (!best) return { ok: false, why: why, x: aim[0], z: aim[1], y: tops[0], rot: p.yaw, w: 3.1, d: 3.1 };
    best.ok = best.sup.ok;
    if (!best.ok) best.why = best.sup.overlap ? 'Здесь уже есть потолок' : 'Потолку нужна опора: две стены комнаты (или стена и две соседние секции)';
    return best;
  };
  // is there a built ceiling (or an old canopy) right above this point?
  B.roofAt = function(x, z, y){
    for (var i = 0; i < B.list.length; i++){
      var s = B.list[i]; if (s.type !== 'ceiling') continue;
      var top = s.legacy ? s.y + 2.5 : s.y; if (top < y + 1.2 || top > y + 4.5) continue;
      var c = Math.cos(s.rot), sn = Math.sin(s.rot), dx = x - s.x, dz = z - s.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      if (Math.abs(lx) <= (s.w || 3.1) / 2 && Math.abs(lz) <= (s.d || 3.1) / 2) return true;
    }
    return false;
  };
    B.colliders = function(s){
    var cols = [], y = s.y, W = LZ.world;
    if (s.type === 'campfire') cols.push(LZ.Col.add({ t: 'c', x: s.x, z: s.z, r: 0.5, y0: y - 1, y1: y + 0.55 }));
    if (s.type === 'shelter'){ [[-1.3, 0.9], [1.3, 0.9]].forEach(function(p){ cols.push(W.obbWorld(s.x, s.z, s.rot, p[0], p[1], 0.1, 0.1, y - 1, y + 2)); }); }
    if (s.type === 'tent') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 1.15, 1.5, y - 1, y + 1.4));
    if (s.type === 'wall' || s.type === 'window') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 1.55, 0.22, y - 1, y + 3));
    if (s.type === 'doorframe'){
      // solid wall on both sides of the opening (opening = door leaf width), lintel above it
      var ow = B.DOOR_W / 2, sw = (1.55 - ow) / 2;
      cols.push(W.obbWorld(s.x, s.z, s.rot, -(ow + sw), 0, sw, 0.22, y - 1, y + 3));
      cols.push(W.obbWorld(s.x, s.z, s.rot, ow + sw, 0, sw, 0.22, y - 1, y + 3));
      cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, ow, 0.22, y + B.DOOR_H, y + 3));
    }
    if (s.type === 'door'){
      // the leaf collider follows the leaf: it turns around the hinge with the door
      var hg = B.hinge(s), a = s.rot + (s.ang || 0);
      cols.push(W.obbWorld(hg[0], hg[1], a, B.DOOR_W / 2, 0, B.DOOR_W / 2, 0.06, y - 1, y + B.DOOR_H));
    }
    if (s.type === 'floor') cols.push(LZ.Col.add({ t: 'c', x: s.x, z: s.z, r: 0.05, y0: y - 2, y1: y - 1 })); // negligible
    if (s.type === 'ceiling') { /* no player collision */ }
    if (s.type === 'storage') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 0.55, 0.32, y - 1, y + 0.7));
    if (s.type === 'workbench') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 0.85, 0.4, y - 1, y + 1));
    if (s.type === 'bed') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 0.95, 0.5, y - 1, y + 0.45));
    if (s.type === 'shelf') cols.push(W.obbWorld(s.x, s.z, s.rot, 0, 0, 0.75, 0.2, y + 0.8, y + 1.4));
    if (s.type === 'torch_ground') cols.push(LZ.Col.add({ t: 'c', x: s.x, z: s.z, r: 0.12, y0: y - 1, y1: y + 1.4 }));
    if (s.type === 'house'){
      cols.push(W.obbWorld(s.x, s.z, s.rot, 0, -3.0, 3.1, 0.15, y - 1, y + 3));
      cols.push(W.obbWorld(s.x, s.z, s.rot, -3.0, 0, 0.15, 3.0, y - 1, y + 3));
      cols.push(W.obbWorld(s.x, s.z, s.rot, 3.0, 0, 0.15, 3.0, y - 1, y + 3));
      cols.push(W.obbWorld(s.x, s.z, s.rot, -2.0, 3.0, 1.1, 0.15, y - 1, y + 3));
      cols.push(W.obbWorld(s.x, s.z, s.rot, 2.0, 3.0, 1.1, 0.15, y - 1, y + 3));
    }
    return cols;
  };
  // hinge of a door: the left edge of the leaf (local x = -DOOR_W/2), on the doorway line
  B.hinge = function(s){ var c = Math.cos(s.rot), sn = Math.sin(s.rot), lx = -B.DOOR_W / 2; return [s.x + lx * c, s.z - lx * sn]; };
  B.create = function(type, x, z, rot, data){
    var g = LZ.world.g, y = g.h(x, z), def = B.DEFS[type];
    // torches remember the surface they stand on (floor, boulder, wall height)
    if ((type === 'torch_ground' || type === 'torch_wall') && data && data.y !== undefined && data.y !== null) y = data.y;
    var geo = B.models[type], cw, cd, legacy = false;
    if (type === 'ceiling'){
      if (data && data.cy !== undefined && data.cy !== null){ y = data.cy; cw = data.cw || 3.1; cd = data.cd || 3.1; geo = B.ceilGeo(cw, cd); }
      else { legacy = true; geo = B.models.ceilingLegacy; } // a canopy from an Alpha 3.0 save stays as it was
    }
    var mesh = new T.Mesh(geo, LZ.world.mats[def.mat]);
    mesh.position.set(x, y, z); mesh.rotation.y = rot; LZ.world.scene.add(mesh);
    var s = { type: type, x: x, y: y, z: z, rot: rot, mesh: mesh };
    // stable id: lets two players refer to the same structure (kept in saves; old saves get new ids on load)
    s.id = data && typeof data.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(data.id) ? data.id : B.newId();
    if (type === 'ceiling'){ s.legacy = legacy; s.w = cw || 3.1; s.d = cd || 3.1; }
    s.cols = B.colliders(s);
    if (type === 'campfire'){
      s.fuel = data && data.fuel !== undefined ? data.fuel : 240;
      s.flame = new T.Mesh(B.models.flame, LZ.makeMat({ emis: 1 })); s.flame.position.set(x, y, z); LZ.world.scene.add(s.flame);
    }
    if (type === 'storage'){ s.inv = new LZ.Inv(20); if (data && data.inv) s.inv.load(data.inv); }
    if (type === 'door'){
      s.latched = !!(data && data.latched); s.latch = !!(data && data.latch); s.latchSide = data && data.latchSide < 0 ? -1 : 1;
      // an open door from a save starts open and swings back by itself
      s.ang = data && data.open && !s.latched ? 1.2 : 0; s.av = 0; s.idle = 0; s.latchT = s.latched ? 1 : 0;
      s.open = s.ang !== 0;
      // the leaf turns around its hinges: pivot group at the hinge, leaf offset by half its width
      var hg = B.hinge(s);
      LZ.world.scene.remove(mesh);
      s.pivot = new T.Group(); s.pivot.position.set(hg[0], y, hg[1]); s.pivot.rotation.y = rot + s.ang;
      mesh.position.set(B.DOOR_W / 2, 0, 0); mesh.rotation.y = 0; s.pivot.add(mesh);
      LZ.world.scene.add(s.pivot);
      s.cols.forEach(function(c){ LZ.Col.remove(c); }); s.cols = B.colliders(s);
      if (s.latch) B.buildLatch(s);
    }
    if (type === 'torch_ground' || type === 'torch_wall'){
      s.fuel = data && data.fuel !== undefined ? data.fuel : 900;
      s.flame = new T.Mesh(B.models.flame, LZ.makeMat({ emis: 1 }));
      s.flame.scale.setScalar(0.55);
      if (type === 'torch_wall') s.flame.position.set(s.x + Math.sin(rot) * 0.32, s.y + 1.85, s.z + Math.cos(rot) * 0.32);
      else s.flame.position.set(s.x, s.y + 1.35, s.z);
      LZ.world.scene.add(s.flame);
    }
    B.list.push(s);
    return s;
  };
  B.remove = function(s){
    LZ.world.scene.remove(s.mesh);
    if (s.flame) LZ.world.scene.remove(s.flame);
    if (s.latchMesh) LZ.world.scene.remove(s.latchMesh);
    if (s.pivot) LZ.world.scene.remove(s.pivot);
    if (s.keeperMesh) LZ.world.scene.remove(s.keeperMesh);
    (s.cols || []).forEach(function(c){ LZ.Col.remove(c); });
    var i = B.list.indexOf(s); if (i >= 0) B.list.splice(i, 1);
  };
  var idSeq = 0, idPrefix = null;
  B.newId = function(){
    if (!idPrefix){ var a = 'abcdefghijklmnopqrstuvwxyz0123456789'; idPrefix = ''; for (var i = 0; i < 6; i++) idPrefix += a.charAt(Math.floor(Math.random() * 36)); }
    return 's' + idPrefix + (Date.now() % 1e8).toString(36) + (++idSeq).toString(36);
  };
  B.serializeOne = function(s){ return B.serialize([s])[0]; };
  B.serialize = function(list){
    return (list || B.list).map(function(s){ return { id: s.id, type: s.type, x: +s.x.toFixed(2), z: +s.z.toFixed(2), rot: +s.rot.toFixed(3), fuel: s.fuel, inv: s.inv ? s.inv.slots : undefined, open: s.type === 'door' ? Math.abs(s.ang || 0) > 0.05 : s.open, latch: s.latch, latched: s.latched, latchSide: s.type === 'door' && s.latch ? s.latchSide : undefined, y: (s.type === 'torch_ground' || s.type === 'torch_wall') ? +s.y.toFixed(3) : undefined,
      cy: s.type === 'ceiling' && !s.legacy ? +s.y.toFixed(3) : undefined, cw: s.type === 'ceiling' && !s.legacy ? +s.w.toFixed(2) : undefined, cd: s.type === 'ceiling' && !s.legacy ? +s.d.toFixed(2) : undefined }; });
  };
  B.load = function(arr){
    while (B.list.length) B.remove(B.list[0]);
    (arr || []).forEach(function(d){ if (B.DEFS[d.type]) B.create(d.type, d.x, d.z, d.rot, d); });
  };
  B.doorIn = function(frame){ return B.list.some(function(d){ return d.type === 'door' && Math.hypot(d.x - frame.x, d.z - frame.z) < 0.3; }); };
  B.nearest = function(x, z, type, maxD, needLit){
    var best = null, bd = maxD;
    B.list.forEach(function(s){ if (type && s.type !== type) return; if (needLit && !(s.fuel > 0)) return; var d = Math.hypot(s.x - x, s.z - z); if (d < bd){ bd = d; best = s; } });
    return best;
  };
  // ---------- doors: latch (засов) on the leaf, physical push ----------
  var LATCH_Y = 1.15;
  function latchX(s){ return B.DOOR_W - 0.35 + (s.latchT || 0) * 0.22; } // slides 22 cm into the keeper when closed
  B.buildLatch = function(s){
    if (s.latchBar) return;
    var sd = s.latchSide || 1, z = sd * 0.095, mat = LZ.world.mats.plank;
    // bar and staples are children of the leaf's pivot: they move with the door
    s.latchBar = new T.Mesh(B.models.latchBar, mat); s.latchBar.position.set(latchX(s), LATCH_Y, z); s.pivot.add(s.latchBar);
    s.latchStaples = new T.Mesh(B.models.latchStaples, mat); s.latchStaples.position.set(B.DOOR_W - 0.35, LATCH_Y, z); s.pivot.add(s.latchStaples);
    if (sd < 0){ s.latchBar.rotation.y = Math.PI; s.latchStaples.rotation.y = Math.PI; }
    // keeper bracket on the jamb (part of the doorway, it does not swing)
    var c = Math.cos(s.rot), sn = Math.sin(s.rot), lx = B.DOOR_W / 2 + 0.05, lz = sd * 0.11;
    s.keeperMesh = new T.Mesh(B.models.latchKeeper, mat);
    s.keeperMesh.position.set(s.x + lx * c + lz * sn, s.y + LATCH_Y, s.z - lx * sn + lz * c); s.keeperMesh.rotation.y = s.rot + (sd < 0 ? Math.PI : 0);
    LZ.world.scene.add(s.keeperMesh);
  };
  B.installLatch = function(s, px, pz){
    var c = Math.cos(s.rot), sn = Math.sin(s.rot), dx = px - s.x, dz = pz - s.z;
    s.latchSide = (dx * sn + dz * c) >= 0 ? 1 : -1; // on the side where the player stands
    s.latch = true; s.latched = false; s.latchT = 0; B.buildLatch(s);
  };
  B.doorClosed = function(s){ return Math.abs(s.ang || 0) < 0.02; };
  var PR = 0.35; // player radius used by the controller
  function sweepBlocked(s, a){
    // sample points along the leaf at the new angle; any other collider there stops the swing
    var hg = B.hinge(s), ca = Math.cos(s.rot + a), sa = Math.sin(s.rot + a);
    for (var k = 0; k < 3; k++){
      var d = 0.45 + k * (B.DOOR_W - 0.5) / 2, tp = { x: hg[0] + d * ca, z: hg[1] - d * sa };
      if (LZ.Col.resolve(tp, 0.05, s.y + 0.3, 1.5)) return true;
    }
    return false;
  }
  B.updateDoors = function(dt){
    var game = LZ.game, p = game && game.player; if (!p || dt <= 0) return;
    for (var i = 0; i < B.list.length; i++){
      var s = B.list[i]; if (s.type !== 'door') continue;
      // latch slide animation
      var lt = s.latched ? 1 : 0;
      if (s.latchBar && s.latchT !== lt){ s.latchT = lt > s.latchT ? Math.min(1, s.latchT + dt * 3) : Math.max(0, s.latchT - dt * 3); s.latchBar.position.x = latchX(s); }
      var a = s.ang || 0, wt = null;
      if (s.latched){ s.av = 0; continue; }
      if (s.pushT > 0) s.pushT -= dt;
      // multiplayer: another player is pushing this door — follow the angle they send
      if (s.netT > 0){
        s.netT -= dt; s.idle = 0; s.av = 0;
        var nna = a + (s.netAng - a) * Math.min(1, dt * 10); if (Math.abs(nna - s.netAng) < 0.003) nna = s.netAng;
        if (nna !== a) setDoorAng(s, a, nna);
        continue;
      }
      var hg = B.hinge(s), c = Math.cos(s.rot), sn = Math.sin(s.rot);
      var dx = p.pos.x - hg[0], dz = p.pos.z - hg[1], lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      var vx = p.vel.x * c - p.vel.z * sn, vz = p.vel.x * sn + p.vel.z * c;
      var ux = Math.cos(a), uz = -Math.sin(a), nx = Math.sin(a), nz = Math.cos(a);
      var along = lx * ux + lz * uz, dist = lx * nx + lz * nz, vn = vx * nx + vz * nz;
      var touching = !p.dead && Math.abs(p.pos.y - s.y) < 1.5 && along > -0.1 && along < B.DOOR_W + 0.25 && Math.abs(dist) < PR + 0.06 + 0.08;
      if (touching){
        var side = dist >= 0 ? 1 : -1, push = -vn * side, lever = U.clamp(along, 0.45, B.DOOR_W);
        // the body pushes the leaf: angular speed follows the walking speed at the contact point
        if (push > 0.25){ wt = side * push / lever; s.idle = 0; s.pushT = 0.5; }
        if (Math.abs(dist) < PR + 0.04){ wt = (wt || 0) + side * 0.9; s.idle = 0; } // never pass through the player
      }
      if (wt === null){
        s.idle = (s.idle || 0) + dt;
        wt = s.idle > 0.6 ? U.clamp(-a * 1.8, -1.3, 1.3) : 0; // nobody pushes: swing back smoothly
      }
      s.av = (s.av || 0) + (U.clamp(wt, -3, 3) - (s.av || 0)) * Math.min(1, dt * 7);
      var na = U.clamp(a + s.av * dt, -1.75, 1.75);
      if (wt !== null && s.idle > 0.6 && a !== 0 && (na === 0 || (na > 0) !== (a > 0) || Math.abs(na) < 0.004)){ na = 0; s.av = 0; }
      if (Math.abs(na) > Math.abs(a)){
        // stopped by a wall or an object in the way (the leaf's own collider is left out of the test)
        s.cols.forEach(function(cc){ LZ.Col.remove(cc); });
        if (sweepBlocked(s, na)){ na = a; s.av = 0; }
        s.cols = B.colliders(s);
      }
      if (na !== a) setDoorAng(s, a, na);
    }
  };
  function setDoorAng(s, a, na){
    if (Math.abs(a) < 0.02 && Math.abs(na) >= 0.02 && !s.sndOpen){ s.sndOpen = true; LZ.audio.sfx('door_open', s.x, s.y + 1.2, s.z); }
    if (na === 0 && s.sndOpen){ s.sndOpen = false; LZ.audio.sfx('door_close', s.x, s.y + 1.2, s.z); }
    s.ang = na; s.open = Math.abs(na) > 0.05; s.pivot.rotation.y = s.rot + na;
    s.cols.forEach(function(cc){ LZ.Col.remove(cc); }); s.cols = B.colliders(s);
  }
  // ---------- torch placement surfaces: ground, built floors, walls, boulders ----------
  var _tdir = new T.Vector3();
  function wallBoxes(px, pz){
    var out = [], g = LZ.world.g;
    B.list.forEach(function(s){
      if (Math.abs(s.x - px) > 8 || Math.abs(s.z - pz) > 8) return;
      if (s.type === 'wall' || s.type === 'window' || s.type === 'doorframe') out.push({ x: s.x, z: s.z, rot: s.rot, cx: 0, cz: 0, hx: 1.55, hz: 0.22, y0: s.y + 0.9, y1: s.y + 2.4, s: s });
      if (s.type === 'house') [[0, -3.0, 3.1, 0.15], [-3.0, 0, 0.15, 3.0], [3.0, 0, 0.15, 3.0], [-2.0, 3.0, 1.1, 0.15], [2.0, 3.0, 1.1, 0.15]].forEach(function(b){ out.push({ x: s.x, z: s.z, rot: s.rot, cx: b[0], cz: b[1], hx: b[2], hz: b[3], y0: s.y + 0.9, y1: s.y + 2.5, s: s }); });
    });
    g.houses.forEach(function(h){
      if (Math.abs(h.x - px) > 14 || Math.abs(h.z - pz) > 14 || !h.W) return;
      var W = h.W, D = h.D;
      [[0, -D / 2, W / 2, 0.1], [-W / 2, 0, 0.1, D / 2], [W / 2, 0, 0.1, D / 2], [-(W / 4 + 0.3), D / 2, (W / 2 - 0.6) / 2, 0.1], [(W / 4 + 0.3), D / 2, (W / 2 - 0.6) / 2, 0.1]].forEach(function(b){ out.push({ x: h.x, z: h.z, rot: h.rot, cx: b[0], cz: b[1], hx: b[2], hz: b[3], y0: h.h + 0.9, y1: h.h + 2.5 }); });
    });
    return out;
  }
  function toBox(b, x, z){ var c = Math.cos(b.rot), sn = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return [dx * c - dz * sn - b.cx, dx * sn + dz * c - b.cz]; }
  function inWallBox(b, x, y, z){
    if (y < b.y0 || y > b.y1) return false;
    var L = toBox(b, x, z); if (Math.abs(L[0]) > b.hx || Math.abs(L[1]) > b.hz) return false;
    var s = b.s; // no torches in the openings of doorways and windows
    if (s && s.type === 'doorframe' && Math.abs(L[0]) < B.DOOR_W / 2 + 0.1 && y < s.y + B.DOOR_H + 0.2) return false;
    if (s && s.type === 'window' && Math.abs(L[0]) < 0.78 && y > s.y + 0.8 && y < s.y + 2.0) return false;
    return true;
  }
  function floorTop(px, pz, x, y, z){
    // returns the top height of a built floor / house floor under (x,z) if the point reached it
    var best = null, g = LZ.world.g;
    B.list.forEach(function(s){
      if (s.type !== 'floor' && s.type !== 'house') return;
      var half = s.type === 'floor' ? 1.5 : 3.1, top = s.y + (s.type === 'floor' ? 0.12 : 0.155);
      var c = Math.cos(s.rot), sn = Math.sin(s.rot), dx = x - s.x, dz = z - s.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      if (Math.abs(lx) <= half && Math.abs(lz) <= half && y <= top + 0.02 && y > top - 0.5) best = top;
    });
    g.houses.forEach(function(h){
      if (!h.W || Math.abs(h.x - x) > 6 || Math.abs(h.z - z) > 6) return;
      var top = h.h + 0.15, c = Math.cos(h.rot), sn = Math.sin(h.rot), dx = x - h.x, dz = z - h.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      if (Math.abs(lx) <= h.W / 2 - 0.1 && Math.abs(lz) <= h.D / 2 - 0.1 && y <= top + 0.02 && y > top - 0.5) best = top;
    });
    return best;
  }
  function boulderAt(x, y, z){
    var near = LZ.world.resNear(x, z, 4, []);
    for (var i = 0; i < near.length; i++){
      var r = near[i]; if (r.type !== 'boulder' || !r.alive) continue;
      var cy = r.y + 0.2 * r.s, rx = 1.05 * r.s, ry = 0.78 * r.s, dx = (x - r.x) / rx, dy = (y - cy) / ry, dz = (z - r.z) / rx;
      if (dx * dx + dy * dy + dz * dz <= 1){
        var nx = dx / rx, ny = dy / ry, nz = dz / rx, nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        return { r: r, ny: ny / nl };
      }
    }
    return null;
  }
  // is the space taken by the torch free of other objects (the support itself is ignored)?
  function torchFree(x, y, z, skip){
    var hit = false, rad = 0.12;
    var i0 = Math.floor((x - 2) / LZ.Col.cell), i1 = Math.floor((x + 2) / LZ.Col.cell), j0 = Math.floor((z - 2) / LZ.Col.cell), j1 = Math.floor((z + 2) / LZ.Col.cell);
    for (var i = i0; i <= i1 && !hit; i++) for (var j = j0; j <= j1 && !hit; j++){
      var arr = LZ.Col.grid[LZ.Col.key(i, j)]; if (!arr) continue;
      for (var n = 0; n < arr.length && !hit; n++){
        var c = arr[n]; if (skip && skip.indexOf(c) >= 0) continue;
        if (y + 1.3 < c.y0 || y + 0.1 > c.y1) continue;
        if (c.t === 'c'){ if (Math.hypot(x - c.x, z - c.z) < c.r + rad) hit = true; }
        else { var lx = (x - c.x) * c.cs + (z - c.z) * c.sn, lz = -(x - c.x) * c.sn + (z - c.z) * c.cs; if (Math.abs(lx) < c.hx + rad && Math.abs(lz) < c.hz + rad) hit = true; }
      }
    }
    return !hit;
  }
  B.torchSpot = function(type, cam){
    var g = LZ.world.g; cam.getWorldDirection(_tdir);
    var walls = type === 'torch_wall' ? wallBoxes(cam.position.x, cam.position.z) : null, px = cam.position.x, py = cam.position.y, pz = cam.position.z;
    for (var t = 0.4; t < 4.5; t += 0.04){
      var x = cam.position.x + _tdir.x * t, y = cam.position.y + _tdir.y * t, z = cam.position.z + _tdir.z * t;
      if (type === 'torch_wall'){
        for (var k = 0; k < walls.length; k++){
          var b = walls[k]; if (!inWallBox(b, x, y, z)) continue;
          var L0 = toBox(b, px, pz), L1 = toBox(b, x, z), nlx = 0, nlz = 0;
          // which face did the ray cross: the axis on which the previous point was outside
          if (Math.abs(L0[1]) > b.hz && (Math.abs(L1[0]) < b.hx - 0.05 || Math.abs(L0[0]) <= b.hx)) nlz = L0[1] > 0 ? 1 : -1; else nlx = L0[0] > 0 ? 1 : -1;
          var c = Math.cos(b.rot), sn = Math.sin(b.rot), wx = nlx * c + nlz * sn, wz = -nlx * sn + nlz * c;
          var fx = (nlx ? nlx * b.hx : L1[0]) + b.cx, fz = (nlz ? nlz * b.hz : L1[1]) + b.cz;
          var hx = b.x + fx * c + fz * sn, hz = b.z - fx * sn + fz * c;
          var by = U.clamp(y, b.y0, b.y1) - 1.4;
          var rot = Math.atan2(wx, wz), ox = hx + wx * 0.075, oz = hz + wz * 0.075;
          return { ok: true, x: ox, y: by, z: oz, rot: rot, surface: 'wall' };
        }
        if (y <= g.h(x, z)) return { ok: false, x: x, y: g.h(x, z), z: z, rot: 0, why: 'Настенный факел крепится только на стену' };
        continue;
      }
      // ground torch: built floor, boulder top, terrain
      var ft = floorTop(px, pz, x, y, z);
      if (ft !== null) return finishGround(x, ft, z, null, 'floor');
      var bo = boulderAt(x, y, z);
      if (bo){ if (bo.ny < 0.6) return { ok: false, x: x, y: y, z: z, rot: 0, why: 'Слишком крутой бок валуна' }; return finishGround(x, y - 0.03, z, bo.r.col ? [bo.r.col] : null, 'boulder'); }
      var gh = g.h(x, z);
      if (y <= gh) return finishGround(x, gh, z, null, 'ground');
    }
    return { ok: false, x: px + _tdir.x * 3, y: g.h(px + _tdir.x * 3, pz + _tdir.z * 3), z: pz + _tdir.z * 3, rot: 0, why: 'Наведите на землю, пол, стену или валун' };
    function finishGround(x, y, z, skip, surf){
      var r = { ok: true, x: x, y: y, z: z, rot: LZ.game.player.yaw, surface: surf };
      var w = g.water(x, z); if (w.level > y - 0.05){ r.ok = false; r.why = 'Нельзя ставить в воду'; return r; }
      if (surf === 'ground' && g.slope(x, z) > 0.7){ r.ok = false; r.why = 'Слишком крутой склон'; return r; }
      if (!torchFree(x, y, z, skip)){ r.ok = false; r.why = 'Мешает другой объект'; return r; }
      return r;
    }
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
    if (B.placing.type === 'torch_wall' || B.placing.type === 'torch_ground'){
      var ts = B.torchSpot(B.placing.type, cam);
      B.ghost.position.set(ts.x, ts.y, ts.z); B.ghost.rotation.y = ts.rot;
      B.valid = ts.ok; B.gx = ts.x; B.gz = ts.z; B.gy = ts.y; B.grot = ts.rot; B.why = ts.why;
      B.ghostMat.color.setHex(ts.ok ? 0x40ff60 : 0xff4030);
      return;
    }
    if (B.placing.type === 'ceiling'){
      var cs = B.ceilSpot(cam);
      var key = (cs.w || 3.1).toFixed(2) + 'x' + (cs.d || 3.1).toFixed(2);
      if (B.ghost.userData.key !== key){ B.ghost.geometry = B.ceilGeo(cs.w || 3.1, cs.d || 3.1); B.ghost.userData.key = key; }
      B.ghost.position.set(cs.x, cs.y, cs.z); B.ghost.rotation.y = cs.rot || 0; B.ghost.visible = cs.x !== undefined;
      B.valid = !!cs.ok; B.gx = cs.x; B.gz = cs.z; B.gy = cs.y; B.grot = cs.rot; B.why = cs.why; B.gw = cs.w; B.gd = cs.d;
      if (cs.ok && Math.hypot(cs.x - LZ.game.player.pos.x, cs.z - LZ.game.player.pos.z) > 9){ B.valid = false; B.why = 'Слишком далеко'; }
      B.ghostMat.color.setHex(B.valid ? 0x40ff60 : 0xff4030);
      return;
    }
    B.gy = null; B.why = null; var frameHit = null;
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
    // snap: floors / walls / doors
    var snap = def.snap;
    if (snap === 'wall' || snap === 'door'){
      B.list.forEach(function(s){
        if (!(s.type === 'wall' || s.type === 'doorframe' || s.type === 'window' || s.type === 'door')) return;
        [1, -1].forEach(function(sd){
          var ex = s.x + Math.cos(s.rot) * 3.05 * sd, ez = s.z - Math.sin(s.rot) * 3.05 * sd;
          if (Math.hypot(ex - gx, ez - gz) < 1.4){ gx = ex; gz = ez; gy = g.h(gx, gz); rot = s.rot; }
        });
        // door snaps into doorframe center
        if (snap === 'door' && s.type === 'doorframe' && Math.hypot(s.x - gx, s.z - gz) < 1.6){
          gx = s.x; gz = s.z; gy = s.y; rot = s.rot; frameHit = s;
        }
      });
    }
    // corner: aiming across the end of a built wall turns the new wall by 90 degrees and joins it at that end,
    // so rooms close neatly (and a ceiling then fits them exactly)
    var corner = false;
    if (snap === 'wall'){
      var want = p.yaw + B.rot, bestC = 2.0;
      B.list.forEach(function(s){
        if (!wallLike(s.type)) return;
        if (parallel(want, s.rot, Math.PI / 4)) return;
        [1, -1].forEach(function(sd){
          var ex = s.x + Math.cos(s.rot) * 1.55 * sd, ez = s.z - Math.sin(s.rot) * 1.55 * sd, dd = Math.hypot(ex - hit[0], ez - hit[1]);
          if (dd >= bestC) return;
          var nr = s.rot + Math.PI / 2, ux = Math.cos(nr), uz = -Math.sin(nr), k = ((hit[0] - ex) * ux + (hit[1] - ez) * uz) >= 0 ? 1 : -1;
          var cx = ex + ux * 1.55 * k, cz = ez + uz * 1.55 * k;
          var taken = B.list.some(function(o){ return wallLike(o.type) && Math.hypot(o.x - cx, o.z - cz) < 0.5; });
          if (taken) return;
          bestC = dd; gx = cx; gz = cz; gy = g.h(cx, cz); rot = nr; corner = true;
        });
      });
    }
    if (snap === 'floor'){
      B.list.forEach(function(s){
        if (s.type !== 'floor' && s.type !== 'ceiling') return;
        [[3,0],[-3,0],[0,3],[0,-3]].forEach(function(o){
          var ex = s.x + o[0], ez = s.z + o[1];
          if (Math.hypot(ex - gx, ez - gz) < 1.2){ gx = ex; gz = ez; gy = g.h(gx, gz); rot = s.rot; }
        });
      });
    }
    B.ghost.position.set(gx, gy, gz); B.ghost.rotation.y = rot;
    var ok = g.slope(gx, gz) < 0.7;
    var w = g.water(gx, gz); if (w.level > gy - 0.1) ok = false;
    var pr = def.placeR != null ? def.placeR : def.rad;
    if (Math.hypot(gx - p.pos.x, gz - p.pos.z) < pr + 0.35) ok = false;
    // precise placement collision — use placeR, not oversized rad
    if (ok && snap !== 'wall' && B.placing.type !== 'wall' && B.placing.type !== 'doorframe' && B.placing.type !== 'window'){
      var tp = { x: gx, z: gz }; if (LZ.Col.resolve(tp, pr, gy, 1.2)) ok = false;
    }
    if (ok && (snap === 'wall' || B.placing.type === 'wall' || B.placing.type === 'doorframe' || B.placing.type === 'window')){
      var c = Math.cos(rot), sn = Math.sin(rot);
      var reachK = corner ? 0.95 : 1.15;
      for (var k = -1; k <= 1; k++){ var tp2 = { x: gx + c * k * reachK, z: gz - sn * k * reachK }; if (LZ.Col.resolve(tp2, 0.2, gy, 1.5)) ok = false; }
    }
    var lim = (g.LIMIT || 575) - 15; if (gx * gx + gz * gz > lim * lim) ok = false;
    // a door goes only into a free doorway and takes its exact position and hinge line
    if (B.placing.type === 'door'){
      ok = !!frameHit && !B.doorIn(frameHit);
      B.why = !frameHit ? 'Наведите на дверной проём' : (ok ? null : 'В проёме уже есть дверь');
    }
    B.valid = ok; B.gx = gx; B.gz = gz; B.grot = rot;
    B.ghostMat.color.setHex(ok ? 0x40ff60 : 0xff4030);
  };
  B.place = function(){
    if (!B.placing) return false;
    if (!B.valid){ LZ.ui.notify(null, B.why || 'Здесь нельзя строить', 'warn'); return false; }
    var inv = LZ.game.inv, slot = inv.slots[B.placing.slot];
    if (!slot || slot.id !== B.placing.kit){ if (!inv.remove(B.placing.kit, 1)){ B.cancel(); return false; } }
    else { slot.n--; if (slot.n <= 0) inv.slots[B.placing.slot] = null; }
    var s = B.placing.type === 'ceiling' ? B.create('ceiling', B.gx, B.gz, B.grot, { cy: B.gy, cw: B.gw, cd: B.gd })
      : B.create(B.placing.type, B.gx, B.gz, B.grot, B.gy !== null && B.gy !== undefined ? { y: B.gy } : undefined);
    LZ.audio.sfx('build', s.x, s.y, s.z);
    if (LZ.game.mp && LZ.game.mpStructPlaced) LZ.game.mpStructPlaced(s); // multiplayer: announce the new structure to the world
    LZ.ui.notify(B.placing.kit, 'Построено: ' + B.DEFS[s.type].n);
    if (inv.count(B.placing.kit) === 0) B.cancel();
    else { var idx = inv.slots.findIndex(function(q){ return q && q.id === B.placing.kit; }); B.placing.slot = idx; }
    LZ.ui.refreshInv(); LZ.game.dirty = true;
    return true;
  };
  // per-frame: fires burn, flicker
  B.tick = function(dt, time){
    B.updateDoors(dt);
    for (var i = 0; i < B.list.length; i++){
      var s = B.list[i];
      if (s.type === 'campfire' || s.type === 'torch_ground' || s.type === 'torch_wall'){
        if (s.fuel > 0){
          s.fuel -= dt * (s.type === 'campfire' ? 1 : 0.35);
          var f = 0.85 + Math.sin(time * 17 + i) * 0.1 + Math.sin(time * 7.3) * 0.08;
          if (s.flame){ s.flame.visible = true; var sc = s.type === 'campfire' ? 1 : 0.55; s.flame.scale.set(f * sc, f * sc * (0.9 + Math.sin(time * 11) * 0.15), f * sc); s.flame.rotation.y += dt * 2; }
        } else { s.fuel = 0; if (s.flame) s.flame.visible = false; }
      }
    }
  };
})();
