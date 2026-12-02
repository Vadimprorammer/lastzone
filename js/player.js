/* LAST ZONE - first person controller and survival stats */
'use strict';
(function(){
  var T = THREE, U = LZ;
  var P = LZ.Player = function(){
    this.pos = new T.Vector3(); this.vel = new T.Vector3();
    this.yaw = 0; this.pitch = 0; this.tyaw = 0; this.tpitch = 0;
    this.onGround = false; this.eye = 1.65; this.crouch = false; this.swim = false; this.running = false;
    this.bob = 0; this.bobAmt = 0; this.roll = 0; this.land = 0; this.lastStep = 0;
    this.stats = { hp: 100, food: 100, water: 100, energy: 100, stam: 100, temp: 36.6 };
    this.dead = false; this.inCave = false; this.hurtT = 0; this.surface = 'grass'; this.shelter = 0;
  };
  P.prototype.spawnAt = function(x, z, yaw){
    var g = LZ.world.g; this.pos.set(x, g.h(x, z) + 0.1, z); this.vel.set(0, 0, 0); this.yaw = this.tyaw = yaw || 0; this.pitch = this.tpitch = 0;
  };
  P.prototype.surfaceAt = function(x, z, h){
    var g = LZ.world.g;
    if (this.inHouse) return 'wood';
    var w = g.water(x, z); if (w.level > h + 0.05) return 'water';
    if (this.underRoof) return 'wood';
    var ri = g.roadInfo(x, z, { d: 0, h: 0, kind: null });
    if (ri.d < 4.5) return ri.kind === 'asphalt' ? 'stone' : 'dirt';
    var b = g.biome(x, z, h);
    if (b === 'beach') return 'sand'; if (b === 'mountain' || g.inCave(x, z)) return 'stone';
    if (Math.hypot(x - g.camp.x, z - g.camp.z) < g.camp.r) return 'dirt';
    if (g.forestDensity(x, z) > 0.5) return 'dirt'; // forest floor: needles and bare earth
    return 'grass';
  };
  var _f = new T.Vector3(), _r = new T.Vector3(), _np = { x: 0, z: 0 };
  P.prototype.update = function(dt, inp, cam, settings){
    var g = LZ.world.g, st = this.stats;
    // --- look (smoothed) ---
    var sm = 1 - Math.pow(0.0001, dt * (settings.smooth ? 2.2 : 50));
    this.yaw += U.angDiff(this.yaw, this.tyaw) * sm; this.pitch += (this.tpitch - this.pitch) * sm;
    // --- move input ---
    var mx = inp.mx, mz = inp.mz, ml = Math.hypot(mx, mz); if (ml > 1){ mx /= ml; mz /= ml; ml = 1; }
    if (inp.crouch !== undefined) this.crouch = inp.crouch;
    var wantRun = inp.run && ml > 0.1 && !this.crouch && st.stam > 1 && mz < 0.3;
    var speed = this.crouch ? 2.0 : (wantRun ? 7.2 : 4.2) * Math.max(ml, 0.0);
    if (st.energy < 15) speed *= 0.75; if (st.hp < 25) speed *= 0.85;
    var h0 = g.h(this.pos.x, this.pos.z), w0 = g.water(this.pos.x, this.pos.z), depth = w0.level - h0;
    this.swim = depth > 1.35;
    if (this.swim) speed = (wantRun ? 3.4 : 2.4) * ml;
    this.running = wantRun && speed > 5;
    _f.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    var dx = (_f.x * -mz + _r.x * mx), dz = (_f.z * -mz + _r.z * mx), dl = Math.hypot(dx, dz);
    if (dl > 0.001){ dx /= dl; dz /= dl; }
    var acc = this.onGround || this.swim ? 12 : 2.5, k = Math.min(1, acc * dt);
    this.vel.x += (dx * speed - this.vel.x) * k; this.vel.z += (dz * speed - this.vel.z) * k;
    // --- vertical ---
    if (this.swim){
      var targetY = w0.level - 1.45;
      if (inp.jump) targetY += 0.4;
      this.vel.y += ((targetY - this.pos.y) * 4 - this.vel.y) * Math.min(1, 5 * dt);
      this.onGround = false;
    } else {
      this.vel.y -= 22 * dt;
      if (inp.jump && this.onGround && st.stam > 8 && !this.crouch){ this.vel.y = 6.4; this.onGround = false; st.stam -= 8; LZ.audio.step(this.surface, 0.6); }
    }
    // --- horizontal integrate with slope limit ---
    var nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    var h1 = g.h(nx, nz);
    if (!this.swim && h1 > h0 + 0.02 && g.slope(nx, nz) > 1.05 && this.onGround){
      var ex = -(g.h(nx + 0.5, nz) - g.h(nx - 0.5, nz)), ez = -(g.h(nx, nz + 0.5) - g.h(nx, nz - 0.5)), el = Math.hypot(ex, ez) || 1;
      nx = this.pos.x + ex / el * 1.2 * dt; nz = this.pos.z + ez / el * 1.2 * dt;
    }
    _np.x = nx; _np.z = nz;
    LZ.Col.resolve(_np, 0.35, this.pos.y, this.crouch ? 1.1 : 1.75);
    var r = Math.hypot(_np.x, _np.z), lim = g.LIMIT || 575;
    if (r > lim){ _np.x *= lim / r; _np.z *= lim / r; if (!this.edgeWarn){ this.edgeWarn = true; LZ.ui.notify(null, 'Дальше только открытый океан...', 'warn'); } } else if (r < lim - 20) this.edgeWarn = false;
    this.pos.x = _np.x; this.pos.z = _np.z;
    this.pos.y += this.vel.y * dt;
    var gh = g.h(this.pos.x, this.pos.z);
    var fh = LZ.floorAt ? LZ.floorAt(this.pos.x, this.pos.z, this.pos.y) : null; if (fh !== null && fh > gh) gh = fh; // floors of cabins and other buildings
    if (!this.swim){
      if (this.pos.y <= gh || (this.onGround && this.vel.y <= 0 && this.pos.y - gh < 0.45)){
        if (!this.onGround && this.vel.y < -12){ var dmg = (-this.vel.y - 12) * 5; this.damage(dmg, 'Падение'); }
        if (!this.onGround && this.vel.y < -4){ this.land = Math.min(0.25, -this.vel.y * 0.015); LZ.audio.step(this.surface, 0.9); }
        this.pos.y = gh; this.vel.y = 0; this.onGround = true;
      } else this.onGround = false;
    } else if (this.pos.y < gh){ this.pos.y = gh; }
    // --- camera ---
    var targetEye = this.crouch ? 1.0 : 1.65; if (this.swim) targetEye = 1.65;
    this.eye += (targetEye - this.eye) * Math.min(1, dt * 10);
    var hs = Math.hypot(this.vel.x, this.vel.z);
    var moving = (this.onGround || this.swim) && hs > 0.5;
    this.bobAmt += ((moving ? Math.min(1, hs / 6) : 0) - this.bobAmt) * Math.min(1, dt * 8);
    var prev = Math.sin(this.bob * 2);
    if (moving) this.bob += dt * hs * 1.25;
    var cur = Math.sin(this.bob * 2);
    if (moving && prev > 0 && cur <= 0 && !this.swim){ LZ.audio.step(this.surface, this.running ? 0.9 : (this.crouch ? 0.3 : 0.6)); }
    if (this.swim && moving && prev > 0 && cur <= 0) LZ.audio.step('water', 0.6);
    this.land += (0 - this.land) * Math.min(1, dt * 6);
    var bobY = Math.sin(this.bob * 2) * 0.05 * this.bobAmt * (settings.bob ? 1 : 0);
    var tilt = -mx * 0.025 * Math.min(1, speed / 4);
    this.roll += (tilt + Math.sin(this.bob) * 0.006 * this.bobAmt * (settings.bob ? 1 : 0) - this.roll) * Math.min(1, dt * 6);
    cam.position.set(this.pos.x, this.pos.y + this.eye + bobY - this.land, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');
    // --- surroundings ---
    this.surface = this.surfaceAt(this.pos.x, this.pos.z, gh);
    this.inCave = !!g.inCave(this.pos.x, this.pos.z);
    this.inHouse = false;
    for (var i = 0; i < g.houses.length; i++){ var hs2 = g.houses[i]; if (Math.hypot(this.pos.x - hs2.x, this.pos.z - hs2.z) < 2.8) this.inHouse = true; }
    var shl = g.shelters || [];
    for (i = 0; i < shl.length; i++){ var sh = shl[i]; if (Math.abs(this.pos.x - sh.x) < 6 && Math.abs(this.pos.z - sh.z) < 6 && Math.hypot(this.pos.x - sh.x, this.pos.z - sh.z) < sh.r && Math.abs(this.pos.y - sh.y) < 2) this.inHouse = true; }
    this.underRoof = !!(LZ.Build.roofAt && LZ.Build.roofAt(this.pos.x, this.pos.z, this.pos.y));
  };
  P.prototype.damage = function(v, why){
    if (this.dead || v <= 0) return;
    this.stats.hp -= v; this.hurtT = 0.6; this.lastHurt = why;
    LZ.audio.sfx('hurt'); LZ.ui.flash('hurt');
    if (this.stats.hp <= 0){ this.stats.hp = 0; LZ.game.die(why); }
  };
  // survival simulation, dt in real seconds; env from game
  P.prototype.survive = function(dt, env){
    var s = this.stats, c = U.clamp;
    var mult = this.running ? 1.5 : 1, cold = s.temp < 35.8 ? 1.25 : 1;
    // full -> empty: hunger ~37 min, thirst ~26 min of real time at rest (1 game day = 24 min by default)
    s.food = c(s.food - dt * 0.045 * mult * cold, 0, 100);
    s.water = c(s.water - dt * 0.064 * mult * (s.temp > 37.8 || env.ambient > 26 ? 1.3 : 1), 0, 100);
    s.energy = c(s.energy - dt * (this.running ? 0.06 : 0.03), 0, 100);
    var moving = Math.hypot(this.vel.x, this.vel.z) > 1;
    if (this.running || (this.swim && moving)) s.stam = c(s.stam - dt * (this.swim ? 7 : 10), 0, 100);
    else {
      var reg = s.energy < 20 ? 6 : 13; if (s.food < 10 || s.water < 10) reg *= 0.5; if (!moving) reg *= 1.3;
      s.stam = c(s.stam + dt * reg, 0, 100);
    }
    // temperature: body drifts towards a target set by the surroundings
    var amb = env.ambient;
    if (env.fire) amb += env.fire; if (env.shelter) amb += env.shelter; if (this.swim) amb -= 12; if (this.running) amb += 5; if (env.torch) amb += 4;
    var target = 36.6; if (amb < 12) target = 36.6 - (12 - amb) * 0.16; if (amb > 30) target = 36.6 + (amb - 30) * 0.12;
    s.temp += (c(target, 32, 40) - s.temp) * Math.min(1, dt * 0.02);
    // damage / regeneration
    var hd = 0;
    if (s.food <= 0) hd += 0.25; if (s.water <= 0) hd += 0.4; if (s.energy <= 0) hd += 0.12;
    if (s.temp < 35) hd += (35 - s.temp) * 0.3; if (s.temp > 38.5) hd += (s.temp - 38.5) * 0.3;
    if (hd > 0){ s.hp -= hd * dt; if (s.hp <= 0){ s.hp = 0; LZ.game.die(s.water <= 0 ? 'Зневоднення' : s.food <= 0 ? 'Голод' : s.temp < 35 ? 'Переохолодження' : 'Виснаження'); } }
    else if (s.food > 50 && s.water > 50 && s.energy > 20 && s.temp > 35.5) s.hp = c(s.hp + dt * 0.2, 0, 100);
    this.hurtT = Math.max(0, this.hurtT - dt);
  };
})();
