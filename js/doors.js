/* LAST ZONE - Alpha 3.0 doors and bars (засовы).
   One door system for abandoned houses, POI buildings, built doorways and palisade gates.
   A door opens automatically when someone walks into it, closes behind them and stays shut only when its bar is closed. */
'use strict';
(function(){
  var T = THREE, U = LZ, G = LZ.geo;
  var D = LZ.Doors = { list: [], byKey: {} };
  var OPEN = 1.45, BAR_DUR = 0.4;
  var geoCache = {};
  function mat(){ if (!D.mat) D.mat = LZ.makeMat({ map: LZ.tex.plank }); return D.mat; }
  function panelGeo(w, h){
    var k = w.toFixed(2) + 'x' + h.toFixed(2); if (geoCache[k]) return geoCache[k];
    var p = [G.box(w - 0.02, h - 0.01, 0.06, 0x6a4a2c, [w / 2, h / 2, 0], null, 0.06)];
    for (var i = 1; i < 4; i++) p.push(G.box(0.012, h - 0.04, 0.065, 0x4a3020, [w * i / 4, h / 2, 0], null, 0));
    p.push(G.box(w - 0.12, 0.12, 0.075, 0x5a3a22, [w / 2, h * 0.18, 0])); p.push(G.box(w - 0.12, 0.12, 0.075, 0x5a3a22, [w / 2, h * 0.82, 0]));
    var diag = Math.hypot(w - 0.2, h * 0.64), a = Math.atan2(h * 0.64, w - 0.2);
    p.push(G.box(diag, 0.1, 0.07, 0x5a3a22, [w / 2, h / 2, 0], [0, 0, a]));
    p.push(G.box(0.05, 0.05, 0.16, 0x2a2a28, [w - 0.14, h * 0.47, 0]));
    p.push(G.box(0.04, 0.16, 0.08, 0x2a2a28, [0.02, h * 0.2, 0])); p.push(G.box(0.04, 0.16, 0.08, 0x2a2a28, [0.02, h * 0.8, 0]));
    var g = G.merge(p, 1); g._shared = true; geoCache[k] = g; return g;
  }
  function beamGeo(len){
    var k = 'beam' + len.toFixed(2); if (geoCache[k]) return geoCache[k];
    var g = G.merge([G.box(len, 0.1, 0.07, 0x8a6a40, [0, 0, 0]), G.box(0.03, 0.11, 0.075, 0x5a4020, [-len / 2 + 0.05, 0, 0]), G.box(0.07, 0.04, 0.09, 0x6a4a28, [-len / 2 + 0.2, 0.07, 0])], 1);
    g._shared = true; geoCache[k] = g; return g;
  }
  function bracketGeo(depth){
    var k = 'br' + depth.toFixed(2); if (geoCache[k]) return geoCache[k];
    var g = G.merge([G.box(0.09, 0.03, depth, 0x3a3a36, [0, -0.07, -depth / 2]), G.box(0.09, 0.03, depth, 0x3a3a36, [0, 0.07, -depth / 2]), G.box(0.09, 0.17, 0.03, 0x3a3a36, [0, 0, 0.01])], 1);
    g._shared = true; geoCache[k] = g; return g;
  }
  function scene(){ return LZ.world.scene; }
  // o: { key, kind:'house'|'built'|'palisade', x, z (hinge), y, rot, w, h, barZ, owner }
  D.add = function(o){
    var d = { key: o.key, kind: o.kind, x: o.x, z: o.z, y: o.y, rot: o.rot, w: o.w || 1.2, h: o.h || 2.15, barZ: o.barZ || 0.15, owner: o.owner || null,
      ang: 0, target: 0, bar: 0, side: 1, barT: 0, hold: 0, reqT: 0, reqSide: 1, col: null, sndT: 0 };
    var c = Math.cos(d.rot), s = Math.sin(d.rot);
    d.ax = c; d.az = -s; d.nx = s; d.nz = c; // local x axis (along the doorway) and normal (local z)
    d.cx = d.x + c * d.w / 2; d.cz = d.z - s * d.w / 2;
    d.pivot = new T.Group(); d.pivot.position.set(d.x, d.y, d.z); d.pivot.rotation.y = d.rot;
    d.panel = new T.Mesh(panelGeo(d.w, d.h), mat()); d.pivot.add(d.panel);
    scene().add(d.pivot);
    d.frame = new T.Group(); d.frame.position.set(d.x, d.y, d.z); d.frame.rotation.y = d.rot; scene().add(d.frame);
    addCol(d);
    D.list.push(d); if (d.key) D.byKey[d.key] = d;
    if (o.state) D.applyState(d, o.state);
    return d;
  };
  function addCol(d){
    if (d.col) return;
    d.col = LZ.Col.add({ t: 'b', x: d.cx, z: d.cz, hx: d.w / 2 + 0.02, hz: 0.09, rot: -d.rot, y0: d.y - 0.5, y1: d.y + d.h + 0.2 });
    d.col.wall = true; d.col.door = d;
  }
  function removeCol(d){ if (d.col){ LZ.Col.remove(d.col); d.col = null; } }
  D.remove = function(d){
    removeCol(d); scene().remove(d.pivot); scene().remove(d.frame);
    var i = D.list.indexOf(d); if (i >= 0) D.list.splice(i, 1); if (d.key && D.byKey[d.key] === d) delete D.byKey[d.key];
  };
  D.clear = function(){ while (D.list.length) D.remove(D.list[0]); D.byKey = {}; };
  // ---------- bar ----------
  function barPos(d, t){ var L = d.w * 0.75; return d.w * 0.55 + 0.17 - (1 - t) * 0.36 + 0 * L; }
  function buildBar(d){
    if (d.barMesh) return;
    var L = d.w * 0.75, hb = Math.min(1.1, d.h * 0.5), sd = d.side, z = sd * d.barZ;
    d.barMesh = new T.Mesh(beamGeo(L), mat()); d.barMesh.position.set(barPos(d, d.barT), hb, z); d.pivot.add(d.barMesh);
    var bg = bracketGeo(d.barZ - 0.02);
    [d.w * 0.3, d.w * 0.72].forEach(function(bx){ var m = new T.Mesh(bg, mat()); m.position.set(bx, hb, z); if (sd < 0) m.rotation.y = Math.PI; d.pivot.add(m); });
    d.frameBr = new T.Mesh(bracketGeo(Math.max(0.05, d.barZ - 0.08)), mat()); d.frameBr.position.set(d.w + 0.08, hb, z); if (sd < 0) d.frameBr.rotation.y = Math.PI; d.frame.add(d.frameBr);
  }
  D.canInstallBar = function(d){ return d && !d.bar; };
  D.installBar = function(d, side){
    if (!d || d.bar) return false;
    d.side = side >= 0 ? 1 : -1; d.bar = 1; d.barT = 0; buildBar(d); D.changed(d);
    LZ.audio.sfx('build', d.cx, d.y + 1, d.cz); return true;
  };
  D.isClosed = function(d){ return Math.abs(d.ang) < 0.04 && d.target === 0; };
  D.toggleBar = function(d){
    if (!d.bar) return 'none';
    if (d.bar === 1 && !D.isClosed(d)) return 'open';
    d.bar = d.bar === 2 ? 1 : 2; d.barAnim = true; D.changed(d);
    LZ.audio.sfx('bar', d.cx, d.y + 1, d.cz); return d.bar === 2 ? 'locked' : 'unlocked';
  };
  D.sideOf = function(d, x, z){ return ((x - d.cx) * d.nx + (z - d.cz) * d.nz) >= 0 ? 1 : -1; };
  D.applyState = function(d, st){ if (!st) return; if (st.bar){ d.side = st.side >= 0 ? 1 : -1; d.bar = st.bar === 2 ? 2 : 1; d.barT = d.bar === 2 ? 1 : 0; buildBar(d); } };
  D.state = function(d){ return d.bar ? { bar: d.bar, side: d.side } : null; };
  D.changed = function(d){ if (d.owner && d.owner.door) d.owner.door = D.state(d) || { bar: 0 }; if (LZ.game) LZ.game.dirty = true; };
  // saved state of world doors (houses, POI buildings); built doors save with their structure
  D.saveWorld = function(){ var o = {}; D.list.forEach(function(d){ if (d.kind === 'house' && d.bar) o[d.key] = D.state(d); }); return o; };
  D.loadWorld = function(map){ D.list.forEach(function(d){ if (d.kind === 'house' && map && map[d.key]) D.applyState(d, map[d.key]); }); };
  // ---------- opening ----------
  // an AI agent wants to pass: returns false when the door is barred
  D.request = function(d, x, z){ if (d.bar === 2) return false; d.reqT = 0.7; d.reqSide = D.sideOf(d, x, z); return true; };
  D.near = function(x, z, r, filter){
    var best = null, bd = r;
    for (var i = 0; i < D.list.length; i++){ var d = D.list[i], dd = Math.hypot(d.cx - x, d.cz - z); if (dd < bd && (!filter || filter(d))){ bd = dd; best = d; } }
    return best;
  };
  function inDoorway(d, x, z, pad){
    var rx = x - d.cx, rz = z - d.cz, lat = rx * d.ax + rz * d.az, dn = rx * d.nx + rz * d.nz;
    return Math.abs(lat) < d.w / 2 + 0.3 && Math.abs(dn) < (pad || 0.75);
  }
  D.update = function(dt, player){
    var px = player.pos.x, pz = player.pos.z, pv = player.vel, animals = LZ.Animals ? LZ.Animals.list : [];
    for (var i = 0; i < D.list.length; i++){
      var d = D.list[i], want = 0, wantSide = 1;
      if (Math.abs(d.cx - px) < 3 && Math.abs(d.cz - pz) < 3 && Math.abs(player.pos.y - d.y) < 1.6 && !player.dead){
        var rx = px - d.cx, rz = pz - d.cz, lat = rx * d.ax + rz * d.az, dn = rx * d.nx + rz * d.nz;
        if (Math.abs(lat) < d.w / 2 + 0.45 && Math.abs(dn) < 1.45){
          var toward = -(pv.x * d.nx + pv.z * d.nz) * (dn >= 0 ? 1 : -1);
          if (toward > 0.5 || (Math.abs(dn) < 0.8 && d.target !== 0)){ want = 1; wantSide = dn >= 0 ? 1 : -1; }
        }
      }
      if (d.reqT > 0){ d.reqT -= dt; if (!want){ want = 1; wantSide = d.reqSide; } }
      if (d.bar === 2) want = 0;
      if (want){
        if (d.target === 0){ d.target = wantSide > 0 ? OPEN : -OPEN; removeCol(d); if (d.sndT <= 0){ LZ.audio.sfx('door_open', d.cx, d.y + 1, d.cz); d.sndT = 0.6; } }
        d.hold = 1.1;
      } else if (d.target !== 0){
        d.hold -= dt;
        if (d.hold <= 0){
          var busy = inDoorway(d, px, pz, 0.85);
          for (var k = 0; k < animals.length && !busy; k++){ var a = animals[k]; if (!a.dead && inDoorway(d, a.x, a.z, 1.0)) busy = true; }
          if (!busy) d.target = 0; else d.hold = 0.3;
        }
      }
      d.sndT -= dt;
      // smooth swing, speed-limited (no jitter, no snapping)
      var diff = d.target - d.ang;
      if (Math.abs(diff) > 0.0005){
        var step = U.clamp(diff * 7 * dt, -3.2 * dt, 3.2 * dt); if (Math.abs(step) < 0.25 * dt) step = U.clamp(diff, -0.25 * dt, 0.25 * dt);
        d.ang += step; d.pivot.rotation.y = d.rot + d.ang;
        if (d.target === 0 && Math.abs(d.ang) < 0.02){ d.ang = 0; d.pivot.rotation.y = d.rot; addCol(d); LZ.audio.sfx('door_close', d.cx, d.y + 1, d.cz); }
      }
      // bar slide animation
      if (d.barMesh){
        var bt = d.bar === 2 ? 1 : 0;
        if (d.barT !== bt){ d.barT = bt > d.barT ? Math.min(bt, d.barT + dt / BAR_DUR) : Math.max(bt, d.barT - dt / BAR_DUR); var e = d.barT * d.barT * (3 - 2 * d.barT); d.barMesh.position.x = d.w * 0.55 + 0.17 - (1 - e) * 0.36; }
      }
    }
  };
})();
