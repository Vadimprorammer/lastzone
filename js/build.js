/* LAST ZONE - building: structure models, snap-grid construction, ghost preview, placement, fires and torches
   Alpha 3.0: modular pieces on a 3 m grid (floor, walls, doorway, window, ceiling, stairs, pillars) with snap points,
   exact footprints for furniture (flush to walls), doors and bars, palisade openings, floor and wall torches, prefab house. */
'use strict';
(function(){
  var T = THREE, U = LZ, G = LZ.geo;
  var B = LZ.Build = { list: [], placing: null, rot: 0, ghost: null, valid: false, why: '' };
  var GRID = 3, WALL_H = 3, FLOOR_T = 0.2, CEIL_T = 0.15, LEVEL = WALL_H + CEIL_T;
  B.GRID = GRID; B.LEVEL = LEVEL;
  // fp: real footprint half-sizes [hx, hz, height] used for placement (separate from the visual model)
  B.DEFS = {
    campfire:  { n: 'Костёр', kit: 'kit_campfire', rad: 0.7, mat: 'nature', fp: [0.62, 0.62, 0.6], light: 1 },
    shelter:   { n: 'Укрытие', kit: 'kit_shelter', rad: 1.4, mat: 'tree', sleep: 70, warm: 5, fp: [1.45, 1.2, 2.0], roof: [1.4, 1.1, 1.6] },
    tent:      { n: 'Палатка', kit: 'kit_tent', rad: 1.5, mat: 'nature', sleep: 100, warm: 9, fp: [1.25, 1.55, 1.4], roof: [1.2, 1.5, 1.2] },
    bed:       { n: 'Кровать', kit: 'kit_bed', rad: 1.1, mat: 'plank', sleep: 100, warm: 6, fp: [1.03, 0.58, 0.5], furn: 1 },
    wall:      { n: 'Частокол', kit: 'kit_wall', rad: 0.5, mat: 'plank', fp: [1.55, 0.23, 3.0], palisade: 1 },
    storage:   { n: 'Сундук', kit: 'kit_storage', rad: 0.7, mat: 'plank', fp: [0.62, 0.37, 0.75], inv: 20, furn: 1 },
    workbench: { n: 'Верстак', kit: 'kit_workbench', rad: 1.0, mat: 'plank', fp: [0.9, 0.45, 1.05], furn: 1 },
    crate_small: { n: 'Деревянный ящик', kit: 'kit_crate_small', mat: 'plank', fp: [0.45, 0.32, 0.6], inv: 10, furn: 1 },
    storage_big: { n: 'Большое хранилище', kit: 'kit_storage_big', mat: 'plank', fp: [0.82, 0.42, 1.5], inv: 40, furn: 1 },
    shelf:     { n: 'Деревянная полка', kit: 'kit_shelf', mat: 'plank', fp: [0.62, 0.21, 1.8], inv: 12, furn: 1 },
    table:     { n: 'Стол', kit: 'kit_table', mat: 'plank', fp: [0.72, 0.42, 0.8], furn: 1 },
    chair:     { n: 'Стул', kit: 'kit_chair', mat: 'plank', fp: [0.25, 0.25, 0.95], furn: 1 },
    workshop:  { n: 'Рабочий стол', kit: 'kit_workshop', mat: 'plank', fp: [1.0, 0.47, 1.1], furn: 1, station: 1 },
    torch_floor: { n: 'Напольный факел', kit: 'kit_torch_floor', mat: 'plank', fp: [0.12, 0.12, 1.5], light: 1, fuel: 900 },
    torch_wall:  { n: 'Настенный факел', kit: 'kit_torch_wall', mat: 'plank', fp: [0.1, 0.1, 0.6], light: 1, fuel: 900, onWall: 1 },
    house:     { n: 'Собственный дом', kit: 'kit_house', mat: 'plank', prefab: 1 },
    door:      { n: 'Деревянная дверь', kit: 'kit_door', mat: 'plank', intoDoorway: 1 },
    b_floor:   { n: 'Деревянный пол', kit: 'kit_b_floor', mat: 'plank', piece: 'floor' },
    b_wall:    { n: 'Деревянная стена', kit: 'kit_b_wall', mat: 'plank', piece: 'wall' },
    b_wall_r:  { n: 'Усиленная стена', kit: 'kit_b_wall_r', mat: 'plank', piece: 'wall', warmBonus: 1 },
    b_doorway: { n: 'Стена с дверным проёмом', kit: 'kit_b_doorway', mat: 'plank', piece: 'wall', opening: 'door' },
    b_window:  { n: 'Стена с оконным проёмом', kit: 'kit_b_window', mat: 'plank', piece: 'wall', opening: 'window' },
    b_ceiling: { n: 'Потолок', kit: 'kit_b_ceiling', mat: 'plank', piece: 'ceiling' },
    b_stairs:  { n: 'Деревянная лестница', kit: 'kit_b_stairs', mat: 'plank', piece: 'stairs' },
    b_pillar:  { n: 'Угловой столб', kit: 'kit_b_pillar', mat: 'plank', piece: 'pillar' }
  };
  B.isWallPiece = function(t){ var d = B.DEFS[t]; return !!(d && d.piece === 'wall'); };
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
    // ---- Alpha 3.0 furniture ----
    M.crate_small = G.merge([G.box(0.88, 0.55, 0.62, 0x8a6a40, [0, 0.28, 0]), G.box(0.9, 0.06, 0.64, 0x5a3a20, [0, 0.57, 0]), G.box(0.9, 0.08, 0.64, 0x5a3a20, [0, 0.12, 0])], 1);
    M.storage_big = G.merge([G.box(1.6, 1.4, 0.8, 0x6a4a2c, [0, 0.7, 0]), G.box(1.64, 0.08, 0.84, 0x4a3020, [0, 1.44, 0]), G.box(0.02, 1.2, 0.02, 0x2a2018, [0, 0.72, 0.41]), G.box(0.12, 0.12, 0.04, 0xa09060, [-0.12, 0.8, 0.42]), G.box(0.12, 0.12, 0.04, 0xa09060, [0.12, 0.8, 0.42]),
      G.box(1.62, 0.06, 0.82, 0x8a8a84, [0, 0.35, 0]), G.box(1.62, 0.06, 0.82, 0x8a8a84, [0, 1.05, 0])], 1);
    var sh = [G.box(0.06, 1.8, 0.4, 0x6a4a28, [-0.58, 0.9, 0]), G.box(0.06, 1.8, 0.4, 0x6a4a28, [0.58, 0.9, 0]), G.box(1.2, 1.8, 0.03, 0x5a3a20, [0, 0.9, -0.19])];
    for (i = 0; i < 4; i++) sh.push(G.box(1.12, 0.05, 0.38, 0x8a6a40, [0, 0.1 + i * 0.55, 0]));
    M.shelf = G.merge(sh, 1);
    M.table = G.merge([G.box(1.44, 0.08, 0.84, 0x8a6a40, [0, 0.76, 0]), G.box(0.08, 0.72, 0.08, 0x6a4a28, [-0.64, 0.36, -0.34]), G.box(0.08, 0.72, 0.08, 0x6a4a28, [0.64, 0.36, -0.34]), G.box(0.08, 0.72, 0.08, 0x6a4a28, [-0.64, 0.36, 0.34]), G.box(0.08, 0.72, 0.08, 0x6a4a28, [0.64, 0.36, 0.34])], 1);
    M.chair = G.merge([G.box(0.46, 0.05, 0.46, 0x8a6a40, [0, 0.45, 0]), G.box(0.46, 0.5, 0.05, 0x7a5a34, [0, 0.72, -0.21]), G.box(0.05, 0.45, 0.05, 0x6a4a28, [-0.2, 0.22, -0.2]), G.box(0.05, 0.45, 0.05, 0x6a4a28, [0.2, 0.22, -0.2]), G.box(0.05, 0.45, 0.05, 0x6a4a28, [-0.2, 0.22, 0.2]), G.box(0.05, 0.45, 0.05, 0x6a4a28, [0.2, 0.22, 0.2])], 1);
    M.workshop = G.merge([G.box(2.0, 0.1, 0.94, 0x9a7a4a, [0, 0.95, 0]), G.box(1.9, 0.6, 0.05, 0x6a4a28, [0, 1.3, -0.44]), G.box(0.1, 0.9, 0.1, 0x5a3a20, [-0.92, 0.45, -0.4]), G.box(0.1, 0.9, 0.1, 0x5a3a20, [0.92, 0.45, -0.4]), G.box(0.1, 0.9, 0.1, 0x5a3a20, [-0.92, 0.45, 0.4]), G.box(0.1, 0.9, 0.1, 0x5a3a20, [0.92, 0.45, 0.4]),
      G.box(1.8, 0.06, 0.8, 0x6a4a28, [0, 0.35, 0]), G.box(0.3, 0.2, 0.2, 0x5a5a5a, [0.7, 1.1, 0.1]), G.box(0.06, 0.25, 0.06, 0x3a3a3a, [-0.6, 1.4, -0.4]), G.box(0.25, 0.05, 0.05, 0x8a8a84, [-0.2, 1.2, -0.41]), G.box(0.04, 0.2, 0.04, 0x8a8a84, [0.2, 1.35, -0.41])], 1);
    M.torch_floor = G.merge([P(cyl(0.035, 0.05, 1.35, 5), 0x6a4626, [0, 0.67, 0]), P(cyl(0.07, 0.05, 0.18, 6), 0x3a2a1a, [0, 1.38, 0]), G.box(0.3, 0.04, 0.04, 0x5a3a20, [0, 0.05, 0], [0, 0.6, 0]), G.box(0.3, 0.04, 0.04, 0x5a3a20, [0, 0.05, 0], [0, -0.9, 0])], 1);
    M.torch_wall = G.merge([G.box(0.12, 0.2, 0.03, 0x3a3a36, [0, 0, -0.06]), G.box(0.04, 0.04, 0.12, 0x3a3a36, [0, 0, 0.0]), P(cyl(0.03, 0.04, 0.5, 5), 0x6a4626, [0, 0.12, 0.06], [0.35, 0, 0]), P(cyl(0.06, 0.045, 0.14, 6), 0x3a2a1a, [0, 0.37, 0.15], [0.35, 0, 0])], 1);
    M.torchFlame = G.merge([P(new T.ConeGeometry(0.09, 0.32, 5), 0xff8a20, [0, 0.16, 0]), P(new T.ConeGeometry(0.05, 0.2, 5), 0xffe070, [0.01, 0.12, 0.01])]);
    // palisade openings (same 3.1 m section)
    function pal(variant){
      var w = [];
      for (var k = 0; k < 7; k++){
        var x = -1.35 + k * 0.45, col = k % 2 ? 0x7a5a34 : 0x8a6a40, mid = k >= 2 && k <= 4;
        if (variant === 'door' && mid){ w.push(P(cyl(0.2, 0.2, 0.3, 6), col, [x, 2.45, 0])); w.push(P(new T.ConeGeometry(0.21, 0.4, 6), 0x8a6a40, [x, 2.8, 0])); continue; }
        if (variant === 'window' && mid){ w.push(P(cyl(0.2, 0.22, 1.0, 6), col, [x, 0.5, 0])); w.push(P(cyl(0.2, 0.2, 0.7, 6), col, [x, 2.25, 0])); w.push(P(new T.ConeGeometry(0.21, 0.4, 6), 0x8a6a40, [x, 2.8, 0])); continue; }
        w.push(P(cyl(0.2, 0.22, 2.6, 6), col, [x, 1.3, 0])); w.push(P(new T.ConeGeometry(0.21, 0.4, 6), 0x8a6a40, [x, 2.8, 0]));
      }
      if (variant === 'door'){ w.push(G.box(1.6, 0.16, 0.3, 0x5a4020, [0, 2.38, 0])); w.push(G.box(0.1, 2.3, 0.32, 0x5a4020, [-0.7, 1.15, 0])); w.push(G.box(0.1, 2.3, 0.32, 0x5a4020, [0.7, 1.15, 0])); w.push(G.box(0.6, 0.15, 0.12, 0x5a4020, [-1.1, 0.9, 0.22])); w.push(G.box(0.6, 0.15, 0.12, 0x5a4020, [1.1, 0.9, 0.22])); w.push(G.box(0.6, 0.15, 0.12, 0x5a4020, [-1.1, 1.9, 0.22])); w.push(G.box(0.6, 0.15, 0.12, 0x5a4020, [1.1, 1.9, 0.22])); }
      else if (variant === 'window'){ w.push(G.box(1.5, 0.12, 0.32, 0x5a4020, [0, 1.02, 0])); w.push(G.box(1.5, 0.12, 0.32, 0x5a4020, [0, 1.88, 0])); w.push(G.box(0.08, 0.8, 0.1, 0x5a4020, [0, 1.45, 0])); w.push(G.box(3.1, 0.15, 0.12, 0x5a4020, [0, 0.9, 0.22])); }
      else { w.push(G.box(3.1, 0.15, 0.12, 0x5a4020, [0, 0.9, 0.22])); w.push(G.box(3.1, 0.15, 0.12, 0x5a4020, [0, 1.9, 0.22])); }
      return G.merge(w, 1);
    }
    M.wall_door = pal('door'); M.wall_window = pal('window');
    // ---- modular pieces: 3 m grid, walls 2.8 m long between 0.3 m posts -> no gaps, no overlapping faces ----
    var WC = 0x8a6a44, WD = 0x6a4a2c;
    function wallBody(x0, x1, y0, y1, col){ var w = x1 - x0, h = y1 - y0, out = [G.box(w, h, 0.2, col, [(x0 + x1) / 2, (y0 + y1) / 2, 0])]; for (var yy = y0 + 0.5; yy < y1 - 0.1; yy += 0.5) out.push(G.box(w, 0.025, 0.205, WD, [(x0 + x1) / 2, yy, 0], null, 0)); return out; }
    M.b_floor = G.merge([G.box(3.0, FLOOR_T, 3.0, 0x8a6a40, [0, -FLOOR_T / 2, 0]), G.box(2.9, 1.25, 2.9, 0x5a5048, [0, -FLOOR_T - 0.625, 0])].concat([0, 1, 2, 3, 4].map(function(k){ return G.box(3.0, 0.004, 0.02, WD, [0, 0.002, -1.2 + k * 0.6], null, 0); })), 1);
    M.b_wall = G.merge(wallBody(-1.4, 1.4, 0, WALL_H, WC), 1);
    M.b_wall_r = G.merge(wallBody(-1.4, 1.4, 0, WALL_H, 0x7a5a3a).concat([G.box(2.8, 0.12, 0.23, 0x4a4a48, [0, 0.6, 0]), G.box(2.8, 0.12, 0.23, 0x4a4a48, [0, 2.4, 0]), G.box(0.12, 2.9, 0.23, 0x4a4a48, [0, 1.5, 0])]), 1);
    M.b_doorway = G.merge(wallBody(-1.4, -0.6, 0, WALL_H, WC).concat(wallBody(0.6, 1.4, 0, WALL_H, WC), wallBody(-0.6, 0.6, 2.2, WALL_H, WC), [G.box(0.06, 2.2, 0.24, WD, [-0.63, 1.1, 0]), G.box(0.06, 2.2, 0.24, WD, [0.63, 1.1, 0]), G.box(1.32, 0.06, 0.24, WD, [0, 2.23, 0])]), 1);
    M.b_window = G.merge(wallBody(-1.4, -0.6, 0, WALL_H, WC).concat(wallBody(0.6, 1.4, 0, WALL_H, WC), wallBody(-0.6, 0.6, 0, 1.0, WC), wallBody(-0.6, 0.6, 2.0, WALL_H, WC),
      [G.box(1.3, 0.06, 0.26, WD, [0, 1.0, 0]), G.box(1.3, 0.06, 0.24, WD, [0, 2.0, 0]), G.box(0.05, 1.0, 0.24, WD, [-0.62, 1.5, 0]), G.box(0.05, 1.0, 0.24, WD, [0.62, 1.5, 0]), G.box(0.03, 1.0, 0.03, WD, [0, 1.5, 0]), G.box(1.2, 0.03, 0.03, WD, [0, 1.5, 0])]), 1);
    M.b_ceiling = G.merge([G.box(3.0, CEIL_T, 3.0, 0x7a5a38, [0, CEIL_T / 2, 0]), G.box(0.12, 0.12, 3.0, WD, [-1.0, -0.06, 0]), G.box(0.12, 0.12, 3.0, WD, [1.0, -0.06, 0])], 1);
    var st = [G.box(0.08, 0.3, 3.0, WD, [-0.72, 0.15, 0]), G.box(0.08, 0.3, 3.0, WD, [0.72, 0.15, 0])];
    for (i = 0; i < 10; i++){ var sy = (i + 1) * LEVEL / 10; st.push(G.box(1.4, 0.08, 0.3, 0x9a7a4a, [0, sy - 0.04, -1.5 + 0.15 + i * 0.3])); st.push(G.box(0.08, sy, 0.08, WD, [-0.72, sy / 2, -1.5 + 0.15 + i * 0.3])); st.push(G.box(0.08, sy, 0.08, WD, [0.72, sy / 2, -1.5 + 0.15 + i * 0.3])); }
    M.b_stairs = G.merge(st, 1);
    M.b_pillar = G.merge([G.box(0.3, WALL_H, 0.3, 0x6a4a2c, [0, WALL_H / 2, 0])], 1);
    M.post = G.merge([G.box(0.3, WALL_H, 0.3, 0x5e422a, [0, WALL_H / 2, 0])], 1);
    M.house = B.houseGeo();
    for (var key in M) M[key]._shared = true;
    B.ghostMat = new T.MeshBasicMaterial({ color: 0x40ff60, transparent: true, opacity: 0.42, depthWrite: false, fog: false });
    B.postMesh = null;
  };
  // ---------- prefab house: 4 x 3 cells (12 x 9 m), empty inside ----------
  // layout in lattice cells; the front (+z) middle-left edge carries a doorway with a door, side walls get windows
  B.houseLayout = function(){
    var L = [], i, j, NX = 4, NZ = 3;
    for (i = 0; i < NX; i++) for (j = 0; j < NZ; j++){ L.push(['b_floor', i, j, 0]); L.push(['b_ceiling', i, j, 1]); }
    for (i = 0; i < NX; i++){ L.push(['b_wall', i, -0.5, 0, 'h']); L.push([i === 1 ? 'b_doorway' : (i === 3 ? 'b_window' : 'b_wall'), i, NZ - 0.5, 0, 'h']); }
    for (j = 0; j < NZ; j++){ L.push([j === 1 ? 'b_window' : 'b_wall', -0.5, j, 0, 'v']); L.push([j === 1 ? 'b_window' : 'b_wall', NX - 0.5, j, 0, 'v']); }
    return L;
  };
  B.houseGeo = function(){
    var parts = [], L = B.houseLayout();
    L.forEach(function(e){
      var g = B.models[e[0]], x = e[1] * GRID - 4.5, z = e[2] * GRID - 3, y = e[0] === 'b_ceiling' ? WALL_H : 0, ry = e[4] === 'v' ? Math.PI / 2 : 0;
      var c = g.clone(); c.applyMatrix4(new T.Matrix4().makeRotationY(ry)); c.applyMatrix4(new T.Matrix4().makeTranslation(x, y, z)); parts.push(c);
    });
    return G.merge(parts);
  };
  // ---------- colliders, platforms, roofs ----------
  function piece(s){ return B.DEFS[s.type].piece; }
  B.colliders = function(s){
    var cols = [], y = s.y, W = LZ.world, d = B.DEFS[s.type];
    function box(lx, lz, hx, hz, y0, y1, wall){ var c = W.obbWorld(s.x, s.z, s.rot, lx, lz, hx, hz, y0, y1); if (wall) c.wall = true; c.piece = !!d.piece; cols.push(c); return c; }
    if (s.type === 'campfire') cols.push(LZ.Col.add({ t: 'c', x: s.x, z: s.z, r: 0.55, y0: y - 1, y1: y + 0.6 }));
    if (s.type === 'shelter'){ [[-1.3, 0.9], [1.3, 0.9]].forEach(function(p){ box(p[0], p[1], 0.1, 0.1, y - 1, y + 2); }); }
    if (s.type === 'tent') box(0, 0, 1.15, 1.5, y - 1, y + 1.4);
    if (s.type === 'wall'){
      if (s.variant === 'door'){ box(-1.125, 0, 0.43, 0.25, y - 1, y + 3, true); box(1.125, 0, 0.43, 0.25, y - 1, y + 3, true); box(0, 0, 0.7, 0.25, y + 2.3, y + 3, true); }
      else { var wc = box(0, 0, 1.55, 0.25, y - 1, y + 3, true); if (s.variant === 'window') wc.window = true; }
    }
    if (d.furn || s.type === 'torch_floor'){ var f = d.fp; box(0, 0, f[0], f[1], y - 0.3, y + f[2]); }
    if (d.piece === 'wall'){
      if (d.opening === 'door'){ box(-1.025, 0, 0.475, 0.1, y - 0.3, y + WALL_H, true); box(1.025, 0, 0.475, 0.1, y - 0.3, y + WALL_H, true); box(0, 0, 0.6, 0.1, y + 2.2, y + WALL_H, true); }
      else { var c2 = box(0, 0, 1.5, 0.1, y - 0.3, y + WALL_H, true); if (d.opening === 'window') c2.window = true; }
    }
    if (d.piece === 'floor') box(0, 0, 1.5, 1.5, y - 1.6, y - 0.15);
    if (d.piece === 'pillar') { var pc = LZ.Col.add({ t: 'c', x: s.x, z: s.z, r: 0.16, y0: y - 0.3, y1: y + WALL_H }); pc.piece = true; cols.push(pc); }
    return cols;
  };
  function addExtras(s){
    var d = B.DEFS[s.type], W = LZ.world;
    if (d.piece === 'floor') s.plat = LZ.Plat.add({ x: s.x, z: s.z, hx: 1.5, hz: 1.5, rot: s.rot, top: s.y });
    if (d.piece === 'ceiling'){ s.plat = LZ.Plat.add({ x: s.x, z: s.z, hx: 1.5, hz: 1.5, rot: s.rot, top: s.y + CEIL_T }); s.roof = W.addRoof({ x: s.x, z: s.z, hx: 1.5, hz: 1.5, rot: s.rot, y: s.y }); }
    if (d.piece === 'stairs') s.plat = LZ.Plat.add({ x: s.x, z: s.z, hx: 0.7, hz: 1.5, rot: s.rot, ramp: [s.y, s.y + LEVEL] });
    if (d.roof) s.roof = W.addRoof({ x: s.x, z: s.z, hx: d.roof[0], hz: d.roof[1], rot: s.rot, y: s.y + d.roof[2] });
  }
  // ---------- create / remove ----------
  B.create = function(type, x, z, rot, data){
    var g = LZ.world.g, def = B.DEFS[type];
    var y = data && data.y !== undefined ? data.y : g.h(x, z);
    var model = type === 'wall' && data && data.variant ? B.models['wall_' + data.variant] : B.models[type];
    var mesh = new T.Mesh(model, LZ.world.mats[def.mat]);
    mesh.position.set(x, y, z); mesh.rotation.y = rot; mesh.updateMatrix(); mesh.matrixAutoUpdate = false; LZ.world.scene.add(mesh);
    var s = { type: type, x: x, y: y, z: z, rot: rot, mesh: mesh };
    if (data){ ['grp', 'gx', 'gz', 'grot', 'gbase', 'slot', 'variant', 'fromHand'].forEach(function(k){ if (data[k] !== undefined) s[k] = data[k]; }); }
    s.cols = B.colliders(s);
    addExtras(s);
    if (type === 'campfire'){
      s.fuel = data && data.fuel !== undefined ? data.fuel : 240;
      s.flame = new T.Mesh(B.models.flame, LZ.makeMat({ emis: 1 })); s.flame.position.set(x, y, z); LZ.world.scene.add(s.flame);
    }
    if (def.light && type !== 'campfire'){
      s.fuel = data && data.fuel !== undefined ? data.fuel : def.fuel;
      if (!B.flameMat) B.flameMat = LZ.makeMat({ emis: 1 });
      s.flame = new T.Mesh(B.models.torchFlame, B.flameMat);
      var fo = B.flameOffset(s); s.flame.position.set(fo[0], fo[1], fo[2]); LZ.world.scene.add(s.flame);
    }
    if (def.inv){ s.inv = new LZ.Inv(def.inv); if (data && data.inv) s.inv.load(data.inv); }
    if (data && data.door && (def.opening === 'door' || s.variant === 'door')) B.attachDoor(s, data.door);
    B.list.push(s);
    if (def.piece === 'wall' || def.piece === 'pillar') B.postsDirty = true;
    return s;
  };
  B.flameOffset = function(s){
    if (s.type === 'torch_wall'){ var c = Math.cos(s.rot), sn = Math.sin(s.rot), lz = 0.16; return [s.x + lz * sn, s.y + 0.44, s.z + lz * c]; }
    return [s.x, s.y + 1.47, s.z];
  };
  B.remove = function(s){
    LZ.world.scene.remove(s.mesh); if (s.flame) LZ.world.scene.remove(s.flame);
    s.cols.forEach(function(c){ LZ.Col.remove(c); });
    if (s.plat) LZ.Plat.remove(s.plat); if (s.roof) LZ.world.removeRoof(s.roof);
    if (s.doorEnt){ LZ.Doors.remove(s.doorEnt); s.doorEnt = null; }
    var i = B.list.indexOf(s); if (i >= 0) B.list.splice(i, 1);
    var d = B.DEFS[s.type];
    if (d.piece === 'wall' || d.piece === 'pillar' || d.palisade){
      B.postsDirty = true;
      // wall torches mounted on this wall fall off into the inventory
      B.list.filter(function(t){ return t.type === 'torch_wall' && t.mount === s; }).forEach(function(t){ B.remove(t); if (LZ.game && LZ.game.inv) LZ.game.inv.add('kit_torch_wall', 1); });
    }
  };
  // a door inside a doorway (built doorway piece or palisade gate)
  B.attachDoor = function(s, st){
    if (s.doorEnt) return s.doorEnt;
    var pal = s.type === 'wall', w = pal ? 1.3 : 1.196, h = pal ? 2.25 : 2.19, c = Math.cos(s.rot), sn = Math.sin(s.rot), lx = -w / 2;
    s.door = st && st.bar ? st : { bar: 0 };
    s.doorEnt = LZ.Doors.add({ key: null, kind: pal ? 'palisade' : 'built', x: s.x + lx * c, z: s.z - lx * sn, y: s.y + (pal ? 0.02 : 0.005), rot: s.rot, w: w, h: h, barZ: pal ? 0.27 : 0.16, owner: s, state: st });
    return s.doorEnt;
  };
  B.serialize = function(){
    return B.list.map(function(s){
      var o = { type: s.type, x: +s.x.toFixed(3), z: +s.z.toFixed(3), y: +s.y.toFixed(3), rot: +s.rot.toFixed(4), fuel: s.fuel, inv: s.inv ? s.inv.slots : undefined };
      ['grp', 'gx', 'gz', 'grot', 'gbase', 'slot', 'variant', 'fromHand'].forEach(function(k){ if (s[k] !== undefined) o[k] = typeof s[k] === 'number' ? +s[k].toFixed(4) : s[k]; });
      if (s.doorEnt) o.door = LZ.Doors.state(s.doorEnt) || { bar: 0 };
      if (s.mount) o.mountIdx = B.list.indexOf(s.mount);
      return o;
    });
  };
  B.load = function(arr){
    while (B.list.length) B.remove(B.list[0]);
    var made = [];
    (arr || []).forEach(function(d){ made.push(B.DEFS[d.type] ? B.create(d.type, d.x, d.z, d.rot, d) : null); });
    (arr || []).forEach(function(d, i){ if (made[i] && d.mountIdx !== undefined && d.mountIdx >= 0) made[i].mount = made[d.mountIdx] || null; });
    B.refreshPosts();
  };
  B.nearest = function(x, z, type, maxD, needLit){
    var best = null, bd = maxD, types = type ? (type.indexOf(',') >= 0 ? type.split(',') : [type]) : null;
    B.list.forEach(function(s){ if (types && types.indexOf(s.type) < 0) return; if (needLit && !(s.fuel > 0)) return; var d = Math.hypot(s.x - x, s.z - z); if (d < bd){ bd = d; best = s; } });
    return best;
  };
  // lit light sources (campfires, placed torches)
  B.lights = function(){ return B.list.filter(function(s){ return B.DEFS[s.type].light && s.fuel > 0; }); };
  // ---------- automatic corner posts: one post on every wall end, shared by neighbours ----------
  B.refreshPosts = function(){
    B.postsDirty = false;
    var pts = {}, list = [];
    B.list.forEach(function(s){
      var d = B.DEFS[s.type];
      if (d.piece === 'wall'){ var c = Math.cos(s.rot), sn = Math.sin(s.rot); [-1.5, 1.5].forEach(function(e){ var x = s.x + e * c, z = s.z - e * sn, k = Math.round(x * 10) + ',' + Math.round(z * 10) + ',' + Math.round(s.y * 10); if (!pts[k]){ pts[k] = 1; list.push([x, s.y, z, s.rot]); } }); }
    });
    if (B.postMesh){ LZ.world.scene.remove(B.postMesh); B.postMesh.dispose(); B.postMesh = null; }
    if (!list.length) return;
    var im = new T.InstancedMesh(B.models.post, LZ.world.mats.plank, list.length), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1), p = new T.Vector3();
    list.forEach(function(e, i){ q.setFromAxisAngle(up, e[3]); p.set(e[0], e[1], e[2]); m.compose(p, q, one); im.setMatrixAt(i, m); });
    im.frustumCulled = false; LZ.world.scene.add(im); B.postMesh = im;
  };
  // ---------- placement ----------
  B.start = function(slotIdx, opts){
    var slot = LZ.game.inv.slots[slotIdx]; if (!slot || !LZ.ITEMS[slot.id].build) return;
    var type = LZ.ITEMS[slot.id].build;
    B.cancel();
    B.placing = { type: type, slot: slotIdx, kit: slot.id, fromHand: opts && opts.fromHand, fuel: opts && opts.fuel };
    var geo = type === 'door' ? B.doorGhostGeo() : B.models[type];
    B.ghost = new T.Mesh(geo, B.ghostMat); B.ghost.renderOrder = 5; LZ.world.scene.add(B.ghost);
    LZ.ui.buildMode(true, B.DEFS[type].n);
  };
  B.doorGhostGeo = function(){ if (!B._dg){ B._dg = G.merge([G.box(1.2, 2.18, 0.08, 0x6a4a2c, [0, 1.09, 0])]); B._dg._shared = true; } return B._dg; };
  B.cancel = function(){
    if (B.ghost) LZ.world.scene.remove(B.ghost);
    B.ghost = null; B.placing = null; B.snapInfo = '';
    if (LZ.ui) LZ.ui.buildMode(false);
  };
  B.rotate = function(){ var t = B.placing && B.DEFS[B.placing.type]; B.rot += (t && (t.piece || t.prefab)) ? Math.PI / 2 : Math.PI / 12; };
  var _dir = new T.Vector3();
  function aimHit(cam, maxT){
    var W = LZ.world; cam.getWorldDirection(_dir);
    for (var t = 0.6; t < maxT; t += 0.1){
      var x = cam.position.x + _dir.x * t, y = cam.position.y + _dir.y * t, z = cam.position.z + _dir.z * t;
      var gy = W.groundAt(x, z, y + 0.05); if (y <= gy) return { x: x, y: gy, z: z, t: t };
    }
    return null;
  }
  B.aimHit = aimHit;
  function toLocal(gx, gz, grot, x, z){ var dx = x - gx, dz = z - gz, c = Math.cos(grot), s = Math.sin(grot); return [dx * c - dz * s, dx * s + dz * c]; }
  function toWorld(gx, gz, grot, lx, lz){ var c = Math.cos(grot), s = Math.sin(grot); return [gx + lx * c + lz * s, gz - lx * s + lz * c]; }
  B.toWorld = toWorld;
  // nearest building piece (anchor of a snap grid)
  function anchorNear(x, z, y, r){
    var best = null, bd = r;
    B.list.forEach(function(s){ if (!B.DEFS[s.type].piece || s.grp === undefined) return; var d = Math.hypot(s.x - x, s.z - z) + Math.abs(s.y - y) * 0.3; if (d < bd){ bd = d; best = s; } });
    return best;
  }
  function slotTaken(grp, slot){ return B.list.some(function(s){ return s.grp === grp && s.slot === slot; }); }
  function groundRange(cx, cz, rot, hx, hz){
    var g = LZ.world.g, lo = 1e9, hi = -1e9;
    [[0, 0], [-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz], [0, hz], [0, -hz], [hx, 0], [-hx, 0]].forEach(function(p){ var w = toWorld(cx, cz, rot, p[0], p[1]), h = g.h(w[0], w[1]); lo = Math.min(lo, h); hi = Math.max(hi, h); });
    return [lo, hi];
  }
  function waterAt(x, z, y){ var w = LZ.world.g.water(x, z); return w.level > -900 && w.level > y - 0.1; }
  // snap a modular piece; returns {x, y, z, rot, grp, gx, gz, grot, gbase, slot, ok, why}
  B.snapPiece = function(type, aim, cam, playerY){
    var d = B.DEFS[type], kind = d.piece, p = LZ.game.player;
    var an = anchorNear(aim.x, aim.z, aim.y, 7.5);
    var r = { ok: true, why: '', snapped: !!an };
    if (an){ r.grp = an.grp; r.gx = an.gx; r.gz = an.gz; r.grot = an.grot; r.gbase = an.gbase; }
    else {
      // first piece of a new building: the grid starts here, aligned to the view
      var rot0 = Math.round((p.yaw + B.rot) / (Math.PI / 12)) * (Math.PI / 12);
      r.grot = rot0; r.gx = aim.x; r.gz = aim.z;
      var gr = groundRange(aim.x, aim.z, rot0, 1.5, 1.5);
      r.gbase = kind === 'floor' ? gr[1] + 0.03 : gr[0];
      r.grp = 'g' + Math.round(aim.x * 10) + '_' + Math.round(aim.z * 10) + '_' + (Date.now() % 100000);
      if (kind !== 'floor'){
        // a free-standing wall: put the grid so the wall lies on a cell edge
        var off = toWorld(0, 0, rot0, 0, -1.5); r.gx = aim.x + off[0]; r.gz = aim.z + off[1];
      }
    }
    var L = toLocal(r.gx, r.gz, r.grot, aim.x, aim.z), u = L[0] / GRID, v = L[1] / GRID;
    var lvl = Math.max(0, Math.round((aim.y - r.gbase) / LEVEL));
    var lx, lz, rot = r.grot, y;
    if (kind === 'floor' || kind === 'stairs'){
      lx = Math.round(u) * GRID; lz = Math.round(v) * GRID; y = r.gbase + lvl * LEVEL;
      if (kind === 'stairs') rot = r.grot + Math.round(B.rot / (Math.PI / 2)) * Math.PI / 2;
      r.slot = (kind === 'floor' ? 'F' : 'S') + lvl + ':' + Math.round(u) + ',' + Math.round(v);
    } else if (kind === 'ceiling'){
      // aim at the plane under the roof of the current storey
      var pl = Math.max(0, Math.round((playerY - r.gbase) / LEVEL)), planeY = r.gbase + pl * LEVEL + WALL_H;
      cam.getWorldDirection(_dir);
      var cx = aim.x, cz = aim.z, cl = lvl + 1;
      if (_dir.y > 0.05){ var tt = (planeY - cam.position.y) / _dir.y; if (tt > 0 && tt < 9){ cx = cam.position.x + _dir.x * tt; cz = cam.position.z + _dir.z * tt; cl = pl + 1; } }
      var L2 = toLocal(r.gx, r.gz, r.grot, cx, cz); u = L2[0] / GRID; v = L2[1] / GRID;
      lx = Math.round(u) * GRID; lz = Math.round(v) * GRID; y = r.gbase + cl * LEVEL - CEIL_T; lvl = cl;
      r.slot = 'C' + cl + ':' + Math.round(u) + ',' + Math.round(v);
    } else if (kind === 'pillar'){
      lx = (Math.floor(u) + 0.5) * GRID; lz = (Math.floor(v) + 0.5) * GRID; y = r.gbase + lvl * LEVEL;
      r.slot = 'P' + lvl + ':' + lx + ',' + lz;
    } else { // wall: nearest cell edge
      var fu = u - Math.floor(u), fv = v - Math.floor(v), du = Math.abs(fu - 0.5), dv = Math.abs(fv - 0.5);
      if (!an){ lx = 0; lz = 1.5; rot = r.grot; }
      else if (du < dv){ lx = (Math.floor(u) + 0.5) * GRID; lz = Math.round(v) * GRID; rot = r.grot + Math.PI / 2; }
      else { lx = Math.round(u) * GRID; lz = (Math.floor(v) + 0.5) * GRID; rot = r.grot; }
      y = r.gbase + lvl * LEVEL;
      r.slot = 'W' + lvl + ':' + Math.round(lx * 10) + ',' + Math.round(lz * 10);
      if (Math.abs(Math.round(B.rot / Math.PI)) % 2 === 1) rot += Math.PI;
    }
    var w = toWorld(r.gx, r.gz, r.grot, lx, lz); r.x = w[0]; r.z = w[1]; r.y = y; r.rot = rot; r.lvl = lvl;
    // ---- validity ----
    var g = LZ.world.g;
    if (slotTaken(r.grp, r.slot)){ r.ok = false; r.why = 'Место уже занято'; return r; }
    if (waterAt(r.x, r.z, y)){ r.ok = false; r.why = 'Нельзя строить в воде'; return r; }
    var hx = 1.5, hz = 1.5, h0 = y + 0.05, h1 = y + 2.0, skipPieces = function(c){ return c.piece; };
    if (kind === 'wall'){ hx = 1.4; hz = 0.1; h1 = y + WALL_H; }
    if (kind === 'pillar'){ hx = 0.15; hz = 0.15; h1 = y + WALL_H; }
    if (kind === 'stairs'){ hx = 0.7; }
    if (kind === 'ceiling'){ h0 = y; h1 = y + CEIL_T; }
    var gr2 = groundRange(r.x, r.z, rot, hx, hz);
    if (lvl === 0 || kind === 'floor'){
      if (kind === 'floor' && lvl === 0){
        if (gr2[1] > y + 0.12){ r.ok = false; r.why = 'Пол уходит в землю: поднимите основание или выберите место ровнее'; return r; }
        if (gr2[0] < y - 1.4){ r.ok = false; r.why = 'Слишком крутой склон под полом'; return r; }
      } else if (kind !== 'ceiling' && lvl === 0 && !an){
        if (gr2[1] - gr2[0] > 0.9){ r.ok = false; r.why = 'Слишком крутой склон'; return r; }
      }
    }
    if (lvl > 0 && kind !== 'ceiling'){
      var sup = B.list.some(function(s){ return s.grp === r.grp && (s.slot === 'C' + lvl + ':' + Math.round(u) + ',' + Math.round(v) || (B.DEFS[s.type].piece === 'ceiling' && Math.abs(s.y + CEIL_T - y) < 0.05 && Math.hypot(s.x - r.x, s.z - r.z) < 2.2)); });
      if (!sup){ r.ok = false; r.why = 'Нет опоры: сначала положите потолок под этим местом'; return r; }
    }
    if (kind === 'ceiling'){
      var sup2 = B.list.some(function(s){ var dd = B.DEFS[s.type]; return s.grp === r.grp && ((dd.piece === 'wall' || dd.piece === 'pillar') && Math.abs(s.y + WALL_H - y) < 0.05 && Math.hypot(s.x - r.x, s.z - r.z) < 2.3 || (dd.piece === 'ceiling' && Math.abs(s.y - y) < 0.05 && Math.hypot(s.x - r.x, s.z - r.z) < 3.2)); });
      if (!sup2){ r.ok = false; r.why = 'Потолок должен опираться на стены или соседний потолок'; return r; }
    }
    if (lvl === 0 && (kind === 'wall' || kind === 'pillar' || kind === 'stairs') && gr2[0] < y - 0.3){
      var fl = B.list.some(function(s){ return s.grp === r.grp && B.DEFS[s.type].piece === 'floor' && Math.abs(s.y - y) < 0.05 && Math.hypot(s.x - r.x, s.z - r.z) < 2.2; });
      if (!fl){ r.ok = false; r.why = 'Нет опоры: стена повисла бы в воздухе. Положите пол'; return r; }
    }
    if (kind !== 'ceiling'){
      var hit = LZ.Col.overlapBox(r.x, r.z, hx, hz, rot, h0, h1, skipPieces, 0.02);
      if (hit){ r.ok = false; r.why = 'Мешает препятствие'; return r; }
      if (kind === 'wall' || kind === 'pillar' || kind === 'stairs'){
        var pp = { x: p.pos.x, z: p.pos.z }, L3 = toLocal(r.x, r.z, rot, pp.x, pp.z);
        if (Math.abs(L3[0]) < hx + 0.36 && Math.abs(L3[1]) < hz + 0.36 && Math.abs(p.pos.y - y) < 2){ r.ok = false; r.why = 'Слишком близко к вам'; return r; }
      }
    }
    return r;
  };
  // furniture / campfire / tents: exact footprint, flush to walls
  B.snapFurniture = function(type, aim){
    var d = B.DEFS[type], p = LZ.game.player, f = d.fp || [d.rad, d.rad, 1.5], r = { ok: true, why: '' };
    var rot = p.yaw + B.rot, x = aim.x, z = aim.z, y = aim.y;
    if (d.furn){
      var wl = LZ.Col.nearestWall(x, z, y + 0.6, Math.max(f[0], f[1]) + 0.7);
      if (wl && Math.abs((wl.c.y0 + 0.3) - y) < 3.5){
        var base = Math.atan2(wl.nx, wl.nz), rr = base + B.rot, ext = Math.abs(f[0] * Math.sin(B.rot)) + Math.abs(f[1] * Math.cos(B.rot));
        var along = (x - wl.x) * -wl.nz + (z - wl.z) * wl.nx;
        x = wl.x + wl.nx * (ext + 0.02) + -wl.nz * along; z = wl.z + wl.nz * (ext + 0.02) + wl.nx * along; rot = rr; r.flush = true;
        y = LZ.world.groundAt(x, z, y + 0.3);
      }
    }
    r.x = x; r.z = z; r.y = y; r.rot = rot;
    var g = LZ.world.g;
    var onPlat = y > g.h(x, z) + 0.02;
    if (!onPlat && g.slope(x, z) > 0.65){ r.ok = false; r.why = 'Слишком крутой склон'; return r; }
    if (waterAt(x, z, y)){ r.ok = false; r.why = 'Нельзя ставить в воду'; return r; }
    // every corner must stand on ground or on a floor (no hanging over edges)
    var cs = Math.cos(rot), sn = Math.sin(rot), bad = false;
    [[-f[0], -f[1]], [f[0], -f[1]], [-f[0], f[1]], [f[0], f[1]]].forEach(function(q){ var wx = x + q[0] * cs + q[1] * sn, wz = z - q[0] * sn + q[1] * cs, gy = LZ.world.groundAt(wx, wz, y + 0.3); if (Math.abs(gy - y) > (onPlat ? 0.06 : 0.45)) bad = true; });
    if (bad){ r.ok = false; r.why = onPlat ? 'Предмет свисает с края пола' : 'Неровная поверхность'; return r; }
    var hit = LZ.Col.overlapBox(x, z, f[0], f[1], rot, y + 0.04, y + f[2], function(c){ return c.floor || (c.piece && c.y1 < y + 0.05); }, 0.02);
    if (hit){ r.ok = false; r.why = hit.wall ? 'Упирается в стену' : 'Место занято другим объектом'; return r; }
    var L = toLocal(x, z, rot, p.pos.x, p.pos.z);
    if (Math.abs(L[0]) < f[0] + 0.33 && Math.abs(L[1]) < f[1] + 0.33 && Math.abs(p.pos.y - y) < 1.5){ r.ok = false; r.why = 'Слишком близко к вам'; return r; }
    if (x * x + z * z > 560 * 560){ r.ok = false; r.why = 'Слишком далеко от острова'; }
    return r;
  };
  // wall torch: aim at a real wall surface
  B.snapWallTorch = function(cam){
    cam.getWorldDirection(_dir);
    for (var t = 0.5; t < 2.8; t += 0.06){
      var x = cam.position.x + _dir.x * t, y = cam.position.y + _dir.y * t, z = cam.position.z + _dir.z * t;
      var wl = LZ.Col.nearestWall(x, z, y, 0.05);
      if (wl && !wl.c.window){
        var ty = U.clamp(y - 0.25, wl.c.y0 + 1.25, Math.min(wl.c.y1 - 0.7, wl.c.y0 + 2.4));
        if (wl.c.y1 - wl.c.y0 < 1.6) return { ok: false, why: 'Стена слишком низкая для факела' };
        var px = wl.x + wl.nx * 0.07, pz = wl.z + wl.nz * 0.07;
        var mount = null; B.list.forEach(function(s){ if (s.cols.indexOf(wl.c) >= 0) mount = s; });
        var clash = B.list.some(function(s){ return s.type === 'torch_wall' && Math.hypot(s.x - px, s.z - pz) < 0.5 && Math.abs(s.y - ty) < 0.8; });
        if (clash) return { ok: false, why: 'Здесь уже висит факел', x: px, y: ty, z: pz, rot: Math.atan2(wl.nx, wl.nz) };
        return { ok: true, x: px, y: ty, z: pz, rot: Math.atan2(wl.nx, wl.nz), mount: mount };
      }
    }
    return { ok: false, why: 'Наведите прицел на стену (до 2,5 м)' };
  };
  // door: snap into the nearest empty doorway
  B.snapDoor = function(aim){
    var best = null, bd = 4;
    B.list.forEach(function(s){
      var dd = B.DEFS[s.type]; if (s.doorEnt) return;
      if (!(dd.opening === 'door' || (s.type === 'wall' && s.variant === 'door'))) return;
      var dist = Math.hypot(s.x - aim.x, s.z - aim.z); if (dist < bd){ bd = dist; best = s; }
    });
    if (!best) return { ok: false, why: 'Наведите на пустой дверной проём' };
    return { ok: true, x: best.x, y: best.y, z: best.z, rot: best.rot, target: best };
  };
  B.snapHouse = function(aim){
    var p = LZ.game.player, rot = p.yaw + B.rot;
    var gr = groundRange(aim.x, aim.z, rot, 6, 4.5), y = gr[1] + 0.03, r = { x: aim.x, z: aim.z, y: y, rot: rot, ok: true, why: '' };
    if (gr[0] < y - 1.4){ r.ok = false; r.why = 'Слишком крутой склон для дома'; return r; }
    if (waterAt(aim.x, aim.z, y)){ r.ok = false; r.why = 'Нельзя строить в воде'; return r; }
    var hit = LZ.Col.overlapBox(aim.x, aim.z, 6.15, 4.65, rot, y - 0.1, y + 3.2, null, 0.02);
    if (hit){ r.ok = false; r.why = 'Мешают деревья или постройки'; return r; }
    var L = toLocal(aim.x, aim.z, rot, p.pos.x, p.pos.z);
    if (Math.abs(L[0]) < 6.6 && Math.abs(L[1]) < 5.1){ r.ok = false; r.why = 'Отойдите: дом встанет прямо на вас'; return r; }
    return r;
  };
  B.update = function(cam){
    if (!B.placing) return;
    var type = B.placing.type, d = B.DEFS[type], p = LZ.game.player;
    var reach = d.prefab ? 16 : (d.piece ? 9 : 7);
    var aim = aimHit(cam, reach);
    if (!aim){ cam.getWorldDirection(_dir); var ax = cam.position.x + _dir.x * 4, az = cam.position.z + _dir.z * 4; aim = { x: ax, z: az, y: LZ.world.groundAt(ax, az, p.pos.y + 0.3) }; }
    if (d.prefab){ var hx = p.pos.x - Math.sin(p.yaw) * 10, hz = p.pos.z - Math.cos(p.yaw) * 10; aim = { x: hx, z: hz, y: LZ.world.groundAt(hx, hz, p.pos.y + 0.3) }; }
    var r;
    if (d.piece) r = B.snapPiece(type, aim, cam, p.pos.y);
    else if (d.onWall) r = B.snapWallTorch(cam);
    else if (d.intoDoorway) r = B.snapDoor(aim);
    else if (d.prefab) r = B.snapHouse(aim);
    else if (type === 'wall') r = B.snapPalisade(aim);
    else r = B.snapFurniture(type, aim);
    B.cur = r; B.valid = !!r.ok; B.why = r.why || '';
    if (r.x !== undefined){ B.ghost.visible = true; B.ghost.position.set(r.x, r.y, r.z); B.ghost.rotation.y = r.rot; }
    else B.ghost.visible = false;
    B.ghostMat.color.setHex(r.ok ? 0x40ff60 : 0xff4030); B.ghostMat.opacity = r.ok ? 0.42 : 0.5;
    LZ.ui.buildInfo(r.ok ? (r.snapped ? 'Привязка к сетке · можно ставить' : (r.flush ? 'Вплотную к стене · можно ставить' : 'Можно ставить')) : (r.why || 'Здесь нельзя строить'), r.ok);
  };
  // palisade keeps its classic edge snapping
  B.snapPalisade = function(aim){
    var p = LZ.game.player, g = LZ.world.g, gx = aim.x, gz = aim.z, rot = p.yaw + B.rot;
    B.list.forEach(function(s){
      if (s.type !== 'wall') return;
      [1, -1].forEach(function(sd){ var ex = s.x + Math.cos(s.rot) * 3.1 * sd, ez = s.z - Math.sin(s.rot) * 3.1 * sd; if (Math.hypot(ex - gx, ez - gz) < 1.3){ gx = ex; gz = ez; rot = s.rot; } });
    });
    var gy = g.h(gx, gz), r = { x: gx, y: gy, z: gz, rot: rot, ok: true, why: '' };
    if (g.slope(gx, gz) > 0.65){ r.ok = false; r.why = 'Слишком крутой склон'; return r; }
    if (waterAt(gx, gz, gy)){ r.ok = false; r.why = 'Нельзя строить в воде'; return r; }
    var hit = LZ.Col.overlapBox(gx, gz, 1.5, 0.22, rot, gy + 0.05, gy + 2.8, function(c){ return c.floor; }, 0.02);
    if (hit){ r.ok = false; r.why = 'Мешает препятствие'; return r; }
    var L = toLocal(gx, gz, rot, p.pos.x, p.pos.z);
    if (Math.abs(L[0]) < 1.9 && Math.abs(L[1]) < 0.6){ r.ok = false; r.why = 'Слишком близко к вам'; }
    return r;
  };
  function takeKit(){
    var inv = LZ.game.inv, slot = inv.slots[B.placing.slot];
    if (!slot || slot.id !== B.placing.kit){ return inv.remove(B.placing.kit, 1); }
    slot.n--; if (slot.n <= 0) inv.slots[B.placing.slot] = null; return true;
  }
  // hide small natural resources that would poke through a new floor / house
  function clearRes(x, z, rot, hx, hz){
    var near = LZ.world.resNear(x, z, Math.max(hx, hz) + 1, []), c = Math.cos(rot), s = Math.sin(rot);
    near.forEach(function(r){ if (!r.alive || r.gone || r.col) return; var L = toLocal(x, z, rot, r.x, r.z); if (Math.abs(L[0]) < hx + 0.3 && Math.abs(L[1]) < hz + 0.3 && LZ.game.removeResQuiet) LZ.game.removeResQuiet(r); });
  }
  B.place = function(){
    if (!B.placing) return false;
    var r = B.cur, type = B.placing.type, d = B.DEFS[type], inv = LZ.game.inv;
    if (!B.valid || !r){ LZ.ui.notify(null, B.why || 'Здесь нельзя строить', 'warn'); return false; }
    if (!takeKit()){ B.cancel(); return false; }
    var s = null;
    if (d.intoDoorway){ B.attachDoor(r.target, null); s = r.target; LZ.ui.notify('kit_door', 'Дверь установлена в проём'); }
    else if (d.prefab){ B.placeHouse(r); LZ.ui.notify('kit_house', 'Дом построен. Внутри пусто: обустройте его сами'); s = { x: r.x, y: r.y, z: r.z }; }
    else {
      var data = { y: r.y };
      if (d.piece){ ['grp', 'gx', 'gz', 'grot', 'gbase', 'slot'].forEach(function(k){ data[k] = r[k]; }); }
      if (d.light && B.placing.fromHand){ data.fuel = B.placing.fuel; data.fromHand = 1; }
      s = B.create(type, r.x, r.z, r.rot, data);
      if (r.mount) s.mount = r.mount;
      if (d.piece === 'floor') clearRes(r.x, r.z, r.rot, 1.5, 1.5);
      if (d.furn) clearRes(r.x, r.z, r.rot, d.fp[0], d.fp[1]);
      LZ.ui.notify(B.placing.kit, 'Построено: ' + d.n);
    }
    if (B.postsDirty) B.refreshPosts();
    LZ.audio.sfx('build', s.x, s.y, s.z);
    if (B.placing.fromHand || inv.count(B.placing.kit) === 0) B.cancel();
    else { var idx = inv.slots.findIndex(function(q){ return q && q.id === B.placing.kit; }); B.placing.slot = idx; }
    LZ.ui.refreshInv(); LZ.game.dirty = true;
    return true;
  };
  B.placeHouse = function(r){
    var grp = 'h' + Math.round(r.x * 10) + '_' + Math.round(r.z * 10), L = B.houseLayout(), o = toWorld(r.x, r.z, r.rot, -4.5, -3);
    L.forEach(function(e){
      var lx = e[1] * GRID, lz = e[2] * GRID, w = toWorld(o[0], o[1], r.rot, lx, lz), def = B.DEFS[e[0]];
      var y = def.piece === 'ceiling' ? r.y + WALL_H : r.y, rot = r.rot + (e[4] === 'v' ? Math.PI / 2 : 0);
      var slot = def.piece === 'floor' ? 'F0:' + e[1] + ',' + e[2] : def.piece === 'ceiling' ? 'C1:' + e[1] + ',' + e[2] : 'W0:' + Math.round(lx * 10) + ',' + Math.round(lz * 10);
      var s = B.create(e[0], w[0], w[1], rot, { y: y, grp: grp, gx: o[0], gz: o[1], grot: r.rot, gbase: r.y, slot: slot });
      if (e[0] === 'b_doorway') B.attachDoor(s, null);
    });
    clearRes(r.x, r.z, r.rot, 6, 4.5);
    B.refreshPosts();
  };
  // ---------- torch held in hand: interaction places it on the ground or on a wall ----------
  B.heldTorchSpot = function(cam){
    var w = B.snapWallTorch(cam);
    if (w.ok) return { kind: 'torch_wall', r: w };
    var aim = aimHit(cam, 3.2);
    if (!aim) return { kind: null, why: w.why };
    var f = B.snapFurniture('torch_floor', aim);
    if (f.ok) return { kind: 'torch_floor', r: f };
    return { kind: null, why: f.why };
  };
  B.placeHeldTorch = function(cam, slotIdx){
    var inv = LZ.game.inv, it = inv.slots[slotIdx]; if (!it || it.id !== 'torch') return false;
    var spot = B.heldTorchSpot(cam); if (!spot.kind){ LZ.ui.notify(null, spot.why || 'Здесь нельзя поставить факел', 'warn'); return false; }
    var r = spot.r, fuel = it.d !== undefined ? it.d : 300;
    it.n--; if (it.n <= 0) inv.slots[slotIdx] = null; else it.d = LZ.ITEMS.torch.tool.dur;
    var s = B.create(spot.kind, r.x, r.z, r.rot, { y: r.y, fuel: fuel, fromHand: 1 });
    if (r.mount) s.mount = r.mount;
    LZ.audio.sfx('ignite', s.x, s.y + 1, s.z);
    LZ.ui.notify('torch', spot.kind === 'torch_wall' ? 'Факел закреплён на стене' : 'Факел воткнут в землю');
    LZ.ui.refreshInv(); LZ.game.dirty = true; return true;
  };
  // pick a placed torch back up (keeps its remaining burn time)
  B.takeTorch = function(s){
    var inv = LZ.game.inv;
    if (s.fromHand){ if (s.fuel <= 0){ B.remove(s); return 'burnt'; } if (inv.add('torch', 1, Math.min(LZ.ITEMS.torch.tool.dur, s.fuel)) > 0) return 'full'; }
    else if (inv.add(B.DEFS[s.type].kit, 1) > 0) return 'full';
    B.remove(s); return 'ok';
  };
  // ---------- palisade / wall openings ----------
  B.makeOpening = function(s, kind){
    var data = { y: s.y, grp: s.grp, gx: s.gx, gz: s.gz, grot: s.grot, gbase: s.gbase, slot: s.slot };
    var ns;
    if (s.type === 'wall'){ if (s.variant) return null; data.variant = kind; B.remove(s); ns = B.create('wall', s.x, s.z, s.rot, data); }
    else if (s.type === 'b_wall' || s.type === 'b_wall_r'){ B.remove(s); ns = B.create(kind === 'door' ? 'b_doorway' : 'b_window', s.x, s.z, s.rot, data); }
    if (ns){ B.refreshPosts(); LZ.game.dirty = true; }
    return ns;
  };
  // per-frame: fires and torches burn (weather-aware), flicker
  B.tick = function(dt, time){
    var W = LZ.world, ev = LZ.Events;
    for (var i = 0; i < B.list.length; i++){
      var s = B.list[i]; if (!s.flame) continue;
      if (s.fuel > 0){
        var mul = ev ? ev.burnMul(s) : 1;
        s.fuel -= dt * mul;
        var f = 0.85 + Math.sin(time * 17 + i) * 0.1 + Math.sin(time * 7.3) * 0.08;
        s.flame.visible = true;
        if (s.type === 'campfire'){ s.flame.scale.set(f, f * (0.9 + Math.sin(time * 11) * 0.15), f); s.flame.rotation.y += dt * 2; }
        else { s.flame.scale.set(f * 0.9, f * (0.95 + Math.sin(time * 13 + i) * 0.12), f * 0.9); s.flame.rotation.y += dt * 3; }
        if (s.fuel <= 0 && s.type !== 'campfire' && LZ.ui) LZ.ui.notify(null, B.DEFS[s.type].n + ' догорел', 'info');
      } else { s.fuel = 0; s.flame.visible = false; }
    }
    if (B.postsDirty) B.refreshPosts();
  };
})();
