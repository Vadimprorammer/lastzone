/* LAST ZONE - Alpha 3.0 natural resource regeneration.
   A gathered resource remembers its spot. It comes back only when:
   1) its real-time timer has run out (play time, survives saving),
   2) the player is far enough away and not looking at it from nearby,
   3) the area is below the per-type limit,
   4) the spot is free (no buildings, roofs, doors, furniture).
   At most a couple of objects come back per check, so a long absence never causes a mass spawn. */
'use strict';
(function(){
  var R = LZ.Regen = {};
  // seconds of real play time [min, max]; rare ones take much longer
  R.TIME = {
    sticks: [180, 300], rock: [300, 600], fiber: [300, 600], bush: [300, 720], berry: [300, 900], mushroom: [400, 900],
    herb: [1200, 1800], flint: [1800, 2700], scrap: [1800, 3600], pine: [2400, 3600], oak: [2700, 3600], deadtree: [2400, 3600]
  };
  // max alive objects of a type within AREA metres of the spot
  R.CAP = { sticks: 7, rock: 7, fiber: 9, bush: 10, berry: 5, mushroom: 6, herb: 3, flint: 2, scrap: 4, pine: 40, oak: 25, deadtree: 10 };
  R.MIN_DIST = 45; R.VIEW_DIST = 80; R.AREA = 35; R.PER_TICK = 2;
  R.dur = function(type){ var t = R.TIME[type] || [600, 900]; return t[0] + Math.random() * (t[1] - t[0]); };
  // old saves stored the due time in game hours: convert the rest into real seconds
  R.migrate = function(removed, gameT, playT, gen){
    var out = {};
    Object.keys(removed || {}).forEach(function(id){
      var r = gen.res[id]; if (!r || r.gone) return;
      var leftH = Math.max(0, removed[id] - gameT), frac = Math.min(1, leftH / 48);
      out[id] = playT + 30 + R.dur(r.type) * frac;
    });
    return out;
  };
  var near = [], _d = new THREE.Vector3();
  function spotFree(r){
    var W = LZ.world, B = LZ.Build, big = r.type === 'pine' || r.type === 'oak' || r.type === 'deadtree';
    var y = r.y || W.g.h(r.x, r.z);
    if (W.roofAt(r.x, r.z, y)) return false; // never inside a building or a tent
    var blocked = B.list.some(function(s){ var d = B.DEFS[s.type], fr = d.fp ? Math.max(d.fp[0], d.fp[1]) : (d.piece ? 2.2 : 1.6); return Math.hypot(s.x - r.x, s.z - r.z) < fr + (big ? 1.6 : 1.0); });
    if (blocked) return false;
    if (LZ.Doors && LZ.Doors.near(r.x, r.z, big ? 5 : 3.5)) return false; // keep entrances clear
    if (LZ.Col.overlapBox(r.x, r.z, big ? 0.6 : 0.3, big ? 0.6 : 0.3, 0, y + 0.05, y + 1.5, function(c){ return c.res === r || c.tree; }, 0.02)) return false;
    return true;
  }
  R.spotFree = spotFree;
  // called every few seconds; returns how many objects came back
  R.tick = function(game, cam){
    var g = game.gen, p = game.player, now = game.playT || 0, cand = [];
    for (var id in game.removed){ if (game.removed[id] <= now) cand.push(id); }
    if (!cand.length) return 0;
    cand.sort(function(a, b){ return game.removed[a] - game.removed[b]; });
    cam.getWorldDirection(_d);
    var done = 0;
    for (var i = 0; i < cand.length && done < R.PER_TICK; i++){
      var rid = cand[i], r = g.res[rid];
      if (!r || r.gone){ delete game.removed[rid]; continue; }
      var dx = r.x - p.pos.x, dz = r.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < R.MIN_DIST) continue;
      if (d < R.VIEW_DIST && (dx * _d.x + dz * _d.z) / (d * (Math.hypot(_d.x, _d.z) || 1)) > 0.35) continue; // not in front of the player
      LZ.world.resNear(r.x, r.z, R.AREA, near);
      var cnt = 0; for (var k = 0; k < near.length; k++) if (near[k].alive && near[k].type === r.type) cnt++;
      if (cnt >= (R.CAP[r.type] || 8)){ game.removed[rid] = now + 60 + Math.random() * 120; continue; }
      if (!spotFree(r)){ game.removed[rid] = now + 90 + Math.random() * 120; continue; }
      delete game.removed[rid]; delete game.rstate[rid];
      LZ.world.setResAlive(r, true); done++;
    }
    if (done) game.dirty = true;
    return done;
  };
})();
